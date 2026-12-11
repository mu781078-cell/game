'use strict';

(function (VD) {
  const SAVE_KEY = 'vanguard_zero_dropzone_save_v2';
  const RESUME_KEY = 'vanguard_zero_dropzone_resume_v1';

  const DEFAULT_TOUCH_LAYOUT = {
    joystick:  { x: 11, y: 74, scale: 1.0, opacity: 0.85, enabled: true },
    sprint:    { x: 11, y: 46, scale: 1.0, opacity: 0.85, enabled: true },
    fire:      { x: 86, y: 69, scale: 1.15, opacity: 0.90, enabled: true },
    fireLeft:  { x: 10, y: 31, scale: 0.90, opacity: 0.80, enabled: true },
    aim:       { x: 75, y: 77, scale: 0.95, opacity: 0.85, enabled: true },
    scope:     { x: 92, y: 47, scale: 0.95, opacity: 0.85, enabled: true },
    jump:      { x: 92, y: 59, scale: 0.95, opacity: 0.85, enabled: true },
    crouch:    { x: 83, y: 55, scale: 0.90, opacity: 0.85, enabled: true },
    prone:     { x: 75, y: 63, scale: 0.90, opacity: 0.85, enabled: true },
    reload:    { x: 76, y: 89, scale: 0.90, opacity: 0.85, enabled: true },
    grenade:   { x: 67, y: 87, scale: 0.88, opacity: 0.85, enabled: true },
    interact:  { x: 68, y: 70, scale: 0.95, opacity: 0.90, enabled: true }
  };

  const DEFAULT_DATA = {
    version: 2,
    settings: {
      graphicsQuality: 'medium', // low | mobile | medium | high | ultra
      adaptiveResolution: true,
      timeOfDay: 'day', // day | sunset | night
      fov: 68,
      mouseSensitivity: 1.0,
      touchCameraSensitivity: 1.0,
      adsSensitivity: 0.65,
      scopeSensitivity: 0.42,
      aimAssist: true,
      invertY: false,
      musicVolume: 0.45,
      sfxVolume: 0.78,
      envVolume: 0.55,
      controlMode: 'auto', // auto | desktop | mobile
      mobileControls: false,
      showFPS: true
    },
    touchLayout: JSON.parse(JSON.stringify(DEFAULT_TOUCH_LAYOUT)),
    controls: {
      forward: 'KeyW',
      backward: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      jump: 'Space',
      sprint: 'ShiftLeft',
      crouch: 'KeyC',
      prone: 'KeyZ',
      reload: 'KeyR',
      interact: 'KeyF',
      inventory: 'Tab',
      map: 'KeyM',
      grenade: 'KeyG',
      slot1: 'Digit1',
      slot2: 'Digit2',
      slot3: 'Digit3',
      slot4: 'Digit4',
      heal: 'KeyH',
      squadWheel: 'KeyT',
      pause: 'Escape'
    },
    matchConfig: {
      mode: 'solo', // solo | squad | tdm
      botCount: 35,
      aiDifficulty: 'normal',
      lootDensity: 'normal',
      safeZoneSpeed: 1.0,
      tdmKillTarget: 30,
      tdmTimeMinutes: 5,
      tdmLoadout: 'm4'
    },
    character: {
      callsign: 'VANGUARD-01',
      presetId: 0, // 0..5 (4 male + 2 female)
      outfitId: 0, // 0..4
      colorId: 0,  // 0..5
      unlockedOutfits: [0, 1, 2, 3, 4],
      unlockedColors: [0, 1, 2, 3, 4, 5]
    },
    stats: {
      matchesPlayed: 0,
      wins: 0,
      soloWins: 0,
      squadWins: 0,
      tdmWins: 0,
      kills: 0,
      damageDealt: 0,
      totalSurvivalTime: 0,
      rankPoints: 1000
    }
  };

  function deepMerge(target, source) {
    const out = Array.isArray(target) ? target.slice() : Object.assign({}, target);
    if (!source || typeof source !== 'object') return out;
    for (const k of Object.keys(source)) {
      if (source[k] && typeof source[k] === 'object' && !Array.isArray(source[k]) &&
          target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) {
        out[k] = deepMerge(target[k], source[k]);
      } else {
        out[k] = source[k];
      }
    }
    return out;
  }

  class SaveSystem {
    constructor() {
      this.data = this.load();
    }

    load() {
      try {
        const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem('vanguard_zero_dropzone_save_v1');
        if (!raw) return deepMerge(DEFAULT_DATA, {});
        return deepMerge(DEFAULT_DATA, JSON.parse(raw));
      } catch (e) {
        return deepMerge(DEFAULT_DATA, {});
      }
    }

    save() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
      } catch (e) {}
    }

    resetDefaults() {
      this.data.settings = deepMerge(DEFAULT_DATA.settings, {});
      this.data.controls = deepMerge(DEFAULT_DATA.controls, {});
      this.data.touchLayout = JSON.parse(JSON.stringify(DEFAULT_TOUCH_LAYOUT));
      this.save();
    }

    resetTouchLayout() {
      this.data.touchLayout = JSON.parse(JSON.stringify(DEFAULT_TOUCH_LAYOUT));
      this.save();
    }

    recordMatchResult(result) {
      const s = this.data.stats;
      s.matchesPlayed += 1;
      s.kills += result.kills || 0;
      s.damageDealt += Math.round(result.damage || 0);
      s.totalSurvivalTime += Math.round(result.survivalTime || 0);
      if (result.victory) {
        s.wins += 1;
        if (result.mode === 'solo') s.soloWins += 1;
        else if (result.mode === 'squad') s.squadWins += 1;
        else if (result.mode === 'tdm') s.tdmWins += 1;
        s.rankPoints += 35 + (result.kills || 0) * 4;
      } else {
        s.rankPoints = Math.max(500, s.rankPoints - 10 + (result.kills || 0) * 3);
      }
      this.save();
    }

    saveMatchSnapshot(snapshot) {
      try {
        if (!snapshot) { localStorage.removeItem(RESUME_KEY); return; }
        localStorage.setItem(RESUME_KEY, JSON.stringify(snapshot));
      } catch (e) {}
    }

    loadMatchSnapshot() {
      try {
        const raw = localStorage.getItem(RESUME_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    }

    clearMatchSnapshot() {
      try { localStorage.removeItem(RESUME_KEY); } catch (e) {}
    }
  }

  VD.DEFAULT_SAVE = DEFAULT_DATA;
  VD.DEFAULT_TOUCH_LAYOUT = DEFAULT_TOUCH_LAYOUT;
  VD.Save = new SaveSystem();
})(window.VD = window.VD || {});
