'use strict';

(function (VD) {
  const BOT_CALLSIGNS = [
    'GHOST', 'VIPER', 'SPECTRE', 'NOMAD', 'RAVEN', 'TITAN', 'FALCON', 'SHADOW',
    'KRAKEN', 'WARDEN', 'CIPHER', 'BLITZ', 'ALPHA', 'DELTA', 'ECHO', 'NOVA',
    'REAPER', 'STRIKER', 'APEX', 'FROST', 'EMBER', 'JACKAL', 'COBALT', 'IRON',
    'TEMPEST', 'VECTOR', 'RONIN', 'DAGGER', 'HAWK', 'WOLF', 'ORION', 'LYNX',
    'PULSE', 'BARON', 'TITUS', 'SABLE', 'ZEUS', 'PHOENIX', 'ATLAS', 'SCORPION',
    'VALKYRIE', 'RANGER', 'HUNTER', 'SHIELD', 'STORM', 'AEGIS', 'HAVOC', 'SPECTRA', 'DRIFT', 'ZERO'
  ];

  const TDM_LOADOUTS = {
    m4:      { primary: 'm4',   ammo: '5.56mm', count: 180 },
    vx47:    { primary: 'vx47', ammo: '7.62mm', count: 180 },
    scar:    { primary: 'scar', ammo: '5.56mm', count: 180 },
    mp5:     { primary: 'mp5',  ammo: '9mm',    count: 220 },
    awm:     { primary: 'awm',  ammo: '.300 Mag', count: 40 },
    m870:    { primary: 'm870', ammo: '12G',    count: 48 }
  };

  class MatchManager {
    constructor() {
      this.mode = 'solo'; // solo | squad | tdm
      this.combatants = [];
      this.bots = [];
      this.human = null;
      this.matchTime = 0;
      this.finished = false;
      this.result = null;
      this.tdmScoreBlue = 0;
      this.tdmScoreRed = 0;
      this.tdmTimeRemaining = 300;
      this.tdmKillTarget = 30;
      this.respawnQueue = []; // { combatant, timer }
      this.blueAlive = 0;
      this.redAlive = 0;
      this.totalAlive = 0;
      this.initialCount = 0;
    }

    startNewMatch(modeOverride = null) {
      const cfg = VD.Save.data.matchConfig;
      this.mode = modeOverride || cfg.mode || 'solo';
      this.combatants = [];
      this.bots = [];
      this.human = null;
      this.matchTime = 0;
      this.finished = false;
      this.result = null;
      this.tdmScoreBlue = 0;
      this.tdmScoreRed = 0;
      this.tdmTimeRemaining = (cfg.tdmTimeMinutes || 5) * 60;
      this.tdmKillTarget = cfg.tdmKillTarget || 30;
      this.respawnQueue = [];

      // Build terrain & map
      VD.Terrain.init(this.mode === 'tdm' ? 'tdm' : 'br');
      VD.MapBuilder.build(this.mode === 'tdm' ? 'tdm' : 'br');
      VD.Loot.spawnWorldLoot(this.mode);
      if (this.mode !== 'tdm') VD.Vehicles.spawnFromMap();
      else VD.Vehicles.vehicles = [];

      VD.SafeZone.init(this.mode !== 'tdm');

      const ch = VD.Save.data.character;
      if (this.mode === 'solo') {
        const botCount = VD.MathUtils.clamp(cfg.botCount || 35, 30, 50);
        this.human = new VD.Combatant({
          id: 1, name: ch.callsign || 'VANGUARD-01', isHuman: true, team: 'solo',
          presetId: ch.presetId, outfitId: ch.outfitId, colorId: ch.colorId, deployState: 'plane'
        });
        this.combatants.push(this.human);

        for (let i = 0; i < botCount; i++) {
          const bot = new VD.Combatant({
            id: i + 2,
            name: BOT_CALLSIGNS[i % BOT_CALLSIGNS.length] + '-' + (i + 1),
            isHuman: false, team: 'solo', deployState: 'plane'
          });
          this.combatants.push(bot);
          this.bots.push(new VD.BotController(bot, 0));
        }
        VD.Deployment.startFlight(this.combatants);
      } else if (this.mode === 'squad') {
        // 4 vs 4 Squad Battle Royale
        this.human = new VD.Combatant({
          id: 1, name: ch.callsign || 'VANGUARD-01', isHuman: true, team: 'blue',
          presetId: ch.presetId, outfitId: ch.outfitId, colorId: ch.colorId, deployState: 'plane'
        });
        this.combatants.push(this.human);

        const allyNames = ['BRAVO-2', 'CHARLIE-3', 'DELTA-4'];
        for (let i = 0; i < 3; i++) {
          const ally = new VD.Combatant({
            id: i + 2, name: allyNames[i], isHuman: false, team: 'blue', deployState: 'plane'
          });
          this.combatants.push(ally);
          this.bots.push(new VD.BotController(ally, i));
        }

        const enemyNames = ['CRIMSON-1', 'CRIMSON-2', 'CRIMSON-3', 'CRIMSON-4'];
        for (let i = 0; i < 4; i++) {
          const enemy = new VD.Combatant({
            id: i + 5, name: enemyNames[i], isHuman: false, team: 'red', deployState: 'plane'
          });
          this.combatants.push(enemy);
          this.bots.push(new VD.BotController(enemy, i));
        }
        VD.Deployment.startFlight(this.combatants);
      } else {
        // Mode 3: Team Deathmatch (4 vs 4)
        VD.Deployment.active = false;
        VD.Audio.setPlaneAmbient(false);
        VD.Audio.setWindAmbient(0);

        const spBlue = VD.MapBuilder.tdmSpawns.blue;
        const spRed = VD.MapBuilder.tdmSpawns.red;

        this.human = new VD.Combatant({
          id: 1, name: ch.callsign || 'VANGUARD-01', isHuman: true, team: 'blue',
          presetId: ch.presetId, outfitId: ch.outfitId, colorId: ch.colorId,
          x: spBlue[0].x, y: spBlue[0].y, z: spBlue[0].z, yaw: spBlue[0].yaw, deployState: 'landed'
        });
        this._equipTDMLoadout(this.human, cfg.tdmLoadout || 'm4');
        this.combatants.push(this.human);

        const allyNames = ['BLUE-2', 'BLUE-3', 'BLUE-4'];
        const botGuns = ['m4', 'vx47', 'mp5', 'scar', 'm870'];
        for (let i = 0; i < 3; i++) {
          const sp = spBlue[i + 1];
          const ally = new VD.Combatant({
            id: i + 2, name: allyNames[i], isHuman: false, team: 'blue',
            x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, deployState: 'landed'
          });
          this._equipTDMLoadout(ally, botGuns[i % botGuns.length]);
          this.combatants.push(ally);
          this.bots.push(new VD.BotController(ally, i));
        }

        const redNames = ['RED-1', 'RED-2', 'RED-3', 'RED-4'];
        for (let i = 0; i < 4; i++) {
          const sp = spRed[i];
          const enemy = new VD.Combatant({
            id: i + 5, name: redNames[i], isHuman: false, team: 'red',
            x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, deployState: 'landed'
          });
          this._equipTDMLoadout(enemy, botGuns[(i + 1) % botGuns.length]);
          this.combatants.push(enemy);
          this.bots.push(new VD.BotController(enemy, i));
        }
      }

      this.initialCount = this.combatants.length;
      this._recountAlive();
      VD.PlayerCtrl.reset();
    }

    _equipTDMLoadout(c, loadoutKey) {
      const ld = TDM_LOADOUTS[loadoutKey] || TDM_LOADOUTS.m4;
      const w = VD.WEAPONS[ld.primary];
      c.slots[0] = { weaponId: w.id, rarity: 'rare', ammo: w.magSize };
      c.slots[1] = { weaponId: 'mp5', rarity: 'uncommon', ammo: 32 };
      c.activeSlot = 0;
      c.ammoReserve[w.ammoType] = ld.count;
      c.ammoReserve['9mm'] = 120;
      c.armorLevel = 2; c.maxArmor = 90; c.armor = 90;
      c.helmetLevel = 2; c.maxHelmet = 70; c.helmet = 70;
      c.meds.firstaid = 2;
      c.grenades.frag = 1;
      c.grenades.smoke = 1;
    }

    canKnockdown(combatant) {
      if (this.mode !== 'squad' || combatant.team === 'solo') return false;
      for (const c of this.combatants) {
        if (c !== combatant && c.alive && !c.knocked && c.team === combatant.team) return true;
      }
      return false;
    }

    onCombatantEliminated(victim, attacker, isHeadshot) {
      // Drop victim's loot in BR
      if (this.mode !== 'tdm') {
        for (let i = 0; i < 2; i++) {
          const s = victim.slots[i];
          if (s) {
            VD.Loot.spawnPickup('weapon', s.weaponId, victim.pos.x + (i - 0.5), victim.pos.y + 0.35, victim.pos.z, {
              rarity: s.rarity, magAmmo: s.ammo
            });
          }
        }
        if (victim.meds.firstaid > 0) VD.Loot.spawnPickup('med', 'firstaid', victim.pos.x, victim.pos.y + 0.35, victim.pos.z + 0.6, { count: victim.meds.firstaid });
        if (victim.armorLevel > 0) VD.Loot.spawnPickup('armor', `armor${victim.armorLevel}`, victim.pos.x - 0.5, victim.pos.y + 0.35, victim.pos.z, { count: 1 });
      }

      if (VD.Game) {
        const msg = attacker
          ? `${attacker.name} eliminated ${victim.name}${isHeadshot ? ' [HEADSHOT]' : ''}`
          : `${victim.name} fell to the Zone`;
        VD.Game.addKillFeed(msg, victim.team);
      }

      if (this.mode === 'tdm') {
        victim.deaths += 1;
        if (victim.team === 'blue') this.tdmScoreRed += 1;
        else if (victim.team === 'red') this.tdmScoreBlue += 1;
        this.respawnQueue.push({ combatant: victim, timer: 3.0 });
        this._checkTDMWin();
      } else {
        this._recountAlive();
        this._checkBRWin();
      }
    }

    _recountAlive() {
      let total = 0, b = 0, r = 0;
      for (const c of this.combatants) {
        if (c.alive) {
          total++;
          if (c.team === 'blue') b++;
          else if (c.team === 'red') r++;
        }
      }
      this.totalAlive = total;
      this.blueAlive = b;
      this.redAlive = r;
    }

    _checkBRWin() {
      if (this.finished) return;
      if (this.mode === 'solo') {
        if (!this.human.alive) {
          this._finishMatch(false, this.totalAlive + 1);
        } else if (this.totalAlive <= 1) {
          this._finishMatch(true, 1);
        }
      } else if (this.mode === 'squad') {
        if (this.redAlive === 0) {
          this._finishMatch(true, 1);
        } else if (this.blueAlive === 0) {
          this._finishMatch(false, 2);
        }
      }
    }

    _checkTDMWin() {
      if (this.finished) return;
      if (this.tdmScoreBlue >= this.tdmKillTarget) {
        this._finishMatch(true, 1);
      } else if (this.tdmScoreRed >= this.tdmKillTarget) {
        this._finishMatch(false, 2);
      }
    }

    _finishMatch(victory, placement) {
      if (this.finished) return;
      this.finished = true;
      VD.Audio.setPlaneAmbient(false);
      VD.Audio.setWindAmbient(0);
      VD.Audio.playMatchStinger(victory);
      VD.Save.clearMatchSnapshot();

      this.result = {
        mode: this.mode,
        victory,
        placement,
        kills: this.human ? this.human.kills : 0,
        damage: this.human ? Math.round(this.human.damageDealt) : 0,
        survivalTime: Math.round(this.matchTime),
        tdmScoreBlue: this.tdmScoreBlue,
        tdmScoreRed: this.tdmScoreRed
      };
      VD.Save.recordMatchResult(this.result);
      if (VD.UI) VD.UI.showResults(this.result);
    }

    issueSquadCommand(cmd) {
      if (!this.human) return;
      for (const bot of this.bots) {
        if (bot.c.team === 'blue' && bot.c.alive) {
          bot.setSquadCommand(cmd, this.human.pos);
        }
      }
      const labels = {
        follow: 'SQUAD: FOLLOW ME',
        hold: 'SQUAD: HOLD POSITION',
        attack: 'SQUAD: ATTACK ENEMIES',
        defend: 'SQUAD: DEFEND PLAYER',
        regroup: 'SQUAD: REGROUP'
      };
      if (VD.Game) VD.Game.showBanner(labels[cmd] || cmd.toUpperCase(), '#38bdf8');
    }

    update(dt) {
      if (this.finished) return;
      this.matchTime += dt;

      // Update Airplane / Parachutes
      if (this.mode !== 'tdm') {
        VD.Deployment.update(dt, this.combatants, this.human);
        VD.SafeZone.update(dt, this.combatants);
        VD.Vehicles.update(dt, this.human);
      } else {
        this.tdmTimeRemaining -= dt;
        if (this.tdmTimeRemaining <= 0) {
          this.tdmTimeRemaining = 0;
          this._finishMatch(this.tdmScoreBlue >= this.tdmScoreRed, this.tdmScoreBlue >= this.tdmScoreRed ? 1 : 2);
          return;
        }
        // Handle TDM Respawns
        for (let i = this.respawnQueue.length - 1; i >= 0; i--) {
          this.respawnQueue[i].timer -= dt;
          if (this.respawnQueue[i].timer <= 0) {
            const c = this.respawnQueue[i].combatant;
            const pool = c.team === 'blue' ? VD.MapBuilder.tdmSpawns.blue : VD.MapBuilder.tdmSpawns.red;
            const sp = pool[Math.floor(Math.random() * pool.length)];
            c.alive = true;
            c.knocked = false;
            c.health = 100;
            c.armor = c.maxArmor;
            c.helmet = c.maxHelmet;
            c.spawnProtection = 2.5;
            c.pos.set(sp.x, sp.y, sp.z);
            c.vel.set(0, 0, 0);
            c.yaw = sp.yaw;
            for (const s of c.slots) {
              if (s && VD.WEAPONS[s.weaponId].magSize > 0) s.ammo = VD.WEAPONS[s.weaponId].magSize;
            }
            this.respawnQueue.splice(i, 1);
          }
        }
      }

      // Update Human
      VD.PlayerCtrl.update(dt, this.human, this.combatants);

      // Update AI Bots
      for (let i = 0; i < this.bots.length; i++) {
        this.bots[i].update(dt, this.combatants, this.human, this.mode);
      }

      // Update common combatant timers & animations
      for (let i = 0; i < this.combatants.length; i++) {
        this.combatants[i].updateCommon(dt);
      }

      if (this.mode !== 'tdm') {
        this._recountAlive();
        this._checkBRWin();
      }
    }

    render(renderer, pass) {
      if (this.mode !== 'tdm') {
        VD.Deployment.render(renderer, pass);
        VD.Vehicles.render(renderer, pass);
      }
      for (let i = 0; i < this.combatants.length; i++) {
        const c = this.combatants[i];
        if (c.deployState === 'plane' || c.vehicle) continue;
        if (!renderer.isSphereVisible(c.pos.x, c.pos.y + 1, c.pos.z, 3.2)) continue;
        if (pass === 'opaque' || pass === 'shadow') {
          if (!(c === this.human && VD.GLBCCharacter?.isLoaded?.())) VD.drawCharacter3D(renderer, c, pass);
        }
      }
      if (this.mode !== 'tdm') {
        VD.SafeZone.render(renderer, pass);
      }
    }

    exportSnapshot() {
      if (!this.human || !this.human.alive || this.mode === 'tdm') return null;
      return {
        mode: this.mode,
        matchTime: this.matchTime,
        human: {
          x: this.human.pos.x, y: this.human.pos.y, z: this.human.pos.z,
          yaw: this.human.yaw, health: this.human.health,
          armor: this.human.armor, armorLevel: this.human.armorLevel,
          helmet: this.human.helmet, helmetLevel: this.human.helmetLevel,
          slots: this.human.slots, ammoReserve: this.human.ammoReserve,
          meds: this.human.meds, grenades: this.human.grenades,
          kills: this.human.kills, damageDealt: this.human.damageDealt
        },
        safeZone: {
          stage: VD.SafeZone.stage,
          currentX: VD.SafeZone.currentX, currentZ: VD.SafeZone.currentZ,
          currentRadius: VD.SafeZone.currentRadius
        },
        aliveCount: this.totalAlive
      };
    }

    restoreSnapshot(snap) {
      this.startNewMatch(snap.mode);
      VD.Deployment.active = false;
      VD.Audio.setPlaneAmbient(false);
      // Ground all survivors cleanly
      for (const c of this.combatants) {
        if (c.isHuman) {
          c.pos.set(snap.human.x, snap.human.y, snap.human.z);
          c.yaw = snap.human.yaw;
          c.health = snap.human.health;
          c.armor = snap.human.armor; c.armorLevel = snap.human.armorLevel;
          c.helmet = snap.human.helmet; c.helmetLevel = snap.human.helmetLevel;
          c.slots = snap.human.slots;
          c.ammoReserve = snap.human.ammoReserve;
          c.meds = snap.human.meds;
          c.grenades = snap.human.grenades;
          c.kills = snap.human.kills;
          c.damageDealt = snap.human.damageDealt;
          c.deployState = 'landed';
        } else {
          c.deployState = 'landed';
          const rx = snap.safeZone.currentX + (Math.random() - 0.5) * snap.safeZone.currentRadius;
          const rz = snap.safeZone.currentZ + (Math.random() - 0.5) * snap.safeZone.currentRadius;
          c.pos.set(rx, VD.Terrain.getHeight(rx, rz), rz);
        }
      }
      // Trim excess bots to match saved aliveCount
      let keep = Math.max(2, snap.aliveCount);
      for (let i = this.combatants.length - 1; i >= 1 && this.combatants.filter(x => x.alive).length > keep; i--) {
        this.combatants[i].alive = false;
      }
      VD.SafeZone.stage = snap.safeZone.stage;
      VD.SafeZone.currentX = snap.safeZone.currentX;
      VD.SafeZone.currentZ = snap.safeZone.currentZ;
      VD.SafeZone.currentRadius = snap.safeZone.currentRadius;
      this.matchTime = snap.matchTime || 0;
      this._recountAlive();
    }
  }

  VD.Match = new MatchManager();
})(window.VD = window.VD || {});
