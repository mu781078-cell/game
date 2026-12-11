'use strict';

(function (VD) {
  function uploadMesh(gl, positions, normals, uvs, indices) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const normBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    const uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    const idxBuf = gl.createBuffer();
    const useUint32 = indices.length > 65535 || positions.length / 3 > 65535;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, useUint32 ? new Uint32Array(indices) : new Uint16Array(indices), gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return {
      vao,
      count: indices.length,
      indexType: useUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT
    };
  }

  function buildBox(uvScale = 1) {
    const p = [], n = [], u = [], idx = [];
    const faces = [
      { dir: [0, 0, 1], up: [0, 1, 0], right: [1, 0, 0] },
      { dir: [0, 0, -1], up: [0, 1, 0], right: [-1, 0, 0] },
      { dir: [1, 0, 0], up: [0, 1, 0], right: [0, 0, -1] },
      { dir: [-1, 0, 0], up: [0, 1, 0], right: [0, 0, 1] },
      { dir: [0, 1, 0], up: [0, 0, -1], right: [1, 0, 0] },
      { dir: [0, -1, 0], up: [0, 0, 1], right: [1, 0, 0] }
    ];
    let v = 0;
    for (const f of faces) {
      const [dx, dy, dz] = f.dir;
      const [ux, uy, uz] = f.up;
      const [rx, ry, rz] = f.right;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const [cx, cy] of corners) {
        p.push((dx + rx * cx + ux * cy) * 0.5, (dy + ry * cx + uy * cy) * 0.5, (dz + rz * cx + uz * cy) * 0.5);
        n.push(dx, dy, dz);
      }
      u.push(0, 0, uvScale, 0, uvScale, uvScale, 0, uvScale);
      idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
      v += 4;
    }
    return { p, n, u, idx };
  }

  function buildCylinder(segs = 12, openEnded = false, topScale = 1, bottomScale = 1) {
    const p = [], n = [], u = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      p.push(ca * 0.5 * bottomScale, -0.5, sa * 0.5 * bottomScale);
      n.push(ca, 0, sa);
      u.push(i / segs, 0);

      p.push(ca * 0.5 * topScale, 0.5, sa * 0.5 * topScale);
      n.push(ca, 0, sa);
      u.push(i / segs, 1);
    }
    for (let i = 0; i < segs; i++) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    if (!openEnded) {
      const bc = p.length / 3;
      p.push(0, -0.5, 0); n.push(0, -1, 0); u.push(0.5, 0.5);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        p.push(Math.cos(a) * 0.5 * bottomScale, -0.5, Math.sin(a) * 0.5 * bottomScale);
        n.push(0, -1, 0); u.push(0.5, 0.5);
      }
      for (let i = 0; i < segs; i++) idx.push(bc, bc + 1 + i, bc + 2 + i);
      if (topScale > 0.01) {
        const tc = p.length / 3;
        p.push(0, 0.5, 0); n.push(0, 1, 0); u.push(0.5, 0.5);
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          p.push(Math.cos(a) * 0.5 * topScale, 0.5, Math.sin(a) * 0.5 * topScale);
          n.push(0, 1, 0); u.push(0.5, 0.5);
        }
        for (let i = 0; i < segs; i++) idx.push(tc, tc + 2 + i, tc + 1 + i);
      }
    }
    return { p, n, u, idx };
  }

  function buildCapsule(segs = 10, rings = 4) {
    // Organic rounded limb/head capsule (height ~ 1.0, radius ~ 0.5)
    const p = [], n = [], u = [], idx = [];
    const latSteps = rings * 2 + 1;
    for (let y = 0; y <= latSteps; y++) {
      const v = y / latSteps;
      const phi = v * Math.PI;
      const ny = Math.cos(phi);
      const r = Math.sin(phi) * 0.5;
      const py = ny * 0.5;
      for (let x = 0; x <= segs; x++) {
        const uu = x / segs;
        const th = uu * Math.PI * 2;
        const nx = -Math.cos(th) * Math.sin(phi);
        const nz = Math.sin(th) * Math.sin(phi);
        p.push(nx * 0.5, py, nz * 0.5);
        n.push(nx, ny, nz);
        u.push(uu, v);
      }
    }
    for (let y = 0; y < latSteps; y++) {
      for (let x = 0; x < segs; x++) {
        const a = y * (segs + 1) + x;
        const b = a + segs + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return { p, n, u, idx };
  }

  function buildSphere(lat = 10, lon = 14) {
    const p = [], n = [], u = [], idx = [];
    for (let y = 0; y <= lat; y++) {
      const v = y / lat;
      const phi = v * Math.PI;
      for (let x = 0; x <= lon; x++) {
        const uu = x / lon;
        const theta = uu * Math.PI * 2;
        const nx = -Math.cos(theta) * Math.sin(phi);
        const ny = Math.cos(phi);
        const nz = Math.sin(theta) * Math.sin(phi);
        p.push(nx * 0.5, ny * 0.5, nz * 0.5);
        n.push(nx, ny, nz);
        u.push(uu, v);
      }
    }
    for (let y = 0; y < lat; y++) {
      for (let x = 0; x < lon; x++) {
        const a = y * (lon + 1) + x;
        const b = a + lon + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return { p, n, u, idx };
  }

  function buildPlane(uvScale = 1) {
    const p = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5];
    const n = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    const u = [0, 0, uvScale, 0, uvScale, uvScale, 0, uvScale];
    const idx = [0, 2, 1, 0, 3, 2];
    return { p, n, u, idx };
  }

  function buildGrassClump() {
    // 3 intersecting grass blades for organic vegetation tufts
    const p = [], n = [], u = [], idx = [];
    const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
    let v = 0;
    for (const a of angles) {
      const ca = Math.cos(a) * 0.5, sa = Math.sin(a) * 0.5;
      p.push(-ca, 0, -sa,  ca, 0, sa,  ca * 0.7, 0.85, sa * 0.7,  -ca * 0.7, 0.85, -sa * 0.7);
      for (let k = 0; k < 4; k++) n.push(0, 1, 0);
      u.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(v, v + 1, v + 2, v, v + 2, v + 3, v, v + 2, v + 1, v, v + 3, v + 2);
      v += 4;
    }
    return { p, n, u, idx };
  }

  function buildCanopy() {
    const p = [], n = [], u = [], idx = [];
    const lat = 6, lon = 14;
    for (let y = 0; y <= lat; y++) {
      const v = y / lat;
      const phi = v * Math.PI * 0.48;
      for (let x = 0; x <= lon; x++) {
        const uu = x / lon;
        const theta = uu * Math.PI * 2;
        const nx = Math.cos(theta) * Math.sin(phi);
        const ny = Math.cos(phi);
        const nz = Math.sin(theta) * Math.sin(phi);
        p.push(nx * 1.4, ny * 0.9, nz * 0.9);
        n.push(nx, ny, nz);
        u.push(uu, v);
      }
    }
    for (let y = 0; y < lat; y++) {
      for (let x = 0; x < lon; x++) {
        const a = y * (lon + 1) + x;
        const b = a + lon + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
        idx.push(a, b, a + 1, b, a + 1, b + 1);
      }
    }
    return { p, n, u, idx };
  }

  class MeshLibrary {
    constructor() {
      this.gl = null;
      this.meshes = {};
    }

    init(gl) {
      this.gl = gl;
      const box = buildBox(1);
      const cyl = buildCylinder(12, false, 1, 1);
      const taperedLimb = buildCylinder(10, false, 1.15, 0.78);
      const taperedTorso = buildCylinder(12, false, 1.18, 0.86);
      const cone = buildCylinder(10, false, 0.05, 1);
      const openCyl = buildCylinder(24, true, 1, 1);
      const sphere = buildSphere(10, 14);
      const capsule = buildCapsule(10, 4);
      const plane = buildPlane(1);
      const canopy = buildCanopy();
      const grass = buildGrassClump();

      this.meshes.box = uploadMesh(gl, box.p, box.n, box.u, box.idx);
      this.meshes.cylinder = uploadMesh(gl, cyl.p, cyl.n, cyl.u, cyl.idx);
      this.meshes.taperedLimb = uploadMesh(gl, taperedLimb.p, taperedLimb.n, taperedLimb.u, taperedLimb.idx);
      this.meshes.taperedTorso = uploadMesh(gl, taperedTorso.p, taperedTorso.n, taperedTorso.u, taperedTorso.idx);
      this.meshes.cone = uploadMesh(gl, cone.p, cone.n, cone.u, cone.idx);
      this.meshes.openCylinder = uploadMesh(gl, openCyl.p, openCyl.n, openCyl.u, openCyl.idx);
      this.meshes.sphere = uploadMesh(gl, sphere.p, sphere.n, sphere.u, sphere.idx);
      this.meshes.capsule = uploadMesh(gl, capsule.p, capsule.n, capsule.u, capsule.idx);
      this.meshes.plane = uploadMesh(gl, plane.p, plane.n, plane.u, plane.idx);
      this.meshes.canopy = uploadMesh(gl, canopy.p, canopy.n, canopy.u, canopy.idx);
      this.meshes.grass = uploadMesh(gl, grass.p, grass.n, grass.u, grass.idx);
    }

    get(name) {
      return this.meshes[name] || this.meshes.box;
    }

    uploadCustom(positions, normals, uvs, indices) {
      return uploadMesh(this.gl, positions, normals, uvs, indices);
    }
  }

  VD.Meshes = new MeshLibrary();
})(window.VD = window.VD || {});
