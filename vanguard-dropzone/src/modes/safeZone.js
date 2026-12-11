'use strict';

(function (VD) {
  const STAGES = [
    { wait: 28, shrink: 25, radius: 520, dps: 2.0 },
    { wait: 22, shrink: 22, radius: 340, dps: 4.0 },
    { wait: 18, shrink: 20, radius: 200, dps: 7.0 },
    { wait: 15, shrink: 18, radius: 105, dps: 11.0 },
    { wait: 12, shrink: 15, radius: 42,  dps: 16.0 },
    { wait: 10, shrink: 14, radius: 14,  dps: 22.0 }
  ];

  class SafeZoneSystem {
    constructor() {
      this.active = false;
      this.stage = 0;
      this.phase = 'wait'; // 'wait' | 'shrink' | 'done'
      this.timer = 0;
      this.currentX = 0;
      this.currentZ = 0;
      this.currentRadius = 780;
      this.startX = 0;
      this.startZ = 0;
      this.startRadius = 780;
      this.nextX = 0;
      this.nextZ = 0;
      this.nextRadius = 520;
      this.damageTick = 0;
    }

    init(active) {
      this.active = active;
      if (!active) return;
      this.stage = 0;
      this.phase = 'wait';
      const speedMult = VD.Save.data.matchConfig.safeZoneSpeed || 1.0;
      this.timer = STAGES[0].wait / speedMult;
      this.currentX = 0;
      this.currentZ = 0;
      this.currentRadius = 780;
      this.startX = 0; this.startZ = 0; this.startRadius = 780;
      this._pickNextTarget(0);
    }

    _pickNextTarget(stageIdx) {
      const st = STAGES[Math.min(stageIdx, STAGES.length - 1)];
      const maxShift = Math.max(0, (this.currentRadius - st.radius) * 0.55);
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * maxShift;
      this.nextX = VD.MathUtils.clamp(this.currentX + Math.cos(ang) * dist, -460, 460);
      this.nextZ = VD.MathUtils.clamp(this.currentZ + Math.sin(ang) * dist, -460, 460);
      this.nextRadius = st.radius;
    }

    update(dt, combatants) {
      if (!this.active) return;
      const speedMult = VD.Save.data.matchConfig.safeZoneSpeed || 1.0;
      const st = STAGES[Math.min(this.stage, STAGES.length - 1)];

      if (this.phase === 'wait') {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.phase = 'shrink';
          this.timer = st.shrink / speedMult;
          this.startX = this.currentX;
          this.startZ = this.currentZ;
          this.startRadius = this.currentRadius;
          if (VD.Game) VD.Game.showBanner('SAFE ZONE SHRINKING', '#38bdf8');
        }
      } else if (this.phase === 'shrink') {
        this.timer -= dt;
        const total = st.shrink / speedMult;
        const t = VD.MathUtils.clamp(1 - this.timer / Math.max(0.1, total), 0, 1);
        this.currentX = VD.MathUtils.lerp(this.startX, this.nextX, t);
        this.currentZ = VD.MathUtils.lerp(this.startZ, this.nextZ, t);
        this.currentRadius = VD.MathUtils.lerp(this.startRadius, this.nextRadius, t);
        if (this.timer <= 0) {
          this.stage++;
          if (this.stage < STAGES.length) {
            this.phase = 'wait';
            this.timer = STAGES[this.stage].wait / speedMult;
            this._pickNextTarget(this.stage);
          } else {
            this.phase = 'done';
            this.timer = 0;
          }
        }
      }

      // Apply zone damage outside safe circle
      this.damageTick += dt;
      if (this.damageTick >= 1.0) {
        this.damageTick -= 1.0;
        const dps = st.dps;
        for (let i = 0; i < combatants.length; i++) {
          const c = combatants[i];
          if (!c.alive || c.deployState !== 'landed') continue;
          const d = Math.hypot(c.pos.x - this.currentX, c.pos.z - this.currentZ);
          if (d > this.currentRadius) {
            c.applyDamage(dps, null, false, true);
          }
        }
      }
    }

    isInside(x, z) {
      if (!this.active) return true;
      return Math.hypot(x - this.currentX, z - this.currentZ) <= this.currentRadius;
    }

    render(renderer, pass) {
      if (!this.active || pass !== 'transparent') return;
      const m = new VD.Mat4();
      m.setTRS(
        new VD.Vec3(this.currentX, 90, this.currentZ),
        new VD.Vec3(0, 0, 0),
        new VD.Vec3(this.currentRadius * 2, 220, this.currentRadius * 2)
      );
      renderer.drawMesh(VD.Meshes.get('openCylinder'), m, 'white', [0.18, 0.68, 1.0, 0.22], [1, 1], 1.0, [0.15, 0.55, 0.95]);
    }
  }

  VD.SafeZone = new SafeZoneSystem();
})(window.VD = window.VD || {});
