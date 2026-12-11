'use strict';

(function (VD) {
  class PlayerController {
    constructor() {
      this.camEye = new VD.Vec3();
      this.camTarget = new VD.Vec3();
      this.currentFov = 68;
      this.currentCamDist = 3.6;
      this.spectateTarget = null;
      this.reviveHoldTimer = 0;
      this.nearbyLoot = null;
      this.nearbyVehicle = null;
      this.nearbyDownedAlly = null;
    }

    reset() {
      this.spectateTarget = null;
      this.reviveHoldTimer = 0;
      this.nearbyLoot = null;
      this.nearbyVehicle = null;
      this.nearbyDownedAlly = null;
    }

    update(dt, human, allCombatants) {
      if (!human) return;

      // Spectator mode if human eliminated in Squad mode while Blue teammates survive
      if (!human.alive) {
        this._updateSpectator(dt, allCombatants);
        return;
      }

      // Mouse / Touch Look with Camera, Aim & Scope sensitivities
      const look = VD.Input.consumeLookDelta();
      const activeW = human.getActiveWeaponData();
      const isScopedNow = human.isAiming && ((activeW && activeW.isScoped) || VD.Input.touchScope);
      const aimMult = isScopedNow
        ? (VD.Save.data.settings.scopeSensitivity || 0.42)
        : (human.isAiming ? (VD.Save.data.settings.adsSensitivity || 0.65) : 1.0);
      const baseSens = look.isTouch
        ? (VD.Save.data.settings.touchCameraSensitivity || 1.0)
        : (VD.Save.data.settings.mouseSensitivity || 1.0);
      const sens = 0.0022 * baseSens * aimMult;
      const ySign = VD.Save.data.settings.invertY ? 1 : -1;
      human.yaw -= look.dx * sens;
      human.pitch = VD.MathUtils.clamp(human.pitch + look.dy * sens * ySign, -1.28, 1.28);

      // Optional Aim Assist against visible AI bots when aiming or firing
      if (VD.Save.data.settings.aimAssist && human.deployState === 'landed' && !human.knocked &&
          (human.isAiming || VD.Input.isFireDown())) {
        this._applyAimAssist(dt, human, allCombatants);
      }

      // Handle Deployment States
      if (human.deployState === 'plane') {
        if (VD.Input.wasActionPressed('jump') || VD.Input.wasActionPressed('interact')) {
          VD.Deployment.ejectCombatant(human);
        }
        this._updateDeploymentCamera(dt, human);
        return;
      }

      if (human.deployState === 'freefall') {
        const groundY = VD.Terrain.getHeight(human.pos.x, human.pos.z);
        if ((VD.Input.wasActionPressed('jump') || VD.Input.wasActionPressed('interact')) && human.pos.y - groundY < 185) {
          VD.Deployment.openParachute(human);
        }
        this._updateThirdPersonCamera(dt, human, 5.4, 1.4);
        return;
      }

      if (human.deployState === 'parachute') {
        this._updateThirdPersonCamera(dt, human, 6.0, 1.8);
        return;
      }

      // Grounded / Vehicle Gameplay
      if (human.vehicle) {
        if (VD.Input.wasActionPressed('interact')) {
          human.vehicle.exit(human);
        }
        this._updateThirdPersonCamera(dt, human, 7.2, 2.4);
        return;
      }

      // Stance toggles
      if (!human.knocked) {
        if (VD.Input.wasActionPressed('crouch')) {
          human.stance = human.stance === 'crouch' ? 'stand' : 'crouch';
        }
        if (VD.Input.wasActionPressed('prone')) {
          human.stance = human.stance === 'prone' ? 'stand' : 'prone';
        }
      }

      // Weapon Slots & Scroll
      if (VD.Input.wasActionPressed('slot1')) human.switchSlot(0);
      if (VD.Input.wasActionPressed('slot2')) human.switchSlot(1);
      if (VD.Input.wasActionPressed('slot3')) human.switchSlot(2);
      if (VD.Input.wasActionPressed('slot4')) human.switchSlot(3);
      const wheel = VD.Input.consumeWheel();
      if (wheel !== 0) {
        for (let step = 1; step <= 4; step++) {
          const next = (human.activeSlot + (wheel > 0 ? step : 4 - step)) % 4;
          if (human.slots[next]) { human.switchSlot(next); break; }
        }
      }

      // Reload & Quick Heal
      if (VD.Input.wasActionPressed('reload')) human.startReload();
      if (VD.Input.wasActionPressed('heal')) {
        if (!human.startHeal('firstaid')) {
          if (!human.startHeal('bandage')) human.startHeal('medkit');
        }
      }

      // Grenade throw
      if (VD.Input.wasActionPressed('grenade')) {
        if ((human.grenades[human.selectedGrenade] || 0) <= 0) {
          human.selectedGrenade = human.selectedGrenade === 'frag' ? 'smoke' : 'frag';
        }
        const aimDir = this._getAimDirection(human);
        const eye = new VD.Vec3(human.pos.x, human.pos.y + human.getEyeHeight(), human.pos.z);
        human.throwGrenade(aimDir, eye);
      }

      // Movement
      const mv = VD.Input.getMoveAxes();
      const sinY = Math.sin(human.yaw), cosY = Math.cos(human.yaw);
      const moveX = sinY * mv.y - cosY * mv.x;
      const moveZ = cosY * mv.y + sinY * mv.x;
      human.isSprinting = VD.Input.isActionDown('sprint') && mv.y > 0.25 && human.stance === 'stand' && !human.isAiming;
      const wantJump = VD.Input.wasActionPressed('jump');
      human.moveAndCollide(dt, moveX, moveZ, wantJump);

      // Check nearby loot, vehicles, and downed allies
      this.nearbyLoot = VD.Loot.findNearest(human.pos.x, human.pos.y, human.pos.z, 2.7);
      this.nearbyVehicle = VD.Vehicles.findNearest(human.pos, 4.0);
      this.nearbyDownedAlly = this._findNearbyDownedAlly(human, allCombatants);

      // Interact [F]: Revive ally > Enter Vehicle > Pickup Loot
      if (this.nearbyDownedAlly && VD.Input.isActionDown('interact') && !human.knocked) {
        this.reviveHoldTimer += dt;
        this.nearbyDownedAlly.reviveProgress = Math.min(1, this.reviveHoldTimer / 3.5);
        if (this.reviveHoldTimer >= 3.5) {
          this.nearbyDownedAlly.knocked = false;
          this.nearbyDownedAlly.health = 55;
          this.nearbyDownedAlly.reviveProgress = 0;
          this.reviveHoldTimer = 0;
          if (VD.Game) VD.Game.addKillFeed(`${human.name} revived ${this.nearbyDownedAlly.name}`, 'blue');
        }
      } else {
        if (this.nearbyDownedAlly) this.nearbyDownedAlly.reviveProgress = 0;
        this.reviveHoldTimer = 0;
        if (VD.Input.wasActionPressed('interact')) {
          if (this.nearbyLoot) human.pickupLoot(this.nearbyLoot);
          else if (this.nearbyVehicle && !human.knocked) this.nearbyVehicle.enter(human);
        }
      }

      // Aiming & Firing
      human.isAiming = VD.Input.isAimDown() && !human.knocked && human.reloadTimer <= 0;

      if (!human.knocked && activeW) {
        const wantFire = activeW.auto ? VD.Input.isFireDown() : VD.Input.wasFirePressed();
        if (wantFire) {
          const eye = new VD.Vec3(human.pos.x, human.pos.y + human.getEyeHeight(), human.pos.z);
          const dir = this._getAimDirection(human);
          human.tryFire(dir, eye);
        }
      }

      // Update Third-Person Collision-Aware Camera
      const targetDist = human.isAiming
        ? ((activeW && activeW.isScoped) || VD.Input.touchScope ? 0.25 : 1.75)
        : 3.55;
      this._updateThirdPersonCamera(dt, human, targetDist, human.getEyeHeight() + 0.12);
    }

    _applyAimAssist(dt, human, all) {
      const eyeY = human.pos.y + human.getEyeHeight();
      const fx = Math.sin(human.yaw) * Math.cos(human.pitch);
      const fy = Math.sin(human.pitch);
      const fz = Math.cos(human.yaw) * Math.cos(human.pitch);

      let bestTarget = null;
      let bestDot = 0.976; // ~12.5 degree cone
      for (let i = 0; i < all.length; i++) {
        const c = all[i];
        if (c === human || !c.alive || c.deployState !== 'landed') continue;
        if (human.team !== 'solo' && c.team === human.team) continue;
        const tx = c.pos.x - human.pos.x;
        const ty = (c.pos.y + c.getEyeHeight() * 0.78) - eyeY;
        const tz = c.pos.z - human.pos.z;
        const dist = Math.hypot(tx, ty, tz);
        if (dist < 1.5 || dist > 115) continue;
        const dot = (tx * fx + ty * fy + tz * fz) / dist;
        if (dot > bestDot) {
          if (VD.Physics.hasLineOfSight(human.pos.x, eyeY, human.pos.z, c.pos.x, c.pos.y + 1.2, c.pos.z)) {
            bestDot = dot;
            bestTarget = { tx, ty, tz, dist };
          }
        }
      }
      if (bestTarget) {
        const targetYaw = Math.atan2(bestTarget.tx, bestTarget.tz);
        const horiz = Math.hypot(bestTarget.tx, bestTarget.tz) || 1;
        const targetPitch = Math.atan2(bestTarget.ty, horiz);
        const pull = Math.min(1, dt * (VD.Input.isMobileLayoutActive() ? 6.5 : 3.2));
        human.yaw = VD.MathUtils.lerpAngle(human.yaw, targetYaw, pull);
        human.pitch = VD.MathUtils.lerp(human.pitch, targetPitch, pull);
      }
    }

    _findNearbyDownedAlly(human, all) {
      if (human.team === 'solo') return null;
      for (const c of all) {
        if (c !== human && c.alive && c.knocked && c.team === human.team) {
          if (c.pos.dist(human.pos) < 3.0) return c;
        }
      }
      return null;
    }

    _getAimDirection(human) {
      const p = human.pitch + human.recoilPitch;
      const y = human.yaw + human.recoilYaw;
      const cp = Math.cos(p);
      return {
        x: Math.sin(y) * cp,
        y: Math.sin(p),
        z: Math.cos(y) * cp
      };
    }

    _updateDeploymentCamera(dt, human) {
      const p = VD.Deployment.planePos;
      const yaw = VD.Deployment.planeYaw;
      const desiredEye = new VD.Vec3(
        p.x - Math.sin(yaw) * 24 + Math.cos(human.yaw) * 4,
        p.y + 8.5,
        p.z - Math.cos(yaw) * 24 - Math.sin(human.yaw) * 4
      );
      this.camEye.lerp(desiredEye, Math.min(1, dt * 8));
      this.camTarget.set(p.x + Math.sin(yaw) * 8, p.y - 2, p.z + Math.cos(yaw) * 8);
      this.currentFov = VD.MathUtils.lerp(this.currentFov, 72, dt * 6);
      VD.Renderer.setCamera(this.camEye, this.camTarget, this.currentFov);
    }

    _updateThirdPersonCamera(dt, actor, desiredDist, pivotH) {
      const baseFov = VD.Save.data.settings.fov || 68;
      const w = actor.getActiveWeaponData();
      const targetFov = (actor.isAiming && w)
        ? (VD.Input.touchScope && !w.isScoped ? Math.min(w.fovZoom, 36) : w.fovZoom)
        : (actor.isSprinting ? baseFov + 5 : baseFov);
      this.currentFov = VD.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 12));
      this.currentCamDist = VD.MathUtils.lerp(this.currentCamDist, desiredDist, Math.min(1, dt * 12));

      const p = actor.pitch + actor.recoilPitch;
      const y = actor.yaw + actor.recoilYaw;
      const scoped = actor.isAiming && ((w && w.isScoped) || VD.Input.touchScope);
      const pivot = new VD.Vec3(
        actor.pos.x - Math.cos(y) * (scoped ? 0 : 0.45),
        actor.pos.y + pivotH,
        actor.pos.z + Math.sin(y) * (scoped ? 0 : 0.45)
      );

      const cp = Math.cos(p);
      const backDir = {
        x: -Math.sin(y) * cp,
        y: -Math.sin(p),
        z: -Math.cos(y) * cp
      };

      // Collision-aware raycast from pivot backwards
      let finalDist = this.currentCamDist;
      const hit = VD.Physics.raycastStatic(pivot.x, pivot.y, pivot.z, backDir.x, backDir.y, backDir.z, finalDist + 0.35, true);
      if (hit) {
        finalDist = Math.max(0.35, hit.dist - 0.3);
      }

      this.camEye.set(
        pivot.x + backDir.x * finalDist,
        pivot.y + backDir.y * finalDist,
        pivot.z + backDir.z * finalDist
      );
      this.camTarget.set(
        pivot.x - backDir.x * 24,
        pivot.y - backDir.y * 24,
        pivot.z - backDir.z * 24
      );

      VD.Renderer.setCamera(this.camEye, this.camTarget, this.currentFov);
    }

    _updateSpectator(dt, all) {
      const aliveTeammates = all.filter(c => c.alive && c.team === 'blue');
      if (aliveTeammates.length === 0) return;
      if (!this.spectateTarget || !this.spectateTarget.alive || VD.Input.wasFirePressed()) {
        const idx = aliveTeammates.indexOf(this.spectateTarget);
        this.spectateTarget = aliveTeammates[(idx + 1) % aliveTeammates.length];
      }
      this._updateThirdPersonCamera(dt, this.spectateTarget, 4.4, 1.65);
    }
  }

  VD.PlayerCtrl = new PlayerController();
})(window.VD = window.VD || {});
