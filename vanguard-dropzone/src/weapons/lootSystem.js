'use strict';

(function (VD) {
  const WEAPON_POOL = ['vx47', 'm4', 'scar', 'awm', 'mk14', 'mp5', 'ump', 'm870', 'aa12', 'p19', 'de50'];

  class LootSystem {
    constructor() {
      this.pickups = [];
      this.nextId = 1;
    }

    clear() {
      this.pickups = [];
      this.nextId = 1;
    }

    spawnWorldLoot(mode) {
      this.clear();
      const density = VD.Save.data.matchConfig.lootDensity || 'normal';
      const mult = density === 'rich' ? 1.5 : density === 'sparse' ? 0.7 : 1.0;

      const spots = VD.MapBuilder.lootSpots;
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        const count = mode === 'tdm' ? 1 : Math.max(1, Math.round((1.6 + (sp.tierBias || 0) * 0.6) * mult));
        for (let k = 0; k < count; k++) {
          const ox = sp.x + (k === 0 ? 0 : (Math.random() - 0.5) * 2.4);
          const oz = sp.z + (k === 0 ? 0 : (Math.random() - 0.5) * 2.4);
          this._spawnRandomAt(ox, sp.y, oz, sp.tierBias || 0, mode);
        }
      }

      // Also scatter extra loot clusters inside every BR POI so bots & players always find gear
      if (mode !== 'tdm') {
        for (const poi of VD.Terrain.pois) {
          const extra = Math.round(6 * mult);
          for (let j = 0; j < extra; j++) {
            const ang = (j / extra) * Math.PI * 2 + 0.3;
            const r = 10 + (j % 3) * 14;
            const lx = poi.x + Math.cos(ang) * r;
            const lz = poi.z + Math.sin(ang) * r;
            const ly = VD.Terrain.getHeight(lx, lz);
            if (ly > 0.1) this._spawnRandomAt(lx, ly + 0.3, lz, 0, mode);
          }
        }
      }
    }

    _rollRarity(bias = 0) {
      const r = Math.random() + bias * 0.14;
      if (r > 0.96) return 'legendary';
      if (r > 0.85) return 'epic';
      if (r > 0.64) return 'rare';
      if (r > 0.35) return 'uncommon';
      return 'common';
    }

    _spawnRandomAt(x, y, z, bias, mode) {
      if (mode === 'tdm') {
        const roll = Math.random();
        if (roll < 0.45) this.spawnPickup('med', 'firstaid', x, y, z, { count: 1 });
        else if (roll < 0.75) this.spawnPickup('grenade', 'frag', x, y, z, { count: 1 });
        else this.spawnPickup('ammo', '5.56mm', x, y, z, { count: 45 });
        return;
      }

      const roll = Math.random();
      if (roll < 0.34) {
        // Weapon + accompanying ammo nearby
        const wId = WEAPON_POOL[Math.floor(Math.random() * WEAPON_POOL.length)];
        const w = VD.WEAPONS[wId];
        const rarity = this._rollRarity(bias);
        this.spawnPickup('weapon', wId, x, y, z, { rarity, magAmmo: w.magSize });
        if (w.ammoType) {
          this.spawnPickup('ammo', w.ammoType, x + 0.55, y, z + 0.4, { count: w.magSize });
        }
      } else if (roll < 0.56) {
        const types = ['7.62mm', '5.56mm', '9mm', '12G', '.300 Mag'];
        const counts = { '7.62mm': 30, '5.56mm': 30, '9mm': 35, '12G': 12, '.300 Mag': 10 };
        const t = types[Math.floor(Math.random() * types.length)];
        this.spawnPickup('ammo', t, x, y, z, { count: counts[t] });
      } else if (roll < 0.76) {
        const meds = Math.random() < 0.55 ? 'bandage' : Math.random() < 0.8 ? 'firstaid' : 'medkit';
        this.spawnPickup('med', meds, x, y, z, { count: meds === 'bandage' ? 3 : 1 });
      } else if (roll < 0.90) {
        const tier = bias > 1 && Math.random() < 0.4 ? 3 : (Math.random() < 0.45 ? 2 : 1);
        const gearKind = Math.random() < 0.36 ? 'armor' : (Math.random() < 0.7 ? 'helmet' : 'bag');
        this.spawnPickup(gearKind, `${gearKind}${tier}`, x, y, z, { count: 1 });
      } else {
        const g = Math.random() < 0.65 ? 'frag' : 'smoke';
        this.spawnPickup('grenade', g, x, y, z, { count: 1 });
      }
    }

    spawnPickup(kind, itemId, x, y, z, extra = {}) {
      let name = itemId;
      let rarity = extra.rarity || 'common';
      let color = [0.7, 0.7, 0.7];

      if (kind === 'weapon') {
        const w = VD.WEAPONS[itemId];
        name = w ? w.name : itemId;
        color = VD.RARITIES[rarity].rgb;
      } else if (kind === 'ammo') {
        name = `${itemId} Ammo`;
        color = [0.85, 0.72, 0.28];
        rarity = 'uncommon';
      } else {
        const it = VD.ITEMS[itemId];
        if (it) {
          name = it.name;
          color = it.color;
          if (it.level === 2) rarity = 'rare';
          else if (it.level === 3) rarity = 'epic';
          else if (itemId === 'medkit') rarity = 'epic';
          else if (itemId === 'firstaid') rarity = 'rare';
          else rarity = 'uncommon';
        }
      }

      const p = {
        id: this.nextId++,
        kind,
        itemId,
        name,
        rarity,
        color,
        x, y, z,
        count: extra.count || 1,
        magAmmo: extra.magAmmo !== undefined ? extra.magAmmo : 0,
        bobOffset: Math.random() * Math.PI * 2
      };
      this.pickups.push(p);
      return p;
    }

    removePickup(id) {
      const idx = this.pickups.findIndex(p => p.id === id);
      if (idx >= 0) this.pickups.splice(idx, 1);
    }

    findNearest(x, y, z, maxDist = 2.6, filterFn = null) {
      let best = null;
      let bestD = maxDist * maxDist;
      for (let i = 0; i < this.pickups.length; i++) {
        const p = this.pickups[i];
        if (Math.abs(p.y - y) > 2.2) continue;
        if (filterFn && !filterFn(p)) continue;
        const dx = p.x - x, dz = p.z - z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD) {
          bestD = d2;
          best = p;
        }
      }
      return best;
    }

    render(renderer, pass, time) {
      if (pass === 'shadow') return;
      const m = new VD.Mat4();
      const box = VD.Meshes.get('box');
      const cyl = VD.Meshes.get('cylinder');
      const maxD = Math.min(renderer.quality.drawDist, 140);

      for (let i = 0; i < this.pickups.length; i++) {
        const p = this.pickups[i];
        if (!renderer.isSphereVisible(p.x, p.y + 0.5, p.z, 1.5, maxD)) continue;
        const bob = Math.sin(time * 2.5 + p.bobOffset) * 0.08;
        const rotY = time * 1.1 + p.bobOffset;
        const rCol = VD.RARITIES[p.rarity] ? VD.RARITIES[p.rarity].rgb : p.color;

        if (pass === 'opaque') {
          if (p.kind === 'weapon') {
            m.setTRS(new VD.Vec3(p.x, p.y + 0.25 + bob, p.z), new VD.Vec3(0, rotY, 0.2), new VD.Vec3(1.15, 1.15, 1.15));
            VD.drawWeapon3D(renderer, m, p.itemId, p.rarity);
          } else {
            const sx = p.kind === 'ammo' ? 0.36 : 0.44;
            const sy = p.kind === 'med' ? 0.26 : 0.34;
            m.setTRS(new VD.Vec3(p.x, p.y + 0.22 + bob, p.z), new VD.Vec3(0, rotY, 0), new VD.Vec3(sx, sy, sx));
            renderer.drawMesh(box, m, 'concrete', [p.color[0], p.color[1], p.color[2], 1], [1, 1], 0.5, [rCol[0] * 0.2, rCol[1] * 0.2, rCol[2] * 0.2]);
          }
        } else if (pass === 'transparent') {
          // Subtle glowing rarity beacon ring
          m.setTRS(new VD.Vec3(p.x, p.y + 0.55, p.z), new VD.Vec3(0, 0, 0), new VD.Vec3(0.22, 1.1, 0.22));
          renderer.drawMesh(cyl, m, 'white', [rCol[0], rCol[1], rCol[2], 0.18], [1, 1], 1.0, [rCol[0] * 0.4, rCol[1] * 0.4, rCol[2] * 0.4]);
        }
      }
    }
  }

  VD.Loot = new LootSystem();
})(window.VD = window.VD || {});
