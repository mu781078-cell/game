'use strict';

(function (VD) {
  class GameCore {
    constructor() {
      this.state = 'MENU'; // MENU | LOBBY | PLAYING | PAUSED | RESULTS
      this.human = null;
      this.lastTime = 0;
      this.fps = 60;
      this.frameCount = 0;
      this.fpsTimer = 0;
      this.autoSaveTimer = 0;

      // Pooled VFX
      this.tracers = [];
      this.particles = [];
      this.grenades = [];
      this.smokeClouds = [];
      this.gunfireBlips = []; // { x, z, timer }
      this.killFeed = [];
      this.banner = { text: '', color: '#fff', timer: 0 };
      this.hitmarkerTimer = 0;
      this.hitmarkerHead = false;
      this.damageFlashTimer = 0;
      this.lastAttackerPos = null;
      this.lobbyPreviewChar = null;
      this.lobbyYaw = 0.4;
    }

    init() {
      const canvas = document.getElementById('game-canvas');
      if (!VD.Renderer.init(canvas)) return;
      VD.Input.init(canvas);

      // Build lightweight backdrop for Menu / Lobby 3D Character Preview
      VD.Terrain.init('tdm');
      VD.MapBuilder.build('tdm');
      this.lobbyPreviewChar = new VD.Combatant({
        id: 0, name: 'Preview', isHuman: true, team: 'solo',
        x: 0, y: 0, z: -60, yaw: 0.35, deployState: 'landed'
      });
      this.lobbyPreviewChar.slots[0] = { weaponId: 'm4', rarity: 'rare', ammo: 30 };
      this.lobbyPreviewChar.activeSlot = 0;
      this.syncPreviewCharacter();

      VD.UI.init();
      VD.UI.showScreen('menu');

      this.lastTime = performance.now();
      requestAnimationFrame((t) => this.loop(t));
    }

    syncPreviewCharacter() {
      if (!this.lobbyPreviewChar) return;
      const ch = VD.Save.data.character;
      this.lobbyPreviewChar.presetId = ch.presetId;
      this.lobbyPreviewChar.outfitId = ch.outfitId;
      this.lobbyPreviewChar.colorId = ch.colorId;
      const ld = VD.Save.data.matchConfig.tdmLoadout || 'm4';
      const wId = VD.WEAPONS[ld] ? ld : 'm4';
      this.lobbyPreviewChar.slots[0] = { weaponId: wId, rarity: 'epic', ammo: VD.WEAPONS[wId].magSize };
      this.lobbyPreviewChar.activeSlot = 0;
    }

    startMatch(modeOverride = null) {
      VD.Audio.init();
      VD.Audio.stopLobbyMusic();
      this.tracers = [];
      this.particles = [];
      this.grenades = [];
      this.smokeClouds = [];
      this.gunfireBlips = [];
      this.killFeed = [];
      this.banner.timer = 0;

      VD.Match.startNewMatch(modeOverride);
      this.human = VD.Match.human;
      this.state = 'PLAYING';
      VD.UI.showScreen('hud');
      VD.Input.requestPointerLock();
    }

    resumeSavedMatch() {
      const snap = VD.Save.loadMatchSnapshot();
      if (!snap) return;
      VD.Audio.init();
      VD.Audio.stopLobbyMusic();
      this.tracers = [];
      this.particles = [];
      this.grenades = [];
      this.smokeClouds = [];
      this.gunfireBlips = [];
      this.killFeed = [];

      VD.Match.restoreSnapshot(snap);
      this.human = VD.Match.human;
      this.state = 'PLAYING';
      VD.UI.showScreen('hud');
      VD.Input.requestPointerLock();
    }

    pauseMatch() {
      if (this.state !== 'PLAYING') return;
      this.state = 'PAUSED';
      VD.Input.exitPointerLock();
      const snap = VD.Match.exportSnapshot();
      if (snap) VD.Save.saveMatchSnapshot(snap);
      VD.UI.showModal('pause-modal', true);
    }

    resumeMatch() {
      if (this.state !== 'PAUSED') return;
      this.state = 'PLAYING';
      VD.UI.closeAllModals();
      VD.Input.requestPointerLock();
    }

    returnToLobby() {
      VD.Audio.setPlaneAmbient(false);
      VD.Audio.setWindAmbient(0);
      VD.Input.exitPointerLock();
      VD.Terrain.init('tdm');
      VD.MapBuilder.build('tdm');
      this.syncPreviewCharacter();
      this.state = 'LOBBY';
      VD.UI.closeAllModals();
      VD.UI.showScreen('lobby');
    }

    addKillFeed(text, team) {
      this.killFeed.unshift({ text, team, timer: 5.5 });
      if (this.killFeed.length > 5) this.killFeed.pop();
    }

    showBanner(text, color = '#fbbf24') {
      this.banner = { text, color, timer: 3.2 };
    }

    onHumanDamaged(attackerPos, isZone) {
      this.damageFlashTimer = 0.45;
      if (attackerPos && !isZone) this.lastAttackerPos = attackerPos.clone();
      else this.lastAttackerPos = null;
    }

    notifyGunfire(shooter) {
      this.gunfireBlips.push({ x: shooter.pos.x, z: shooter.pos.z, timer: 2.2 });
      for (const bot of VD.Match.bots) {
        bot.onHearGunfire(shooter);
      }
    }

    spawnMuzzleFlash(pos) {
      const maxP = VD.Renderer.quality.maxParticles || 140;
      if (this.particles.length >= maxP) return;
      this.particles.push({
        x: pos.x, y: pos.y, z: pos.z, vx: 0, vy: 0, vz: 0,
        size: 0.34, life: 0.06, maxLife: 0.06,
        color: [1.0, 0.88, 0.42], emissive: [1.0, 0.72, 0.22]
      });
    }

    spawnShellCasing(eyePos, yaw) {
      const maxP = VD.Renderer.quality.maxParticles || 140;
      if (this.particles.length >= maxP) return;
      // Eject brass casing out to the right (-cos(yaw), +sin(yaw))
      const rx = -Math.cos(yaw), rz = Math.sin(yaw);
      this.particles.push({
        x: eyePos.x + Math.sin(yaw) * 0.4 + rx * 0.22,
        y: eyePos.y - 0.14,
        z: eyePos.z + Math.cos(yaw) * 0.4 + rz * 0.22,
        vx: rx * (2.2 + Math.random()),
        vy: 1.8 + Math.random() * 0.8,
        vz: rz * (2.2 + Math.random()),
        size: 0.065, life: 0.48, maxLife: 0.48,
        color: [0.92, 0.74, 0.24], emissive: [0.2, 0.14, 0.02]
      });
    }

    spawnDustBurst(pos) {
      for (let i = 0; i < 8; i++) {
        this.particles.push({
          x: pos.x + (Math.random() - 0.5), y: pos.y + 0.2, z: pos.z + (Math.random() - 0.5),
          vx: (Math.random() - 0.5) * 3.5, vy: 0.8 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 3.5,
          size: 0.55, life: 0.65, maxLife: 0.65,
          color: [0.76, 0.72, 0.62], emissive: [0, 0, 0]
        });
      }
    }

    spawnGrenade(owner, type, origin, dir) {
      this.grenades.push({
        owner, type,
        x: origin.x + dir.x * 0.6, y: origin.y, z: origin.z + dir.z * 0.6,
        vx: dir.x * 21, vy: dir.y * 21 + 5.5, vz: dir.z * 21,
        fuse: 2.6
      });
    }

    triggerExplosion(pos, radius, maxDmg, attacker) {
      const listener = this.human ? this.human.pos : pos;
      VD.Audio.playExplosion(pos.dist(listener));
      for (let i = 0; i < 18; i++) {
        this.particles.push({
          x: pos.x, y: pos.y + 0.4, z: pos.z,
          vx: (Math.random() - 0.5) * 14, vy: 3 + Math.random() * 11, vz: (Math.random() - 0.5) * 14,
          size: 0.7 + Math.random() * 0.8, life: 0.75, maxLife: 0.75,
          color: i % 2 === 0 ? [1.0, 0.55, 0.15] : [0.3, 0.3, 0.3],
          emissive: i % 2 === 0 ? [1.0, 0.4, 0.1] : [0, 0, 0]
        });
      }
      for (const c of VD.Match.combatants) {
        if (!c.alive || c.deployState !== 'landed') continue;
        const d = c.pos.dist(pos);
        if (d < radius) {
          const dmg = maxDmg * (1 - d / radius);
          c.applyDamage(dmg, attacker, false, false);
        }
      }
    }

    resolveShot(shooter, origin, dir, weapon, rarityMult) {
      const staticHit = VD.Physics.raycastStatic(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, weapon.range, false);
      let maxDist = staticHit ? staticHit.dist : weapon.range;

      // Check Combatants
      let hitTarget = null;
      let hitHead = false;
      let hitDist = maxDist;

      for (let i = 0; i < VD.Match.combatants.length; i++) {
        const c = VD.Match.combatants[i];
        if (c === shooter || !c.alive || c.deployState !== 'landed' || c.vehicle) continue;
        if (shooter.team !== 'solo' && shooter.team === c.team) continue;

        // Head sphere test
        const headY = c.pos.y + c.getEyeHeight() + 0.04;
        const hd = VD.intersectRaySphere(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, c.pos.x, headY, c.pos.z, 0.25, hitDist);
        if (hd >= 0 && hd < hitDist) {
          hitDist = hd;
          hitTarget = c;
          hitHead = true;
          continue;
        }
        // Body sphere/capsule approx (torso + pelvis)
        const bodyY = c.pos.y + (c.stance === 'prone' || c.knocked ? 0.35 : c.stance === 'crouch' ? 0.72 : 1.0);
        const bd = VD.intersectRaySphere(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, c.pos.x, bodyY, c.pos.z, 0.52, hitDist);
        if (bd >= 0 && bd < hitDist) {
          hitDist = bd;
          hitTarget = c;
          hitHead = false;
        }
      }

      // Check Vehicles if not hitting combatant closer
      if (!hitTarget) {
        for (const v of VD.Vehicles.vehicles) {
          if (v.destroyed) continue;
          const vd = VD.intersectRaySphere(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, v.pos.x, v.pos.y + 1.0, v.pos.z, 2.2, hitDist);
          if (vd >= 0 && vd < hitDist) {
            hitDist = vd;
            v.damage(weapon.damage * rarityMult, shooter);
          }
        }
      }

      const endX = origin.x + dir.x * hitDist;
      const endY = origin.y + dir.y * hitDist;
      const endZ = origin.z + dir.z * hitDist;

      if (weapon.category !== 'melee') {
        this.tracers.push({
          ax: origin.x + dir.x * 0.8, ay: origin.y + dir.y * 0.8 - 0.1, az: origin.z + dir.z * 0.8,
          bx: endX, by: endY, bz: endZ,
          life: 0.08
        });
      }

      if (hitTarget) {
        // Distance damage falloff
        const falloff = Math.max(0.55, 1 - (hitDist / weapon.range) * 0.35);
        const dmg = weapon.damage * rarityMult * falloff * (hitHead ? weapon.headshotMult : 1.0);
        hitTarget.applyDamage(dmg, shooter, hitHead, false);
        if (shooter.isHuman) {
          this.hitmarkerTimer = 0.18;
          this.hitmarkerHead = hitHead;
          VD.Audio.playHitmarker(hitHead);
        }
        // Blood/hit spark particle
        this.particles.push({
          x: endX, y: endY, z: endZ, vx: (Math.random() - 0.5) * 2, vy: 1.5, vz: (Math.random() - 0.5) * 2,
          size: 0.22, life: 0.25, maxLife: 0.25, color: [0.85, 0.15, 0.15], emissive: [0.3, 0, 0]
        });
      } else if (staticHit) {
        const listener = this.human ? this.human.pos : origin;
        const dL = Math.hypot(endX - listener.x, endY - listener.y, endZ - listener.z);
        VD.Audio.playImpact(dL);
        this.particles.push({
          x: endX, y: endY, z: endZ, vx: (Math.random() - 0.5) * 2.5, vy: 2.2, vz: (Math.random() - 0.5) * 2.5,
          size: 0.2, life: 0.3, maxLife: 0.3, color: [0.85, 0.82, 0.72], emissive: [0.4, 0.3, 0.1]
        });
      }
    }

    _updateVFX(dt) {
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        this.tracers[i].life -= dt;
        if (this.tracers[i].life <= 0) this.tracers.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vy -= 9.8 * dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.grenades.length - 1; i >= 0; i--) {
        const g = this.grenades[i];
        g.fuse -= dt;
        g.vy -= 18 * dt;
        g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
        const gy = VD.Terrain.getHeight(g.x, g.z) + 0.14;
        if (g.y < gy) {
          g.y = gy;
          g.vy = Math.abs(g.vy) * 0.45;
          g.vx *= 0.65; g.vz *= 0.65;
        }
        if (g.fuse <= 0) {
          const pos = new VD.Vec3(g.x, g.y, g.z);
          if (g.type === 'frag') {
            this.triggerExplosion(pos, 9.5, 115, g.owner);
          } else {
            this.smokeClouds.push({ x: pos.x, y: pos.y + 1.8, z: pos.z, life: 12.0, maxLife: 12.0 });
          }
          this.grenades.splice(i, 1);
        }
      }
      for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
        this.smokeClouds[i].life -= dt;
        if (this.smokeClouds[i].life <= 0) this.smokeClouds.splice(i, 1);
      }
      for (let i = this.gunfireBlips.length - 1; i >= 0; i--) {
        this.gunfireBlips[i].timer -= dt;
        if (this.gunfireBlips[i].timer <= 0) this.gunfireBlips.splice(i, 1);
      }
      for (let i = this.killFeed.length - 1; i >= 0; i--) {
        this.killFeed[i].timer -= dt;
        if (this.killFeed[i].timer <= 0) this.killFeed.splice(i, 1);
      }
      if (this.banner.timer > 0) this.banner.timer -= dt;
      if (this.hitmarkerTimer > 0) this.hitmarkerTimer -= dt;
      if (this.damageFlashTimer > 0) this.damageFlashTimer -= dt;
    }

    _renderVFX(renderer, pass) {
      const m = new VD.Mat4();
      const box = VD.Meshes.get('box');
      const sph = VD.Meshes.get('sphere');

      if (pass === 'opaque') {
        for (const g of this.grenades) {
          m.setTRS(new VD.Vec3(g.x, g.y, g.z), new VD.Vec3(0, 0, 0), new VD.Vec3(0.22, 0.28, 0.22));
          renderer.drawMesh(sph, m, 'metal', g.type === 'frag' ? [0.25, 0.45, 0.25, 1] : [0.7, 0.74, 0.78, 1], [1, 1], 0.4);
        }
        return;
      }

      if (pass !== 'transparent') return;

      // Bullet tracers
      for (const tr of this.tracers) {
        const mx = (tr.ax + tr.bx) * 0.5, my = (tr.ay + tr.by) * 0.5, mz = (tr.az + tr.bz) * 0.5;
        const dx = tr.bx - tr.ax, dy = tr.by - tr.ay, dz = tr.bz - tr.az;
        const len = Math.hypot(dx, dy, dz);
        if (len < 0.2) continue;
        const yaw = Math.atan2(dx, dz);
        const pitch = -Math.asin(VD.MathUtils.clamp(dy / len, -1, 1));
        m.setTRS(new VD.Vec3(mx, my, mz), new VD.Vec3(pitch, yaw, 0), new VD.Vec3(0.05, 0.05, Math.min(len, 18)));
        renderer.drawMesh(box, m, 'white', [1.0, 0.90, 0.45, 0.85], [1, 1], 1.0, [1.0, 0.78, 0.2]);
      }

      // Particles
      for (const p of this.particles) {
        const a = VD.MathUtils.clamp(p.life / p.maxLife, 0, 1);
        m.setTRS(new VD.Vec3(p.x, p.y, p.z), new VD.Vec3(0, 0, 0), new VD.Vec3(p.size, p.size, p.size));
        renderer.drawMesh(sph, m, 'white', [p.color[0], p.color[1], p.color[2], a], [1, 1], 0.9, p.emissive);
      }

      // Smoke clouds
      for (const s of this.smokeClouds) {
        const a = Math.min(0.72, s.life * 0.25);
        m.setTRS(new VD.Vec3(s.x, s.y, s.z), new VD.Vec3(0, 0, 0), new VD.Vec3(7.5, 4.8, 7.5));
        renderer.drawMesh(sph, m, 'white', [0.82, 0.85, 0.88, a], [1, 1], 1.0);
      }
    }

    loop(now) {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      this.frameCount++;
      this.fpsTimer += dt;
      if (this.fpsTimer >= 0.5) {
        this.fps = Math.round(this.frameCount / this.fpsTimer);
        this.frameCount = 0;
        this.fpsTimer = 0;
        VD.Renderer.updateAdaptiveResolution(this.fps);
      }

      if (this.state === 'PLAYING') {
        if (VD.Input.wasActionPressed('pause')) {
          if (VD.UI.hasOpenOverlay()) VD.UI.closeOverlays();
          else this.pauseMatch();
        } else if (VD.Input.wasActionPressed('inventory') && !VD.Match.finished) {
          VD.UI.toggleInventory();
        } else if (VD.Input.wasActionPressed('map') && !VD.Match.finished) {
          VD.UI.toggleMap();
        } else if (VD.Input.wasActionPressed('squadWheel') && VD.Match.mode !== 'solo') {
          VD.UI.toggleSquadWheel();
        }

        if (!VD.UI.hasOpenOverlay()) {
          VD.Match.update(dt);
          this._updateVFX(dt);
        }

        // Auto-save BR match state every 15s for offline resume
        this.autoSaveTimer += dt;
        if (this.autoSaveTimer >= 15) {
          this.autoSaveTimer = 0;
          const snap = VD.Match.exportSnapshot();
          if (snap) VD.Save.saveMatchSnapshot(snap);
        }

        VD.Renderer.renderFrame(dt, (r, pass) => {
          VD.Terrain.render(r, pass);
          VD.MapBuilder.render(r, pass);
          VD.Loot.render(r, pass, now * 0.001);
          VD.Match.render(r, pass);
          this._renderVFX(r, pass);
        });

        VD.GLBCCharacter?.renderMatch(dt);
        VD.UI.updateHUD();
      } else {
        // Menu / Lobby 3D Turntable Background
        this.lobbyYaw += dt * 0.45;
        if (this.lobbyPreviewChar) {
          this.lobbyPreviewChar.yaw = this.lobbyYaw;
          this.lobbyPreviewChar.updateCommon(dt);
        }
        const eye = this.state === 'LOBBY'
          ? new VD.Vec3(1.1, 1.45, -56.6)
          : new VD.Vec3(Math.sin(this.lobbyYaw * 0.25) * 42, 16, Math.cos(this.lobbyYaw * 0.25) * 42);
        const target = this.state === 'LOBBY'
          ? new VD.Vec3(-0.65, 1.05, -60)
          : new VD.Vec3(0, 3, 0);
        VD.Renderer.setCamera(eye, target, this.state === 'LOBBY' ? 46 : 60);
        VD.Renderer.renderFrame(dt, (r, pass) => {
          VD.Terrain.render(r, pass);
          VD.MapBuilder.render(r, pass);
          if (this.state === 'LOBBY' && this.lobbyPreviewChar && (pass === 'opaque' || pass === 'shadow')) {
            VD.drawCharacter3D(r, this.lobbyPreviewChar, pass);
          }
        });
      }

      VD.Input.endFrame();
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  VD.Game = new GameCore();
})(window.VD = window.VD || {});
