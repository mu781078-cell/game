'use strict';

(function (VD) {
  class PhysicsWorld {
    constructor() { this.colliders = []; this.cellSize = 24; this.grid = new Map(); this.queryVisited = new Set(); }
    clear() { this.colliders = []; this.grid.clear(); }

    addBoxCollider(x, y, z, sx, sy, sz, opts = {}) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const col = {
        id: this.colliders.length, minX: x - hx, minY: y - hy, minZ: z - hz, maxX: x + hx, maxY: y + hy, maxZ: z + hz,
        isRamp: !!opts.isRamp, rampDir: opts.rampDir || 0, blocksBullets: opts.blocksBullets !== false,
        blocksSight: opts.blocksSight !== false, tag: opts.tag || 'solid'
      };
      this.colliders.push(col);
      this._insertIntoGrid(col);
      return col;
    }

    _insertIntoGrid(col) {
      const cs = this.cellSize, x0 = Math.floor(col.minX / cs), x1 = Math.floor(col.maxX / cs), z0 = Math.floor(col.minZ / cs), z1 = Math.floor(col.maxZ / cs);
      for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
        const key = `${gx},${gz}`; let list = this.grid.get(key);
        if (!list) { list = []; this.grid.set(key, list); }
        list.push(col);
      }
    }

    queryArea(minX, minZ, maxX, maxZ, out = []) {
      out.length = 0;
      const cs = this.cellSize, x0 = Math.floor(minX / cs), x1 = Math.floor(maxX / cs), z0 = Math.floor(minZ / cs), z1 = Math.floor(maxZ / cs);
      this.queryVisited.clear();
      for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
        const list = this.grid.get(`${gx},${gz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (!this.queryVisited.has(c.id)) { this.queryVisited.add(c.id); out.push(c); }
        }
      }
      return out;
    }

    getRampSurfaceY(c, x, z) {
      let t = 0;
      if (c.rampDir === 0) t = (z - c.minZ) / Math.max(0.01, c.maxZ - c.minZ);
      else if (c.rampDir === 1) t = (c.maxZ - z) / Math.max(0.01, c.maxZ - c.minZ);
      else if (c.rampDir === 2) t = (x - c.minX) / Math.max(0.01, c.maxX - c.minX);
      else t = (c.maxX - x) / Math.max(0.01, c.maxX - c.minX);
      return VD.MathUtils.lerp(c.minY, c.maxY, VD.MathUtils.clamp(t, 0, 1));
    }

    getSupportHeight(x, z, footY, radius = 0.36) {
      let bestY = VD.Terrain.getHeight(x, z);
      const nearby = this.queryArea(x - radius - 1, z - radius - 1, x + radius + 1, z + radius + 1, _tmpCols);
      for (let i = 0; i < nearby.length; i++) {
        const c = nearby[i];
        if (x + radius < c.minX || x - radius > c.maxX || z + radius < c.minZ || z - radius > c.maxZ) continue;
        if (c.isRamp) { const ry = this.getRampSurfaceY(c, x, z); if (ry <= footY + 0.95 && ry > bestY) bestY = ry; }
        else if (c.maxY <= footY + 0.85 && c.maxY > bestY) bestY = c.maxY;
      }
      return bestY;
    }

    resolveCylinder(pos, radius, height) {
      const bound = VD.Terrain.half - 6;
      pos.x = VD.MathUtils.clamp(pos.x, -bound, bound); pos.z = VD.MathUtils.clamp(pos.z, -bound, bound);
      const nearby = this.queryArea(pos.x - radius - 0.5, pos.z - radius - 0.5, pos.x + radius + 0.5, pos.z + radius + 0.5, _tmpCols);
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < nearby.length; i++) {
          const c = nearby[i];
          if (c.isRamp || pos.y + height <= c.minY + 0.05 || pos.y >= c.maxY - 0.65) continue;
          const closestX = VD.MathUtils.clamp(pos.x, c.minX, c.maxX), closestZ = VD.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
          const dx = pos.x - closestX, dz = pos.z - closestZ, distSq = dx * dx + dz * dz;
          if (distSq < radius * radius) {
            const dist = Math.sqrt(distSq);
            if (dist > 1e-5) { const push = radius - dist; pos.x += (dx / dist) * push; pos.z += (dz / dist) * push; }
            else {
              const px1 = Math.abs(pos.x - c.minX), px2 = Math.abs(c.maxX - pos.x), pz1 = Math.abs(pos.z - c.minZ), pz2 = Math.abs(c.maxZ - pos.z);
              const m = Math.min(px1, px2, pz1, pz2);
              if (m === px1) pos.x = c.minX - radius; else if (m === px2) pos.x = c.maxX + radius;
              else if (m === pz1) pos.z = c.minZ - radius; else pos.z = c.maxZ + radius;
            }
          }
        }
      }
    }

    raycastStatic(ox, oy, oz, dx, dy, dz, maxDist, sightOnly = false) {
      let bestDist = maxDist, hit = false, hitTag = 'world';
      const terrainStep = 4.0, steps = Math.min(180, Math.ceil(maxDist / terrainStep));
      let prevT = 0;
      for (let s = 1; s <= steps; s++) {
        const t = Math.min(maxDist, s * terrainStep);
        if (oy + dy * t <= VD.Terrain.getHeight(ox + dx * t, oz + dz * t)) {
          let lo = prevT, hi = t;
          for (let r = 0; r < 5; r++) {
            const mid = (lo + hi) * 0.5;
            if (oy + dy * mid <= VD.Terrain.getHeight(ox + dx * mid, oz + dz * mid)) hi = mid; else lo = mid;
          }
          bestDist = hi; hit = true; hitTag = 'terrain'; break;
        }
        prevT = t;
      }
      const endX = ox + dx * bestDist, endZ = oz + dz * bestDist;
      const minX = Math.min(ox, endX) - 2, maxX = Math.max(ox, endX) + 2, minZ = Math.min(oz, endZ) - 2, maxZ = Math.max(oz, endZ) + 2;
      const stepLen = this.cellSize * 0.65, raySteps = Math.max(1, Math.ceil(bestDist / stepLen));
      this.queryVisited.clear();
      for (let s = 0; s <= raySteps; s++) {
        const t = Math.min(bestDist, s * stepLen), gx = Math.floor((ox + dx * t) / this.cellSize), gz = Math.floor((oz + dz * t) / this.cellSize);
        for (let ozc = -1; ozc <= 1; ozc++) for (let oxc = -1; oxc <= 1; oxc++) {
          const list = this.grid.get(`${gx + oxc},${gz + ozc}`);
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            if (this.queryVisited.has(c.id)) continue;
            this.queryVisited.add(c.id);
            if ((sightOnly && !c.blocksSight) || (!sightOnly && !c.blocksBullets)) continue;
            if (c.maxX < minX || c.minX > maxX || c.maxZ < minZ || c.minZ > maxZ) continue;
            const d = VD.intersectRayAABB(ox, oy, oz, dx, dy, dz, c.minX, c.minY, c.minZ, c.maxX, c.maxY, c.maxZ, bestDist);
            if (d >= 0 && d < bestDist) { bestDist = d; hit = true; hitTag = c.tag; }
          }
        }
      }
      return hit ? { dist: bestDist, x: ox + dx * bestDist, y: oy + dy * bestDist, z: oz + dz * bestDist, tag: hitTag } : null;
    }

    hasLineOfSight(ax, ay, az, bx, by, bz) {
      const dx = bx - ax, dy = by - ay, dz = bz - az, dist = Math.hypot(dx, dy, dz);
      if (dist < 0.1) return true;
      return !this.raycastStatic(ax, ay, az, dx / dist, dy / dist, dz / dist, dist - 0.15, true);
    }
  }

  const _tmpCols = [];
  VD.Physics = new PhysicsWorld();
})(window.VD = window.VD || {});
