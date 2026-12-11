'use strict';

(function (VD) {
  const VS_MAIN = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec3 aNormal;
  layout(location=2) in vec2 aUV;

  uniform mat4 uModel;
  uniform mat4 uViewProj;
  uniform mat4 uLightViewProj;
  uniform vec2 uUVScale;

  out vec3 vWorldPos;
  out vec3 vNormal;
  out vec2 vUV;
  out vec4 vLightSpacePos;

  void main() {
    vec4 wp = uModel * vec4(aPos, 1.0);
    vWorldPos = wp.xyz;
    vNormal = mat3(uModel) * aNormal;
    vUV = aUV * uUVScale;
    vLightSpacePos = uLightViewProj * wp;
    gl_Position = uViewProj * wp;
  }`;

  const FS_MAIN = `#version 300 es
  precision highp float;
  in vec3 vWorldPos;
  in vec3 vNormal;
  in vec2 vUV;
  in vec4 vLightSpacePos;

  uniform sampler2D uTex;
  uniform sampler2D uShadowMap;
  uniform vec4 uColor;
  uniform vec3 uEmissive;
  uniform float uRoughness;
  uniform float uTime;
  uniform float uIsWater;
  uniform vec3 uCamPos;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyColor;
  uniform vec3 uGroundColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uUseShadows;

  out vec4 fragColor;

  float calcShadow(vec4 lsPos, vec3 norm) {
    if (uUseShadows < 0.5) return 1.0;
    vec3 proj = lsPos.xyz / lsPos.w;
    proj = proj * 0.5 + 0.5;
    if (proj.z > 1.0 || proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0) return 1.0;
    float bias = max(0.0022 * (1.0 - dot(norm, uSunDir)), 0.0007);
    float shadow = 0.0;
    vec2 texel = 1.15 / vec2(textureSize(uShadowMap, 0));
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        float d = texture(uShadowMap, proj.xy + vec2(x, y) * texel).r;
        shadow += (proj.z - bias > d) ? 0.34 : 1.0;
      }
    }
    return shadow / 9.0;
  }

  void main() {
    vec2 uv = vUV;
    vec3 N = normalize(vNormal);

    // Animated water ripples & specular reflection
    if (uIsWater > 0.5) {
      uv += vec2(uTime * 0.015, -uTime * 0.012);
      float w1 = sin(vWorldPos.x * 0.35 + uTime * 2.1) * 0.04;
      float w2 = cos(vWorldPos.z * 0.42 - uTime * 1.7) * 0.04;
      N = normalize(vec3(w1, 1.0, w2));
    }

    vec4 tex = texture(uTex, uv);
    if (tex.a * uColor.a < 0.08) discard;
    vec3 albedo = tex.rgb * uColor.rgb;
    float alpha = tex.a * uColor.a;

    vec3 L = normalize(uSunDir);
    vec3 V = normalize(uCamPos - vWorldPos);
    vec3 H = normalize(L + V);

    float ndotl = max(dot(N, L), 0.0);
    float shadow = (ndotl > 0.01) ? calcShadow(vLightSpacePos, N) : 0.48;

    // Hemisphere + subtle contact AO approximation on downward-facing surfaces
    float hemi = N.y * 0.5 + 0.5;
    float ao = mix(0.68, 1.0, clamp(hemi * 1.15, 0.0, 1.0));
    vec3 ambient = mix(uGroundColor, uSkyColor, hemi) * 0.68 * ao;
    vec3 diffuse = uSunColor * ndotl * shadow;

    // PBR-inspired Fresnel + Specular highlight
    float rough = clamp(uRoughness, 0.05, 1.0);
    float specPow = mix(96.0, 10.0, rough);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0) * (1.0 - rough) * 0.32;
    float spec = pow(max(dot(N, H), 0.0), specPow) * (1.0 - rough * 0.85) * 0.48 * shadow;

    vec3 envReflect = mix(uGroundColor, uSkyColor, 0.8) * fresnel;
    vec3 lit = albedo * (ambient + diffuse) + uSunColor * spec + envReflect + uEmissive;

    // Atmospheric distance fog
    float dist = length(uCamPos - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 1.32));
    fogFactor = clamp(fogFactor, 0.0, 1.0);
    vec3 finalCol = mix(lit, uFogColor, fogFactor);

    // Subtle ACES-style highlight rolloff
    finalCol = finalCol / (finalCol + vec3(0.18)) * 1.14;

    fragColor = vec4(clamp(finalCol, 0.0, 1.0), alpha);
  }`;

  const VS_SHADOW = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;
  uniform mat4 uModel;
  uniform mat4 uLightViewProj;
  void main() {
    gl_Position = uLightViewProj * uModel * vec4(aPos, 1.0);
  }`;

  const FS_SHADOW = `#version 300 es
  precision highp float;
  out vec4 fragColor;
  void main() { fragColor = vec4(1.0); }`;

  const VS_SKY = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;
  uniform mat4 uViewProj;
  uniform vec3 uCamPos;
  out vec3 vDir;
  void main() {
    vDir = aPos;
    vec4 wp = vec4(aPos * 1250.0 + uCamPos, 1.0);
    gl_Position = uViewProj * wp;
  }`;

  const FS_SKY = `#version 300 es
  precision highp float;
  in vec3 vDir;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uTime;
  uniform float uIsNight;
  out vec4 fragColor;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    return noise(p) * 0.55 + noise(p * 2.1) * 0.30 + noise(p * 4.3) * 0.15;
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, 0.0, 1.0);
    vec3 col = mix(uSkyHorizon, uSkyTop, pow(h, 0.52));

    float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sunAmt, 16.0) * 0.30;
    col += uSunColor * pow(sunAmt, 128.0) * 0.65;
    col += uSunColor * smoothstep(0.9986, 0.9996, sunAmt) * 1.6;

    if (d.y > 0.02) {
      vec2 cuv = d.xz / (d.y + 0.14) * 1.25 + vec2(uTime * 0.008, uTime * 0.003);
      float c = fbm(cuv);
      float cloudMask = smoothstep(0.50, 0.78, c) * smoothstep(0.02, 0.22, d.y);
      vec3 cloudBase = mix(uSkyHorizon * 1.02, vec3(0.98, 0.98, 1.0), 1.0 - uIsNight * 0.70);
      vec3 cloudLit = cloudBase + uSunColor * pow(sunAmt, 6.0) * 0.25;
      col = mix(col, cloudLit, cloudMask * 0.62);
    }

    if (uIsNight > 0.5 && d.y > 0.05) {
      float s = hash(floor(d.xz / (d.y + 0.2) * 150.0));
      if (s > 0.996) col += vec3(0.85, 0.9, 1.0) * d.y;
    }

    fragColor = vec4(col, 1.0);
  }`;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader error:', gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(p));
    }
    return p;
  }

  const QUALITY_PRESETS = {
    low:    { pixelRatio: 0.72, shadowSize: 0,    drawDist: 360, fogDensity: 0.0024, maxFoliage: 0.40, maxParticles: 60 },
    mobile: { pixelRatio: 0.88, shadowSize: 512,  drawDist: 460, fogDensity: 0.0018, maxFoliage: 0.60, maxParticles: 90 },
    medium: { pixelRatio: 1.0,  shadowSize: 1024, drawDist: 580, fogDensity: 0.0015, maxFoliage: 0.80, maxParticles: 140 },
    high:   { pixelRatio: 1.25, shadowSize: 2048, drawDist: 800, fogDensity: 0.0011, maxFoliage: 1.0,  maxParticles: 200 },
    ultra:  { pixelRatio: 1.5,  shadowSize: 2048, drawDist: 1050, fogDensity: 0.00085, maxFoliage: 1.0, maxParticles: 260 }
  };

  const ATMOSPHERES = {
    day: {
      sunDir: [0.55, 0.78, 0.35],
      sunColor: [1.08, 1.00, 0.90],
      skyTop: [0.14, 0.40, 0.78],
      skyHorizon: [0.68, 0.82, 0.95],
      ground: [0.24, 0.26, 0.22],
      fog: [0.66, 0.79, 0.90],
      isNight: 0
    },
    sunset: {
      sunDir: [-0.72, 0.28, -0.45],
      sunColor: [1.18, 0.64, 0.35],
      skyTop: [0.16, 0.22, 0.46],
      skyHorizon: [0.90, 0.48, 0.32],
      ground: [0.22, 0.17, 0.16],
      fog: [0.74, 0.46, 0.38],
      isNight: 0
    },
    night: {
      sunDir: [0.35, 0.75, -0.5],
      sunColor: [0.46, 0.56, 0.78],
      skyTop: [0.02, 0.04, 0.10],
      skyHorizon: [0.07, 0.11, 0.20],
      ground: [0.06, 0.07, 0.10],
      fog: [0.06, 0.09, 0.16],
      isNight: 1
    }
  };

  class Renderer {
    constructor() {
      this.canvas = null;
      this.gl = null;
      this.mainProg = null;
      this.shadowProg = null;
      this.skyProg = null;
      this.shadowFBO = null;
      this.shadowTex = null;
      this.shadowSize = 1024;
      this.quality = QUALITY_PRESETS.medium;
      this.adaptiveScale = 1.0;
      this.viewMat = new VD.Mat4();
      this.projMat = new VD.Mat4();
      this.viewProjMat = new VD.Mat4();
      this.lightViewMat = new VD.Mat4();
      this.lightProjMat = new VD.Mat4();
      this.lightViewProjMat = new VD.Mat4();
      this.camPos = new VD.Vec3(0, 10, 0);
      this.camForward = new VD.Vec3(0, 0, -1);
      this.frustumPlanes = [];
      this.drawCalls = 0;
      this.time = 0;
    }

    init(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
      if (!gl) {
        alert('WebGL2 is required to run Vanguard Zero: Dropzone.');
        return false;
      }
      this.gl = gl;
      this.mainProg = createProgram(gl, VS_MAIN, FS_MAIN);
      this.shadowProg = createProgram(gl, VS_SHADOW, FS_SHADOW);
      this.skyProg = createProgram(gl, VS_SKY, FS_SKY);

      this._cacheUniforms();
      VD.Textures.init(gl);
      VD.Meshes.init(gl);

      this.applySettings();
      this.resize();
      window.addEventListener('resize', () => this.resize());
      return true;
    }

    _cacheUniforms() {
      const gl = this.gl;
      const m = this.mainProg;
      this.uMain = {
        model: gl.getUniformLocation(m, 'uModel'),
        viewProj: gl.getUniformLocation(m, 'uViewProj'),
        lightViewProj: gl.getUniformLocation(m, 'uLightViewProj'),
        uvScale: gl.getUniformLocation(m, 'uUVScale'),
        tex: gl.getUniformLocation(m, 'uTex'),
        shadowMap: gl.getUniformLocation(m, 'uShadowMap'),
        color: gl.getUniformLocation(m, 'uColor'),
        emissive: gl.getUniformLocation(m, 'uEmissive'),
        roughness: gl.getUniformLocation(m, 'uRoughness'),
        time: gl.getUniformLocation(m, 'uTime'),
        isWater: gl.getUniformLocation(m, 'uIsWater'),
        camPos: gl.getUniformLocation(m, 'uCamPos'),
        sunDir: gl.getUniformLocation(m, 'uSunDir'),
        sunColor: gl.getUniformLocation(m, 'uSunColor'),
        skyColor: gl.getUniformLocation(m, 'uSkyColor'),
        groundColor: gl.getUniformLocation(m, 'uGroundColor'),
        fogColor: gl.getUniformLocation(m, 'uFogColor'),
        fogDensity: gl.getUniformLocation(m, 'uFogDensity'),
        useShadows: gl.getUniformLocation(m, 'uUseShadows')
      };
      this.uShadow = {
        model: gl.getUniformLocation(this.shadowProg, 'uModel'),
        lightViewProj: gl.getUniformLocation(this.shadowProg, 'uLightViewProj')
      };
      this.uSky = {
        viewProj: gl.getUniformLocation(this.skyProg, 'uViewProj'),
        camPos: gl.getUniformLocation(this.skyProg, 'uCamPos'),
        skyTop: gl.getUniformLocation(this.skyProg, 'uSkyTop'),
        skyHorizon: gl.getUniformLocation(this.skyProg, 'uSkyHorizon'),
        sunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
        sunColor: gl.getUniformLocation(this.skyProg, 'uSunColor'),
        time: gl.getUniformLocation(this.skyProg, 'uTime'),
        isNight: gl.getUniformLocation(this.skyProg, 'uIsNight')
      };
    }

    applySettings() {
      const qName = VD.Save.data.settings.graphicsQuality || 'medium';
      this.quality = QUALITY_PRESETS[qName] || QUALITY_PRESETS.medium;
      this.adaptiveScale = 1.0;
      this._setupShadowBuffer(this.quality.shadowSize);
      this.resize();
    }

    updateAdaptiveResolution(fps) {
      if (!VD.Save.data.settings.adaptiveResolution) {
        if (this.adaptiveScale !== 1.0) { this.adaptiveScale = 1.0; this.resize(); }
        return;
      }
      const prev = this.adaptiveScale;
      if (fps < 27 && this.adaptiveScale > 0.68) {
        this.adaptiveScale = Math.max(0.68, this.adaptiveScale - 0.08);
      } else if (fps > 52 && this.adaptiveScale < 1.0) {
        this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.05);
      }
      if (Math.abs(prev - this.adaptiveScale) > 0.02) this.resize();
    }

    _setupShadowBuffer(size) {
      const gl = this.gl;
      if (this.shadowFBO) { gl.deleteFramebuffer(this.shadowFBO); this.shadowFBO = null; }
      if (this.shadowTex) { gl.deleteTexture(this.shadowTex); this.shadowTex = null; }
      this.shadowSize = size;
      if (size <= 0) return;

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      this.shadowFBO = fbo;
      this.shadowTex = tex;
    }

    resize() {
      if (!this.canvas) return;
      const pr = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio) * this.adaptiveScale;
      const w = Math.max(320, Math.floor(window.innerWidth * pr));
      const h = Math.max(200, Math.floor(window.innerHeight * pr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    setCamera(eye, target, fovDeg = 68, near = 0.2, far = 1400) {
      this.camPos.copy(eye);
      VD.Vec3.sub(target, eye, this.camForward).normalize();
      const aspect = this.canvas.width / Math.max(1, this.canvas.height);
      this.viewMat.lookAt(eye, target, new VD.Vec3(0, 1, 0));
      this.projMat.perspective(fovDeg * VD.MathUtils.DEG2RAD, aspect, near, far);
      VD.Mat4.multiply(this.projMat, this.viewMat, this.viewProjMat);
      this._extractFrustumPlanes(this.viewProjMat.m);
    }

    _extractFrustumPlanes(m) {
      const p = [
        [m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]],
        [m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]],
        [m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]],
        [m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]],
        [m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]],
        [m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]]
      ];
      for (let i = 0; i < 6; i++) {
        const l = Math.hypot(p[i][0], p[i][1], p[i][2]) || 1;
        p[i][0] /= l; p[i][1] /= l; p[i][2] /= l; p[i][3] /= l;
      }
      this.frustumPlanes = p;
    }

    isSphereVisible(x, y, z, radius, maxDist = this.quality.drawDist) {
      const dx = x - this.camPos.x;
      const dy = y - this.camPos.y;
      const dz = z - this.camPos.z;
      if (dx * dx + dy * dy + dz * dz > (maxDist + radius) * (maxDist + radius)) return false;
      for (let i = 0; i < 6; i++) {
        const pl = this.frustumPlanes[i];
        if (pl[0] * x + pl[1] * y + pl[2] * z + pl[3] < -radius) return false;
      }
      return true;
    }

    renderFrame(dt, renderCallback) {
      this.time += dt;
      this.drawCalls = 0;
      const gl = this.gl;
      const atm = ATMOSPHERES[VD.Save.data.settings.timeOfDay] || ATMOSPHERES.day;
      const sLen = Math.hypot(atm.sunDir[0], atm.sunDir[1], atm.sunDir[2]);
      const sx = atm.sunDir[0] / sLen, sy = atm.sunDir[1] / sLen, sz = atm.sunDir[2] / sLen;

      const snap = 2.0;
      const cx = Math.floor(this.camPos.x / snap) * snap;
      const cz = Math.floor(this.camPos.z / snap) * snap;
      const cy = Math.floor(this.camPos.y / snap) * snap;
      const lightEye = new VD.Vec3(cx + sx * 220, cy + sy * 220, cz + sz * 220);
      const lightTarget = new VD.Vec3(cx, cy, cz);
      this.lightViewMat.lookAt(lightEye, lightTarget, new VD.Vec3(0, 1, 0));
      this.lightProjMat.ortho(-140, 140, -140, 140, 10, 480);
      VD.Mat4.multiply(this.lightProjMat, this.lightViewMat, this.lightViewProjMat);

      if (this.shadowSize > 0 && this.shadowFBO) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
        gl.viewport(0, 0, this.shadowSize, this.shadowSize);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.FRONT);
        gl.useProgram(this.shadowProg);
        gl.uniformMatrix4fv(this.uShadow.lightViewProj, false, this.lightViewProjMat.m);
        this._pass = 'shadow';
        renderCallback(this, 'shadow');
        gl.cullFace(gl.BACK);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(atm.fog[0], atm.fog[1], atm.fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);

      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(this.skyProg);
      gl.uniformMatrix4fv(this.uSky.viewProj, false, this.viewProjMat.m);
      gl.uniform3f(this.uSky.camPos, this.camPos.x, this.camPos.y, this.camPos.z);
      gl.uniform3fv(this.uSky.skyTop, atm.skyTop);
      gl.uniform3fv(this.uSky.skyHorizon, atm.skyHorizon);
      gl.uniform3f(this.uSky.sunDir, sx, sy, sz);
      gl.uniform3fv(this.uSky.sunColor, atm.sunColor);
      gl.uniform1f(this.uSky.time, this.time);
      gl.uniform1f(this.uSky.isNight, atm.isNight);
      const skyBox = VD.Meshes.get('box');
      gl.bindVertexArray(skyBox.vao);
      gl.drawElements(gl.TRIANGLES, skyBox.count, skyBox.indexType, 0);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);

      gl.useProgram(this.mainProg);
      gl.uniformMatrix4fv(this.uMain.viewProj, false, this.viewProjMat.m);
      gl.uniformMatrix4fv(this.uMain.lightViewProj, false, this.lightViewProjMat.m);
      gl.uniform1f(this.uMain.time, this.time);
      gl.uniform3f(this.uMain.camPos, this.camPos.x, this.camPos.y, this.camPos.z);
      gl.uniform3f(this.uMain.sunDir, sx, sy, sz);
      gl.uniform3fv(this.uMain.sunColor, atm.sunColor);
      gl.uniform3fv(this.uMain.skyColor, atm.skyHorizon);
      gl.uniform3fv(this.uMain.groundColor, atm.ground);
      gl.uniform3fv(this.uMain.fogColor, atm.fog);
      gl.uniform1f(this.uMain.fogDensity, this.quality.fogDensity);
      gl.uniform1f(this.uMain.useShadows, this.shadowSize > 0 ? 1.0 : 0.0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex || VD.Textures.get('white'));
      gl.uniform1i(this.uMain.shadowMap, 1);

      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(this.uMain.tex, 0);

      this._pass = 'opaque';
      renderCallback(this, 'opaque');

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      this._pass = 'transparent';
      renderCallback(this, 'transparent');
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
    }

    drawMesh(mesh, modelMat, textureName = 'white', color = [1, 1, 1, 1], uvScale = [1, 1], roughness = 0.75, emissive = [0, 0, 0]) {
      const gl = this.gl;
      if (!mesh) return;
      this.drawCalls++;
      if (this._pass === 'shadow') {
        gl.uniformMatrix4fv(this.uShadow.model, false, modelMat.m);
        gl.bindVertexArray(mesh.vao);
        gl.drawElements(gl.TRIANGLES, mesh.count, mesh.indexType, 0);
        return;
      }
      gl.bindTexture(gl.TEXTURE_2D, VD.Textures.get(textureName));
      gl.uniformMatrix4fv(this.uMain.model, false, modelMat.m);
      gl.uniform2f(this.uMain.uvScale, uvScale[0], uvScale[1]);
      gl.uniform4f(this.uMain.color, color[0], color[1], color[2], color[3] !== undefined ? color[3] : 1);
      gl.uniform3f(this.uMain.emissive, emissive[0], emissive[1], emissive[2]);
      gl.uniform1f(this.uMain.roughness, roughness);
      gl.uniform1f(this.uMain.isWater, textureName === 'water' ? 1.0 : 0.0);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, mesh.indexType, 0);
    }
  }

  VD.Renderer = new Renderer();
})(window.VD = window.VD || {});
