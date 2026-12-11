'use strict';

(function (VD) {
  const DIFFICULTY_PRESETS = {
    beginner: { reaction: 0.65, aimError: 0.085, fireBurst: 0.45, coverChance: 0.25, healChance: 0.35, fovCos: 0.15, sightRange: 85 },
    normal:   { reaction: 0.42, aimError: 0.048, fireBurst: 0.65, coverChance: 0.50, healChance: 0.60, fovCos: 0.05, sightRange: 115 },
    advanced: { reaction: 0.26, aimError: 0.028, fireBurst: 0.80, coverChance: 0.72, healChance: 0.82, fovCos: -0.1, sightRange: 138 },
    expert:   { reaction: 0.16, aimError: 0.014, fireBurst: 0.92, coverChance: 0.88, healChance: 0.95, fovCos: -0.2, sightRange: 160 }
  };

  class BotController {
    constructor(combatant, squadIndex = 0) {
      this.c = combatant;
      this.squadIndex = squadIndex; // 0..2 for Blue teammates
      this.state = 'EXPLORE';
      this.targetEnemy = null;
      this.lastKnownEnemyPos = null;
      this.investigateTimer = 0;
      this.targetLoot = null;
      this.moveTarget = null;
      this.decisionTimer = Math.random() * 0.5;
      this.perceptionTimer = Math.random() * 0.3;
      this.strafeDir = Math.random() < 0.5 ? 1 : -1;
      this.strafeTimer = 1.5;
      this.stuckTimer = 0;
      this.lastCheckPos = combatant.pos.clone();
      this.unstuckDir = 0;
      this.unstuckTimer = 0;
      this.coverTimer = 0;
      this.reviveTarget = null;
      this.reviveWorkTimer = 0;
      this.reactionDelay = 0;
      this.burstTimer = 0;
      this.squadCommand = 'follow'; // follow | hold | attack | defend | regroup
      this.holdAnchor = null;

      // Slight per-bot skill personality
      this.skillJitter = (Math.random() - 0.5) * 0.25;
    }

    getDifficultySpec() {
      const base = DIFFICULTY_PRESETS[VD.Save.data.matchConfig.aiDifficulty || 'normal'] || DIFFICULTY_PRESETS.normal;
      return base;
    }

    setSquadCommand(cmd, humanPos) {
      this.squadCommand = cmd;
      if (cmd === 'hold' && humanPos) {
        this.holdAnchor = this.c.pos.clone();
      }
      if (cmd === 'regroup') {
        this.targetEnemy = null;
        this.state = 'FOLLOW_SQUAD';
      }
    }

    onHearGunfire(shooter) {
      const c = this.c;
      if (!c.alive || c.deployState !== 'landed') return;
      if (shooter === c || (c.team !== 'solo' && shooter.team === c.team)) return;
      const dist = c.pos.dist(shooter.pos);
      if (dist < 88) {
        if (!this.targetEnemy) {
          this.lastKnownEnemyPos = shooter.pos.clone();
          this.investigateTimer = 6.5;
        }
      }
    }

    update(dt, allCombatants, human, mode) {
      const c = this.c;
      if (!c.alive || c.deployState !== 'landed') return;

      const spec = this.getDifficultySpec();
      const distToHuman = human ? c.pos.dist(human.pos) : 0;
      const isSquadAlly = (c.team === 'blue' && !c.isHuman);

      // LOD Optimization: far bots tick perception slower
      const perceptionInterval = (!isSquadAlly && distToHuman > 240 && !this.targetEnemy) ? 0.45 : 0.16;
      this.perceptionTimer -= dt;
      if (this.perceptionTimer <= 0) {
        this.perceptionTimer = perceptionInterval;
        this._perceive(allCombatants, spec, human);
      }

      // Knocked state: crawl slightly toward nearest alive teammate
      if (c.knocked) {
        this.state = 'KNOCKED';
        if (isSquadAlly && human && human.alive && !human.knocked) {
          this._steerToward(dt, human.pos, false);
        } else {
          c.moveAndCollide(dt, 0, 0, false);
        }
        return;
      }

      // Check if an ally needs reviving in Squad mode
      if (mode === 'squad' && c.team !== 'solo') {
        const downedAlly = this._findDownedAlly(allCombatants);
        if (downedAlly && (!this.targetEnemy || c.pos.dist(downedAlly.pos) < 18)) {
          this.reviveTarget = downedAlly;
          this.state = 'REVIVE_ALLY';
          const d = c.pos.dist(downedAlly.pos);
          if (d > 2.1) {
            c.isSprinting = true;
            this._steerToward(dt, downedAlly.pos, true);
          } else {
            c.moveAndCollide(dt, 0, 0, false);
            c.yaw = Math.atan2(downedAlly.pos.x - c.pos.x, downedAlly.pos.z - c.pos.z);
            c.stance = 'crouch';
            this.reviveWorkTimer += dt;
            downedAlly.reviveProgress = Math.min(1, this.reviveWorkTimer / 3.5);
            if (this.reviveWorkTimer >= 3.5) {
              downedAlly.knocked = false;
              downedAlly.health = 55;
              downedAlly.reviveProgress = 0;
              this.reviveWorkTimer = 0;
              this.reviveTarget = null;
              c.stance = 'stand';
              if (VD.Game) VD.Game.addKillFeed(`${c.name} revived ${downedAlly.name}`, c.team);
            }
          }
          return;
        }
      }
      this.reviveWorkTimer = 0;

      // Decision tick
      this.decisionTimer -= dt;
      if (this.decisionTimer <= 0) {
        this.decisionTimer = 0.25 + Math.random() * 0.2;
        this._chooseState(allCombatants, human, mode, spec);
      }

      // Execute current state
      this._executeState(dt, human, mode, spec);
    }

    _perceive(all, spec, human) {
      const c = this.c;
      const eyeY = c.pos.y + c.getEyeHeight();
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);

      let bestEnemy = null;
      let bestScore = Infinity;

      for (let i = 0; i < all.length; i++) {
        const other = all[i];
        if (other === c || !other.alive || other.deployState !== 'landed') continue;
        if (c.team !== 'solo' && other.team === c.team) continue;

        const dx = other.pos.x - c.pos.x;
        const dz = other.pos.z - c.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > spec.sightRange) continue;

        // Check FOV or close proximity or recently damaged us
        const dot = (dx * fx + dz * fz) / (dist || 1);
        const recentlyShotUs = (c.lastDamager === other && performance.now() - c.lastDamageTime < 5000);
        if (dist > 14 && dot < spec.fovCos && !recentlyShotUs) continue;

        // Line of sight check (never see through walls!)
        if (!VD.Physics.hasLineOfSight(c.pos.x, eyeY, c.pos.z, other.pos.x, other.pos.y + 1.25, other.pos.z)) {
          continue;
        }

        const score = dist + (other.knocked ? 45 : 0);
        if (score < bestScore) {
          bestScore = score;
          bestEnemy = other;
        }
      }

      if (bestEnemy) {
        if (this.targetEnemy !== bestEnemy) {
          this.reactionDelay = spec.reaction * (1 + Math.abs(this.skillJitter));
        }
        this.targetEnemy = bestEnemy;
        this.lastKnownEnemyPos = bestEnemy.pos.clone();
        this.investigateTimer = 5.5;
      } else {
        if (this.targetEnemy) {
          // Lost LOS
          this.targetEnemy = null;
        }
      }

      // Check damage reaction if shot from behind
      if (!this.targetEnemy && c.lastDamager && c.lastDamager.alive && performance.now() - c.lastDamageTime < 3500) {
        this.lastKnownEnemyPos = c.lastDamager.pos.clone();
        this.investigateTimer = 5.0;
      }
    }

    _findDownedAlly(all) {
      const c = this.c;
      let best = null, bestD = 999;
      for (const other of all) {
        if (other !== c && other.alive && other.knocked && other.team === c.team) {
          const d = c.pos.dist(other.pos);
          if (d < bestD) { bestD = d; best = other; }
        }
      }
      return best;
    }

    _chooseState(all, human, mode, spec) {
      const c = this.c;
      const isSquadAlly = (c.team === 'blue' && !c.isHuman);

      // Equip best available gun
      c.equipBestWeapon();
      const activeSlot = c.getActiveWeaponSlot();
      const activeW = c.getActiveWeaponData();
      if (activeSlot && activeW && activeW.magSize > 0 && activeSlot.ammo === 0) {
        c.startReload();
      }

      // 1. Safe Zone urgency in BR modes
      if (mode !== 'tdm' && VD.SafeZone && VD.SafeZone.active) {
        const distFromZone = Math.hypot(c.pos.x - VD.SafeZone.currentX, c.pos.z - VD.SafeZone.currentZ);
        if (distFromZone > VD.SafeZone.currentRadius * 0.94) {
          this.state = 'MOVE_TO_ZONE';
          this.moveTarget = new VD.Vec3(
            VD.SafeZone.nextX + (Math.random() - 0.5) * VD.SafeZone.nextRadius * 0.5,
            0,
            VD.SafeZone.nextZ + (Math.random() - 0.5) * VD.SafeZone.nextRadius * 0.5
          );
          return;
        }
      }

      // 2. Squad Regroup Override
      if (isSquadAlly && this.squadCommand === 'regroup' && human && human.alive) {
        if (c.pos.dist(human.pos) > 10) {
          this.state = 'FOLLOW_SQUAD';
          return;
        } else {
          this.squadCommand = 'follow';
        }
      }

      // 3. Low Health -> Retreat & Heal
      if (c.health < 45 && (c.meds.medkit > 0 || c.meds.firstaid > 0 || c.meds.bandage > 0) && Math.random() < spec.healChance) {
        this.state = 'RETREAT_HEAL';
        return;
      }

      // 4. Combat if enemy visible
      if (this.targetEnemy) {
        const hasPrimary = !!(c.slots[0] || c.slots[1]);
        if (!hasPrimary && mode !== 'tdm' && c.pos.dist(this.targetEnemy.pos) > 25) {
          // Look for a weapon quickly if unarmed except pistol
          const nearGun = VD.Loot.findNearest(c.pos.x, c.pos.y, c.pos.z, 26, p => p.kind === 'weapon');
          if (nearGun) {
            this.targetLoot = nearGun;
            this.state = 'LOOT_SEARCH';
            return;
          }
        }
        if (c.health < 55 && Math.random() < spec.coverChance && this.coverTimer <= 0) {
          this.state = 'TAKE_COVER';
          this.coverTimer = 2.6;
        } else if (Math.random() < 0.25 && c.pos.dist(this.targetEnemy.pos) > 18) {
          this.state = 'FLANK';
        } else {
          this.state = 'COMBAT_ENGAGE';
        }
        return;
      }

      // 5. Squad Command Hold / Defend / Follow
      if (isSquadAlly && human && human.alive) {
        const distH = c.pos.dist(human.pos);
        if (this.squadCommand === 'hold' && this.holdAnchor) {
          if (c.pos.dist(this.holdAnchor) > 8) {
            this.state = 'HOLD_POSITION';
            return;
          }
        } else if (this.squadCommand === 'defend' && distH > 12) {
          this.state = 'FOLLOW_SQUAD';
          return;
        } else if (this.squadCommand === 'follow' && distH > 22) {
          this.state = 'FOLLOW_SQUAD';
          return;
        }
      }

      // 6. Investigate last known enemy position
      if (this.lastKnownEnemyPos && this.investigateTimer > 0) {
        this.state = 'INVESTIGATE';
        return;
      }

      // 7. Loot Search in BR if lacking weapon/armor/meds
      if (mode !== 'tdm') {
        const needGun = !c.slots[0] || !c.slots[1];
        const needGear = c.armorLevel < 2 || c.helmetLevel < 2 || (c.meds.firstaid + c.meds.bandage) < 2;
        if (needGun || needGear) {
          const nearLoot = VD.Loot.findNearest(c.pos.x, c.pos.y, c.pos.z, needGun ? 48 : 26, (p) => {
            if (p.kind === 'weapon') return needGun;
            if (p.kind === 'armor') return p.itemId !== 'armor1' || c.armorLevel === 0;
            if (p.kind === 'helmet') return p.itemId !== 'helmet1' || c.helmetLevel === 0;
            if (p.kind === 'med' || p.kind === 'ammo') return true;
            return false;
          });
          if (nearLoot) {
            this.targetLoot = nearLoot;
            this.state = 'LOOT_SEARCH';
            return;
          }
        }
      }

      // 8. Squad follow formation or Explore map / TDM Mid
      if (isSquadAlly && human && human.alive) {
        this.state = 'FOLLOW_SQUAD';
        return;
      }

      this.state = 'EXPLORE';
      if (!this.moveTarget || c.pos.distXZ(this.moveTarget) < 8) {
        if (mode === 'tdm' && VD.MapBuilder.aiWaypoints.length > 0) {
          const wp = VD.MapBuilder.aiWaypoints[Math.floor(Math.random() * VD.MapBuilder.aiWaypoints.length)];
          this.moveTarget = new VD.Vec3(wp.x + (Math.random() - 0.5) * 14, wp.y, wp.z + (Math.random() - 0.5) * 14);
        } else if (VD.SafeZone && VD.SafeZone.active) {
          const r = Math.random() * VD.SafeZone.currentRadius * 0.72;
          const a = Math.random() * Math.PI * 2;
          this.moveTarget = new VD.Vec3(VD.SafeZone.currentX + Math.cos(a) * r, 0, VD.SafeZone.currentZ + Math.sin(a) * r);
        } else {
          this.moveTarget = new VD.Vec3((Math.random() - 0.5) * 800, 0, (Math.random() - 0.5) * 800);
        }
      }
    }

    _executeState(dt, human, mode, spec) {
      const c = this.c;
      if (this.investigateTimer > 0) this.investigateTimer -= dt;
      if (this.coverTimer > 0) this.coverTimer -= dt;

      c.stance = 'stand';
      c.isAiming = false;
      c.isSprinting = false;

      if (this.state === 'RETREAT_HEAL') {
        if (c.healTimer <= 0) {
          if (!c.startHeal('medkit')) {
            if (!c.startHeal('firstaid')) c.startHeal('bandage');
          }
        }
        c.stance = 'crouch';
        if (this.lastKnownEnemyPos) {
          const away = VD.Vec3.sub(c.pos, this.lastKnownEnemyPos).normalize();
          const goal = new VD.Vec3(c.pos.x + away.x * 16, c.pos.y, c.pos.z + away.z * 16);
          this._steerToward(dt, goal, false);
        } else {
          c.moveAndCollide(dt, 0, 0, false);
        }
        return;
      }

      if (this.state === 'COMBAT_ENGAGE' || this.state === 'TAKE_COVER' || this.state === 'FLANK') {
        const enemy = this.targetEnemy;
        if (!enemy || !enemy.alive) { this.state = 'EXPLORE'; return; }

        const dx = enemy.pos.x - c.pos.x;
        const dz = enemy.pos.z - c.pos.z;
        const dist = Math.hypot(dx, dz);
        const desiredYaw = Math.atan2(dx, dz);
        c.yaw = VD.MathUtils.lerpAngle(c.yaw, desiredYaw, Math.min(1, dt * 10));

        const eyeY = c.pos.y + c.getEyeHeight();
        const targetEyeY = enemy.pos.y + enemy.getEyeHeight() * 0.72;
        const desiredPitch = Math.atan2(targetEyeY - eyeY, Math.max(0.5, dist));
        c.pitch = VD.MathUtils.lerp(c.pitch, desiredPitch, Math.min(1, dt * 10));
        c.isAiming = true;

        // Tactical strafe / flank / cover movement
        this.strafeTimer -= dt;
        if (this.strafeTimer <= 0) {
          this.strafeTimer = 1.1 + Math.random() * 1.4;
          this.strafeDir = -this.strafeDir;
        }
        const sideX = Math.cos(c.yaw) * this.strafeDir;
        const sideZ = -Math.sin(c.yaw) * this.strafeDir;
        let mx = sideX * 0.65, mz = sideZ * 0.65;

        if (this.state === 'TAKE_COVER') {
          c.stance = 'crouch';
          mx = sideX * 0.9 - (dx / (dist || 1)) * 0.45;
          mz = sideZ * 0.9 - (dz / (dist || 1)) * 0.45;
        } else if (this.state === 'FLANK') {
          mx = sideX * 0.85 + (dx / (dist || 1)) * 0.45;
          mz = sideZ * 0.85 + (dz / (dist || 1)) * 0.45;
        } else {
          // Maintain ideal weapon range
          const w = c.getActiveWeaponData();
          const idealDist = w && w.category === 'shotgun' ? 12 : w && w.category === 'sniper' ? 55 : 26;
          if (dist > idealDist + 8) {
            mx += (dx / (dist || 1)) * 0.6;
            mz += (dz / (dist || 1)) * 0.6;
          } else if (dist < idealDist - 6) {
            mx -= (dx / (dist || 1)) * 0.5;
            mz -= (dz / (dist || 1)) * 0.5;
          }
        }

        const mLen = Math.hypot(mx, mz) || 1;
        c.moveAndCollide(dt, mx / mLen, mz / mLen, false);

        // Fire with reaction delay & realistic spread
        if (this.reactionDelay > 0) {
          this.reactionDelay -= dt;
          return;
        }
        this.burstTimer += dt;
        const inBurst = (this.burstTimer % 1.4) < (1.4 * spec.fireBurst);
        if (inBurst && c.reloadTimer <= 0) {
          const err = spec.aimError * (1 + dist * 0.008);
          const aimVec = {
            x: Math.sin(c.yaw) * Math.cos(c.pitch) + (Math.random() - 0.5) * err,
            y: Math.sin(c.pitch) + (Math.random() - 0.5) * err,
            z: Math.cos(c.yaw) * Math.cos(c.pitch) + (Math.random() - 0.5) * err
          };
          const al = Math.hypot(aimVec.x, aimVec.y, aimVec.z) || 1;
          aimVec.x /= al; aimVec.y /= al; aimVec.z /= al;
          c.tryFire(aimVec, new VD.Vec3(c.pos.x, eyeY, c.pos.z));
        }
        return;
      }

      if (this.state === 'LOOT_SEARCH' && this.targetLoot) {
        if (!VD.Loot.pickups.includes(this.targetLoot)) {
          this.targetLoot = null;
          this.state = 'EXPLORE';
          return;
        }
        const d = c.pos.dist(this.targetLoot);
        if (d < 2.2) {
          c.pickupLoot(this.targetLoot);
          this.targetLoot = null;
          c.equipBestWeapon();
        } else {
          c.isSprinting = true;
          this._steerToward(dt, this.targetLoot, true);
        }
        return;
      }

      if (this.state === 'FOLLOW_SQUAD' && human && human.alive) {
        // Formation offsets around player (spread wedge, never single-file!)
        const offsets = [
          { ang: 2.35, dist: 5.5 },
          { ang: -2.35, dist: 5.5 },
          { ang: 3.14, dist: 8.5 }
        ];
        const off = offsets[this.squadIndex % offsets.length];
        const targetAng = human.yaw + off.ang;
        const formX = human.pos.x + Math.sin(targetAng) * off.dist;
        const formZ = human.pos.z + Math.cos(targetAng) * off.dist;
        const goal = new VD.Vec3(formX, human.pos.y, formZ);
        const distGoal = c.pos.distXZ(goal);
        if (distGoal > 3.2) {
          c.isSprinting = distGoal > 12;
          this._steerToward(dt, goal, true);
        } else {
          c.moveAndCollide(dt, 0, 0, false);
          c.yaw = VD.MathUtils.lerpAngle(c.yaw, human.yaw, dt * 3);
        }
        return;
      }

      if (this.state === 'HOLD_POSITION' && this.holdAnchor) {
        if (c.pos.distXZ(this.holdAnchor) > 3.5) {
          this._steerToward(dt, this.holdAnchor, false);
        } else {
          c.stance = 'crouch';
          c.moveAndCollide(dt, 0, 0, false);
        }
        return;
      }

      if (this.state === 'INVESTIGATE' && this.lastKnownEnemyPos) {
        if (c.pos.distXZ(this.lastKnownEnemyPos) < 4) {
          this.investigateTimer = 0;
          this.lastKnownEnemyPos = null;
        } else {
          c.isSprinting = true;
          this._steerToward(dt, this.lastKnownEnemyPos, true);
        }
        return;
      }

      if ((this.state === 'MOVE_TO_ZONE' || this.state === 'EXPLORE') && this.moveTarget) {
        c.isSprinting = (this.state === 'MOVE_TO_ZONE');
        this._steerToward(dt, this.moveTarget, true);
        return;
      }

      c.moveAndCollide(dt, 0, 0, false);
    }

    _steerToward(dt, goal, allowJump) {
      const c = this.c;
      const dx = goal.x - c.pos.x;
      const dz = goal.z - c.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.2) {
        c.moveAndCollide(dt, 0, 0, false);
        return;
      }

      let dirX = dx / dist, dirZ = dz / dist;

      // Multi-ray obstacle avoidance whiskers
      const eyeY = c.pos.y + 1.1;
      const hitCenter = VD.Physics.raycastStatic(c.pos.x, eyeY, c.pos.z, dirX, 0, dirZ, 2.8, true);
      let wantJump = false;
      if (hitCenter) {
        const ang = Math.atan2(dirX, dirZ);
        const lAng = ang + 0.72, rAng = ang - 0.72;
        const hitL = VD.Physics.raycastStatic(c.pos.x, eyeY, c.pos.z, Math.sin(lAng), 0, Math.cos(lAng), 3.4, true);
        const hitR = VD.Physics.raycastStatic(c.pos.x, eyeY, c.pos.z, Math.sin(rAng), 0, Math.cos(rAng), 3.4, true);
        const chosen = !hitL ? lAng : (!hitR ? rAng : ang + this.strafeDir * 1.45);
        dirX = Math.sin(chosen);
        dirZ = Math.cos(chosen);
      }

      // Unstuck detector
      this.stuckTimer += dt;
      if (this.stuckTimer > 0.9) {
        if (c.pos.distXZ(this.lastCheckPos) < 0.45) {
          this.unstuckTimer = 0.8;
          this.unstuckDir = (Math.random() < 0.5 ? 1 : -1) * 1.35;
          if (allowJump) wantJump = true;
        }
        this.lastCheckPos.copy(c.pos);
        this.stuckTimer = 0;
      }
      if (this.unstuckTimer > 0) {
        this.unstuckTimer -= dt;
        const a = Math.atan2(dirX, dirZ) + this.unstuckDir;
        dirX = Math.sin(a);
        dirZ = Math.cos(a);
      }

      const desiredYaw = Math.atan2(dirX, dirZ);
      c.yaw = VD.MathUtils.lerpAngle(c.yaw, desiredYaw, Math.min(1, dt * 8));
      c.moveAndCollide(dt, dirX, dirZ, wantJump);
    }
  }

  VD.BotController = BotController;
})(window.VD = window.VD || {});
