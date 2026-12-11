'use strict';

(function (VD) {
  class PlayerController {
    constructor() {
      this.camEye = new VD.Vec3(); this.camTarget = new VD.Vec3();
      this.currentFov = 68; this.currentCamDist = 3.6; this.spectateTarget = null;
      this.reviveHoldTimer = 0; this.nearbyLoot = null; this.nearbyVehicle = null; this.nearbyDownedAlly = null;
    }

    reset() { this.spectateTarget = null; this.reviveHoldTimer = 0; this.nearbyLoot = null; this.nearbyVehicle = null; this.nearbyDownedAlly = null; }

    update(dt, human, allCombatants) {
      if (!human) return;
      if (!human.alive) { this._updateSpectator(dt, allCombatants); return; }

      const look = VD.Input.consumeLookDelta(), activeW = human.getActiveWeaponData();
      const isScopedNow = human.isAiming && ((activeW && activeW.isScoped) || VD.Input.touchScope);
      const aimMult = isScopedNow ? (VD.Save.data.settings.scopeSensitivity || 0.42) : (human.isAiming ? (VD.Save.data.settings.adsSensitivity || 0.65) : 1.0);
      const baseSens = look.isTouch ? (VD.Save.data.settings.touchCameraSensitivity || 1.0) : (VD.Save.data.settings.mouseSensitivity || 1.0);
      const sens = 0.0022 * baseSens * aimMult, ySign = VD.Save.data.settings.invertY ? 1 : -1;
      human.yaw -= look.dx * sens;
      human.pitch = VD.MathUtils.clamp(human.pitch + look.dy * sens * ySign, -1.28, 1.28);

      if (VD.Save.data.settings.aimAssist && human.deployState === 'landed' && !human.knocked && (human.isAiming || VD.Input.isFireDown())) {
        this._applyAimAssist(dt, human, allCombatants);
      }

      if (human.deployState === 'plane') {
        if (VD.Input.wasActionPressed('jump') || VD.Input.wasActionPressed('interact')) VD.Deployment.ejectCombatant(human);
        this._updateDeploymentCamera(dt, human); return;
      }
      if (human.deployState === 'freefall') {
        const groundY = VD.Terrain.getHeight(human.pos.x, human.pos.z);
        if ((VD.Input.wasActionPressed('jump') || VD.Input.wasActionPressed('interact')) && human.pos.y - groundY < 185) VD.Deployment.openParachute(human);
        this._updateThirdPersonCamera(dt, human, 5.4, 1.4); return;
      }
      if (human.deployState === 'parachute') { this._updateThirdPersonCamera(dt, human, 6.0, 1.8); return; }
      if (human.vehicle) {
        if (VD.Input.wasActionPressed('interact')) human.vehicle.exit(human);
        this._updateThirdPersonCamera(dt, human, 7.2, 2.4); return;
      }

      if (!human.knocked) {
        if (VD.Input.wasActionPressed('crouch')) human.stance = human.stance === 'crouch' ? 'stand' : 'crouch';
        if (VD.Input.wasActionPressed('prone')) human.stance = human.stance === 'prone' ? 'stand' : 'prone';
      }
      if (VD.Input.wasActionPressed('slot1')) human.switchSlot(0);
      if (VD.Input.wasActionPressed('slot2')) human.switchSlot(1);
      if (VD.Input.wasActionPressed('slot3')) human.switchSlot(2);
      if (VD.Input.wasActionPressed('slot4')) human.switchSlot(3);
      const wheel = VD.Input.consumeWheel();
      if (wheel !== 0) for (let step = 1; step <= 4; step++) {
        const next = (human.activeSlot + (wheel > 0 ? step : 4 - step)) % 4;
        if (human.slots[next]) { human.switchSlot(next); break; }
      }
      if (VD.Input.wasActionPressed('reload')) human.startReload();
      if (VD.Input.wasActionPressed('heal') && !human.startHeal('firstaid') && !human.startHeal('bandage')) human.startHeal('medkit');
      if (VD.Input.wasActionPressed('grenade')) {
        if ((human.grenades[human.selectedGrenade] || 0) <= 0) human.selectedGrenade = human.selectedGrenade === 'frag' ? 'smoke' : 'frag';
        human.throwGrenade(this._getAimDirection(human), new VD.Vec3(human.pos.x, human.pos.y + human.getEyeHeight(), human.pos.z));
      }

      const mv = VD.Input.getMoveAxes(), sinY = Math.sin(human.yaw), cosY = Math.cos(human.yaw);
      human.isSprinting = VD.Input.isActionDown('sprint') && mv.y > 0.25 && human.stance === 'stand' && !human.isAiming;
      human.moveAndCollide(dt, sinY * mv.y - cosY * mv.x, cosY * mv.y + sinY * mv.x, VD.Input.wasActionPressed('jump'));

      this.nearbyLoot = VD.Loot.findNearest(human.pos.x, human.pos.y, human.pos.z, 2.7);
      this.nearbyVehicle = VD.Vehicles.findNearest(human.pos, 4.0);
      this.nearbyDownedAlly = this._findNearbyDownedAlly(human, allCombatants);

      if (this.nearbyDownedAlly && VD.Input.isActionDown('interact') && !human.knocked) {
        this.reviveHoldTimer += dt; this.nearbyDownedAlly.reviveProgress = Math.min(1, this.reviveHoldTimer / 3.5);
        if (this.reviveHoldTimer >= 3.5) {
          this.nearbyDownedAlly.knocked = false; this.nearbyDownedAlly.health = 55; this.nearbyDownedAlly.reviveProgress = 0; this.reviveHoldTimer = 0;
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

      human.isAiming = VD.Input.isAimDown() && !human.knocked && human.reloadTimer <= 0;
      if (!human.knocked && activeW && (activeW.auto ? VD.Input.isFireDown() : VD.Input.wasFirePressed())) {
        human.tryFire(this._getAimDirection(human), new VD.Vec3(human.pos.x, human.pos.y + human.getEyeHeight(), human.pos.z));
      }
      const targetDist = human.isAiming ? ((activeW && activeW.isScoped) || VD.Input.touchScope ? 0.25 : 1.75) : 3.55;
      this._updateThirdPersonCamera(dt, human, targetDist, human.getEyeHeight() + 0.12);
    }

    _applyAimAssist(dt, human, all) {
      const eyeY = human.pos.y + human.getEyeHeight();
      const fx = Math.sin(human.yaw) * Math.cos(human.pitch), fy = Math.sin(human.pitch), fz = Math.cos(human.yaw) * Math.cos(human.pitch);
      let bestTarget = null, bestDot = 0.976;
      for (let i = 0; i < all.length; i++) {
        const c = all[i];
        if (c === human || !c.alive || c.deployState !== 'landed' || (human.team !== 'solo' && c.team === human.team)) continue;
        const tx = c.pos.x - human.pos.x, ty = (c.pos.y + c.getEyeHeight() * 0.78) - eyeY, tz = c.pos.z - human.pos.z, dist = Math.hypot(tx, ty, tz);
        if (dist < 1.5 || dist > 115) continue;
        const dot = (tx * fx + ty * fy + tz * fz) / dist;
        if (dot > bestDot && VD.Physics.hasLineOfSight(human.pos.x, eyeY, human.pos.z, c.pos.x, c.pos.y + 1.2, c.pos.z)) {
          bestDot = dot; bestTarget = { tx, ty, tz };
        }
      }
      if (bestTarget) {
        const pull = Math.min(1, dt * (VD.Input.isMobileLayoutActive() ? 6.5 : 3.2));
        human.yaw = VD.MathUtils.lerpAngle(human.yaw, Math.atan2(bestTarget.tx, bestTarget.tz), pull);
        human.pitch = VD.MathUtils.lerp(human.pitch, Math.atan2(bestTarget.ty, Math.hypot(bestTarget.tx, bestTarget.tz) || 1), pull);
      }
    }

    _findNearbyDownedAlly(human, all) {
      if (human.team === 'solo') return null;
      for (const c of all) if (c !== human && c.alive && c.knocked && c.team === human.team && c.pos.dist(human.pos) < 3.0) return c;
      return null;
    }

    _getAimDirection(human) {
      const p = human.pitch + human.recoilPitch, y = human.yaw + human.recoilYaw, cp = Math.cos(p);
      return { x: Math.sin(y) * cp, y: Math.sin(p), z: Math.cos(y) * cp };
    }

    _updateDeploymentCamera(dt, human) {
      const p = VD.Deployment.planePos, yaw = VD.Deployment.planeYaw;
      this.camEye.lerp(new VD.Vec3(p.x - Math.sin(yaw) * 24 + Math.cos(human.yaw) * 4, p.y + 8.5, p.z - Math.cos(yaw) * 24 - Math.sin(human.yaw) * 4), Math.min(1, dt * 8));
      this.camTarget.set(p.x + Math.sin(yaw) * 8, p.y - 2, p.z + Math.cos(yaw) * 8);
      this.currentFov = VD.MathUtils.lerp(this.currentFov, 72, dt * 6);
      VD.Renderer.setCamera(this.camEye, this.camTarget, this.currentFov);
    }

    _updateThirdPersonCamera(dt, actor, desiredDist, pivotH) {
      const baseFov = VD.Save.data.settings.fov || 68, w = actor.getActiveWeaponData();
      const targetFov = (actor.isAiming && w) ? (VD.Input.touchScope && !w.isScoped ? Math.min(w.fovZoom, 36) : w.fovZoom) : (actor.isSprinting ? baseFov + 5 : baseFov);
      this.currentFov = VD.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 12));
      this.currentCamDist = VD.MathUtils.lerp(this.currentCamDist, desiredDist, Math.min(1, dt * 12));
      const p = actor.pitch + actor.recoilPitch, y = actor.yaw + actor.recoilYaw;
      const scoped = actor.isAiming && ((w && w.isScoped) || VD.Input.touchScope);
      const pivot = new VD.Vec3(actor.pos.x - Math.cos(y) * (scoped ? 0 : 0.45), actor.pos.y + pivotH, actor.pos.z + Math.sin(y) * (scoped ? 0 : 0.45));
      const cp = Math.cos(p), backDir = { x: -Math.sin(y) * cp, y: -Math.sin(p), z: -Math.cos(y) * cp };
      let finalDist = this.currentCamDist;
      const hit = VD.Physics.raycastStatic(pivot.x, pivot.y, pivot.z, backDir.x, backDir.y, backDir.z, finalDist + 0.35, true);
      if (hit) finalDist = Math.max(0.35, hit.dist - 0.3);
      this.camEye.set(pivot.x + backDir.x * finalDist, pivot.y + backDir.y * finalDist, pivot.z + backDir.z * finalDist);
      this.camTarget.set(pivot.x - backDir.x * 24, pivot.y - backDir.y * 24, pivot.z - backDir.z * 24);
      VD.Renderer.setCamera(this.camEye, this.camTarget, this.currentFov);
    }

    _updateSpectator(dt, all) {
      const aliveTeammates = all.filter(c => c.alive && c.team === 'blue'); if (aliveTeammates.length === 0) return;
      if (!this.spectateTarget || !this.spectateTarget.alive || VD.Input.wasFirePressed()) {
        const idx = aliveTeammates.indexOf(this.spectateTarget); this.spectateTarget = aliveTeammates[(idx + 1) % aliveTeammates.length];
      }
      this._updateThirdPersonCamera(dt, this.spectateTarget, 4.4, 1.65);
    }
  }
  VD.PlayerCtrl = new PlayerController();
})(window.VD = window.VD || {});
