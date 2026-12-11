'use strict';

(function (VD) {
  class AirplaneDeployment {
    constructor() {
      this.active = false;
      this.startPos = new VD.Vec3();
      this.endPos = new VD.Vec3();
      this.planePos = new VD.Vec3();
      this.planeYaw = 0;
      this.progress = 0; // 0..1
      this.duration = 28; // seconds across map
      this.propAngle = 0;
      this.jumpSchedule = []; // { bot, t }
    }

    startFlight(combatants) {
      this.active = true;
      this.progress = 0;
      const alt = 225;
      const angle = Math.random() * Math.PI * 2;
      const r = 720;
      this.startPos.set(Math.cos(angle) * r, alt, Math.sin(angle) * r);
      this.endPos.set(-Math.cos(angle) * r, alt, -Math.sin(angle) * r);
      this.planePos.copy(this.startPos);
      this.planeYaw = Math.atan2(this.endPos.x - this.startPos.x, this.endPos.z - this.startPos.z);

      // Schedule AI jumps across the island at varied times (0.14..0.82)
      this.jumpSchedule = [];
      const pois = VD.Terrain.pois;
      let botIdx = 0;
      for (const c of combatants) {
        c.deployState = 'plane';
        c.pos.copy(this.planePos);
        if (!c.isHuman) {
          // Squad Blue teammates jump near the human or follow shortly; enemies spread across POIs
          let tJump = 0.16 + Math.random() * 0.64;
          if (c.team === 'blue') tJump = 0.45 + (botIdx % 3) * 0.03;
          const targetPoi = pois[(botIdx * 3 + Math.floor(Math.random() * pois.length)) % pois.length];
          c.dropTarget = {
            x: targetPoi.x + (Math.random() - 0.5) * 48,
            z: targetPoi.z + (Math.random() - 0.5) * 48
          };
          this.jumpSchedule.push({ bot: c, t: tJump, jumped: false });
          botIdx++;
        }
      }
      VD.Audio.setPlaneAmbient(true);
    }

    ejectCombatant(c, forwardBoost = 1) {
      if (c.deployState !== 'plane') return;
      c.deployState = 'freefall';
      c.pos.set(
        this.planePos.x + (Math.random() - 0.5) * 3,
        this.planePos.y - 3.5,
        this.planePos.z + (Math.random() - 0.5) * 3
      );
      c.vel.set(Math.sin(this.planeYaw) * 14 * forwardBoost, -8, Math.cos(this.planeYaw) * 14 * forwardBoost);
      c.parachuteOpenProgress = 0;
      c.isGrounded = false;
      if (c.isHuman) {
        VD.Audio.setPlaneAmbient(false);
      }
    }

    openParachute(c) {
      if (c.deployState !== 'freefall') return;
      c.deployState = 'parachute';
      c.parachuteOpenProgress = 0.15;
      if (c.isHuman) VD.Audio.playParachuteOpen();
    }

    update(dt, combatants, human) {
      if (this.active) {
        this.progress += dt / this.duration;
        this.propAngle += dt * 32;
        if (this.progress >= 1.0) {
          this.progress = 1.0;
          // Auto eject anyone still on board
          for (const c of combatants) {
            if (c.alive && c.deployState === 'plane') this.ejectCombatant(c);
          }
          this.active = false;
          VD.Audio.setPlaneAmbient(false);
        } else {
          this.planePos.set(
            VD.MathUtils.lerp(this.startPos.x, this.endPos.x, this.progress),
            this.startPos.y,
            VD.MathUtils.lerp(this.startPos.z, this.endPos.z, this.progress)
          );
          for (const item of this.jumpSchedule) {
            if (!item.jumped && this.progress >= item.t && item.bot.alive) {
              item.jumped = true;
              this.ejectCombatant(item.bot);
            }
          }
          // Keep onboard combatants attached to plane
          for (const c of combatants) {
            if (c.deployState === 'plane') {
              c.pos.copy(this.planePos);
              c.yaw = this.planeYaw;
              // In Squad mode, if human jumps early, Blue teammates jump right after!
              if (!c.isHuman && c.team === 'blue' && human && human.deployState !== 'plane') {
                this.ejectCombatant(c);
                c.dropTarget = { x: human.pos.x + (Math.random() - 0.5) * 18, z: human.pos.z + (Math.random() - 0.5) * 18 };
              }
            }
          }
        }
      }

      // Update freefall & parachute physics for all airborne combatants
      let humanAirSpeed = 0;
      for (const c of combatants) {
        if (!c.alive) continue;
        if (c.deployState === 'freefall') {
          let steerX = 0, steerZ = 0;
          let dive = false;
          if (c.isHuman) {
            const mv = VD.Input.getMoveAxes();
            const sinY = Math.sin(c.yaw), cosY = Math.cos(c.yaw);
            steerX = sinY * mv.y - cosY * mv.x;
            steerZ = cosY * mv.y + sinY * mv.x;
            dive = mv.y > 0.3;
          } else if (c.dropTarget) {
            const dx = c.dropTarget.x - c.pos.x;
            const dz = c.dropTarget.z - c.pos.z;
            const d = Math.hypot(dx, dz) || 1;
            steerX = dx / d; steerZ = dz / d;
            c.yaw = Math.atan2(steerX, steerZ);
          }

          const horizSpd = dive ? 26 : 18;
          c.vel.x = VD.MathUtils.lerp(c.vel.x, steerX * horizSpd, dt * 3);
          c.vel.z = VD.MathUtils.lerp(c.vel.z, steerZ * horizSpd, dt * 3);
          c.vel.y = VD.MathUtils.lerp(c.vel.y, dive ? -42 : -26, dt * 2.5);
          c.pos.addScaled(c.vel, dt);

          const groundY = VD.Terrain.getHeight(c.pos.x, c.pos.z);
          if (c.pos.y - groundY <= 52) {
            this.openParachute(c);
          }
          if (c.isHuman) humanAirSpeed = 1.0;
        } else if (c.deployState === 'parachute') {
          c.parachuteOpenProgress = Math.min(1.0, c.parachuteOpenProgress + dt * 2.8);
          let steerX = 0, steerZ = 0;
          if (c.isHuman) {
            const mv = VD.Input.getMoveAxes();
            const sinY = Math.sin(c.yaw), cosY = Math.cos(c.yaw);
            steerX = sinY * mv.y - cosY * mv.x;
            steerZ = cosY * mv.y + sinY * mv.x;
          } else if (c.dropTarget) {
            const dx = c.dropTarget.x - c.pos.x;
            const dz = c.dropTarget.z - c.pos.z;
            const d = Math.hypot(dx, dz);
            if (d > 4) { steerX = dx / d; steerZ = dz / d; c.yaw = Math.atan2(steerX, steerZ); }
          }

          c.vel.x = VD.MathUtils.lerp(c.vel.x, steerX * 15, dt * 4);
          c.vel.z = VD.MathUtils.lerp(c.vel.z, steerZ * 15, dt * 4);
          c.vel.y = VD.MathUtils.lerp(c.vel.y, -9.5, dt * 5);
          c.pos.addScaled(c.vel, dt);

          const b = VD.Terrain.half - 12;
          c.pos.x = VD.MathUtils.clamp(c.pos.x, -b, b);
          c.pos.z = VD.MathUtils.clamp(c.pos.z, -b, b);

          const supportY = VD.Physics.getSupportHeight(c.pos.x, c.pos.z, c.pos.y + 0.5, 0.35);
          if (c.pos.y <= supportY + 0.15) {
            c.pos.y = supportY;
            c.vel.set(0, 0, 0);
            c.deployState = 'landed';
            c.isGrounded = true;
            if (VD.Game) VD.Game.spawnDustBurst(c.pos);
          }
          if (c.isHuman) humanAirSpeed = 0.55;
        }
      }

      VD.Audio.setWindAmbient(humanAirSpeed);
    }

    render(renderer, pass) {
      if (!this.active || pass === 'transparent') return;
      const box = VD.Meshes.get('box');
      const cyl = VD.Meshes.get('cylinder');
      const cone = VD.Meshes.get('cone');
      const root = new VD.Mat4().setTRS(this.planePos, new VD.Vec3(0, this.planeYaw, 0), new VD.Vec3(1, 1, 1));
      const m = new VD.Mat4();

      // Fuselage
      m.copy(root).rotateX(Math.PI * 0.5).scale(4.6, 26, 4.6);
      renderer.drawMesh(cyl, m, 'metal', [0.36, 0.40, 0.42, 1], [1, 1], 0.45);
      // Nose cone
      m.copy(root).translate(0, 0, 14.5).rotateX(Math.PI * 0.5).scale(4.2, 4.5, 4.2);
      renderer.drawMesh(cone, m, 'metal', [0.24, 0.28, 0.30, 1], [1, 1], 0.35);
      // Main Wings
      m.copy(root).translate(0, 1.2, 1.5).scale(32, 0.65, 5.2);
      renderer.drawMesh(box, m, 'metal', [0.42, 0.46, 0.48, 1], [2, 1], 0.5);
      // Tail stabilizer & vertical fin
      m.copy(root).translate(0, 1.6, -11.5).scale(12, 0.45, 2.8);
      renderer.drawMesh(box, m, 'metal', [0.38, 0.42, 0.44, 1], [1, 1], 0.5);
      m.copy(root).translate(0, 4.2, -11.5).scale(0.5, 5.5, 3.2);
      renderer.drawMesh(box, m, 'metal', [0.76, 0.34, 0.22, 1], [1, 1], 0.5);

      // 4 Wing Propellers
      for (const wx of [-10, -5, 5, 10]) {
        m.copy(root).translate(wx, 0.8, 4.4).rotateZ(this.propAngle).scale(2.6, 0.22, 0.15);
        renderer.drawMesh(box, m, 'metal', [0.15, 0.15, 0.16, 1], [1, 1], 0.5);
      }
    }
  }

  VD.Deployment = new AirplaneDeployment();
})(window.VD = window.VD || {});
