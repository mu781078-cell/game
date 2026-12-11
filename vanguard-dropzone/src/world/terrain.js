'use strict';

(function (VD) {
  const BR_POIS = [
    { id: 'city',       name: 'Metro Skyline',     tag: 'MODERN CITY',     x: -170, z: -130, radius: 115, baseH: 4.0,  biome: 'urban' },
    { id: 'military',   name: 'Vanguard Garrison', tag: 'MILITARY BASE',   x:  260, z: -300, radius: 110, baseH: 6.0,  biome: 'military' },
    { id: 'village',    name: 'Oakridge Village',  tag: 'VILLAGE',         x: -360, z:  120, radius: 90,  baseH: 7.0,  biome: 'grass' },
    { id: 'industrial', name: 'Foundry Sector',    tag: 'INDUSTRIAL ZONE', x:  140, z:  160, radius: 95,  baseH: 5.0,  biome: 'urban' },
    { id: 'airport',    name: 'Skyport Alpha',     tag: 'AIRPORT',         x: -410, z: -410, radius: 135, baseH: 3.5,  biome: 'airport' },
    { id: 'forest',     name: 'Whispering Woods',  tag: 'FOREST',          x:  420, z:   50, radius: 120, baseH: 10.0, biome: 'forest' },
    { id: 'mountain',   name: 'Frostpeak Ridge',   tag: 'MOUNTAIN AREA',   x:  340, z:  420, radius: 125, baseH: 26.0, biome: 'mountain' },
    { id: 'desert',     name: 'Sunscorched Dunes', tag: 'DESERT AREA',     x: -430, z:  410, radius: 120, baseH: 8.0,  biome: 'desert' },
    { id: 'farm',       name: 'Golden Acres',      tag: 'FARM AREA',       x:  -50, z:  370, radius: 95,  baseH: 6.5,  biome: 'grass' },
    { id: 'harbor',     name: 'Port Ironclad',     tag: 'HARBOR',          x:  460, z: -510, radius: 115, baseH: 1.8,  biome: 'harbor' }
  ];

  const ROADS = [
    ['airport', 'city'],
    ['city', 'military'],
    ['military', 'harbor'],
    ['city', 'industrial'],
    ['city', 'village'],
    ['village', 'desert'],
    ['desert', 'farm'],
    ['farm', 'industrial'],
    ['industrial', 'forest'],
    ['forest', 'mountain'],
    ['farm', 'mountain']
  ];

  class TerrainSystem {
    constructor() {
      this.mode = 'br'; // 'br' or 'tdm'
      this.size = 1600;
      this.half = 800;
      this.chunks = [];
      this.roadSegments = [];
      this.pois = BR_POIS;
      this.waterMesh = null;
      this.waterLevel = -0.8;
    }

    init(mode) {
      this.mode = mode === 'tdm' ? 'tdm' : 'br';
      this.chunks = [];
      this.roadSegments = [];

      if (this.mode === 'tdm') {
        this.size = 240;
        this.half = 120;
        this.pois = [
          { id: 'tdm_blue', name: 'Blue Base', tag: 'SPAWN', x: 0, z: -68, radius: 26, baseH: 0, biome: 'urban' },
          { id: 'tdm_mid',  name: 'Crossfire Depot', tag: 'ARENA', x: 0, z: 0, radius: 48, baseH: 0, biome: 'urban' },
          { id: 'tdm_red',  name: 'Red Base', tag: 'SPAWN', x: 0, z: 68, radius: 26, baseH: 0, biome: 'urban' }
        ];
        this._buildTerrainChunks(4, 24);
        return;
      }

      this.size = 1600;
      this.half = 800;
      this.pois = BR_POIS;
      const byId = {};
      for (const p of this.pois) byId[p.id] = p;
      for (const [a, b] of ROADS) {
        if (byId[a] && byId[b]) {
          this.roadSegments.push({ ax: byId[a].x, az: byId[a].z, bx: byId[b].x, bz: byId[b].z });
        }
      }
      this._buildTerrainChunks(8, 22);
    }

    getHeight(x, z) {
      if (this.mode === 'tdm') return 0;

      // Base rolling hills
      const nx = (x + 800) * 0.0022;
      const nz = (z + 800) * 0.0022;
      let h = VD.MathUtils.fbm2D(nx, nz, 4, 701) * 24 - 4;

      // Mountain ridge in SE (+x, +z)
      const mDist = Math.hypot(x - 360, z - 440);
      if (mDist < 280) {
        const mt = 1 - VD.MathUtils.smoothstep(40, 280, mDist);
        h += mt * (26 + VD.MathUtils.fbm2D(x * 0.01, z * 0.01, 3, 99) * 14);
      }

      // Coastal slope toward harbor & island edges
      const edgeDist = Math.max(Math.abs(x), Math.abs(z));
      if (edgeDist > 660) {
        h -= VD.MathUtils.smoothstep(660, 800, edgeDist) * 12;
      }
      const harborBay = Math.hypot(x - 580, z + 610);
      if (harborBay < 220) {
        h -= (1 - VD.MathUtils.smoothstep(60, 220, harborBay)) * 7;
      }

      // Flatten POI pads smoothly so buildings/runways sit cleanly
      for (let i = 0; i < this.pois.length; i++) {
        const p = this.pois[i];
        const d = Math.hypot(x - p.x, z - p.z);
        const flatR = p.radius * 0.72;
        const blendR = p.radius * 1.18;
        if (d < blendR) {
          const t = 1 - VD.MathUtils.smoothstep(flatR, blendR, d);
          h = VD.MathUtils.lerp(h, p.baseH, t);
        }
      }

      return Math.max(-4.5, h);
    }

    getSurfaceType(x, z) {
      if (this.mode === 'tdm') return 'concrete';
      // Check airport runway
      if (Math.abs(x + 410) < 120 && Math.abs(z + 410) < 28) return 'runway';
      // Check roads
      for (let i = 0; i < this.roadSegments.length; i++) {
        const r = this.roadSegments[i];
        const d = this._distToSegment(x, z, r.ax, r.az, r.bx, r.bz);
        if (d < 5.5) return 'asphalt';
      }
      // Check biomes
      if (x < -160 && z > 200) return 'sand';
      if (Math.hypot(x - 340, z - 420) < 170) return 'rock';
      if (Math.hypot(x + 170, z + 130) < 95) return 'concrete';
      if (Math.hypot(x - 460, z + 510) < 95) return 'concrete';
      return 'grass';
    }

    _distToSegment(px, pz, ax, az, bx, bz) {
      const dx = bx - ax, dz = bz - az;
      const lenSq = dx * dx + dz * dz || 1;
      const t = VD.MathUtils.clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
      return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
    }

    getNormal(x, z, out = new VD.Vec3()) {
      if (this.mode === 'tdm') return out.set(0, 1, 0);
      const e = 1.5;
      const hL = this.getHeight(x - e, z);
      const hR = this.getHeight(x + e, z);
      const hD = this.getHeight(x, z - e);
      const hU = this.getHeight(x, z + e);
      return out.set(hL - hR, 2 * e, hD - hU).normalize();
    }

    _buildTerrainChunks(gridCount, segsPerChunk) {
      const chunkWorldSize = this.size / gridCount;
      for (let cz = 0; cz < gridCount; cz++) {
        for (let cx = 0; cx < gridCount; cx++) {
          const startX = -this.half + cx * chunkWorldSize;
          const startZ = -this.half + cz * chunkWorldSize;
          const p = [], n = [], u = [], idx = [];
          let minY = 999, maxY = -999;

          for (let iz = 0; iz <= segsPerChunk; iz++) {
            const wz = startZ + (iz / segsPerChunk) * chunkWorldSize;
            for (let ix = 0; ix <= segsPerChunk; ix++) {
              const wx = startX + (ix / segsPerChunk) * chunkWorldSize;
              const wy = this.getHeight(wx, wz);
              if (wy < minY) minY = wy;
              if (wy > maxY) maxY = wy;
              const norm = this.getNormal(wx, wz);
              p.push(wx, wy, wz);
              n.push(norm.x, norm.y, norm.z);
              u.push((wx + this.half) * 0.08, (wz + this.half) * 0.08);
            }
          }
          const row = segsPerChunk + 1;
          for (let iz = 0; iz < segsPerChunk; iz++) {
            for (let ix = 0; ix < segsPerChunk; ix++) {
              const a = iz * row + ix;
              const b = a + 1;
              const c = a + row;
              const d = c + 1;
              idx.push(a, c, b, b, c, d);
            }
          }

          const centerX = startX + chunkWorldSize * 0.5;
          const centerZ = startZ + chunkWorldSize * 0.5;
          const centerY = (minY + maxY) * 0.5;
          const radius = Math.hypot(chunkWorldSize * 0.72, (maxY - minY) * 0.5 + 10);

          // Determine dominant texture for this chunk
          const surf = this.getSurfaceType(centerX, centerZ);
          let tex = 'grass';
          let tint = [0.95, 0.98, 0.92, 1];
          if (this.mode === 'tdm') {
            tex = 'concrete';
            tint = [0.78, 0.80, 0.82, 1];
          } else if (surf === 'sand') {
            tex = 'sand'; tint = [1.0, 0.96, 0.88, 1];
          } else if (surf === 'rock') {
            tex = 'rock'; tint = [0.85, 0.86, 0.88, 1];
          } else if (surf === 'concrete') {
            tex = 'concrete'; tint = [0.88, 0.90, 0.92, 1];
          } else if (centerX < -180 && centerZ > 200) {
            tex = 'sand'; tint = [1.0, 0.95, 0.85, 1];
          }

          this.chunks.push({
            mesh: VD.Meshes.uploadCustom(p, n, u, idx),
            cx: centerX, cy: centerY, cz: centerZ,
            radius,
            tex,
            tint
          });
        }
      }
    }

    render(renderer, pass) {
      const identity = new VD.Mat4();
      for (let i = 0; i < this.chunks.length; i++) {
        const c = this.chunks[i];
        if (!renderer.isSphereVisible(c.cx, c.cy, c.cz, c.radius)) continue;
        renderer.drawMesh(c.mesh, identity, c.tex, c.tint, [1, 1], 0.9);
      }

      // Render road strips in BR mode
      if (this.mode === 'br' && pass === 'opaque') {
        const roadMat = new VD.Mat4();
        const pos = new VD.Vec3();
        const rot = new VD.Vec3();
        const scl = new VD.Vec3();
        for (let i = 0; i < this.roadSegments.length; i++) {
          const r = this.roadSegments[i];
          const mx = (r.ax + r.bx) * 0.5;
          const mz = (r.az + r.bz) * 0.5;
          const len = Math.hypot(r.bx - r.ax, r.bz - r.az);
          if (!renderer.isSphereVisible(mx, 5, mz, len * 0.6)) continue;
          const steps = Math.max(8, Math.floor(len / 28));
          const ang = Math.atan2(r.bx - r.ax, r.bz - r.az);
          for (let s = 0; s < steps; s++) {
            const t0 = s / steps, t1 = (s + 1) / steps;
            const x0 = VD.MathUtils.lerp(r.ax, r.bx, t0);
            const z0 = VD.MathUtils.lerp(r.az, r.bz, t0);
            const x1 = VD.MathUtils.lerp(r.ax, r.bx, t1);
            const z1 = VD.MathUtils.lerp(r.az, r.bz, t1);
            const sx = (x0 + x1) * 0.5, sz = (z0 + z1) * 0.5;
            if (!renderer.isSphereVisible(sx, 5, sz, 26)) continue;
            const y0 = this.getHeight(x0, z0);
            const y1 = this.getHeight(x1, z1);
            const segLen = Math.hypot(x1 - x0, z1 - z0);
            const pitch = -Math.atan2(y1 - y0, segLen);
            pos.set(sx, (y0 + y1) * 0.5 + 0.08, sz);
            rot.set(pitch, ang, 0);
            scl.set(8.5, 0.25, segLen + 1.5);
            roadMat.setTRS(pos, rot, scl);
            renderer.drawMesh(VD.Meshes.get('box'), roadMat, 'asphalt', [1, 1, 1, 1], [1, Math.max(1, segLen / 8)], 0.85);
          }
        }
      }

      // Water ocean around island in BR mode
      if (this.mode === 'br' && pass === 'transparent') {
        const m = new VD.Mat4();
        m.setTRS(new VD.Vec3(0, this.waterLevel, 0), new VD.Vec3(0, 0, 0), new VD.Vec3(2400, 1, 2400));
        renderer.drawMesh(VD.Meshes.get('plane'), m, 'water', [0.85, 0.94, 1.0, 0.82], [48, 48], 0.15);
      }
    }
  }

  VD.Terrain = new TerrainSystem();
})(window.VD = window.VD || {});
