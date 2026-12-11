'use strict';

(function (VD) {
  const RARITIES = {
    common:    { name: 'Common',    color: '#9ca3af', rgb: [0.65, 0.68, 0.72], mult: 1.00 },
    uncommon:  { name: 'Uncommon',  color: '#4ade80', rgb: [0.30, 0.85, 0.45], mult: 1.06 },
    rare:      { name: 'Rare',      color: '#38bdf8', rgb: [0.22, 0.72, 0.96], mult: 1.12 },
    epic:      { name: 'Epic',      color: '#c084fc', rgb: [0.75, 0.48, 0.98], mult: 1.18 },
    legendary: { name: 'Legendary', color: '#fbbf24', rgb: [0.98, 0.74, 0.16], mult: 1.26 }
  };

  const WEAPONS = {
    vx47: {
      id: 'vx47', name: 'VX-47 Rifle', short: 'VX-47', category: 'ar', slotType: 'primary',
      ammoType: '7.62mm', damage: 34, headshotMult: 1.9, fireRate: 0.105, magSize: 30, reloadTime: 2.1,
      spread: 0.022, adsSpread: 0.006, recoil: 0.032, range: 260, pellets: 1, auto: true,
      fovZoom: 48, moveMult: 0.94, color: [0.36, 0.28, 0.22], barrelLen: 0.65, desc: 'Hard-hitting 7.62mm assault rifle'
    },
    m4: {
      id: 'm4', name: 'M4-Tactical', short: 'M4-TAC', category: 'ar', slotType: 'primary',
      ammoType: '5.56mm', damage: 28, headshotMult: 1.85, fireRate: 0.088, magSize: 30, reloadTime: 1.9,
      spread: 0.016, adsSpread: 0.004, recoil: 0.021, range: 270, pellets: 1, auto: true,
      fovZoom: 46, moveMult: 0.96, color: [0.22, 0.24, 0.26], barrelLen: 0.62, desc: 'Balanced low-recoil 5.56mm carbine'
    },
    scar: {
      id: 'scar', name: 'SCAR-V Heavy', short: 'SCAR-V', category: 'ar', slotType: 'primary',
      ammoType: '5.56mm', damage: 31, headshotMult: 1.9, fireRate: 0.098, magSize: 30, reloadTime: 2.0,
      spread: 0.015, adsSpread: 0.0038, recoil: 0.023, range: 280, pellets: 1, auto: true,
      fovZoom: 45, moveMult: 0.95, color: [0.68, 0.58, 0.42], barrelLen: 0.64, desc: 'Modular precision assault rifle'
    },
    awm: {
      id: 'awm', name: 'AWM-98 Bolt', short: 'AWM-98', category: 'sniper', slotType: 'primary',
      ammoType: '.300 Mag', damage: 96, headshotMult: 2.4, fireRate: 1.35, magSize: 5, reloadTime: 2.8,
      spread: 0.04, adsSpread: 0.0008, recoil: 0.065, range: 460, pellets: 1, auto: false, isScoped: true,
      fovZoom: 22, moveMult: 0.90, color: [0.28, 0.36, 0.26], barrelLen: 0.88, desc: 'Bolt-action long-range sniper'
    },
    mk14: {
      id: 'mk14', name: 'MK14-EBR', short: 'MK14', category: 'sniper', slotType: 'primary',
      ammoType: '7.62mm', damage: 52, headshotMult: 2.1, fireRate: 0.26, magSize: 10, reloadTime: 2.3,
      spread: 0.026, adsSpread: 0.002, recoil: 0.042, range: 380, pellets: 1, auto: false, isScoped: true,
      fovZoom: 28, moveMult: 0.92, color: [0.32, 0.34, 0.36], barrelLen: 0.78, desc: 'Semi-automatic marksman rifle'
    },
    mp5: {
      id: 'mp5', name: 'MP5-Tac SMG', short: 'MP5', category: 'smg', slotType: 'primary',
      ammoType: '9mm', damage: 21, headshotMult: 1.75, fireRate: 0.072, magSize: 32, reloadTime: 1.6,
      spread: 0.024, adsSpread: 0.008, recoil: 0.015, range: 165, pellets: 1, auto: true,
      fovZoom: 52, moveMult: 1.01, color: [0.18, 0.20, 0.24], barrelLen: 0.44, desc: 'High-ROF close-quarters SMG'
    },
    ump: {
      id: 'ump', name: 'UMP-45X', short: 'UMP-45', category: 'smg', slotType: 'primary',
      ammoType: '9mm', damage: 25, headshotMult: 1.8, fireRate: 0.092, magSize: 28, reloadTime: 1.75,
      spread: 0.020, adsSpread: 0.007, recoil: 0.017, range: 185, pellets: 1, auto: true,
      fovZoom: 52, moveMult: 1.00, color: [0.28, 0.30, 0.32], barrelLen: 0.48, desc: 'Steady tactical submachine gun'
    },
    m870: {
      id: 'm870', name: 'M870-Breach', short: 'M870', category: 'shotgun', slotType: 'primary',
      ammoType: '12G', damage: 17, headshotMult: 1.5, fireRate: 0.85, magSize: 6, reloadTime: 2.4,
      spread: 0.085, adsSpread: 0.062, recoil: 0.058, range: 70, pellets: 8, auto: false,
      fovZoom: 56, moveMult: 0.96, color: [0.35, 0.24, 0.18], barrelLen: 0.62, desc: 'Devastating 12G pump shotgun'
    },
    aa12: {
      id: 'aa12', name: 'AA12-Auto', short: 'AA-12', category: 'shotgun', slotType: 'primary',
      ammoType: '12G', damage: 13, headshotMult: 1.45, fireRate: 0.24, magSize: 10, reloadTime: 2.5,
      spread: 0.095, adsSpread: 0.072, recoil: 0.044, range: 65, pellets: 7, auto: true,
      fovZoom: 56, moveMult: 0.95, color: [0.26, 0.28, 0.30], barrelLen: 0.56, desc: 'Automatic room-clearing shotgun'
    },
    p19: {
      id: 'p19', name: 'P19-Service', short: 'P19', category: 'pistol', slotType: 'pistol',
      ammoType: '9mm', damage: 22, headshotMult: 1.9, fireRate: 0.18, magSize: 15, reloadTime: 1.3,
      spread: 0.018, adsSpread: 0.006, recoil: 0.018, range: 130, pellets: 1, auto: false,
      fovZoom: 56, moveMult: 1.03, color: [0.22, 0.24, 0.28], barrelLen: 0.24, desc: 'Reliable 9mm sidearm'
    },
    de50: {
      id: 'de50', name: 'DE-50 Heavy', short: 'DE-50', category: 'pistol', slotType: 'pistol',
      ammoType: '7.62mm', damage: 46, headshotMult: 2.1, fireRate: 0.34, magSize: 7, reloadTime: 1.5,
      spread: 0.022, adsSpread: 0.005, recoil: 0.044, range: 170, pellets: 1, auto: false,
      fovZoom: 54, moveMult: 1.01, color: [0.70, 0.72, 0.76], barrelLen: 0.28, desc: 'High-caliber heavy pistol'
    },
    knife: {
      id: 'knife', name: 'Combat Knife', short: 'KNIFE', category: 'melee', slotType: 'melee',
      ammoType: null, damage: 48, headshotMult: 1.5, fireRate: 0.48, magSize: 0, reloadTime: 0,
      spread: 0, adsSpread: 0, recoil: 0, range: 2.7, pellets: 1, auto: false,
      fovZoom: 64, moveMult: 1.06, color: [0.65, 0.68, 0.72], barrelLen: 0.22, desc: 'Fast silent tactical blade'
    }
  };

  const ITEMS = {
    bandage:  { id: 'bandage',  name: 'Bandage',       type: 'med', heal: 15, maxCap: 75, useTime: 1.8, weight: 2, color: [0.92, 0.92, 0.92], desc: '+15 HP (up to 75)' },
    firstaid: { id: 'firstaid', name: 'First Aid Kit', type: 'med', heal: 55, maxCap: 85, useTime: 3.2, weight: 8, color: [0.24, 0.76, 0.42], desc: '+55 HP (up to 85)' },
    medkit:   { id: 'medkit',   name: 'Medkit',        type: 'med', heal: 100, maxCap: 100, useTime: 4.5, weight: 14, color: [0.90, 0.25, 0.25], desc: 'Restores full 100 HP' },
    frag:     { id: 'frag',     name: 'M67 Frag',      type: 'grenade', weight: 10, color: [0.28, 0.42, 0.26], desc: 'Explosive fragmentation grenade' },
    smoke:    { id: 'smoke',    name: 'M18 Smoke',     type: 'grenade', weight: 8, color: [0.62, 0.66, 0.70], desc: 'Creates tactical smoke screen' },
    armor1:   { id: 'armor1',   name: 'Armor Vest Lv.1', type: 'armor', level: 1, maxVal: 60, absorb: 0.30, color: [0.35, 0.42, 0.38] },
    armor2:   { id: 'armor2',   name: 'Armor Vest Lv.2', type: 'armor', level: 2, maxVal: 90, absorb: 0.42, color: [0.25, 0.46, 0.72] },
    armor3:   { id: 'armor3',   name: 'Armor Vest Lv.3', type: 'armor', level: 3, maxVal: 130, absorb: 0.55, color: [0.76, 0.58, 0.20] },
    helmet1:  { id: 'helmet1',  name: 'Helmet Lv.1',   type: 'helmet', level: 1, maxVal: 45, absorb: 0.32, color: [0.35, 0.42, 0.38] },
    helmet2:  { id: 'helmet2',  name: 'Helmet Lv.2',   type: 'helmet', level: 2, maxVal: 70, absorb: 0.45, color: [0.25, 0.46, 0.72] },
    helmet3:  { id: 'helmet3',  name: 'Helmet Lv.3',   type: 'helmet', level: 3, maxVal: 100, absorb: 0.58, color: [0.76, 0.58, 0.20] },
    bag1:     { id: 'bag1',     name: 'Backpack Lv.1', type: 'bag', level: 1, capacity: 120, color: [0.42, 0.40, 0.34] },
    bag2:     { id: 'bag2',     name: 'Backpack Lv.2', type: 'bag', level: 2, capacity: 180, color: [0.28, 0.42, 0.54] },
    bag3:     { id: 'bag3',     name: 'Backpack Lv.3', type: 'bag', level: 3, capacity: 250, color: [0.62, 0.48, 0.22] }
  };

  function drawWeapon3D(renderer, baseMat, weaponId, rarity = 'common') {
    const w = WEAPONS[weaponId];
    if (!w) return;
    const m = new VD.Mat4();
    const box = VD.Meshes.get('box');
    const cyl = VD.Meshes.get('cylinder');
    const rCol = RARITIES[rarity] ? RARITIES[rarity].rgb : [0.5, 0.5, 0.5];
    const bodyCol = [w.color[0], w.color[1], w.color[2], 1];
    const gunmetal = [0.16, 0.18, 0.21, 1];
    const darkGrip = [0.11, 0.12, 0.14, 1];

    if (weaponId === 'knife') {
      // Blade + fuller + crossguard + grip
      m.copy(baseMat).translate(0, 0.005, 0.14).scale(0.018, 0.042, 0.26);
      renderer.drawMesh(box, m, 'metal', [0.80, 0.84, 0.88, 1], [1, 1], 0.22);
      m.copy(baseMat).translate(0, 0, 0.01).scale(0.055, 0.085, 0.02);
      renderer.drawMesh(box, m, 'metal', [0.22, 0.24, 0.26, 1], [1, 1], 0.35);
      m.copy(baseMat).translate(0, -0.01, -0.06).scale(0.036, 0.045, 0.13);
      renderer.drawMesh(box, m, 'kevlar', [0.22, 0.16, 0.12, 1], [1, 1], 0.78);
      return;
    }

    const isPistol = w.category === 'pistol';
    const isAK = weaponId === 'vx47';
    const isShotgun = w.category === 'shotgun';
    const recLen = isPistol ? 0.22 : (w.category === 'sniper' ? 0.48 : 0.40);

    // Upper & Lower Receiver
    m.copy(baseMat).translate(0, 0.022, 0.05).scale(0.058, 0.075, recLen);
    renderer.drawMesh(box, m, 'metal', bodyCol, [1, 1], 0.38);

    // Top Picatinny Rail
    if (!isPistol) {
      m.copy(baseMat).translate(0, 0.064, 0.09).scale(0.036, 0.016, recLen * 0.88);
      renderer.drawMesh(box, m, 'metal', gunmetal, [1, 1], 0.35);
    } else {
      // Pistol Slide
      m.copy(baseMat).translate(0, 0.052, 0.06).scale(0.052, 0.042, 0.25);
      renderer.drawMesh(box, m, 'metal', [bodyCol[0] * 1.15, bodyCol[1] * 1.15, bodyCol[2] * 1.15, 1], [1, 1], 0.28);
    }

    // Handguard / Forend
    if (!isPistol) {
      const hgLen = w.barrelLen * 0.56;
      const hgTex = isAK || weaponId === 'm870' ? 'wood' : 'metal';
      const hgCol = isAK ? [0.48, 0.28, 0.15, 1] : isShotgun && weaponId === 'm870' ? [0.40, 0.24, 0.14, 1] : [bodyCol[0] * 0.88, bodyCol[1] * 0.88, bodyCol[2] * 0.88, 1];
      m.copy(baseMat).translate(0, 0.018, 0.22 + hgLen * 0.35).scale(0.056, 0.068, hgLen);
      renderer.drawMesh(box, m, hgTex, hgCol, [1, 1], isAK ? 0.65 : 0.42);
      // Angled Foregrip on rifles/SMGs
      if (w.category === 'ar' || w.category === 'smg') {
        m.copy(baseMat).translate(0, -0.055, 0.30).rotateX(0.24).scale(0.036, 0.095, 0.042);
        renderer.drawMesh(box, m, 'kevlar', darkGrip, [1, 1], 0.68);
      }
    }

    // Precision Barrel + Muzzle Brake
    m.copy(baseMat).translate(0, 0.036, 0.08 + w.barrelLen * 0.5).rotateX(Math.PI * 0.5).scale(0.026, w.barrelLen, 0.026);
    renderer.drawMesh(cyl, m, 'metal', gunmetal, [1, 1], 0.25);
    m.copy(baseMat).translate(0, 0.036, 0.08 + w.barrelLen + 0.025).rotateX(Math.PI * 0.5).scale(0.038, 0.06, 0.038);
    renderer.drawMesh(cyl, m, 'metal', [0.12, 0.13, 0.15, 1], [1, 1], 0.22);

    // Shotgun underbarrel tube
    if (isShotgun) {
      m.copy(baseMat).translate(0, 0.005, 0.08 + w.barrelLen * 0.42).rotateX(Math.PI * 0.5).scale(0.028, w.barrelLen * 0.82, 0.028);
      renderer.drawMesh(cyl, m, 'metal', [0.22, 0.24, 0.26, 1], [1, 1], 0.3);
    }

    // Ergonomic Pistol Grip
    m.copy(baseMat).translate(0, -0.068, -0.02).rotateX(-0.26).scale(0.042, 0.125, 0.052);
    renderer.drawMesh(box, m, 'kevlar', darkGrip, [1, 1], 0.72);

    if (!isPistol) {
      // Buttstock (Wood for AK, Tactical Crane Stock for AR/Sniper)
      const stockTex = isAK ? 'wood' : 'metal';
      const stockCol = isAK ? [0.46, 0.26, 0.14, 1] : bodyCol;
      m.copy(baseMat).translate(0, 0.005, -0.22).scale(0.048, 0.095, 0.24);
      renderer.drawMesh(box, m, stockTex, stockCol, [1, 1], 0.62);
      // Cheek rest on sniper
      if (w.isScoped) {
        m.copy(baseMat).translate(0, 0.06, -0.21).scale(0.054, 0.035, 0.14);
        renderer.drawMesh(box, m, 'kevlar', darkGrip, [1, 1], 0.65);
      }

      // Magazine (Curved 2-segment banana mag for VX-47, Drum for AA12, Box mag for others)
      const magCol = [rCol[0] * 0.48 + 0.12, rCol[1] * 0.48 + 0.12, rCol[2] * 0.48 + 0.12, 1];
      if (weaponId === 'aa12') {
        m.copy(baseMat).translate(0, -0.09, 0.14).rotateX(Math.PI * 0.5).scale(0.13, 0.075, 0.13);
        renderer.drawMesh(cyl, m, 'metal', magCol, [1, 1], 0.42);
      } else if (isAK) {
        m.copy(baseMat).translate(0, -0.075, 0.13).rotateX(0.18).scale(0.036, 0.10, 0.062);
        renderer.drawMesh(box, m, 'metal', magCol, [1, 1], 0.42);
        m.copy(baseMat).translate(0, -0.155, 0.155).rotateX(0.42).scale(0.035, 0.10, 0.060);
        renderer.drawMesh(box, m, 'metal', magCol, [1, 1], 0.42);
      } else if (weaponId !== 'm870') {
        const magW = w.category === 'smg' ? 0.030 : 0.038;
        const magH = w.category === 'sniper' ? 0.10 : 0.16;
        m.copy(baseMat).translate(0, -0.085, 0.13).rotateX(0.14).scale(magW, magH, 0.058);
        renderer.drawMesh(box, m, 'metal', magCol, [1, 1], 0.42);
      }
    }

    // Sights & Optics
    if (w.isScoped) {
      // Sniper Scope tube + objective bell + lens
      m.copy(baseMat).translate(0, 0.105, 0.06).rotateX(Math.PI * 0.5).scale(0.044, 0.25, 0.044);
      renderer.drawMesh(cyl, m, 'metal', [0.11, 0.12, 0.14, 1], [1, 1], 0.22);
      m.copy(baseMat).translate(0, 0.105, 0.17).rotateX(Math.PI * 0.5).scale(0.056, 0.055, 0.056);
      renderer.drawMesh(cyl, m, 'metal', [0.11, 0.12, 0.14, 1], [1, 1], 0.22);
      m.copy(baseMat).translate(0, 0.105, 0.20).rotateX(Math.PI * 0.5).scale(0.046, 0.01, 0.046);
      renderer.drawMesh(cyl, m, 'white', [0.16, 0.58, 0.85, 1], [1, 1], 0.1, [0.05, 0.25, 0.4]);
    } else if (w.category === 'ar' || w.category === 'smg') {
      // Holographic sight housing
      m.copy(baseMat).translate(0, 0.092, 0.04).scale(0.042, 0.044, 0.065);
      renderer.drawMesh(box, m, 'metal', [0.14, 0.15, 0.17, 1], [1, 1], 0.35);
    } else {
      // Front iron sight post
      m.copy(baseMat).translate(0, 0.08, 0.16).scale(0.012, 0.022, 0.018);
      renderer.drawMesh(box, m, 'metal', [0.9, 0.9, 0.9, 1], [1, 1], 0.3);
    }
  }

  VD.RARITIES = RARITIES;
  VD.WEAPONS = WEAPONS;
  VD.ITEMS = ITEMS;
  VD.drawWeapon3D = drawWeapon3D;
})(window.VD = window.VD || {});
