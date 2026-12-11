'use strict';

(function (VD) {
  class AudioSystem {
    constructor() {
      this.ctx = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.envGain = null;
      this.noiseBuf = null;
      this.musicTimer = null;
      this.musicPlaying = false;
      this.planeNode = null;
      this.windNode = null;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.envGain = this.ctx.createGain();

      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.envGain.connect(this.ctx.destination);

      // Shared white noise buffer for gunshots, explosions, wind, footsteps
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 2, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      this.applyVolumes();
    }

    applyVolumes() {
      if (!this.ctx) return;
      const s = VD.Save.data.settings;
      const t = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(s.musicVolume, t, 0.04);
      this.sfxGain.gain.setTargetAtTime(s.sfxVolume, t, 0.04);
      this.envGain.gain.setTargetAtTime(s.envVolume, t, 0.04);
    }

    _distAtten(dist, maxDist = 140) {
      if (dist === undefined || dist === null) return 1;
      if (dist >= maxDist) return 0;
      const k = 1 - dist / maxDist;
      return k * k;
    }

    playUIClick() {
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, t);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.05);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(t); osc.stop(t + 0.06);
    }

    playGunshot(weaponId, dist = 0) {
      if (!this.ctx) return;
      const att = this._distAtten(dist, 180);
      if (att <= 0.02) return;
      const t = this.ctx.currentTime;

      const isSniper = weaponId === 'awm' || weaponId === 'mk14';
      const isShotgun = weaponId === 'm870' || weaponId === 'aa12';
      const isSMG = weaponId === 'mp5' || weaponId === 'ump';
      const isPistol = weaponId === 'p19' || weaponId === 'de50';

      // Noise crack
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isSniper ? 950 : isSMG ? 1900 : isShotgun ? 720 : 1400, t);
      filter.Q.value = isSniper ? 0.7 : 1.1;

      const ng = this.ctx.createGain();
      const dur = isSniper ? 0.34 : isShotgun ? 0.28 : isSMG ? 0.11 : 0.17;
      ng.gain.setValueAtTime((isSniper ? 0.9 : isShotgun ? 0.85 : 0.55) * att, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(filter); filter.connect(ng); ng.connect(this.sfxGain);
      src.start(t); src.stop(t + dur + 0.02);

      // Low body punch
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = isPistol ? 'triangle' : 'sawtooth';
      const f0 = isSniper ? 175 : isShotgun ? 140 : isSMG ? 250 : 210;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + dur * 0.75);
      og.gain.setValueAtTime(0.45 * att, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.8);
      osc.connect(og); og.connect(this.sfxGain);
      osc.start(t); osc.stop(t + dur);
    }

    playReload() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      [0, 0.25, 0.6].forEach((offset, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(320 + i * 180, t + offset);
        osc.frequency.exponentialRampToValueAtTime(120, t + offset + 0.05);
        g.gain.setValueAtTime(0.14, t + offset);
        g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.06);
        osc.connect(g); g.connect(this.sfxGain);
        osc.start(t + offset); osc.stop(t + offset + 0.07);
      });
    }

    playHitmarker(headshot = false) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(headshot ? 1450 : 920, t);
      osc.frequency.exponentialRampToValueAtTime(headshot ? 1950 : 480, t + 0.07);
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(t); osc.stop(t + 0.09);
    }

    playImpact(dist = 0) {
      if (!this.ctx) return;
      const att = this._distAtten(dist, 90);
      if (att <= 0.03) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 950;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22 * att, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t); src.stop(t + 0.09);
    }

    playExplosion(dist = 0) {
      if (!this.ctx) return;
      const att = this._distAtten(dist, 240);
      if (att <= 0.02) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(650, t);
      f.frequency.exponentialRampToValueAtTime(85, t + 0.9);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(1.0 * att, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t); src.stop(t + 1.1);
    }

    playFootstep(surface = 'grass', dist = 0) {
      if (!this.ctx) return;
      const att = this._distAtten(dist, 32);
      if (att <= 0.04) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = surface === 'concrete' || surface === 'asphalt' ? 700 : 380;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11 * att, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      src.connect(f); f.connect(g); g.connect(this.envGain);
      src.start(t); src.stop(t + 0.08);
    }

    playPickup() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(760, t + 0.09);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(t); osc.stop(t + 0.12);
    }

    playParachuteOpen() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(240, t);
      f.frequency.exponentialRampToValueAtTime(750, t + 0.25);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.45, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t); src.stop(t + 0.38);
    }

    setPlaneAmbient(active) {
      if (!this.ctx) return;
      if (active && !this.planeNode) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 68;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 180;
        g.gain.value = 0.22;
        osc.connect(f); f.connect(g); g.connect(this.envGain);
        osc.start();
        this.planeNode = { osc, g };
      } else if (!active && this.planeNode) {
        try { this.planeNode.osc.stop(); } catch (e) {}
        this.planeNode = null;
      }
    }

    setWindAmbient(intensity) {
      if (!this.ctx) return;
      if (intensity > 0.05) {
        if (!this.windNode) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuf;
          src.loop = true;
          const f = this.ctx.createBiquadFilter();
          f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = 0.8;
          const g = this.ctx.createGain();
          g.gain.value = 0;
          src.connect(f); f.connect(g); g.connect(this.envGain);
          src.start();
          this.windNode = { src, g, f };
        }
        this.windNode.g.gain.setTargetAtTime(intensity * 0.26, this.ctx.currentTime, 0.08);
        this.windNode.f.frequency.setTargetAtTime(260 + intensity * 460, this.ctx.currentTime, 0.1);
      } else if (this.windNode) {
        this.windNode.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
    }

    startLobbyMusic() {
      this.init();
      if (!this.ctx || this.musicPlaying) return;
      this.musicPlaying = true;
      const notes = [110, 130.8, 146.8, 164.8, 146.8, 130.8, 110, 98];
      let step = 0;
      const tick = () => {
        if (!this.musicPlaying || !this.ctx) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(notes[step % notes.length], t);
        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
        osc.connect(g); g.connect(this.musicGain);
        osc.start(t); osc.stop(t + 0.5);
        step++;
        this.musicTimer = setTimeout(tick, 520);
      };
      tick();
    }

    stopLobbyMusic() {
      this.musicPlaying = false;
      if (this.musicTimer) { clearTimeout(this.musicTimer); this.musicTimer = null; }
    }

    playMatchStinger(victory) {
      if (!this.ctx) return;
      const chord = victory ? [261.6, 329.6, 392.0, 523.2] : [220, 207.6, 174.6, 146.8];
      chord.forEach((freq, i) => {
        const t = this.ctx.currentTime + i * 0.14;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.24, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
        osc.connect(g); g.connect(this.musicGain);
        osc.start(t); osc.stop(t + 0.85);
      });
    }
  }

  VD.Audio = new AudioSystem();
})(window.VD = window.VD || {});
