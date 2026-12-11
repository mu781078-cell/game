'use strict';

(function (VD) {
  const OPERATORS = [
    { id: 0, name: 'Striker (M)',  gender: 'M', build: 1.02, skin: [0.85, 0.68, 0.56], hair: [0.16, 0.12, 0.10], hairStyle: 'short',   visor: false, goggles: false, beard: false },
    { id: 1, name: 'Specter (M)',  gender: 'M', build: 0.98, skin: [0.74, 0.56, 0.44], hair: [0.10, 0.10, 0.12], hairStyle: 'short',   visor: true,  goggles: false, beard: false },
    { id: 2, name: 'Titan (M)',    gender: 'M', build: 1.12, skin: [0.46, 0.32, 0.24], hair: [0.08, 0.08, 0.08], hairStyle: 'buzz',    visor: true,  goggles: false, beard: true  },
    { id: 3, name: 'Nomad (M)',    gender: 'M', build: 1.00, skin: [0.78, 0.60, 0.44], hair: [0.22, 0.16, 0.12], hairStyle: 'short',   visor: false, goggles: true,  beard: true  },
    { id: 4, name: 'Valkyrie (F)', gender: 'F', build: 0.88, skin: [0.90, 0.76, 0.68], hair: [0.52, 0.32, 0.16], hairStyle: 'ponytail',visor: false, goggles: false, beard: false },
    { id: 5, name: 'Nova (F)',     gender: 'F', build: 0.86, skin: [0.68, 0.49, 0.38], hair: [0.12, 0.10, 0.16], hairStyle: 'bob',     visor: true,  goggles: true,  beard: false }
  ];

  const OUTFITS = [
    { id: 0, name: 'Tactical Recon',  tex: 'camo',     base: [0.40, 0.47, 0.35], pants: [0.24, 0.28, 0.22], vest: [0.22, 0.25, 0.20] },
    { id: 1, name: 'Urban Spec-Ops',  tex: 'fabric',   base: [0.24, 0.27, 0.32], pants: [0.16, 0.18, 0.22], vest: [0.14, 0.16, 0.19] },
    { id: 2, name: 'Desert Nomad',    tex: 'sand',     base: [0.76, 0.66, 0.48], pants: [0.54, 0.46, 0.34], vest: [0.46, 0.39, 0.28] },
    { id: 3, name: 'Arctic Vanguard', tex: 'fabric',   base: [0.80, 0.84, 0.88], pants: [0.44, 0.48, 0.54], vest: [0.32, 0.36, 0.42] },
    { id: 4, name: 'Crimson Guard',   tex: 'camo',     base: [0.35, 0.20, 0.22], pants: [0.19, 0.18, 0.20], vest: [0.18, 0.14, 0.15] }
  ];

  const ACCENT_COLORS = [
    { id: 0, name: 'Cobalt Blue',    rgb: [0.22, 0.56, 0.96] },
    { id: 1, name: 'Viper Green',    rgb: [0.22, 0.82, 0.45] },
    { id: 2, name: 'Solar Amber',    rgb: [0.95, 0.68, 0.16] },
    { id: 3, name: 'Crimson Red',    rgb: [0.90, 0.24, 0.26] },
    { id: 4, name: 'Phantom Violet', rgb: [0.68, 0.36, 0.92] },
    { id: 5, name: 'Stealth Slate',  rgb: [0.60, 0.66, 0.72] }
  ];

  function drawCharacter3D(renderer, c, pass) {
    const box = VD.Meshes.get('box');
    const sph = VD.Meshes.get('sphere');
    const cap = VD.Meshes.get('capsule');
    const cyl = VD.Meshes.get('cylinder');
    const limb = VD.Meshes.get('taperedLimb');
    const torsoMesh = VD.Meshes.get('taperedTorso');
    const canopy = VD.Meshes.get('canopy');

    const op = OPERATORS[c.presetId % OPERATORS.length];
    const outfit = OUTFITS[c.outfitId % OUTFITS.length];
    const accent = ACCENT_COLORS[c.colorId % ACCENT_COLORS.length];

    const camDist = Math.hypot(c.pos.x - renderer.camPos.x, c.pos.y - renderer.camPos.y, c.pos.z - renderer.camPos.z);
    const highDetail = camDist < 85;

    let teamCol = accent.rgb;
    if (c.team === 'blue') teamCol = [0.20, 0.62, 0.98];
    else if (c.team === 'red') teamCol = [0.94, 0.24, 0.24];

    const isFemale = op.gender === 'F';
    const shoulderW = isFemale ? 0.185 : 0.225 * op.build;
    const chestW = isFemale ? 0.34 : 0.40 * op.build;
    const waistW = isFemale ? 0.26 : 0.33 * op.build;
    const hipW = isFemale ? 0.135 : 0.125;

    const anim = c.anim;
    const L = VD.MathUtils.lerp;

    // Root pose blending: stand / crouch / prone / knocked / death / jump / land
    const crouchT = anim.crouchBlend || 0;
    const proneT = anim.proneBlend || 0;
    const deathT = anim.deathBlend || 0;
    const jumpT = anim.jumpBlend || 0;
    const landDip = anim.landDip || 0;

    let bodyOffsetY = -crouchT * 0.34 - landDip * 0.16;
    let bodyPitch = proneT * 1.46 + (c.deployState === 'freefall' ? 1.15 : 0);
    if (!c.alive) {
      bodyOffsetY = L(bodyOffsetY, 0.18, deathT);
      bodyPitch = L(bodyPitch, -Math.PI * 0.48, deathT);
    } else if (c.knocked) {
      bodyOffsetY = 0.34;
      bodyPitch = 1.18;
    }

    const root = new VD.Mat4().setTRS(
      new VD.Vec3(c.pos.x, c.pos.y + bodyOffsetY, c.pos.z),
      new VD.Vec3(bodyPitch, c.yaw, deathT * 0.22),
      new VD.Vec3(1, 1, 1)
    );

    const m = new VD.Mat4();
    const skinCol = [op.skin[0], op.skin[1], op.skin[2], 1];
    const gloveCol = [0.16, 0.17, 0.19, 1];
    const bootCol = [0.15, 0.13, 0.12, 1];
    const baseCol = [outfit.base[0], outfit.base[1], outfit.base[2], 1];
    const pantsCol = [outfit.pants[0], outfit.pants[1], outfit.pants[2], 1];

    // Pelvis & Tactical Belt
    const hipY = 0.84;
    m.copy(root).translate(0, hipY, 0).scale(waistW, 0.20, 0.22);
    renderer.drawMesh(cap, m, outfit.tex, pantsCol, [1, 1], 0.82);
    if (highDetail) {
      m.copy(root).translate(0, hipY + 0.06, 0).scale(waistW * 1.06, 0.065, 0.24);
      renderer.drawMesh(box, m, 'metal', [0.16, 0.16, 0.18, 1], [1, 1], 0.55);
    }

    // Articulated Legs: Thigh -> Knee -> Shin -> Boot
    const stride = (!c.alive || c.knocked) ? 0.15 :
      (c.deployState === 'freefall' ? Math.sin(anim.time * 12) * 0.24 : anim.walkSwing);
    const kneeBendBase = crouchT * 0.92 + jumpT * 0.45 + landDip * 0.65;
    const thighBase = -crouchT * 0.68 - jumpT * 0.35 - landDip * 0.32;

    for (const side of [-1, 1]) {
      const sAngle = side === -1 ? stride : -stride;
      const hipMat = new VD.Mat4().copy(root).translate(side * hipW, hipY - 0.04, 0)
        .rotateX(thighBase + sAngle * (1 - proneT * 0.65))
        .rotateZ(proneT * side * 0.16);

      // Thigh
      m.copy(hipMat).translate(0, -0.21, 0).scale(0.165, 0.42, 0.175);
      renderer.drawMesh(limb, m, outfit.tex, pantsCol, [1, 1], 0.84);

      // Knee Joint + Knee Pad
      const kneeMat = new VD.Mat4().copy(hipMat).translate(0, -0.41, 0)
        .rotateX(kneeBendBase + Math.max(0, -sAngle) * 0.45);
      if (highDetail) {
        m.copy(kneeMat).translate(0, 0, 0.06).scale(0.12, 0.12, 0.08);
        renderer.drawMesh(box, m, 'metal', [0.18, 0.19, 0.21, 1], [1, 1], 0.5);
      }

      // Calf / Shin
      m.copy(kneeMat).translate(0, -0.20, 0).scale(0.135, 0.40, 0.145);
      renderer.drawMesh(limb, m, outfit.tex, pantsCol, [1, 1], 0.84);

      // Combat Boot
      m.copy(kneeMat).translate(0, -0.39, 0.04).scale(0.135, 0.11, 0.24);
      renderer.drawMesh(box, m, 'metal', bootCol, [1, 1], 0.62);
    }

    // Torso (Spine lean + sprint + damage flinch + revive lean)
    const breathe = Math.sin(anim.time * 2.2) * 0.012;
    const torsoPitch = crouchT * 0.24 + (c.isSprinting ? 0.16 : 0) + (anim.flinch || 0) * -0.25 + (anim.reviveBlend || 0) * 0.45;
    const torsoMat = new VD.Mat4().copy(root).translate(0, 1.18 + anim.bobY, 0).rotateX(torsoPitch);

    // Sculpted Upper Torso / Uniform Jacket
    m.copy(torsoMat).scale(chestW, 0.56 + breathe, 0.24);
    renderer.drawMesh(torsoMesh, m, outfit.tex, baseCol, [1.5, 1.5], 0.78);

    // Shoulder pads / Collar
    if (highDetail) {
      m.copy(torsoMat).translate(0, 0.27, 0).scale(chestW * 0.92, 0.08, 0.22);
      renderer.drawMesh(box, m, outfit.tex, baseCol, [1, 1], 0.78);
    }

    // Tactical Armor Vest + Chest Pouches
    if (c.armor > 0 || highDetail) {
      const hasArmor = c.armor > 0;
      const vCol = hasArmor
        ? (c.armorLevel >= 3 ? [0.76, 0.58, 0.22, 1] : c.armorLevel === 2 ? [0.24, 0.44, 0.68, 1] : [0.34, 0.40, 0.35, 1])
        : [outfit.vest[0], outfit.vest[1], outfit.vest[2], 1];
      m.copy(torsoMat).translate(0, 0.03, 0).scale(chestW * 1.05, 0.40, 0.27);
      renderer.drawMesh(box, m, 'fabric', vCol, [1, 1], 0.58);
      if (highDetail) {
        // Magazine chest pouches
        for (const px of [-0.09, 0, 0.09]) {
          m.copy(torsoMat).translate(px, -0.06, 0.15).scale(0.07, 0.14, 0.05);
          renderer.drawMesh(box, m, 'camo', vCol, [1, 1], 0.68);
        }
      }
    }

    // Team / Accent Tactical Armband & Shoulder Strip
    m.copy(torsoMat).translate(0, 0.21, 0).scale(chestW * 1.07, 0.055, 0.26);
    renderer.drawMesh(box, m, 'white', [teamCol[0], teamCol[1], teamCol[2], 1], [1, 1], 0.35,
      c.team === 'blue' ? [0.05, 0.15, 0.32] : c.team === 'red' ? [0.30, 0.04, 0.04] : [0, 0, 0]);

    // Tactical Backpack + Straps
    if (c.bagLevel > 0 || c.deployState !== 'landed') {
      const bCol = c.bagLevel >= 3 ? [0.60, 0.47, 0.24, 1] : c.bagLevel === 2 ? [0.28, 0.42, 0.54, 1] : [0.36, 0.36, 0.32, 1];
      m.copy(torsoMat).translate(0, 0.02, -0.19).scale(0.28, 0.40, 0.15);
      renderer.drawMesh(cap, m, 'camo', bCol, [1, 1], 0.82);
    }

    // Neck
    const neckMat = new VD.Mat4().copy(torsoMat).translate(0, 0.32, 0);
    m.copy(neckMat).scale(0.11, 0.12, 0.11);
    renderer.drawMesh(cyl, m, 'white', skinCol, [1, 1], 0.65);

    // Head + Detailed Facial Features + Helmet / Hair
    const headPitch = c.alive && !c.knocked ? VD.MathUtils.clamp(-c.pitch * 0.55 - proneT * 0.95, -0.7, 0.65) : 0;
    const headMat = new VD.Mat4().copy(neckMat).translate(0, 0.14, 0).rotateX(headPitch);

    // Cranium + Jaw
    m.copy(headMat).scale(0.21, 0.24, 0.22);
    renderer.drawMesh(cap, m, 'white', skinCol, [1, 1], 0.62);

    if (highDetail) {
      // Nose bridge
      m.copy(headMat).translate(0, -0.01, 0.11).scale(0.032, 0.055, 0.04);
      renderer.drawMesh(box, m, 'white', [op.skin[0] * 0.92, op.skin[1] * 0.90, op.skin[2] * 0.88, 1], [1, 1], 0.6);
      // Eyes & Brows
      for (const ex of [-0.045, 0.045]) {
        m.copy(headMat).translate(ex, 0.022, 0.098).scale(0.032, 0.02, 0.02);
        renderer.drawMesh(box, m, 'white', [0.95, 0.95, 0.95, 1], [1, 1], 0.2);
        m.copy(headMat).translate(ex, 0.022, 0.105).scale(0.016, 0.016, 0.015);
        renderer.drawMesh(sph, m, 'white', [0.12, 0.14, 0.18, 1], [1, 1], 0.15);
        m.copy(headMat).translate(ex, 0.044, 0.098).scale(0.042, 0.012, 0.02);
        renderer.drawMesh(box, m, 'white', [op.hair[0], op.hair[1], op.hair[2], 1], [1, 1], 0.85);
      }
      // Beard if applicable
      if (op.beard) {
        m.copy(headMat).translate(0, -0.068, 0.055).scale(0.15, 0.08, 0.13);
        renderer.drawMesh(cap, m, 'white', [op.hair[0], op.hair[1], op.hair[2], 1], [1, 1], 0.9);
      }
    }

    // Helmet or Hair
    if (c.helmet > 0) {
      const hCol = c.helmetLevel >= 3 ? [0.76, 0.58, 0.22, 1] : c.helmetLevel === 2 ? [0.24, 0.44, 0.66, 1] : [0.34, 0.40, 0.36, 1];
      m.copy(headMat).translate(0, 0.045, -0.01).scale(0.255, 0.20, 0.265);
      renderer.drawMesh(sph, m, 'metal', hCol, [1, 1], 0.42);
      if (highDetail) {
        // NVG mount on front of helmet
        m.copy(headMat).translate(0, 0.09, 0.12).scale(0.05, 0.04, 0.04);
        renderer.drawMesh(box, m, 'metal', [0.15, 0.16, 0.18, 1], [1, 1], 0.3);
      }
    } else {
      m.copy(headMat).translate(0, 0.06, -0.02).scale(0.225, 0.15, 0.235);
      renderer.drawMesh(sph, m, 'white', [op.hair[0], op.hair[1], op.hair[2], 1], [1, 1], 0.86);
      if (op.hairStyle === 'ponytail') {
        m.copy(headMat).translate(0, -0.02, -0.14).rotateX(-0.35).scale(0.075, 0.19, 0.075);
        renderer.drawMesh(limb, m, 'white', [op.hair[0], op.hair[1], op.hair[2], 1], [1, 1], 0.85);
      } else if (op.hairStyle === 'bob') {
        m.copy(headMat).translate(0, -0.01, -0.05).scale(0.235, 0.16, 0.20);
        renderer.drawMesh(cap, m, 'white', [op.hair[0], op.hair[1], op.hair[2], 1], [1, 1], 0.85);
      }
    }

    if (op.visor || op.goggles) {
      const vY = op.goggles && !op.visor ? 0.06 : 0.022;
      m.copy(headMat).translate(0, vY, 0.105).scale(0.18, 0.055, 0.05);
      renderer.drawMesh(box, m, 'metal', op.visor ? [0.10, 0.18, 0.26, 1] : [0.82, 0.45, 0.14, 1], [1, 1], 0.15);
    }

    // Articulated Arms (Upper Arm -> Forearm -> Gloved Hand) + Blended Weapon & Action Poses
    const w = c.getActiveWeaponData();
    const armAim = anim.aimBlend;
    const recoilKick = anim.recoilKick;
    const reloadT = c.reloadTimer > 0 ? Math.sin(anim.time * 9) : 0;
    const throwWind = anim.throwTimer > 0 ? Math.sin(anim.throwTimer * 10) * 1.4 : 0;
    const switchDip = anim.switchTimer > 0 ? Math.sin(anim.switchTimer * 10) * 0.7 : 0;
    const reviveT = anim.reviveBlend || 0;

    let rUpperPitch = L(-stride * 0.7, -1.25 + headPitch + recoilKick + switchDip - throwWind, armAim);
    let rForePitch = L(-0.25, -0.45 + recoilKick * 0.4, armAim);
    let lUpperPitch = L(stride * 0.7, -1.18 + headPitch + recoilKick * 0.7 + reloadT * 0.55, armAim);
    let lForePitch = L(-0.25, -0.55 - reloadT * 0.45, armAim);

    if (c.deployState === 'parachute') {
      rUpperPitch = -2.45; lUpperPitch = -2.45; rForePitch = -0.35; lForePitch = -0.35;
    } else if (reviveT > 0.1) {
      rUpperPitch = L(rUpperPitch, -1.05, reviveT);
      lUpperPitch = L(lUpperPitch, -1.05, reviveT);
    }

    // Left Arm
    const lShoulder = new VD.Mat4().copy(torsoMat).translate(-shoulderW, 0.21, 0)
      .rotateX(lUpperPitch).rotateZ(c.deployState === 'parachute' ? 0.28 : -0.22 * armAim);
    m.copy(lShoulder).translate(0, -0.13, 0).scale(0.115, 0.26, 0.115);
    renderer.drawMesh(limb, m, outfit.tex, baseCol, [1, 1], 0.8);
    const lElbow = new VD.Mat4().copy(lShoulder).translate(0, -0.25, 0).rotateX(lForePitch).rotateY(0.32 * armAim);
    m.copy(lElbow).translate(0, -0.12, 0).scale(0.095, 0.24, 0.095);
    renderer.drawMesh(limb, m, outfit.tex, baseCol, [1, 1], 0.8);
    m.copy(lElbow).translate(0, -0.25, 0).scale(0.075, 0.09, 0.08);
    renderer.drawMesh(cap, m, 'fabric', gloveCol, [1, 1], 0.65);

    // Right Arm + Weapon attached properly to right hand
    const rShoulder = new VD.Mat4().copy(torsoMat).translate(shoulderW, 0.21, 0)
      .rotateX(rUpperPitch).rotateZ(c.deployState === 'parachute' ? -0.28 : 0.14 * armAim);
    m.copy(rShoulder).translate(0, -0.13, 0).scale(0.115, 0.26, 0.115);
    renderer.drawMesh(limb, m, outfit.tex, baseCol, [1, 1], 0.8);
    const rElbow = new VD.Mat4().copy(rShoulder).translate(0, -0.25, 0).rotateX(rForePitch);
    m.copy(rElbow).translate(0, -0.12, 0).scale(0.095, 0.24, 0.095);
    renderer.drawMesh(limb, m, outfit.tex, baseCol, [1, 1], 0.8);
    m.copy(rElbow).translate(0, -0.25, 0).scale(0.075, 0.09, 0.08);
    renderer.drawMesh(cap, m, 'fabric', gloveCol, [1, 1], 0.65);

    if (c.alive && !c.knocked && c.deployState === 'landed' && w) {
      const handMat = new VD.Mat4().copy(rElbow).translate(-0.04, -0.26, 0.05).rotateX(Math.PI * 0.5 + 0.18);
      const slotItem = c.slots[c.activeSlot];
      VD.drawWeapon3D(renderer, handMat, w.id, slotItem ? slotItem.rarity : 'common');
    }

    // Parachute Canopy & Suspension Straps
    if (c.alive && c.deployState === 'parachute') {
      const openScale = VD.MathUtils.clamp(c.parachuteOpenProgress, 0.1, 1.0);
      const canCol = c.team === 'blue' ? [0.22, 0.58, 0.94, 1] : c.team === 'red' ? [0.88, 0.26, 0.26, 1] : [accent.rgb[0], accent.rgb[1], accent.rgb[2], 1];
      m.copy(root).translate(0, 3.35, 0).scale(1.65 * openScale, 1.45 * openScale, 1.55 * openScale);
      renderer.drawMesh(canopy, m, 'camo', canCol, [2, 1], 0.85);
      for (const sx of [-0.9, 0.9]) {
        m.copy(root).translate(sx * openScale * 0.65, 2.25, 0).rotateZ(sx * 0.34).scale(0.03, 2.4, 0.03);
        renderer.drawMesh(cyl, m, 'white', [0.88, 0.88, 0.88, 1], [1, 1], 0.9);
      }
    }
  }

  VD.OPERATORS = OPERATORS;
  VD.OUTFITS = OUTFITS;
  VD.ACCENT_COLORS = ACCENT_COLORS;
  VD.drawCharacter3D = drawCharacter3D;
})(window.VD = window.VD || {});
