'use strict';

(function (VD) {
  const MathUtils = {
    DEG2RAD: Math.PI / 180,
    RAD2DEG: 180 / Math.PI,
    clamp(v, min, max) { return v < min ? min : (v > max ? max : v); },
    lerp(a, b, t) { return a + (b - a) * t; },
    smoothstep(edge0, edge1, x) {
      const t = MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
      return t * t * (3 - 2 * t);
    },
    lerpAngle(a, b, t) {
      let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return a + diff * t;
    },
    angleDiff(a, b) {
      let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return diff;
    },
    rand(min = 0, max = 1) { return min + Math.random() * (max - min); },
    randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); },
    hash2D(x, y, seed = 1337) {
      let h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
      return h - Math.floor(h);
    },
    noise2D(x, y, seed = 1337) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const u = xf * xf * (3 - 2 * xf);
      const v = yf * yf * (3 - 2 * yf);
      const a = MathUtils.hash2D(xi, yi, seed);
      const b = MathUtils.hash2D(xi + 1, yi, seed);
      const c = MathUtils.hash2D(xi, yi + 1, seed);
      const d = MathUtils.hash2D(xi + 1, yi + 1, seed);
      return MathUtils.lerp(MathUtils.lerp(a, b, u), MathUtils.lerp(c, d, u), v);
    },
    fbm2D(x, y, octaves = 4, seed = 1337) {
      let value = 0;
      let amp = 0.5;
      let freq = 1;
      let norm = 0;
      for (let i = 0; i < octaves; i++) {
        value += amp * MathUtils.noise2D(x * freq, y * freq, seed + i * 31);
        norm += amp;
        amp *= 0.5;
        freq *= 2.02;
      }
      return value / norm;
    }
  };

  class Vec3 {
    constructor(x = 0, y = 0, z = 0) {
      this.x = x; this.y = y; this.z = z;
    }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new Vec3(this.x, this.y, this.z); }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    scale(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    addScaled(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
    cross(v) {
      const x = this.y * v.z - this.z * v.y;
      const y = this.z * v.x - this.x * v.z;
      const z = this.x * v.y - this.y * v.x;
      this.x = x; this.y = y; this.z = z;
      return this;
    }
    lenSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
    len() { return Math.sqrt(this.lenSq()); }
    distSq(v) {
      const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z;
      return dx * dx + dy * dy + dz * dz;
    }
    dist(v) { return Math.sqrt(this.distSq(v)); }
    distXZ(v) {
      const dx = this.x - v.x, dz = this.z - v.z;
      return Math.sqrt(dx * dx + dz * dz);
    }
    normalize() {
      const l = this.len();
      if (l > 1e-6) { const inv = 1 / l; this.x *= inv; this.y *= inv; this.z *= inv; }
      return this;
    }
    lerp(v, t) {
      this.x += (v.x - this.x) * t;
      this.y += (v.y - this.y) * t;
      this.z += (v.z - this.z) * t;
      return this;
    }
    static add(a, b, out = new Vec3()) { return out.set(a.x + b.x, a.y + b.y, a.z + b.z); }
    static sub(a, b, out = new Vec3()) { return out.set(a.x - b.x, a.y - b.y, a.z - b.z); }
    static cross(a, b, out = new Vec3()) {
      return out.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
    }
  }

  class Mat4 {
    constructor() {
      this.m = new Float32Array(16);
      this.identity();
    }
    identity() {
      const m = this.m;
      m[0] = 1; m[1] = 0; m[2] = 0; m[3] = 0;
      m[4] = 0; m[5] = 1; m[6] = 0; m[7] = 0;
      m[8] = 0; m[9] = 0; m[10] = 1; m[11] = 0;
      m[12] = 0; m[13] = 0; m[14] = 0; m[15] = 1;
      return this;
    }
    copy(other) { this.m.set(other.m); return this; }
    multiply(b) {
      const a = this.m, bm = b.m;
      const out = new Float32Array(16);
      for (let col = 0; col < 4; col++) {
        const b0 = bm[col * 4], b1 = bm[col * 4 + 1], b2 = bm[col * 4 + 2], b3 = bm[col * 4 + 3];
        out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
        out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
        out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
        out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
      }
      this.m.set(out);
      return this;
    }
    static multiply(a, b, out = new Mat4()) {
      const am = a.m, bm = b.m, om = out.m;
      for (let col = 0; col < 4; col++) {
        const b0 = bm[col * 4], b1 = bm[col * 4 + 1], b2 = bm[col * 4 + 2], b3 = bm[col * 4 + 3];
        om[col * 4] = am[0] * b0 + am[4] * b1 + am[8] * b2 + am[12] * b3;
        om[col * 4 + 1] = am[1] * b0 + am[5] * b1 + am[9] * b2 + am[13] * b3;
        om[col * 4 + 2] = am[2] * b0 + am[6] * b1 + am[10] * b2 + am[14] * b3;
        om[col * 4 + 3] = am[3] * b0 + am[7] * b1 + am[11] * b2 + am[15] * b3;
      }
      return out;
    }
    translate(x, y, z) {
      const m = this.m;
      m[12] += m[0] * x + m[4] * y + m[8] * z;
      m[13] += m[1] * x + m[5] * y + m[9] * z;
      m[14] += m[2] * x + m[6] * y + m[10] * z;
      m[15] += m[3] * x + m[7] * y + m[11] * z;
      return this;
    }
    scale(x, y, z) {
      const m = this.m;
      m[0] *= x; m[1] *= x; m[2] *= x; m[3] *= x;
      m[4] *= y; m[5] *= y; m[6] *= y; m[7] *= y;
      m[8] *= z; m[9] *= z; m[10] *= z; m[11] *= z;
      return this;
    }
    rotateX(rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      const m = this.m;
      const m4 = m[4], m5 = m[5], m6 = m[6], m7 = m[7];
      const m8 = m[8], m9 = m[9], m10 = m[10], m11 = m[11];
      m[4] = m4 * c + m8 * s; m[5] = m5 * c + m9 * s; m[6] = m6 * c + m10 * s; m[7] = m7 * c + m11 * s;
      m[8] = m8 * c - m4 * s; m[9] = m9 * c - m5 * s; m[10] = m10 * c - m6 * s; m[11] = m11 * c - m7 * s;
      return this;
    }
    rotateY(rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      const m = this.m;
      const m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3];
      const m8 = m[8], m9 = m[9], m10 = m[10], m11 = m[11];
      m[0] = m0 * c - m8 * s; m[1] = m1 * c - m9 * s; m[2] = m2 * c - m10 * s; m[3] = m3 * c - m11 * s;
      m[8] = m0 * s + m8 * c; m[9] = m1 * s + m9 * c; m[10] = m2 * s + m10 * c; m[11] = m3 * s + m11 * c;
      return this;
    }
    rotateZ(rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      const m = this.m;
      const m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3];
      const m4 = m[4], m5 = m[5], m6 = m[6], m7 = m[7];
      m[0] = m0 * c + m4 * s; m[1] = m1 * c + m5 * s; m[2] = m2 * c + m6 * s; m[3] = m3 * c + m7 * s;
      m[4] = m4 * c - m0 * s; m[5] = m5 * c - m1 * s; m[6] = m6 * c - m2 * s; m[7] = m7 * c - m3 * s;
      return this;
    }
    setTRS(pos, rotEuler, scl) {
      this.identity();
      this.translate(pos.x, pos.y, pos.z);
      if (rotEuler.y) this.rotateY(rotEuler.y);
      if (rotEuler.x) this.rotateX(rotEuler.x);
      if (rotEuler.z) this.rotateZ(rotEuler.z);
      if (scl.x !== 1 || scl.y !== 1 || scl.z !== 1) this.scale(scl.x, scl.y, scl.z);
      return this;
    }
    perspective(fovRad, aspect, near, far) {
      const f = 1.0 / Math.tan(fovRad * 0.5);
      const nf = 1 / (near - far);
      const m = this.m;
      m.fill(0);
      m[0] = f / aspect;
      m[5] = f;
      m[10] = (far + near) * nf;
      m[11] = -1;
      m[14] = 2 * far * near * nf;
      return this;
    }
    ortho(left, right, bottom, top, near, far) {
      const lr = 1 / (left - right);
      const bt = 1 / (bottom - top);
      const nf = 1 / (near - far);
      const m = this.m;
      m.fill(0);
      m[0] = -2 * lr;
      m[5] = -2 * bt;
      m[10] = 2 * nf;
      m[12] = (left + right) * lr;
      m[13] = (top + bottom) * bt;
      m[14] = (far + near) * nf;
      m[15] = 1;
      return this;
    }
    lookAt(eye, target, up) {
      let zx = eye.x - target.x, zy = eye.y - target.y, zz = eye.z - target.z;
      let len = Math.hypot(zx, zy, zz);
      if (len < 1e-6) { zz = 1; } else { zx /= len; zy /= len; zz /= len; }
      let xx = up.y * zz - up.z * zy;
      let xy = up.z * zx - up.x * zz;
      let xz = up.x * zy - up.y * zx;
      len = Math.hypot(xx, xy, xz);
      if (len < 1e-6) { xx = 1; xy = 0; xz = 0; } else { xx /= len; xy /= len; xz /= len; }
      const yx = zy * xz - zz * xy;
      const yy = zz * xx - zx * xz;
      const yz = zx * xy - zy * xx;
      const m = this.m;
      m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
      m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
      m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
      m[12] = -(xx * eye.x + xy * eye.y + xz * eye.z);
      m[13] = -(yx * eye.x + yy * eye.y + yz * eye.z);
      m[14] = -(zx * eye.x + zy * eye.y + zz * eye.z);
      m[15] = 1;
      return this;
    }
  }

  function intersectRayAABB(ox, oy, oz, dx, dy, dz, minX, minY, minZ, maxX, maxY, maxZ, maxDist) {
    let tmin = 0;
    let tmax = maxDist;
    // X slab
    if (Math.abs(dx) < 1e-8) {
      if (ox < minX || ox > maxX) return -1;
    } else {
      const inv = 1 / dx;
      let t1 = (minX - ox) * inv;
      let t2 = (maxX - ox) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    // Y slab
    if (Math.abs(dy) < 1e-8) {
      if (oy < minY || oy > maxY) return -1;
    } else {
      const inv = 1 / dy;
      let t1 = (minY - oy) * inv;
      let t2 = (maxY - oy) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    // Z slab
    if (Math.abs(dz) < 1e-8) {
      if (oz < minZ || oz > maxZ) return -1;
    } else {
      const inv = 1 / dz;
      let t1 = (minZ - oz) * inv;
      let t2 = (maxZ - oz) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    return tmin >= 0 && tmin <= maxDist ? tmin : -1;
  }

  function intersectRaySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r, maxDist) {
    const fx = ox - cx, fy = oy - cy, fz = oz - cz;
    const b = 2 * (fx * dx + fy * dy + fz * dz);
    const c = fx * fx + fy * fy + fz * fz - r * r;
    let disc = b * b - 4 * c;
    if (disc < 0) return -1;
    disc = Math.sqrt(disc);
    const t1 = (-b - disc) * 0.5;
    if (t1 >= 0 && t1 <= maxDist) return t1;
    const t2 = (-b + disc) * 0.5;
    if (t2 >= 0 && t2 <= maxDist) return t2;
    return -1;
  }

  VD.MathUtils = MathUtils;
  VD.Vec3 = Vec3;
  VD.Mat4 = Mat4;
  VD.intersectRayAABB = intersectRayAABB;
  VD.intersectRaySphere = intersectRaySphere;
})(window.VD = window.VD || {});
