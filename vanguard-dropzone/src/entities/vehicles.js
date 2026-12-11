'use strict';

(function (VD) {
  const VEHICLE_TYPES = {
    jeep:   { name: 'Scout Jeep',    maxSpeed: 28, accel: 16, turn: 2.3, hp: 420, size: [2.2, 1.5, 4.2], color: [0.32, 0.42, 0.28] },
    pickup: { name: 'Utility Truck', maxSpeed: 25, accel: 14, turn: 1.9, hp: 560, size: [2.4, 1.7, 4.8], color: [0.58, 0.34, 0.24] },
    moto:   { name: 'Dirt Bike',     maxSpeed: 35, accel: 24, turn: 3.1, hp: 220, size: [0.9, 1.1, 2.2], color: [0.22, 0.24, 0.28] },
    buggy:  { name: 'Dune Buggy',    maxSpeed: 32, accel: 21, turn: 2.8, hp: 310, size: [2.0, 1.3, 3.6], color: [0.76, 0.62, 0.28] }
  };

  class Vehicle {
    constructor(opts) {
      const spec = VEHICLE_TYPES[opts.type] || VEHICLE_TYPES.jeep;
      this.type = opts.type;
      this.name = spec.name;
      this.spec = spec;
      this.pos = new VD.Vec3(opts.x, opts.y + 0.2, opts.z);
      this.yaw = opts.yaw || 0;
      this.speed = 0;
      this.hp = spec.hp;
      this.maxHp = spec.hp;
      this.destroyed = false;
      this.driver = null;
      this.wheelSpin = 0;
    }

    enter(combatant) {
      if (this.destroyed || this.driver) return false;
      this.driver = combatant;
      combatant.vehicle = this;
      combatant.healTimer = 0;
      combatant.reloadTimer = 0;
      return true;
    }

    exit(combatant) {
      if (this.driver !== combatant) return;
      this.driver = null;
      combatant.vehicle = null;
      const sideX = Math.cos(this.yaw) * 2.2;
      const sideZ = -Math.sin(this.yaw) * 2.2;
      combatant.pos.set(this.pos.x + sideX, this.pos.y + 0.3, this.pos.z + sideZ);
      VD.Physics.resolveCylinder(combatant.pos, 0.4, 1.7);
      combatant.pos.y = VD.Physics.getSupportHeight(combatant.pos.x, combatant.pos.z, combatant.pos.y + 0.5, 0.35);
    }

    damage(amount, attacker) {
      if (this.destroyed) return;
      this.hp -= amount;
      if (this.hp <= 0) {
        this.hp = 0;
        this.destroyed = true;
        if (this.driver) {
          const d = this.driver;
          this.exit(d);
          d.applyDamage(85, attacker, false, false);
        }
        if (VD.Game) VD.Game.triggerExplosion(this.pos, 7.5, 95, attacker);
      }
    }

    update(dt, throttle = 0, steer = 0, brake = false) {
      if (this.destroyed) return;
      const s = this.spec;
      if (this.driver) {
        if (brake) {
          this.speed = VD.MathUtils.lerp(this.speed, 0, Math.min(1, dt * 6));
        } else if (Math.abs(throttle) > 0.05) {
          this.speed += throttle * s.accel * dt;
        } else {
          this.speed = VD.MathUtils.lerp(this.speed, 0, Math.min(1, dt * 1.8));
        }
      } else {
        this.speed = VD.MathUtils.lerp(this.speed, 0, Math.min(1, dt * 3));
      }
      this.speed = VD.MathUtils.clamp(this.speed, -s.maxSpeed * 0.45, s.maxSpeed);

      if (Math.abs(this.speed) > 0.5 && Math.abs(steer) > 0.05) {
        const dirSign = this.speed >= 0 ? 1 : -1;
        this.yaw -= steer * s.turn * dirSign * Math.min(1, Math.abs(this.speed) / 8) * dt;
      }

      const prevX = this.pos.x, prevZ = this.pos.z;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      this.pos.x += fx * this.speed * dt;
      this.pos.z += fz * this.speed * dt;

      // Clamp to island & resolve obstacle collision
      const b = VD.Terrain.half - 10;
      this.pos.x = VD.MathUtils.clamp(this.pos.x, -b, b);
      this.pos.z = VD.MathUtils.clamp(this.pos.z, -b, b);

      const testPos = this.pos.clone();
      VD.Physics.resolveCylinder(testPos, s.size[0] * 0.58, s.size[1]);
      const pushDist = Math.hypot(testPos.x - this.pos.x, testPos.z - this.pos.z);
      if (pushDist > 0.05) {
        this.pos.x = testPos.x;
        this.pos.z = testPos.z;
        if (Math.abs(this.speed) > 12) this.damage(Math.abs(this.speed) * 0.9, null);
        this.speed *= -0.25;
      }

      this.pos.y = VD.Terrain.getHeight(this.pos.x, this.pos.z);
      this.wheelSpin += (Math.hypot(this.pos.x - prevX, this.pos.z - prevZ)) * 1.8;

      if (this.driver) {
        this.driver.pos.set(this.pos.x, this.pos.y + 0.7, this.pos.z);
        this.driver.yaw = this.yaw;
      }
    }

    render(renderer, pass) {
      if (!renderer.isSphereVisible(this.pos.x, this.pos.y + 1, this.pos.z, 4)) return;
      const box = VD.Meshes.get('box');
      const cyl = VD.Meshes.get('cylinder');
      const s = this.spec;
      const col = this.destroyed ? [0.16, 0.16, 0.16, 1] : [s.color[0], s.color[1], s.color[2], 1];

      const root = new VD.Mat4().setTRS(this.pos, new VD.Vec3(0, this.yaw, 0), new VD.Vec3(1, 1, 1));
      const m = new VD.Mat4();

      // Chassis
      m.copy(root).translate(0, s.size[1] * 0.5 + 0.25, 0).scale(s.size[0], s.size[1] * 0.55, s.size[2]);
      renderer.drawMesh(box, m, 'metal', col, [1, 1], 0.45);

      // Cabin / Rollcage
      if (this.type !== 'moto') {
        m.copy(root).translate(0, s.size[1] * 0.92, -0.2).scale(s.size[0] * 0.86, s.size[1] * 0.48, s.size[2] * 0.48);
        renderer.drawMesh(box, m, 'metal', [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8, 1], [1, 1], 0.4);
      }

      // Wheels
      const wheelOffsets = this.type === 'moto'
        ? [[0, 0.36, 0.75], [0, 0.36, -0.75]]
        : [[-s.size[0] * 0.48, 0.38, s.size[2] * 0.34], [s.size[0] * 0.48, 0.38, s.size[2] * 0.34],
           [-s.size[0] * 0.48, 0.38, -s.size[2] * 0.34], [s.size[0] * 0.48, 0.38, -s.size[2] * 0.34]];
      for (const [wx, wy, wz] of wheelOffsets) {
        m.copy(root).translate(wx, wy, wz).rotateZ(Math.PI * 0.5).rotateY(this.wheelSpin).scale(0.75, 0.28, 0.75);
        renderer.drawMesh(cyl, m, 'metal', [0.12, 0.12, 0.14, 1], [1, 1], 0.85);
      }
    }
  }

  class VehicleManager {
    constructor() {
      this.vehicles = [];
    }

    spawnFromMap() {
      this.vehicles = [];
      for (const sp of VD.MapBuilder.vehicleSpots) {
        this.vehicles.push(new Vehicle(sp));
      }
    }

    findNearest(pos, maxDist = 4.2) {
      let best = null, bestD = maxDist * maxDist;
      for (const v of this.vehicles) {
        if (v.destroyed) continue;
        const d2 = v.pos.distSq(pos);
        if (d2 < bestD) { bestD = d2; best = v; }
      }
      return best;
    }

    update(dt, human) {
      for (const v of this.vehicles) {
        if (v.driver && v.driver === human) {
          const mv = VD.Input.getMoveAxes();
          const brake = VD.Input.isActionDown('jump');
          v.update(dt, mv.y, mv.x, brake);
        } else {
          v.update(dt, 0, 0, false);
        }
      }
    }

    render(renderer, pass) {
      if (pass === 'transparent') return;
      for (const v of this.vehicles) v.render(renderer, pass);
    }
  }

  VD.Vehicles = new VehicleManager();
})(window.VD = window.VD || {});
