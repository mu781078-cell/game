'use strict';

(function (VD) {
  class MapBuilder {
    constructor() {
      this.props = []; // { mesh, mat, tex, color, uv, rough, cx, cy, cz, radius, lodDist, shadow }
      this.lootSpots = []; // { x, y, z, tierBias }
      this.vehicleSpots = []; // { x, y, z, yaw, type }
      this.tdmSpawns = { blue: [], red: [] };
      this.aiWaypoints = [];
    }

    build(mode) {
      this.props = [];
      this.lootSpots = [];
      this.vehicleSpots = [];
      this.tdmSpawns = { blue: [], red: [] };
      this.aiWaypoints = [];
      VD.Physics.clear();

      if (mode === 'tdm') {
        this._buildTDMArena();
      } else {
        this._buildBattleRoyaleIsland();
      }
    }

    _addBox(x, y, z, sx, sy, sz, tex, color, opts = {}) {
      const m = new VD.Mat4();
      const rot = new VD.Vec3(opts.rx || 0, opts.ry || 0, opts.rz || 0);
      m.setTRS(new VD.Vec3(x, y, z), rot, new VD.Vec3(sx, sy, sz));
      const radius = Math.hypot(sx, sy, sz) * 0.55;
      this.props.push({
        mesh: VD.Meshes.get(opts.mesh || 'box'),
        mat: m,
        tex: tex || 'concrete',
        color: color || [1, 1, 1, 1],
        uv: opts.uv || [Math.max(1, sx / 4), Math.max(1, sy / 4)],
        rough: opts.rough !== undefined ? opts.rough : 0.8,
        cx: x, cy: y, cz: z, radius,
        lodDist: opts.lodDist || 650,
        shadow: opts.shadow !== false
      });

      if (opts.collider !== false) {
        // If rotated by 90 deg increments, swap sx/sz; otherwise use bounding box
        let cx = sx, cz = sz;
        if (opts.ry && Math.abs(Math.sin(opts.ry)) > 0.5) {
          cx = Math.abs(Math.cos(opts.ry)) * sx + Math.abs(Math.sin(opts.ry)) * sz;
          cz = Math.abs(Math.sin(opts.ry)) * sx + Math.abs(Math.cos(opts.ry)) * sz;
        }
        VD.Physics.addBoxCollider(x, y, z, cx, sy, cz, {
          isRamp: !!opts.isRamp,
          rampDir: opts.rampDir || 0,
          blocksBullets: opts.blocksBullets !== false,
          blocksSight: opts.blocksSight !== false,
          tag: opts.tag || 'building'
        });
      }
    }

    _addTree(x, z, scale = 1, style = 'pine') {
      const y = VD.Terrain.getHeight(x, z);
      if (y < 0.2) return;
      const trunkH = 4.2 * scale;
      const trunkMat = new VD.Mat4();
      trunkMat.setTRS(new VD.Vec3(x, y + trunkH * 0.5, z), new VD.Vec3(0, 0, 0), new VD.Vec3(0.55 * scale, trunkH, 0.55 * scale));
      this.props.push({
        mesh: VD.Meshes.get('cylinder'),
        mat: trunkMat,
        tex: 'bark',
        color: [0.85, 0.78, 0.72, 1],
        uv: [1, 2],
        rough: 0.92,
        cx: x, cy: y + trunkH * 0.5, cz: z, radius: trunkH,
        lodDist: 480,
        shadow: true
      });
      VD.Physics.addBoxCollider(x, y + trunkH * 0.5, z, 0.8 * scale, trunkH, 0.8 * scale, { tag: 'tree', blocksSight: true });

      if (style === 'pine') {
        for (let k = 0; k < 3; k++) {
          const cw = (3.4 - k * 0.75) * scale;
          const ch = 2.6 * scale;
          const cy = y + trunkH * 0.72 + k * 1.55 * scale;
          const cm = new VD.Mat4();
          cm.setTRS(new VD.Vec3(x, cy, z), new VD.Vec3(0, k * 0.8, 0), new VD.Vec3(cw, ch, cw));
          this.props.push({
            mesh: VD.Meshes.get('cone'),
            mat: cm,
            tex: 'foliage',
            color: [0.78, 0.95, 0.72, 1],
            uv: [2, 2],
            rough: 0.95,
            cx: x, cy, cz: z, radius: cw,
            lodDist: 460,
            shadow: true
          });
        }
      } else {
        const cw = 3.8 * scale;
        const cy = y + trunkH + 1.1 * scale;
        const cm = new VD.Mat4();
        cm.setTRS(new VD.Vec3(x, cy, z), new VD.Vec3(0, 0, 0), new VD.Vec3(cw, cw * 0.85, cw));
        this.props.push({
          mesh: VD.Meshes.get('sphere'),
          mat: cm,
          tex: 'foliage',
          color: [0.85, 1.0, 0.72, 1],
          uv: [2, 2],
          rough: 0.95,
          cx: x, cy, cz: z, radius: cw * 0.7,
          lodDist: 460,
          shadow: true
        });
      }
    }

    _addRock(x, z, scale = 1) {
      const y = VD.Terrain.getHeight(x, z);
      const sx = 2.6 * scale, sy = 1.9 * scale, sz = 2.3 * scale;
      const m = new VD.Mat4();
      m.setTRS(new VD.Vec3(x, y + sy * 0.35, z), new VD.Vec3(0.2, (x + z) * 0.1, 0.1), new VD.Vec3(sx, sy, sz));
      this.props.push({
        mesh: VD.Meshes.get('sphere'),
        mat: m,
        tex: 'rock',
        color: [0.88, 0.88, 0.86, 1],
        uv: [2, 2],
        rough: 0.92,
        cx: x, cy: y + sy * 0.35, cz: z, radius: Math.max(sx, sz),
        lodDist: 520,
        shadow: true
      });
      VD.Physics.addBoxCollider(x, y + sy * 0.4, z, sx * 0.82, sy * 0.85, sz * 0.82, { tag: 'rock' });
    }

    _addGrassTuft(x, z, scale = 1) {
      const y = VD.Terrain.getHeight(x, z);
      if (y < 0.3) return;
      const m = new VD.Mat4();
      m.setTRS(new VD.Vec3(x, y, z), new VD.Vec3(0, (x + z) * 0.3, 0), new VD.Vec3(1.6 * scale, 1.15 * scale, 1.6 * scale));
      this.props.push({
        mesh: VD.Meshes.get('grass'),
        mat: m,
        tex: 'grassBlade',
        color: [0.85, 1.0, 0.72, 1],
        uv: [1, 1],
        rough: 0.92,
        cx: x, cy: y + 0.5 * scale, cz: z, radius: 1.6 * scale,
        lodDist: 145,
        shadow: false,
        isFoliage: true
      });
    }

    _addStreetLamp(x, z) {
      const y = VD.Terrain.getHeight(x, z);
      this._addBox(x, y + 2.6, z, 0.22, 5.2, 0.22, 'metal', [0.24, 0.26, 0.30, 1], { lodDist: 280 });
      const m = new VD.Mat4().setTRS(new VD.Vec3(x, y + 5.2, z), new VD.Vec3(0, 0, 0), new VD.Vec3(0.65, 0.25, 0.45));
      this.props.push({
        mesh: VD.Meshes.get('box'), mat: m, tex: 'white', color: [1.0, 0.95, 0.78, 1],
        uv: [1, 1], rough: 0.2, cx: x, cy: y + 5.2, cz: z, radius: 1, lodDist: 280, shadow: false,
        emissiveNight: [0.95, 0.85, 0.45]
      });
    }

    _addContainer(x, y, z, color, yaw = 0) {
      const w = Math.abs(Math.sin(yaw)) > 0.5 ? 6.2 : 2.6;
      const d = Math.abs(Math.sin(yaw)) > 0.5 ? 2.6 : 6.2;
      this._addBox(x, y + 1.4, z, w, 2.8, d, 'container', color, { uv: [2, 1], tag: 'metal' });
    }

    _addEnterableBuilding(bx, bz, w, d, floors, style = 'city') {
      const baseY = VD.Terrain.getHeight(bx, bz);
      const floorH = 3.5;
      const wallT = 0.38;
      const doorW = 2.4;

      const styles = {
        city:     { wallTex: 'concrete', wallCol: [0.86, 0.88, 0.90, 1], trimCol: [0.42, 0.46, 0.52, 1], floorTex: 'concrete' },
        brick:    { wallTex: 'brick',    wallCol: [0.95, 0.88, 0.84, 1], trimCol: [0.48, 0.42, 0.38, 1], floorTex: 'wood' },
        military: { wallTex: 'concrete', wallCol: [0.64, 0.68, 0.58, 1], trimCol: [0.34, 0.38, 0.32, 1], floorTex: 'concrete' },
        wood:     { wallTex: 'wood',     wallCol: [0.92, 0.84, 0.74, 1], trimCol: [0.55, 0.38, 0.24, 1], floorTex: 'wood' },
        barn:     { wallTex: 'wood',     wallCol: [0.82, 0.28, 0.24, 1], trimCol: [0.92, 0.90, 0.86, 1], floorTex: 'wood' },
        desert:   { wallTex: 'sand',     wallCol: [0.92, 0.82, 0.66, 1], trimCol: [0.72, 0.58, 0.42, 1], floorTex: 'rock' }
      };
      const st = styles[style] || styles.city;

      // Foundation pad
      this._addBox(bx, baseY + 0.12, bz, w + 1.2, 0.3, d + 1.2, 'concrete', st.trimCol, { tag: 'floor' });

      for (let f = 0; f < floors; f++) {
        const fy = baseY + 0.25 + f * floorH;
        const isGround = (f === 0);

        // Floor slab for upper levels (leave right-back corner open for stairwell)
        if (!isGround) {
          const stairW = 2.6;
          // Main slab (left part)
          this._addBox(bx - stairW * 0.5, fy, bz, w - stairW, 0.26, d, st.floorTex, [0.78, 0.78, 0.80, 1], { tag: 'floor' });
          // Front strip next to stair hole
          this._addBox(bx + (w - stairW) * 0.5, fy, bz - d * 0.25, stairW, 0.26, d * 0.5, st.floorTex, [0.78, 0.78, 0.80, 1], { tag: 'floor' });
        }

        // Front wall (z - d/2): doorway on ground floor, window on upper floors
        const fz = bz - d * 0.5;
        this._buildWallWithOpening(bx, fy, fz, w, floorH, wallT, doorW, isGround ? 2.5 : 1.3, isGround ? 0 : 1.0, false, st.wallTex, st.wallCol);

        // Back wall (z + d/2): back door on ground floor, window on upper
        const backz = bz + d * 0.5;
        this._buildWallWithOpening(bx, fy, backz, w, floorH, wallT, 2.2, isGround ? 2.5 : 1.3, isGround ? 0 : 1.0, false, st.wallTex, st.wallCol);

        // Left wall (x - w/2): window
        this._buildWallWithOpening(bx - w * 0.5, fy, bz, d, floorH, wallT, 2.6, 1.3, 1.0, true, st.wallTex, st.wallCol);

        // Right wall (x + w/2): window
        this._buildWallWithOpening(bx + w * 0.5, fy, bz, d, floorH, wallT, 2.6, 1.3, 1.0, true, st.wallTex, st.wallCol);

        // Staircase ramp going up to next floor / roof (+Z direction)
        const sx = bx + w * 0.5 - 1.35;
        const szStart = bz - 0.1;
        const szLen = d * 0.36;
        const stairPitch = -Math.atan2(floorH, szLen);
        const stairHyp = Math.hypot(szLen, floorH);
        // Visual stair ramp
        this._addBox(sx, fy + floorH * 0.5, szStart + szLen * 0.5, 2.1, 0.28, stairHyp, 'concrete', st.trimCol, {
          rx: stairPitch,
          collider: false
        });
        // Physics ramp collider
        VD.Physics.addBoxCollider(sx, fy + floorH * 0.5, szStart + szLen * 0.5, 2.2, floorH, szLen, {
          isRamp: true,
          rampDir: 0, // goes up toward +Z
          blocksBullets: false,
          blocksSight: false,
          tag: 'stairs'
        });

        // Loot spawns on each floor
        this.lootSpots.push({ x: bx - w * 0.22, y: fy + 0.35, z: bz - d * 0.18, tierBias: f > 0 ? 1 : 0 });
        if (w >= 11) {
          this.lootSpots.push({ x: bx + w * 0.15, y: fy + 0.35, z: bz - d * 0.22, tierBias: f });
        }
      }

      // Roof slab (with stairwell opening so players can climb onto the roof!)
      const roofY = baseY + 0.25 + floors * floorH;
      const stairW = 2.6;
      this._addBox(bx - stairW * 0.5, roofY, bz, w - stairW, 0.28, d, 'concrete', st.trimCol, { tag: 'roof' });
      this._addBox(bx + (w - stairW) * 0.5, roofY, bz - d * 0.25, stairW, 0.28, d * 0.5, 'concrete', st.trimCol, { tag: 'roof' });

      // Roof parapet cover walls
      const pH = 0.95;
      this._addBox(bx, roofY + pH * 0.5, bz - d * 0.5, w, pH, 0.28, st.wallTex, st.trimCol);
      this._addBox(bx, roofY + pH * 0.5, bz + d * 0.5, w, pH, 0.28, st.wallTex, st.trimCol);
      this._addBox(bx - w * 0.5, roofY + pH * 0.5, bz, 0.28, pH, d, st.wallTex, st.trimCol);
      this._addBox(bx + w * 0.5, roofY + pH * 0.5, bz, 0.28, pH, d, st.wallTex, st.trimCol);

      // Rooftop sniper loot spot + AC cover unit
      this._addBox(bx + w * 0.16, roofY + 0.6, bz - d * 0.2, 1.6, 1.1, 1.2, 'metal', [0.64, 0.68, 0.72, 1]);
      this.lootSpots.push({ x: bx - w * 0.2, y: roofY + 0.35, z: bz, tierBias: 2 });
      this.aiWaypoints.push({ x: bx, y: baseY + 0.5, z: bz - d * 0.75 });
    }

    _buildWallWithOpening(cx, fy, cz, span, floorH, thick, openW, openH, sillH, alongZ, tex, col) {
      const sideSpan = Math.max(0.4, (span - openW) * 0.5);
      const offset = openW * 0.5 + sideSpan * 0.5;
      if (!alongZ) {
        // Wall runs along X
        this._addBox(cx - offset, fy + floorH * 0.5, cz, sideSpan, floorH, thick, tex, col);
        this._addBox(cx + offset, fy + floorH * 0.5, cz, sideSpan, floorH, thick, tex, col);
        if (sillH > 0.05) {
          this._addBox(cx, fy + sillH * 0.5, cz, openW, sillH, thick, tex, col);
        }
        const topH = floorH - sillH - openH;
        if (topH > 0.05) {
          this._addBox(cx, fy + sillH + openH + topH * 0.5, cz, openW, topH, thick, tex, col);
        }
      } else {
        // Wall runs along Z
        this._addBox(cx, fy + floorH * 0.5, cz - offset, thick, floorH, sideSpan, tex, col);
        this._addBox(cx, fy + floorH * 0.5, cz + offset, thick, floorH, sideSpan, tex, col);
        if (sillH > 0.05) {
          this._addBox(cx, fy + sillH * 0.5, cz, thick, sillH, openW, tex, col);
        }
        const topH = floorH - sillH - openH;
        if (topH > 0.05) {
          this._addBox(cx, fy + sillH + openH + topH * 0.5, cz, thick, topH, openW, tex, col);
        }
      }
    }

    _addHangar(hx, hz, w, d, color) {
      const by = VD.Terrain.getHeight(hx, hz);
      const h = 7.5;
      this._addBox(hx, by + 0.15, hz, w + 1, 0.3, d + 1, 'concrete', [0.45, 0.47, 0.50, 1]);
      // Side walls
      this._addBox(hx - w * 0.5, by + h * 0.5, hz, 0.5, h, d, 'container', color);
      this._addBox(hx + w * 0.5, by + h * 0.5, hz, 0.5, h, d, 'container', color);
      // Curved-style roof
      this._addBox(hx, by + h + 0.25, hz, w + 0.8, 0.5, d + 0.6, 'metal', [0.38, 0.42, 0.46, 1]);
      // Interior crates & loot
      this._addBox(hx - w * 0.26, by + 1.0, hz - 3, 2.0, 1.6, 2.0, 'wood', [0.8, 0.72, 0.58, 1]);
      this._addBox(hx + w * 0.24, by + 1.0, hz + 4, 2.2, 1.6, 2.2, 'container', [0.35, 0.52, 0.36, 1]);
      this.lootSpots.push({ x: hx, y: by + 0.45, z: hz - 4, tierBias: 2 });
      this.lootSpots.push({ x: hx, y: by + 0.45, z: hz + 5, tierBias: 2 });
      this.aiWaypoints.push({ x: hx, y: by + 0.5, z: hz });
    }

    _buildBattleRoyaleIsland() {
      // 1. METRO SKYLINE (Modern City: -170, -130)
      this._addEnterableBuilding(-205, -165, 13, 12, 3, 'city');
      this._addEnterableBuilding(-140, -165, 12, 11, 2, 'city');
      this._addEnterableBuilding(-205, -100, 12, 12, 2, 'brick');
      this._addEnterableBuilding(-140, -95,  14, 12, 3, 'city');
      this._addEnterableBuilding(-172, -132, 10, 10, 2, 'brick');
      this._addEnterableBuilding(-235, -130, 11, 10, 2, 'city');
      this.vehicleSpots.push({ x: -172, y: VD.Terrain.getHeight(-172, -116), z: -116, yaw: 0.4, type: 'jeep' });

      // 2. VANGUARD GARRISON (Military Base: 260, -300)
      this._addHangar(235, -325, 18, 24, [0.42, 0.48, 0.38, 1]);
      this._addHangar(285, -325, 18, 24, [0.42, 0.48, 0.38, 1]);
      this._addEnterableBuilding(235, -270, 13, 11, 2, 'military');
      this._addEnterableBuilding(285, -270, 13, 11, 2, 'military');
      this._addEnterableBuilding(260, -240, 8, 8, 3, 'military'); // Watchtower
      // Sandbag perimeter bunkers
      const milY = VD.Terrain.getHeight(260, -300);
      this._addBox(260, milY + 0.7, -355, 18, 1.4, 1.2, 'sand', [0.76, 0.68, 0.50, 1]);
      this._addBox(210, milY + 0.7, -295, 1.2, 1.4, 18, 'sand', [0.76, 0.68, 0.50, 1]);
      this.vehicleSpots.push({ x: 260, y: milY, z: -292, yaw: 1.5, type: 'pickup' });

      // 3. OAKRIDGE VILLAGE (Village: -360, 120)
      this._addEnterableBuilding(-385, 100, 10, 9, 2, 'brick');
      this._addEnterableBuilding(-340, 95,  10, 9, 1, 'wood');
      this._addEnterableBuilding(-385, 145, 11, 9, 2, 'wood');
      this._addEnterableBuilding(-335, 145, 10, 10, 2, 'brick');
      this._addEnterableBuilding(-360, 120, 9, 9, 1, 'wood');
      this.vehicleSpots.push({ x: -355, y: VD.Terrain.getHeight(-355, 118), z: 118, yaw: 0, type: 'moto' });

      // 4. FOUNDRY SECTOR (Industrial Zone: 140, 160)
      this._addHangar(120, 140, 18, 22, [0.58, 0.44, 0.34, 1]);
      this._addEnterableBuilding(170, 145, 12, 11, 2, 'military');
      const indY = VD.Terrain.getHeight(140, 175);
      this._addContainer(125, indY, 180, [0.78, 0.26, 0.24, 1], 0);
      this._addContainer(135, indY, 180, [0.22, 0.46, 0.72, 1], 0);
      this._addContainer(130, indY + 2.8, 180, [0.85, 0.68, 0.22, 1], 0);
      this._addContainer(162, indY, 178, [0.26, 0.56, 0.36, 1], 1.57);
      // Silos
      this._addBox(182, indY + 4, 180, 5.5, 8, 5.5, 'metal', [0.72, 0.74, 0.76, 1], { mesh: 'cylinder' });
      this.lootSpots.push({ x: 146, y: indY + 0.5, z: 180, tierBias: 2 });
      this.vehicleSpots.push({ x: 148, y: indY, z: 158, yaw: 0.8, type: 'pickup' });

      // 5. SKYPORT ALPHA (Airport: -410, -410)
      const airY = VD.Terrain.getHeight(-410, -410);
      // Runway strip
      this._addBox(-410, airY + 0.06, -410, 230, 0.12, 34, 'runway', [1, 1, 1, 1], { uv: [1, 8], collider: false });
      this._addHangar(-440, -370, 20, 22, [0.52, 0.56, 0.62, 1]);
      this._addHangar(-380, -370, 20, 22, [0.52, 0.56, 0.62, 1]);
      this._addEnterableBuilding(-410, -455, 10, 10, 3, 'city'); // Control Tower
      this._addContainer(-485, airY, -445, [0.82, 0.52, 0.22, 1], 0);
      this.lootSpots.push({ x: -410, y: airY + 0.4, z: -410, tierBias: 2 });
      this.vehicleSpots.push({ x: -340, y: airY, z: -410, yaw: 1.57, type: 'buggy' });

      // 6. WHISPERING WOODS (Forest: 420, 50)
      this._addEnterableBuilding(415, 50, 9, 9, 2, 'wood');
      this._addEnterableBuilding(448, 72, 8, 8, 1, 'wood');
      for (let i = 0; i < 65; i++) {
        const ang = i * 2.3999;
        const dist = 16 + Math.sqrt(i) * 14.5;
        const tx = 420 + Math.cos(ang) * dist;
        const tz = 50 + Math.sin(ang) * dist;
        if (Math.hypot(tx - 415, tz - 50) < 12) continue;
        this._addTree(tx, tz, 0.85 + (i % 4) * 0.22, i % 3 === 0 ? 'oak' : 'pine');
        if (i % 5 === 0) this._addRock(tx + 3, tz - 2, 0.8 + (i % 3) * 0.3);
      }

      // 7. FROSTPEAK RIDGE (Mountain Area: 340, 420)
      this._addEnterableBuilding(340, 420, 10, 10, 2, 'military'); // Sniper Outpost
      this._addEnterableBuilding(375, 445, 8, 8, 2, 'desert');
      for (let i = 0; i < 24; i++) {
        const ang = i * 1.9;
        const r = 18 + (i % 6) * 15;
        this._addRock(340 + Math.cos(ang) * r, 420 + Math.sin(ang) * r, 1.2 + (i % 3) * 0.55);
      }
      this.vehicleSpots.push({ x: 315, y: VD.Terrain.getHeight(315, 395), z: 395, yaw: 0.2, type: 'jeep' });

      // 8. SUNSCORCHED DUNES (Desert Area: -430, 410)
      this._addEnterableBuilding(-445, 405, 11, 10, 2, 'desert');
      this._addEnterableBuilding(-408, 425, 10, 9, 1, 'desert');
      this._addEnterableBuilding(-430, 375, 9, 8, 2, 'desert');
      const desY = VD.Terrain.getHeight(-430, 410);
      this._addBox(-425, desY + 0.8, 442, 14, 1.6, 1.2, 'sand', [0.85, 0.72, 0.52, 1]);
      for (let i = 0; i < 16; i++) {
        this._addRock(-430 + Math.cos(i * 1.4) * (24 + i * 4), 410 + Math.sin(i * 1.4) * (24 + i * 4), 1.1);
      }
      this.vehicleSpots.push({ x: -420, y: desY, z: 412, yaw: 1.1, type: 'buggy' });

      // 9. GOLDEN ACRES (Farm Area: -50, 370)
      this._addEnterableBuilding(-65, 365, 13, 15, 2, 'barn'); // Red Barn
      this._addEnterableBuilding(-30, 385, 10, 9, 2, 'wood');  // Farmhouse
      const farmY = VD.Terrain.getHeight(-50, 370);
      this._addBox(-85, farmY + 4.5, 365, 5, 9, 5, 'metal', [0.78, 0.78, 0.80, 1], { mesh: 'cylinder' }); // Silo
      this._addBox(-48, farmY + 0.75, 345, 3, 1.5, 2.5, 'sand', [0.85, 0.74, 0.34, 1]); // Hay bales
      this._addBox(-42, farmY + 0.75, 346, 3, 1.5, 2.5, 'sand', [0.85, 0.74, 0.34, 1]);
      this.vehicleSpots.push({ x: -45, y: farmY, z: 360, yaw: 2.1, type: 'moto' });

      // 10. PORT IRONCLAD (Harbor: 460, -510)
      const harY = VD.Terrain.getHeight(460, -510);
      this._addEnterableBuilding(435, -490, 14, 12, 2, 'military');
      this._addHangar(485, -485, 16, 20, [0.34, 0.44, 0.58, 1]);
      // Concrete dock platform extending toward water
      this._addBox(465, harY + 0.6, -545, 70, 1.6, 38, 'concrete', [0.68, 0.70, 0.72, 1], { tag: 'floor' });
      const cCols = [
        [0.78, 0.24, 0.22, 1], [0.22, 0.48, 0.76, 1], [0.24, 0.60, 0.38, 1], [0.84, 0.62, 0.20, 1]
      ];
      for (let i = 0; i < 8; i++) {
        const cx = 438 + (i % 4) * 14;
        const cz = -536 - Math.floor(i / 4) * 14;
        this._addContainer(cx, harY + 1.4, cz, cCols[i % cCols.length], (i % 2) * 1.57);
        this.lootSpots.push({ x: cx + 4, y: harY + 1.7, z: cz, tierBias: 1 });
      }
      // Docked cargo boat hull
      this._addBox(515, 0.8, -565, 14, 4.2, 34, 'metal', [0.26, 0.30, 0.36, 1]);
      this._addBox(515, 4.0, -574, 10, 3.8, 10, 'concrete', [0.92, 0.92, 0.94, 1]);
      this.vehicleSpots.push({ x: 455, y: harY, z: -515, yaw: 0.3, type: 'jeep' });

      // City streetlamps
      this._addStreetLamp(-182, -145);
      this._addStreetLamp(-156, -145);
      this._addStreetLamp(-182, -110);
      this._addStreetLamp(-156, -110);

      // Scatter natural forest groves, rocks, grass bushes, and roadside loot crates across the island
      for (let i = 0; i < 210; i++) {
        const rx = (VD.MathUtils.hash2D(i, 1, 555) - 0.5) * 1360;
        const rz = (VD.MathUtils.hash2D(i, 2, 555) - 0.5) * 1360;
        // Skip near POI centers
        let tooClose = false;
        for (const p of VD.Terrain.pois) {
          if (Math.hypot(rx - p.x, rz - p.z) < p.radius * 0.75) { tooClose = true; break; }
        }
        if (tooClose) continue;
        const surf = VD.Terrain.getSurfaceType(rx, rz);
        if (surf === 'asphalt' || surf === 'runway') continue;
        if (surf === 'sand' || surf === 'rock') {
          this._addRock(rx, rz, 0.9 + (i % 4) * 0.35);
        } else {
          if (i % 3 === 0) this._addGrassTuft(rx, rz, 0.9 + (i % 3) * 0.35);
          else this._addTree(rx, rz, 0.85 + (i % 5) * 0.2, i % 2 === 0 ? 'pine' : 'oak');
        }
        if (i % 6 === 0) {
          const ly = VD.Terrain.getHeight(rx + 2, rz + 2);
          if (ly > 0.2) this.lootSpots.push({ x: rx + 2, y: ly + 0.3, z: rz + 2, tierBias: 0 });
        }
      }

      // Add extra POI waypoints for AI roaming
      for (const p of VD.Terrain.pois) {
        this.aiWaypoints.push({ x: p.x, y: VD.Terrain.getHeight(p.x, p.z) + 0.5, z: p.z });
      }
    }

    _buildTDMArena() {
      // Symmetrical Crossfire Depot (190m x 150m enclosed tactical arena)
      const W = 120, D = 160;
      // Perimeter walls
      this._addBox(0, 4, -D * 0.5, W, 8, 2, 'concrete', [0.42, 0.44, 0.48, 1]);
      this._addBox(0, 4,  D * 0.5, W, 8, 2, 'concrete', [0.42, 0.44, 0.48, 1]);
      this._addBox(-W * 0.5, 4, 0, 2, 8, D, 'concrete', [0.42, 0.44, 0.48, 1]);
      this._addBox( W * 0.5, 4, 0, 2, 8, D, 'concrete', [0.42, 0.44, 0.48, 1]);

      // Blue Base (-Z) & Red Base (+Z) spawn cover
      this._addBox(0, 1.5, -54, 18, 3, 2, 'concrete', [0.22, 0.46, 0.84, 1]);
      this._addBox(0, 1.5,  54, 18, 3, 2, 'concrete', [0.84, 0.24, 0.24, 1]);

      // Central 2-story Tactical Warehouses (Left & Right lanes)
      this._addEnterableBuilding(-30, 0, 12, 16, 2, 'military');
      this._addEnterableBuilding( 30, 0, 12, 16, 2, 'military');

      // Mid shipping containers & cover crates
      this._addContainer(0, 0, 0, [0.84, 0.62, 0.22, 1], 0);
      this._addContainer(-14, 0, -24, [0.24, 0.48, 0.76, 1], 1.57);
      this._addContainer( 14, 0,  24, [0.76, 0.26, 0.26, 1], 1.57);
      this._addContainer( 14, 0, -24, [0.28, 0.56, 0.36, 1], 0);
      this._addContainer(-14, 0,  24, [0.28, 0.56, 0.36, 1], 0);

      // Mid cover blocks
      this._addBox(-10, 0.8, 0, 3, 1.6, 3, 'wood', [0.82, 0.72, 0.55, 1]);
      this._addBox( 10, 0.8, 0, 3, 1.6, 3, 'wood', [0.82, 0.72, 0.55, 1]);

      // Spawn points for 4v4
      for (let i = 0; i < 4; i++) {
        this.tdmSpawns.blue.push({ x: -12 + i * 8, y: 0.1, z: -66, yaw: 0 });
        this.tdmSpawns.red.push({  x: -12 + i * 8, y: 0.1, z:  66, yaw: Math.PI });
      }
      // TDM ammo/medkit pickup spots in mid
      this.lootSpots.push({ x: 0, y: 0.4, z: -12, tierBias: 2 });
      this.lootSpots.push({ x: 0, y: 0.4, z:  12, tierBias: 2 });
      this.lootSpots.push({ x: -30, y: 0.4, z: 0, tierBias: 2 });
      this.lootSpots.push({ x:  30, y: 0.4, z: 0, tierBias: 2 });

      this.aiWaypoints.push(
        { x: 0, y: 0.5, z: 0 }, { x: -30, y: 0.5, z: 0 }, { x: 30, y: 0.5, z: 0 },
        { x: -16, y: 0.5, z: -32 }, { x: 16, y: 0.5, z: -32 },
        { x: -16, y: 0.5, z: 32 },  { x: 16, y: 0.5, z: 32 }
      );
    }

    render(renderer, pass) {
      if (pass === 'transparent') return;
      const maxD = renderer.quality.drawDist;
      const foliageRatio = renderer.quality.maxFoliage;
      const isNight = VD.Save.data.settings.timeOfDay === 'night';
      for (let i = 0; i < this.props.length; i++) {
        const p = this.props[i];
        if (pass === 'shadow' && !p.shadow) continue;
        if (p.isFoliage && (i % 10) >= foliageRatio * 10) continue;
        const limit = Math.min(maxD, p.lodDist);
        if (!renderer.isSphereVisible(p.cx, p.cy, p.cz, p.radius, limit)) continue;
        const em = (isNight && p.emissiveNight) ? p.emissiveNight : [0, 0, 0];
        renderer.drawMesh(p.mesh, p.mat, p.tex, p.color, p.uv, p.rough, em);
      }
    }
  }

  VD.MapBuilder = new MapBuilder();
})(window.VD = window.VD || {});
