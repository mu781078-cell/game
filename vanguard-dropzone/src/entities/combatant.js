'use strict';

(function (VD) {
  class Combatant {
    constructor(opts) {
      this.id = opts.id;
      this.name = opts.name || 'Soldier';
      this.isHuman = !!opts.isHuman;
      this.team = opts.team || 'solo'; // 'solo' | 'blue' | 'red'
      this.presetId = opts.presetId !== undefined ? opts.presetId : Math.floor(Math.random() * 6);
      this.outfitId = opts.outfitId !== undefined ? opts.outfitId : Math.floor(Math.random() * 5);
      this.colorId = opts.colorId !== undefined ? opts.colorId : Math.floor(Math.random() * 6);

      this.pos = new VD.Vec3(opts.x || 0, opts.y || 0, opts.z || 0);
      this.vel = new VD.Vec3(0, 0, 0);
      this.yaw = opts.yaw || 0;
      this.pitch = 0;

      this.health = 100;
      this.maxHealth = 100;
      this.armor = 0;
      this.maxArmor = 0;
      this.armorLevel = 0;
      this.helmet = 0;
      this.maxHelmet = 0;
      this.helmetLevel = 0;
      this.bagLevel = 0;
      this.bagCapacity = 80;

      this.alive = true;
      this.knocked = false;
      this.knockBleedTimer = 30;
      this.reviveProgress = 0;
      this.revivingTarget = null;
      this.spawnProtection = 0;

      this.stance = 'stand'; // stand | crouch | prone
      this.isGrounded = true;
      this.isSprinting = false;
      this.isAiming = false;
      this.deployState = opts.deployState || 'landed'; // plane | freefall | parachute | landed
      this.parachuteOpenProgress = 0;
      this.vehicle = null;

      // Weapon Slots: 0 Primary, 1 Secondary, 2 Pistol, 3 Melee
      this.slots = [
        null,
        null,
        { weaponId: 'p19', rarity: 'common', ammo: 15 },
        { weaponId: 'knife', rarity: 'common', ammo: 0 }
      ];
      this.activeSlot = 2;

      this.ammoReserve = { '7.62mm': 0, '5.56mm': 0, '9mm': 30, '12G': 0, '.300 Mag': 0 };
      this.meds = { bandage: 2, firstaid: 0, medkit: 0 };
      this.grenades = { frag: 0, smoke: 0 };
      this.selectedGrenade = 'frag';

      this.fireCooldown = 0;
      this.reloadTimer = 0;
      this.healTimer = 0;
      this.healItem = null;
      this.recoilPitch = 0;
      this.recoilYaw = 0;
      this.footstepDist = 0;

      this.kills = 0;
      this.deaths = 0;
      this.damageDealt = 0;
      this.lastDamager = null;
      this.lastDamageTime = 0;

      this.anim = {
        time: Math.random() * 10,
        walkSwing: 0,
        kneeSwing: 0,
        bobY: 0,
        aimBlend: 0.7,
        recoilKick: 0,
        crouchBlend: 0,
        proneBlend: 0,
        jumpBlend: 0,
        landDip: 0,
        flinch: 0,
        deathBlend: 0,
        reviveBlend: 0,
        landTimer: 0,
        switchTimer: 0,
        throwTimer: 0,
        damageFlinch: 0,
        wasGrounded: true
      };
    }

    getActiveWeaponSlot() {
      return this.slots[this.activeSlot];
    }

    getActiveWeaponData() {
      const s = this.slots[this.activeSlot];
      return s ? VD.WEAPONS[s.weaponId] : null;
    }

    getBackpackWeight() {
      let w = 0;
      for (const k of Object.keys(this.ammoReserve)) w += Math.ceil(this.ammoReserve[k] * 0.25);
      w += this.meds.bandage * 2 + this.meds.firstaid * 8 + this.meds.medkit * 14;
      w += this.grenades.frag * 10 + this.grenades.smoke * 8;
      return w;
    }

    getEyeHeight() {
      if (this.knocked || this.stance === 'prone') return 0.55;
      if (this.stance === 'crouch') return 1.12;
      return 1.60;
    }

    switchSlot(idx) {
      if (idx < 0 || idx > 3) return;
      if (!this.slots[idx]) return;
      if (this.activeSlot !== idx) {
        this.activeSlot = idx;
        this.reloadTimer = 0;
        this.healTimer = 0;
        this.healItem = null;
        this.anim.switchTimer = 0.25;
      }
    }

    equipBestWeapon() {
      if (this.slots[0]) { this.activeSlot = 0; return; }
      if (this.slots[1]) { this.activeSlot = 1; return; }
      if (this.slots[2]) { this.activeSlot = 2; return; }
      this.activeSlot = 3;
    }

    startReload() {
      const slot = this.getActiveWeaponSlot();
      const w = this.getActiveWeaponData();
      if (!slot || !w || w.magSize <= 0 || this.reloadTimer > 0) return false;
      if (slot.ammo >= w.magSize) return false;
      const avail = this.ammoReserve[w.ammoType] || 0;
      if (avail <= 0) return false;
      this.reloadTimer = w.reloadTime;
      this.healTimer = 0;
      this.healItem = null;
      if (this.isHuman) VD.Audio.playReload();
      return true;
    }

    startHeal(itemId) {
      if (!this.alive || this.knocked || this.healTimer > 0) return false;
      if ((this.meds[itemId] || 0) <= 0) return false;
      const it = VD.ITEMS[itemId];
      if (!it || this.health >= it.maxCap) return false;
      this.healItem = itemId;
      this.healTimer = it.useTime;
      this.reloadTimer = 0;
      return true;
    }

    pickupLoot(p) {
      if (!p || !this.alive || this.knocked) return false;

      if (p.kind === 'weapon') {
        const w = VD.WEAPONS[p.itemId];
        if (!w) return false;
        let targetSlot = 0;
        if (w.slotType === 'pistol') targetSlot = 2;
        else if (w.slotType === 'melee') targetSlot = 3;
        else {
          if (!this.slots[0]) targetSlot = 0;
          else if (!this.slots[1]) targetSlot = 1;
          else targetSlot = (this.activeSlot === 0 || this.activeSlot === 1) ? this.activeSlot : 0;
        }
        // Drop old weapon if replacing primary/secondary/pistol
        const old = this.slots[targetSlot];
        if (old && old.weaponId !== 'knife') {
          VD.Loot.spawnPickup('weapon', old.weaponId, this.pos.x + 0.5, this.pos.y + 0.3, this.pos.z, {
            rarity: old.rarity, magAmmo: old.ammo
          });
        }
        this.slots[targetSlot] = { weaponId: p.itemId, rarity: p.rarity || 'common', ammo: p.magAmmo || w.magSize };
        this.activeSlot = targetSlot;
        this.reloadTimer = 0;
        VD.Loot.removePickup(p.id);
        if (this.isHuman) VD.Audio.playPickup();
        return true;
      }

      if (p.kind === 'ammo') {
        const space = this.bagCapacity - this.getBackpackWeight();
        if (space < 2 && this.isHuman) return false;
        this.ammoReserve[p.itemId] = (this.ammoReserve[p.itemId] || 0) + p.count;
        VD.Loot.removePickup(p.id);
        if (this.isHuman) VD.Audio.playPickup();
        return true;
      }

      if (p.kind === 'med') {
        if (this.getBackpackWeight() + 2 > this.bagCapacity && this.isHuman) return false;
        this.meds[p.itemId] = (this.meds[p.itemId] || 0) + p.count;
        VD.Loot.removePickup(p.id);
        if (this.isHuman) VD.Audio.playPickup();
        return true;
      }

      if (p.kind === 'grenade') {
        if (this.getBackpackWeight() + 6 > this.bagCapacity && this.isHuman) return false;
        this.grenades[p.itemId] = (this.grenades[p.itemId] || 0) + p.count;
        VD.Loot.removePickup(p.id);
        if (this.isHuman) VD.Audio.playPickup();
        return true;
      }

      if (p.kind === 'armor') {
        const it = VD.ITEMS[p.itemId];
        if (!it || (it.level < this.armorLevel && this.armor > it.maxVal * 0.5)) return false;
        this.armorLevel = it.level;
        this.maxArmor = it.maxVal;
        this.armor = it.maxVal;
        VD.Loot.removePickup(p.id);
        if (this.isHuman) VD.Audio.playPickup();
        return true;
      }

      if (p.kind === 'helmet') {
        const it = VD.ITEMS[p.itemId];
        if (!it || (it.level < this.helmetLevel && this.helmet > it.maxVal * 0.5)) return false;
        this.helmetLevel = it.level;
        this.maxHelmet = it.maxVal;
        this.helmet = it.maxVal;
        VD.Loot.removePickup(p.id);
        if (this.isHuman) VD.Audio.playPickup();
        return true;
      }

      if (p.kind === 'bag') {
        const it = VD.ITEMS[p.itemId];
        if (!it || it.level <= this.bagLevel) return false;
        this.bagLevel = it.level;
        this.bagCapacity = it.capacity;
        VD.Loot.removePickup(p.id);
        if (this.isHuman) VD.Audio.playPickup();
        return true;
      }
      return false;
    }

    dropSlot(slotIdx) {
      if (slotIdx === 3) return; // keep knife
      const s = this.slots[slotIdx];
      if (!s) return;
      VD.Loot.spawnPickup('weapon', s.weaponId, this.pos.x + Math.sin(this.yaw) * 1.1, this.pos.y + 0.3, this.pos.z + Math.cos(this.yaw) * 1.1, {
        rarity: s.rarity, magAmmo: s.ammo
      });
      this.slots[slotIdx] = null;
      if (this.activeSlot === slotIdx) this.equipBestWeapon();
    }

    applyDamage(amount, attacker, isHeadshot = false, isZone = false) {
      if (!this.alive || this.spawnProtection > 0) return 0;

      let dmg = amount;
      if (!isZone) {
        if (isHeadshot && this.helmet > 0) {
          const it = VD.ITEMS[`helmet${this.helmetLevel}`];
          const absorb = it ? it.absorb : 0.3;
          const absorbed = Math.min(this.helmet, dmg * absorb);
          this.helmet -= absorbed;
          dmg -= absorbed;
        } else if (!isHeadshot && this.armor > 0) {
          const it = VD.ITEMS[`armor${this.armorLevel}`];
          const absorb = it ? it.absorb : 0.3;
          const absorbed = Math.min(this.armor, dmg * absorb);
          this.armor -= absorbed;
          dmg -= absorbed;
        }
      }

      this.health -= dmg;
      if (attacker && attacker !== this) {
        attacker.damageDealt += dmg;
        this.lastDamager = attacker;
        this.lastDamageTime = performance.now();
      }

      if (this.isHuman && VD.Game) {
        VD.Game.onHumanDamaged(attacker ? attacker.pos : null, isZone);
      }
      if (!isZone) this.anim.damageFlinch = 0.22;

      if (this.health <= 0) {
        // Check Squad Mode knockdown (DBNO) if another squadmate is alive & not knocked
        if (!this.knocked && !isZone && VD.Match && VD.Match.canKnockdown(this)) {
          this.knocked = true;
          this.health = 100; // DBNO health pool
          this.knockBleedTimer = 32;
          this.healTimer = 0;
          this.reloadTimer = 0;
          if (this.vehicle) this.vehicle.exit(this);
          if (VD.Game) VD.Game.addKillFeed(`${this.name} was knocked down${attacker ? ' by ' + attacker.name : ''}`, this.team);
          return dmg;
        }

        this.health = 0;
        this.alive = false;
        this.knocked = false;
        if (this.vehicle) this.vehicle.exit(this);
        if (attacker && attacker !== this) {
          attacker.kills += 1;
        }
        if (VD.Match) VD.Match.onCombatantEliminated(this, attacker, isHeadshot);
      }
      return dmg;
    }

    updateCommon(dt) {
      if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      if (this.spawnProtection > 0) this.spawnProtection = Math.max(0, this.spawnProtection - dt);

      // Recoil & impulse timer recovery
      this.recoilPitch = VD.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 10));
      this.recoilYaw = VD.MathUtils.lerp(this.recoilYaw, 0, Math.min(1, dt * 10));
      this.anim.recoilKick = VD.MathUtils.lerp(this.anim.recoilKick, 0, Math.min(1, dt * 14));
      if (this.anim.landTimer > 0) this.anim.landTimer = Math.max(0, this.anim.landTimer - dt);
      if (this.anim.switchTimer > 0) this.anim.switchTimer = Math.max(0, this.anim.switchTimer - dt);
      if (this.anim.throwTimer > 0) this.anim.throwTimer = Math.max(0, this.anim.throwTimer - dt);
      if (this.anim.damageFlinch > 0) this.anim.damageFlinch = Math.max(0, this.anim.damageFlinch - dt);

      // Smooth Death collapse blend
      this.anim.deathBlend = VD.MathUtils.lerp(this.anim.deathBlend, this.alive ? 0 : 1, Math.min(1, dt * 7));

      if (!this.alive) return;

      // Knocked bleedout
      if (this.knocked) {
        this.knockBleedTimer -= dt;
        this.health = Math.max(0, (this.knockBleedTimer / 32) * 100);
        if (this.knockBleedTimer <= 0) {
          this.applyDamage(999, this.lastDamager, false, true);
        }
        return;
      }

      // Reload completion
      if (this.reloadTimer > 0) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          this.reloadTimer = 0;
          const slot = this.getActiveWeaponSlot();
          const w = this.getActiveWeaponData();
          if (slot && w && w.ammoType) {
            const need = w.magSize - slot.ammo;
            const avail = this.ammoReserve[w.ammoType] || 0;
            const add = Math.min(need, avail);
            slot.ammo += add;
            this.ammoReserve[w.ammoType] = avail - add;
          }
        }
      }

      // Healing completion
      if (this.healTimer > 0) {
        this.healTimer -= dt;
        if (this.healTimer <= 0) {
          this.healTimer = 0;
          const it = VD.ITEMS[this.healItem];
          if (it && (this.meds[this.healItem] || 0) > 0) {
            this.meds[this.healItem] -= 1;
            this.health = Math.min(it.maxCap, this.health + it.heal);
          }
          this.healItem = null;
        }
      }

      // Smooth stance, jump, land, flinch & revive blending
      this.anim.crouchBlend = VD.MathUtils.lerp(this.anim.crouchBlend, this.stance === 'crouch' ? 1 : 0, Math.min(1, dt * 11));
      this.anim.proneBlend = VD.MathUtils.lerp(this.anim.proneBlend, this.stance === 'prone' ? 1 : 0, Math.min(1, dt * 9));
      this.anim.jumpBlend = VD.MathUtils.lerp(this.anim.jumpBlend, (!this.isGrounded && this.deployState === 'landed') ? 1 : 0, Math.min(1, dt * 12));
      this.anim.landDip = this.anim.landTimer > 0 ? Math.sin((this.anim.landTimer / 0.22) * Math.PI) : 0;
      this.anim.flinch = this.anim.damageFlinch > 0 ? (this.anim.damageFlinch / 0.25) : 0;
      const isRevivingNow = (this.revivingTarget !== null) ||
        (this.isHuman && VD.PlayerCtrl && VD.PlayerCtrl.reviveHoldTimer > 0);
      this.anim.reviveBlend = VD.MathUtils.lerp(this.anim.reviveBlend, isRevivingNow ? 1 : 0, Math.min(1, dt * 10));

      // Landing impulse trigger
      if (this.isGrounded && !this.anim.wasGrounded && this.deployState === 'landed') {
        this.anim.landTimer = 0.22;
      }
      this.anim.wasGrounded = this.isGrounded;

      // Animation blending
      this.anim.time += dt;
      const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
      if (this.isGrounded && horizSpeed > 0.35 && this.deployState === 'landed') {
        const freq = this.isSprinting ? 12.0 : 8.4;
        const amp = Math.min(0.72, horizSpeed * 0.088);
        this.anim.walkSwing = Math.sin(this.anim.time * freq) * amp;
        this.anim.kneeSwing = Math.abs(Math.sin(this.anim.time * freq)) * 0.65;
        this.anim.bobY = Math.abs(Math.cos(this.anim.time * freq)) * 0.048;
        this.footstepDist += horizSpeed * dt;
        if (this.footstepDist > (this.isSprinting ? 2.1 : 2.6)) {
          this.footstepDist = 0;
          if (VD.Game && VD.Game.human) {
            const d = this.pos.dist(VD.Game.human.pos);
            if (d < 30) VD.Audio.playFootstep(VD.Terrain.getSurfaceType(this.pos.x, this.pos.z), d);
          }
        }
      } else {
        this.anim.walkSwing = VD.MathUtils.lerp(this.anim.walkSwing, 0, Math.min(1, dt * 10));
        this.anim.bobY = VD.MathUtils.lerp(this.anim.bobY, 0, Math.min(1, dt * 10));
      }

      const targetAim = (this.isAiming || this.fireCooldown > 0.01 || !this.isSprinting) ? 0.92 : 0.25;
      this.anim.aimBlend = VD.MathUtils.lerp(this.anim.aimBlend, targetAim, Math.min(1, dt * 10));
    }

    moveAndCollide(dt, moveX, moveZ, wantJump) {
      if (this.deployState !== 'landed' || this.vehicle) return;

      const w = this.getActiveWeaponData();
      let speed = 5.4 * (w ? w.moveMult : 1);
      if (this.knocked) speed = 1.6;
      else if (this.stance === 'prone') speed = 2.0;
      else if (this.stance === 'crouch') speed = 3.2;
      else if (this.isSprinting && !this.isAiming && this.healTimer <= 0) speed = 7.9;
      if (this.isAiming) speed *= 0.68;
      if (this.healTimer > 0) speed *= 0.45;

      this.vel.x = VD.MathUtils.lerp(this.vel.x, moveX * speed, Math.min(1, dt * 14));
      this.vel.z = VD.MathUtils.lerp(this.vel.z, moveZ * speed, Math.min(1, dt * 14));

      if (wantJump && this.isGrounded && !this.knocked) {
        if (this.stance !== 'stand') this.stance = 'stand';
        else {
          this.vel.y = 7.4;
          this.isGrounded = false;
        }
      }

      this.vel.y -= 20.5 * dt;
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      this.pos.y += this.vel.y * dt;

      const hgt = this.stance === 'prone' || this.knocked ? 0.65 : this.stance === 'crouch' ? 1.25 : 1.78;
      VD.Physics.resolveCylinder(this.pos, 0.38, hgt);

      const supportY = VD.Physics.getSupportHeight(this.pos.x, this.pos.z, this.pos.y + 0.15, 0.35);
      if (this.pos.y <= supportY + 0.04 && this.vel.y <= 0) {
        this.pos.y = supportY;
        this.vel.y = 0;
        this.isGrounded = true;
      } else if (this.pos.y > supportY + 0.25) {
        this.isGrounded = false;
      }
    }

    tryFire(aimDir, eyePos) {
      if (!this.alive || this.knocked || this.deployState !== 'landed' || this.vehicle) return false;
      if (this.fireCooldown > 0 || this.reloadTimer > 0) return false;
      const slot = this.getActiveWeaponSlot();
      const w = this.getActiveWeaponData();
      if (!slot || !w) return false;

      if (w.magSize > 0 && slot.ammo <= 0) {
        this.startReload();
        return false;
      }

      this.healTimer = 0;
      this.healItem = null;
      this.fireCooldown = w.fireRate;
      if (w.magSize > 0) slot.ammo -= 1;

      const rMult = VD.RARITIES[slot.rarity] ? VD.RARITIES[slot.rarity].mult : 1.0;
      const moveSpread = Math.hypot(this.vel.x, this.vel.z) * 0.0025;
      const baseSpread = (this.isAiming ? w.adsSpread : w.spread) + moveSpread;

      this.recoilPitch += w.recoil;
      this.recoilYaw += (Math.random() - 0.5) * w.recoil * 0.5;
      this.anim.recoilKick = Math.min(0.45, this.anim.recoilKick + w.recoil * 5.0);

      // Audio + Muzzle flash + Notify nearby AI
      const listenerPos = VD.Game && VD.Game.human ? VD.Game.human.pos : this.pos;
      VD.Audio.playGunshot(w.id, this.pos.dist(listenerPos));
      if (VD.Game) {
        const muzzlePos = new VD.Vec3(
          eyePos.x + aimDir.x * 0.75 - Math.cos(this.yaw) * 0.18,
          eyePos.y - 0.12 + aimDir.y * 0.5,
          eyePos.z + aimDir.z * 0.75 + Math.sin(this.yaw) * 0.18
        );
        if (w.category !== 'melee') {
          VD.Game.spawnMuzzleFlash(muzzlePos);
          VD.Game.spawnShellCasing(eyePos, this.yaw);
        }
        VD.Game.notifyGunfire(this);

        // Fire pellets
        for (let p = 0; p < w.pellets; p++) {
          const sx = aimDir.x + (Math.random() - 0.5) * baseSpread * 2;
          const sy = aimDir.y + (Math.random() - 0.5) * baseSpread * 2;
          const sz = aimDir.z + (Math.random() - 0.5) * baseSpread * 2;
          const len = Math.hypot(sx, sy, sz) || 1;
          VD.Game.resolveShot(this, eyePos, { x: sx / len, y: sy / len, z: sz / len }, w, rMult);
        }
      }

      if (w.magSize > 0 && slot.ammo === 0) {
        this.startReload();
      }
      return true;
    }

    throwGrenade(dir, eyePos) {
      if (!this.alive || this.knocked || this.deployState !== 'landed') return false;
      const gType = this.selectedGrenade;
      if ((this.grenades[gType] || 0) <= 0) return false;
      this.grenades[gType] -= 1;
      this.anim.throwTimer = 0.35;
      if (VD.Game) {
        VD.Game.spawnGrenade(this, gType, eyePos, dir);
      }
      return true;
    }
  }

  VD.Combatant = Combatant;
})(window.VD = window.VD || {});
