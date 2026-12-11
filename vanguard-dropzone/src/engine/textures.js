'use strict';

(function (VD) {
  class TextureLibrary {
    constructor() {
      this.gl = null;
      this.textures = {};
    }

    init(gl) {
      this.gl = gl;
      this.textures.white = this._createSolid([255, 255, 255, 255]);
      this.textures.grass = this._genGrassTex(256);
      this.textures.sand = this._genNoiseTex(256, [202, 174, 124], [174, 144, 94], 16, true);
      this.textures.rock = this._genNoiseTex(256, [122, 122, 118], [76, 76, 74], 26, true);
      this.textures.concrete = this._genConcreteTex(256);
      this.textures.asphalt = this._genAsphaltTex(256);
      this.textures.brick = this._genBrickTex(256);
      this.textures.wood = this._genWoodTex(256);
      this.textures.container = this._genCorrugatedTex(256);
      this.textures.metal = this._genBrushedMetalTex(128);
      this.textures.bark = this._genWoodTex(128, [82, 58, 38], [50, 35, 22]);
      this.textures.foliage = this._genFoliageTex(128);
      this.textures.grassBlade = this._genGrassBladeTex(128);
      this.textures.water = this._genWaterTex(256);
      this.textures.camo = this._genCamoTex(256);
      this.textures.fabric = this._genFabricTex(128);
      this.textures.kevlar = this.textures.fabric;
      this.textures.runway = this._genRunwayTex(256);
    }

    get(name) {
      return this.textures[name] || this.textures.white;
    }

    _uploadCanvas(canvas, repeat = true) {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return tex;
    }

    _createSolid(rgba) {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return tex;
    }

    _makeCanvas(size) {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      return c;
    }

    _genGrassTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const d = img.data;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const n = VD.MathUtils.fbm2D((x / size) * 8, (y / size) * 8, 4, 41);
          const grain = (Math.random() - 0.5) * 20;
          const idx = (y * size + x) * 4;
          d[idx] = VD.MathUtils.clamp(VD.MathUtils.lerp(56, 86, n) + grain, 0, 255);
          d[idx + 1] = VD.MathUtils.clamp(VD.MathUtils.lerp(88, 122, n) + grain, 0, 255);
          d[idx + 2] = VD.MathUtils.clamp(VD.MathUtils.lerp(42, 62, n) + grain, 0, 255);
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      // Fine blade strokes
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(98,136,64,0.28)' : 'rgba(38,68,28,0.28)';
        ctx.fillRect(Math.random() * size, Math.random() * size, 1.5, 4);
      }
      return this._uploadCanvas(c, true);
    }

    _genGrassBladeTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      for (let i = 0; i < 18; i++) {
        const x = (i / 17) * size;
        const h = size * (0.55 + Math.random() * 0.4);
        ctx.strokeStyle = i % 2 === 0 ? '#5c8c3e' : '#3d6b29';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x, size);
        ctx.quadraticCurveTo(x + (Math.random() - 0.5) * 14, size - h * 0.6, x + (Math.random() - 0.5) * 18, size - h);
        ctx.stroke();
      }
      return this._uploadCanvas(c, false);
    }

    _genFoliageTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#2d5a27';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#477d37' : i % 3 === 1 ? '#244a1f' : '#5e9644';
        ctx.beginPath();
        ctx.ellipse(Math.random() * size, Math.random() * size, 6, 3.5, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      return this._uploadCanvas(c, true);
    }

    _genBrushedMetalTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#6f7780';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y++) {
        const v = 96 + Math.floor(Math.random() * 34);
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.32)`;
        ctx.fillRect(0, y, size, 1);
      }
      return this._uploadCanvas(c, true);
    }

    _genFabricTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#b8bcc2';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      for (let y = 0; y < size; y += 3) ctx.fillRect(0, y, size, 1);
      for (let x = 0; x < size; x += 3) ctx.fillRect(x, 0, 1, size);
      return this._uploadCanvas(c, true);
    }

    _genNoiseTex(size, c1, c2, speck, tile) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const d = img.data;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const n = VD.MathUtils.fbm2D((x / size) * 8, (y / size) * 8, 3, 41);
          const grain = (Math.random() - 0.5) * speck;
          const idx = (y * size + x) * 4;
          d[idx] = VD.MathUtils.clamp(VD.MathUtils.lerp(c1[0], c2[0], n) + grain, 0, 255);
          d[idx + 1] = VD.MathUtils.clamp(VD.MathUtils.lerp(c1[1], c2[1], n) + grain, 0, 255);
          d[idx + 2] = VD.MathUtils.clamp(VD.MathUtils.lerp(c1[2], c2[2], n) + grain, 0, 255);
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return this._uploadCanvas(c, tile);
    }

    _genConcreteTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#9aa0a4';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 2200; i++) {
        const v = 132 + Math.floor(Math.random() * 44);
        ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
        ctx.fillRect(Math.random() * size, Math.random() * size, 3, 3);
      }
      ctx.strokeStyle = 'rgba(50,54,60,0.32)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, size - 2, size - 2);
      ctx.beginPath();
      ctx.moveTo(0, size / 2); ctx.lineTo(size, size / 2);
      ctx.moveTo(size / 2, 0); ctx.lineTo(size / 2, size);
      ctx.stroke();
      return this._uploadCanvas(c, true);
    }

    _genAsphaltTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#2d3136';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 2800; i++) {
        const v = 34 + Math.floor(Math.random() * 32);
        ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
        ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
      }
      ctx.fillStyle = 'rgba(232,188,72,0.82)';
      ctx.fillRect(size * 0.48, 8, size * 0.04, size * 0.36);
      ctx.fillRect(size * 0.48, size * 0.56, size * 0.04, size * 0.36);
      return this._uploadCanvas(c, true);
    }

    _genRunwayTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#2a2e33';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 2000; i++) {
        const v = 34 + Math.floor(Math.random() * 24);
        ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
        ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
      }
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(10, 0, 8, size);
      ctx.fillRect(size - 18, 0, 8, size);
      ctx.fillRect(size * 0.47, 16, size * 0.06, size * 0.34);
      ctx.fillRect(size * 0.47, size * 0.58, size * 0.06, size * 0.34);
      return this._uploadCanvas(c, true);
    }

    _genBrickTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#8b7e74';
      ctx.fillRect(0, 0, size, size);
      const rows = 8, cols = 4;
      const bw = size / cols, bh = size / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const shade = 120 + Math.floor(Math.random() * 34);
          ctx.fillStyle = `rgb(${shade + 26}, ${shade - 8}, ${shade - 22})`;
          ctx.fillRect(col * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
        }
      }
      return this._uploadCanvas(c, true);
    }

    _genWoodTex(size, c1 = [132, 92, 54], c2 = [96, 64, 36]) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = `rgb(${c1[0]},${c1[1]},${c1[2]})`;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 3) {
        const t = Math.sin(y * 0.14) * 0.5 + 0.5;
        ctx.fillStyle = `rgba(${c2[0]},${c2[1]},${c2[2]},${0.25 + t * 0.35})`;
        ctx.fillRect(0, y, size, 2);
      }
      ctx.strokeStyle = 'rgba(40,25,12,0.35)';
      ctx.lineWidth = 2;
      for (let x = 0; x < size; x += size / 4) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, size); ctx.stroke();
      }
      return this._uploadCanvas(c, true);
    }

    _genCorrugatedTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      for (let x = 0; x < size; x += 8) {
        ctx.fillStyle = '#dcdcdc';
        ctx.fillRect(x, 0, 4, size);
        ctx.fillStyle = '#9aa2aa';
        ctx.fillRect(x + 4, 0, 4, size);
      }
      ctx.strokeStyle = 'rgba(40,40,40,0.28)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, size - 4, size - 4);
      return this._uploadCanvas(c, true);
    }

    _genWaterTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#185470';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 800; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(110,198,232,0.22)' : 'rgba(12,42,62,0.26)';
        ctx.fillRect(Math.random() * size, Math.random() * size, 22, 3);
      }
      return this._uploadCanvas(c, true);
    }

    _genCamoTex(size) {
      const c = this._makeCanvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#4e5d42';
      ctx.fillRect(0, 0, size, size);
      const colors = ['#38422f', '#6b7556', '#2b3026', '#837d60'];
      for (let i = 0; i < 54; i++) {
        ctx.fillStyle = colors[i % colors.length];
        ctx.beginPath();
        ctx.ellipse(Math.random() * size, Math.random() * size, 16 + Math.random() * 28, 10 + Math.random() * 18, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      return this._uploadCanvas(c, true);
    }
  }

  VD.Textures = new TextureLibrary();
})(window.VD = window.VD || {});
