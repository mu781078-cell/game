'use strict';

(function (VD) {
  class UIManager {
    constructor() {
      this.inventoryOpen = false;
      this.mapOpen = false;
      this.wheelOpen = false;
      this.touchEditorOpen = false;
      this.editorPreviewFromLobby = false;
      this.selectedTouchKey = 'fire';
      this.mapZoom = 1.0;
      this.mapMarker = null;
      this.minimapCtx = null;
      this.fullmapCtx = null;
      this.lastScreen = 'menu';
    }

    init() {
      const mm = document.getElementById('minimap-canvas');
      if (mm) this.minimapCtx = mm.getContext('2d');
      const fm = document.getElementById('fullmap-canvas');
      if (fm) {
        this.fullmapCtx = fm.getContext('2d');
        fm.addEventListener('click', (e) => this._onFullMapClick(e));
        fm.addEventListener('wheel', (e) => {
          e.preventDefault();
          this.mapZoom = VD.MathUtils.clamp(this.mapZoom - Math.sign(e.deltaY) * 0.25, 1.0, 3.5);
          this._renderFullMap();
        });
      }

      this._bindButtons();
      this._renderSettingsFields();
      this._renderControlsFields();
      this._renderCustomizationUI();
      this.applyTouchLayout();
      this._updateMobileControlsVisibility();
      this._setupTouchControls();
      this._setupTouchEditor();
    }

    _bindButtons() {
      const on = (id, fn) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', () => { VD.Audio.playUIClick(); fn(); });
      };

      // Main Menu
      on('btn-menu-play', () => { VD.Audio.startLobbyMusic(); this.showScreen('lobby'); });
      on('btn-menu-resume', () => VD.Game.resumeSavedMatch());
      on('btn-menu-modes', () => { VD.Audio.startLobbyMusic(); this.showScreen('lobby'); });
      on('btn-menu-settings', () => this.showModal('settings-modal', true));
      on('btn-menu-controls', () => this.showModal('controls-modal', true));
      on('btn-menu-exit', () => this.showModal('exit-modal', true));

      // Lobby
      on('btn-lobby-back', () => this.showScreen('menu'));
      on('btn-lobby-start', () => {
        this._requestMobileLandscape();
        VD.Game.startMatch();
      });
      on('btn-lobby-settings', () => this.showModal('settings-modal', true));
      on('btn-lobby-controls', () => this.showModal('controls-modal', true));

      document.querySelectorAll('.mode-card').forEach(btn => {
        btn.addEventListener('click', () => {
          VD.Audio.playUIClick();
          VD.Save.data.matchConfig.mode = btn.dataset.mode;
          VD.Save.save();
          this._refreshLobbyUI();
        });
      });

      // Settings & Controls close / reset
      on('btn-settings-close', () => this.closeAllModals());
      on('btn-controls-close', () => this.closeAllModals());
      on('btn-customize-touch', () => this.openTouchEditor());
      on('btn-pause-touch-edit', () => this.openTouchEditor());
      on('btn-controls-reset', () => {
        VD.Save.resetDefaults();
        this._renderSettingsFields();
        this._renderControlsFields();
        VD.Renderer.applySettings();
        VD.Audio.applyVolumes();
        this.applyTouchLayout();
        this._updateMobileControlsVisibility();
      });

      on('btn-exit-confirm', () => {
        this.closeAllModals();
        document.getElementById('exit-overlay').classList.remove('hidden');
      });
      on('btn-exit-cancel', () => this.closeAllModals());
      on('btn-exit-reenter', () => {
        document.getElementById('exit-overlay').classList.add('hidden');
      });

      // Pause Menu
      on('btn-pause-resume', () => VD.Game.resumeMatch());
      on('btn-pause-settings', () => this.showModal('settings-modal', true));
      on('btn-pause-controls', () => this.showModal('controls-modal', true));
      on('btn-pause-lobby', () => VD.Game.returnToLobby());

      // Results
      on('btn-res-lobby', () => VD.Game.returnToLobby());
      on('btn-res-again', () => VD.Game.startMatch(VD.Match.mode));

      // HUD Quick Actions
      on('btn-hud-jump', () => {
        if (VD.Game.human && VD.Game.human.deployState === 'plane') VD.Deployment.ejectCombatant(VD.Game.human);
        else if (VD.Game.human && VD.Game.human.deployState === 'freefall') VD.Deployment.openParachute(VD.Game.human);
      });
      on('btn-hud-inv', () => this.toggleInventory());
      on('btn-hud-heal', () => {
        const h = VD.Game.human;
        if (!h) return;
        if (!h.startHeal('firstaid')) {
          if (!h.startHeal('bandage')) h.startHeal('medkit');
        }
      });
      on('btn-hud-map', () => this.toggleMap());
      on('btn-hud-pause', () => VD.Game.pauseMatch());
      on('btn-inv-close', () => this.toggleInventory(false));
      on('btn-map-close', () => this.toggleMap(false));
      on('btn-map-zoom-in', () => { this.mapZoom = Math.min(3.5, this.mapZoom + 0.5); this._renderFullMap(); });
      on('btn-map-zoom-out', () => { this.mapZoom = Math.max(1.0, this.mapZoom - 0.5); this._renderFullMap(); });
      on('btn-map-clear-marker', () => { this.mapMarker = null; this._renderFullMap(); });

      // Weapon Slots click
      for (let i = 0; i < 4; i++) {
        on(`hud-slot-${i}`, () => { if (VD.Game.human) VD.Game.human.switchSlot(i); });
      }
      on('hud-grenade-btn', () => {
        const h = VD.Game.human;
        if (!h) return;
        h.selectedGrenade = h.selectedGrenade === 'frag' ? 'smoke' : 'frag';
      });

      // Squad Commands
      document.querySelectorAll('[data-squad-cmd]').forEach(btn => {
        btn.addEventListener('click', () => {
          VD.Audio.playUIClick();
          VD.Match.issueSquadCommand(btn.dataset.squadCmd);
          this.toggleSquadWheel(false);
        });
      });
      on('btn-wheel-close', () => this.toggleSquadWheel(false));
    }

    _requestMobileLandscape() {
      if (!VD.Input.isMobileLayoutActive()) return;
      try {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
        if (screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(() => {});
        }
      } catch (e) {}
    }

    showScreen(name) {
      this.lastScreen = name;
      document.getElementById('screen-menu').classList.toggle('hidden', name !== 'menu');
      document.getElementById('screen-lobby').classList.toggle('hidden', name !== 'lobby');
      document.getElementById('screen-hud').classList.toggle('hidden', name !== 'hud');
      document.getElementById('screen-results').classList.toggle('hidden', name !== 'results');

      if (name === 'menu') {
        VD.Game.state = 'MENU';
        const snap = VD.Save.loadMatchSnapshot();
        const resBtn = document.getElementById('btn-menu-resume');
        if (resBtn) resBtn.classList.toggle('hidden', !snap);
      } else if (name === 'lobby') {
        VD.Game.state = 'LOBBY';
        this._refreshLobbyUI();
      } else if (name === 'hud') {
        this._updateMobileControlsVisibility();
      }
    }

    showModal(id, open) {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', !open);
    }

    closeAllModals() {
      ['settings-modal', 'controls-modal', 'exit-modal', 'pause-modal'].forEach(id => this.showModal(id, false));
    }

    hasOpenOverlay() {
      return this.inventoryOpen || this.mapOpen || this.wheelOpen || this.touchEditorOpen;
    }

    closeOverlays() {
      this.inventoryOpen = false;
      this.mapOpen = false;
      this.wheelOpen = false;
      document.getElementById('inventory-modal').classList.add('hidden');
      document.getElementById('fullmap-modal').classList.add('hidden');
      document.getElementById('squad-wheel-modal').classList.add('hidden');
      if (VD.Game.state === 'PLAYING' && !this.touchEditorOpen) VD.Input.requestPointerLock();
    }

    toggleInventory(force) {
      this.inventoryOpen = force !== undefined ? force : !this.inventoryOpen;
      if (this.inventoryOpen) { this.mapOpen = false; this.wheelOpen = false; }
      document.getElementById('inventory-modal').classList.toggle('hidden', !this.inventoryOpen);
      document.getElementById('fullmap-modal').classList.add('hidden');
      document.getElementById('squad-wheel-modal').classList.add('hidden');
      if (this.inventoryOpen) {
        VD.Input.exitPointerLock();
        this._renderInventoryModal();
      } else if (VD.Game.state === 'PLAYING') {
        VD.Input.requestPointerLock();
      }
    }

    toggleMap(force) {
      this.mapOpen = force !== undefined ? force : !this.mapOpen;
      if (this.mapOpen) { this.inventoryOpen = false; this.wheelOpen = false; }
      document.getElementById('fullmap-modal').classList.toggle('hidden', !this.mapOpen);
      document.getElementById('inventory-modal').classList.add('hidden');
      document.getElementById('squad-wheel-modal').classList.add('hidden');
      if (this.mapOpen) {
        VD.Input.exitPointerLock();
        this._renderFullMap();
      } else if (VD.Game.state === 'PLAYING') {
        VD.Input.requestPointerLock();
      }
    }

    toggleSquadWheel(force) {
      this.wheelOpen = force !== undefined ? force : !this.wheelOpen;
      if (this.wheelOpen) { this.inventoryOpen = false; this.mapOpen = false; }
      document.getElementById('squad-wheel-modal').classList.toggle('hidden', !this.wheelOpen);
      document.getElementById('inventory-modal').classList.add('hidden');
      document.getElementById('fullmap-modal').classList.add('hidden');
      if (this.wheelOpen) VD.Input.exitPointerLock();
      else if (VD.Game.state === 'PLAYING') VD.Input.requestPointerLock();
    }

    _refreshLobbyUI() {
      const cfg = VD.Save.data.matchConfig;
      document.querySelectorAll('.mode-card').forEach(b => {
        b.classList.toggle('active', b.dataset.mode === cfg.mode);
      });
      document.getElementById('cfg-solo-group').classList.toggle('hidden', cfg.mode !== 'solo');
      document.getElementById('cfg-tdm-group').classList.toggle('hidden', cfg.mode !== 'tdm');
      document.getElementById('cfg-br-group').classList.toggle('hidden', cfg.mode === 'tdm');

      document.getElementById('inp-bot-count').value = cfg.botCount;
      document.getElementById('lbl-bot-count').textContent = cfg.botCount;
      document.getElementById('sel-ai-diff').value = cfg.aiDifficulty;
      document.getElementById('sel-loot-density').value = cfg.lootDensity;
      document.getElementById('sel-tdm-loadout').value = cfg.tdmLoadout;
      document.getElementById('inp-tdm-kills').value = cfg.tdmKillTarget;
      document.getElementById('lbl-tdm-kills').textContent = cfg.tdmKillTarget;
      document.getElementById('inp-callsign').value = VD.Save.data.character.callsign;

      const st = VD.Save.data.stats;
      document.getElementById('lobby-stats').innerHTML = `
        <div><span>Matches</span><strong>${st.matchesPlayed}</strong></div>
        <div><span>Wins</span><strong>${st.wins}</strong></div>
        <div><span>Kills</span><strong>${st.kills}</strong></div>
        <div><span>Rank Pts</span><strong>${st.rankPoints}</strong></div>
      `;

      if (!this._lobbyBound) {
        this._lobbyBound = true;
        document.getElementById('inp-bot-count').addEventListener('input', (e) => {
          cfg.botCount = parseInt(e.target.value, 10);
          document.getElementById('lbl-bot-count').textContent = cfg.botCount;
          VD.Save.save();
        });
        document.getElementById('sel-ai-diff').addEventListener('change', (e) => { cfg.aiDifficulty = e.target.value; VD.Save.save(); });
        document.getElementById('sel-loot-density').addEventListener('change', (e) => { cfg.lootDensity = e.target.value; VD.Save.save(); });
        document.getElementById('sel-tdm-loadout').addEventListener('change', (e) => {
          cfg.tdmLoadout = e.target.value;
          VD.Save.save();
          VD.Game.syncPreviewCharacter();
        });
        document.getElementById('inp-tdm-kills').addEventListener('input', (e) => {
          cfg.tdmKillTarget = parseInt(e.target.value, 10);
          document.getElementById('lbl-tdm-kills').textContent = cfg.tdmKillTarget;
          VD.Save.save();
        });
        document.getElementById('inp-callsign').addEventListener('change', (e) => {
          VD.Save.data.character.callsign = e.target.value.trim().toUpperCase() || 'VANGUARD-01';
          VD.Save.save();
        });
      }
    }

    _renderCustomizationUI() {
      const ch = VD.Save.data.character;
      const opRow = document.getElementById('custom-operators');
      const outRow = document.getElementById('custom-outfits');
      const colRow = document.getElementById('custom-colors');

      const buildPills = (container, list, activeId, onPick, isColor = false) => {
        container.innerHTML = '';
        list.forEach(item => {
          const b = document.createElement('button');
          b.className = 'pill-btn' + (item.id === activeId ? ' active' : '');
          if (isColor) {
            b.style.background = `rgb(${Math.round(item.rgb[0] * 255)},${Math.round(item.rgb[1] * 255)},${Math.round(item.rgb[2] * 255)})`;
            b.title = item.name;
          } else {
            b.textContent = item.name;
          }
          b.addEventListener('click', () => {
            VD.Audio.playUIClick();
            onPick(item.id);
            VD.Save.save();
            VD.Game.syncPreviewCharacter();
            this._renderCustomizationUI();
          });
          container.appendChild(b);
        });
      };

      buildPills(opRow, VD.OPERATORS, ch.presetId, id => { ch.presetId = id; });
      buildPills(outRow, VD.OUTFITS, ch.outfitId, id => { ch.outfitId = id; });
      buildPills(colRow, VD.ACCENT_COLORS, ch.colorId, id => { ch.colorId = id; }, true);
    }

    _renderSettingsFields() {
      const s = VD.Save.data.settings;
      const bindVal = (id, key, isFloat = false, cb = null) => {
        const el = document.getElementById(id);
        if (!el) return;
        if (el.type === 'checkbox') el.checked = !!s[key];
        else el.value = s[key];
        el.onchange = el.oninput = () => {
          s[key] = el.type === 'checkbox' ? el.checked : (isFloat ? parseFloat(el.value) : el.value);
          VD.Save.save();
          if (cb) cb();
        };
      };
      bindVal('set-quality', 'graphicsQuality', false, () => VD.Renderer.applySettings());
      bindVal('set-adaptive', 'adaptiveResolution', false, () => VD.Renderer.applySettings());
      bindVal('set-time', 'timeOfDay', false);
      bindVal('set-ctrl-mode', 'controlMode', false, () => {
        s.mobileControls = (s.controlMode === 'mobile');
        this._updateMobileControlsVisibility();
      });
      bindVal('set-fov', 'fov', true);
      bindVal('set-touch-sens', 'touchCameraSensitivity', true);
      bindVal('set-sens', 'mouseSensitivity', true);
      bindVal('set-ads-sens', 'adsSensitivity', true);
      bindVal('set-scope-sens', 'scopeSensitivity', true);
      bindVal('set-aim-assist', 'aimAssist', false);
      bindVal('set-music', 'musicVolume', true, () => VD.Audio.applyVolumes());
      bindVal('set-sfx', 'sfxVolume', true, () => VD.Audio.applyVolumes());
      bindVal('set-env', 'envVolume', true, () => VD.Audio.applyVolumes());
      bindVal('set-fps', 'showFPS', false);
    }

    _renderControlsFields() {
      const list = document.getElementById('controls-list');
      if (!list) return;
      list.innerHTML = '';
      const labels = {
        forward: 'Move Forward', backward: 'Move Backward', left: 'Strafe Left', right: 'Strafe Right',
        jump: 'Jump / Brake / Plane Jump', sprint: 'Sprint', crouch: 'Crouch', prone: 'Prone',
        reload: 'Reload', interact: 'Interact / Loot / Revive / Vehicle',
        inventory: 'Inventory', map: 'Tactical Map', grenade: 'Throw Grenade',
        heal: 'Quick Heal', squadWheel: 'Squad Command Wheel',
        slot1: 'Primary Slot 1', slot2: 'Secondary Slot 2', slot3: 'Pistol Slot 3', slot4: 'Melee Slot 4'
      };
      for (const action of Object.keys(labels)) {
        const row = document.createElement('div');
        row.className = 'ctrl-row';
        const span = document.createElement('span');
        span.textContent = labels[action];
        const btn = document.createElement('button');
        btn.className = 'ctrl-key-btn';
        btn.textContent = VD.Input.constructor.formatKeyCode(VD.Save.data.controls[action]);
        btn.addEventListener('click', () => {
          btn.textContent = 'PRESS KEY...';
          btn.classList.add('listening');
          VD.Input.startRebind(action, () => this._renderControlsFields());
        });
        row.appendChild(span);
        row.appendChild(btn);
        list.appendChild(row);
      }
    }

    _updateMobileControlsVisibility() {
      const el = document.getElementById('mobile-controls');
      if (!el) return;
      const show = this.touchEditorOpen || VD.Input.isMobileLayoutActive();
      el.classList.toggle('hidden', !show);
      this.applyTouchLayout();
    }

    applyTouchLayout() {
      const layout = VD.Save.data.touchLayout || VD.DEFAULT_TOUCH_LAYOUT;
      document.querySelectorAll('[data-tctrl]').forEach(el => {
        const key = el.dataset.tctrl;
        const cfg = layout[key];
        if (!cfg) return;
        el.style.left = cfg.x + '%';
        el.style.top = cfg.y + '%';
        el.style.transform = `translate(-50%, -50%) scale(${cfg.scale})`;
        el.style.opacity = cfg.opacity;
        const hiddenByUser = !cfg.enabled && !this.touchEditorOpen;
        el.classList.toggle('hidden', hiddenByUser);
        if (this.touchEditorOpen && !cfg.enabled) el.style.opacity = 0.22;
      });
    }

    _setupTouchControls() {
      const pad = document.getElementById('touch-move-pad');
      const knob = document.getElementById('touch-move-knob');
      if (pad && knob) {
        let activeId = null;
        const handleMove = (cx, cy) => {
          if (this.touchEditorOpen) return;
          const r = pad.getBoundingClientRect();
          const mx = r.left + r.width / 2, my = r.top + r.height / 2;
          const maxR = r.width * 0.44;
          let dx = (cx - mx) / maxR;
          let dy = (my - cy) / maxR;
          const l = Math.hypot(dx, dy);
          if (l > 1) { dx /= l; dy /= l; }
          VD.Input.touchMoveX = dx;
          VD.Input.touchMoveY = dy;
          VD.Input.touchSprint = dy > 0.84;
          knob.style.transform = `translate(${dx * 34}px, ${-dy * 34}px)`;
        };
        pad.addEventListener('pointerdown', (e) => {
          if (this.touchEditorOpen) return;
          e.stopPropagation();
          activeId = e.pointerId;
          pad.setPointerCapture(e.pointerId);
          handleMove(e.clientX, e.clientY);
        });
        pad.addEventListener('pointermove', (e) => { if (e.pointerId === activeId) handleMove(e.clientX, e.clientY); });
        const releasePad = (e) => {
          if (e.pointerId !== activeId) return;
          activeId = null;
          VD.Input.touchMoveX = 0; VD.Input.touchMoveY = 0; VD.Input.touchSprint = false;
          knob.style.transform = '';
        };
        pad.addEventListener('pointerup', releasePad);
        pad.addEventListener('pointercancel', releasePad);
      }

      // Right-side Camera Drag Pad (independent multi-touch)
      const lookPad = document.getElementById('touch-look-pad');
      if (lookPad) {
        let lastX = 0, lastY = 0, id = null;
        lookPad.addEventListener('pointerdown', (e) => {
          if (this.touchEditorOpen || id !== null) return;
          id = e.pointerId;
          lastX = e.clientX; lastY = e.clientY;
          lookPad.setPointerCapture(e.pointerId);
        });
        lookPad.addEventListener('pointermove', (e) => {
          if (e.pointerId !== id || this.touchEditorOpen) return;
          VD.Input.touchLookDX += (e.clientX - lastX) * 2.1;
          VD.Input.touchLookDY += (e.clientY - lastY) * 2.1;
          lastX = e.clientX; lastY = e.clientY;
        });
        const endLook = (e) => { if (e.pointerId === id) id = null; };
        lookPad.addEventListener('pointerup', endLook);
        lookPad.addEventListener('pointercancel', endLook);
      }

      const bindHold = (id, onDown, onUp) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('pointerdown', (e) => {
          if (this.touchEditorOpen) return;
          e.preventDefault(); e.stopPropagation();
          el.classList.add('active');
          onDown();
        });
        const end = (e) => {
          if (this.touchEditorOpen) return;
          e.preventDefault();
          el.classList.remove('active');
          if (onUp) onUp();
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
      };

      const bindToggle = (id, onToggle) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('pointerdown', (e) => {
          if (this.touchEditorOpen) return;
          e.preventDefault(); e.stopPropagation();
          onToggle(el);
        });
      };

      // Primary & Secondary Fire buttons
      bindHold('tbtn-fire', () => { VD.Input.touchFire = true; VD.Input.triggerVirtualAction('fire'); }, () => { VD.Input.touchFire = false; });
      bindHold('tbtn-fireLeft', () => { VD.Input.touchFire = true; VD.Input.triggerVirtualAction('fire'); }, () => { VD.Input.touchFire = false; });

      // Aim & Scope buttons
      bindToggle('tbtn-aim', (el) => {
        VD.Input.touchAim = !VD.Input.touchAim;
        if (!VD.Input.touchAim) VD.Input.touchScope = false;
        el.classList.toggle('active', VD.Input.touchAim);
        document.getElementById('tbtn-scope').classList.toggle('active', VD.Input.touchScope);
      });
      bindToggle('tbtn-scope', (el) => {
        VD.Input.touchScope = !VD.Input.touchScope;
        VD.Input.touchAim = VD.Input.touchScope;
        el.classList.toggle('active', VD.Input.touchScope);
        document.getElementById('tbtn-aim').classList.toggle('active', VD.Input.touchAim);
      });

      // Sprint lock
      bindToggle('tbtn-sprint', (el) => {
        VD.Input.touchSprintLock = !VD.Input.touchSprintLock;
        el.classList.toggle('active', VD.Input.touchSprintLock);
      });

      // Jump, Crouch, Prone, Reload, Grenade
      bindHold('tbtn-jump', () => VD.Input.triggerVirtualAction('jump'));
      bindHold('tbtn-crouch', () => VD.Input.triggerVirtualAction('crouch'));
      bindHold('tbtn-prone', () => VD.Input.triggerVirtualAction('prone'));
      bindHold('tbtn-reload', () => VD.Input.triggerVirtualAction('reload'));
      bindHold('tbtn-grenade', () => VD.Input.triggerVirtualAction('grenade'));

      // Interact (tap picks up / enters vehicle, hold revives downed teammate!)
      bindHold('tbtn-interact', () => {
        VD.Input.triggerVirtualAction('interact');
        VD.Input.touchReviveHold = true;
      }, () => {
        VD.Input.touchReviveHold = false;
      });
    }

    openTouchEditor() {
      this.closeAllModals();
      this.editorPreviewFromLobby = (VD.Game.state !== 'PLAYING' && VD.Game.state !== 'PAUSED');
      if (this.editorPreviewFromLobby) {
        document.getElementById('screen-lobby').classList.add('hidden');
        document.getElementById('screen-menu').classList.add('hidden');
        document.getElementById('screen-hud').classList.remove('hidden');
      }
      this.touchEditorOpen = true;
      document.getElementById('touch-editor-overlay').classList.remove('hidden');
      this._updateMobileControlsVisibility();
      document.querySelectorAll('[data-tctrl]').forEach(el => el.classList.add('tctrl-editing'));
      this._selectEditorControl('fire');
    }

    closeTouchEditor() {
      this.touchEditorOpen = false;
      document.getElementById('touch-editor-overlay').classList.add('hidden');
      document.querySelectorAll('[data-tctrl]').forEach(el => {
        el.classList.remove('tctrl-editing', 'tctrl-selected');
      });
      if (this.editorPreviewFromLobby) {
        this.showScreen(this.lastScreen === 'menu' ? 'menu' : 'lobby');
      } else {
        this._updateMobileControlsVisibility();
        VD.Game.resumeMatch();
      }
    }

    _selectEditorControl(key) {
      this.selectedTouchKey = key;
      document.querySelectorAll('[data-tctrl]').forEach(el => {
        el.classList.toggle('tctrl-selected', el.dataset.tctrl === key);
      });
      const cfg = VD.Save.data.touchLayout[key];
      if (!cfg) return;
      document.getElementById('editor-selected-name').textContent = `Selected: ${key.toUpperCase()}`;
      document.getElementById('ed-scale').value = cfg.scale;
      document.getElementById('ed-opacity').value = cfg.opacity;
      document.getElementById('ed-enabled').checked = cfg.enabled;
    }

    _setupTouchEditor() {
      let draggingEl = null;
      let dragKey = null;
      document.querySelectorAll('[data-tctrl]').forEach(el => {
        el.addEventListener('pointerdown', (e) => {
          if (!this.touchEditorOpen) return;
          e.preventDefault(); e.stopPropagation();
          dragKey = el.dataset.tctrl;
          draggingEl = el;
          this._selectEditorControl(dragKey);
          el.setPointerCapture(e.pointerId);
        });
        el.addEventListener('pointermove', (e) => {
          if (!this.touchEditorOpen || draggingEl !== el) return;
          const xPct = VD.MathUtils.clamp((e.clientX / window.innerWidth) * 100, 5, 95);
          const yPct = VD.MathUtils.clamp((e.clientY / window.innerHeight) * 100, 10, 93);
          VD.Save.data.touchLayout[dragKey].x = Math.round(xPct * 10) / 10;
          VD.Save.data.touchLayout[dragKey].y = Math.round(yPct * 10) / 10;
          this.applyTouchLayout();
        });
        el.addEventListener('pointerup', () => { draggingEl = null; dragKey = null; });
      });

      document.getElementById('ed-scale').addEventListener('input', (e) => {
        VD.Save.data.touchLayout[this.selectedTouchKey].scale = parseFloat(e.target.value);
        this.applyTouchLayout();
      });
      document.getElementById('ed-opacity').addEventListener('input', (e) => {
        VD.Save.data.touchLayout[this.selectedTouchKey].opacity = parseFloat(e.target.value);
        this.applyTouchLayout();
      });
      document.getElementById('ed-enabled').addEventListener('change', (e) => {
        VD.Save.data.touchLayout[this.selectedTouchKey].enabled = e.target.checked;
        this.applyTouchLayout();
      });
      document.getElementById('btn-ed-reset').addEventListener('click', () => {
        VD.Save.resetTouchLayout();
        this.applyTouchLayout();
        this._selectEditorControl(this.selectedTouchKey);
      });
      document.getElementById('btn-ed-save').addEventListener('click', () => {
        VD.Save.save();
        this.closeTouchEditor();
      });
    }

    _renderInventoryModal() {
      const h = VD.Game.human;
      if (!h) return;

      const slotsEl = document.getElementById('inv-weapons');
      slotsEl.innerHTML = '';
      const slotLabels = ['Primary', 'Secondary', 'Pistol', 'Melee'];
      for (let i = 0; i < 4; i++) {
        const s = h.slots[i];
        const w = s ? VD.WEAPONS[s.weaponId] : null;
        const rar = s && VD.RARITIES[s.rarity] ? VD.RARITIES[s.rarity] : VD.RARITIES.common;
        const div = document.createElement('div');
        div.className = 'inv-slot-card' + (h.activeSlot === i ? ' active' : '');
        div.innerHTML = `
          <div class="inv-slot-title">${slotLabels[i]}</div>
          <div class="inv-slot-name" style="color:${w ? rar.color : '#64748b'}">${w ? w.name : 'Empty'}</div>
          <div class="inv-slot-meta">${w ? (w.magSize > 0 ? `${s.ammo}/${w.magSize} (${w.ammoType})` : 'Melee') : '-'}</div>
          ${w && i < 3 ? `<button class="inv-btn-drop" data-drop="${i}">Drop</button>` : ''}
        `;
        div.addEventListener('click', (e) => {
          if (e.target.dataset.drop !== undefined) {
            h.dropSlot(parseInt(e.target.dataset.drop, 10));
            this._renderInventoryModal();
          } else if (s) {
            h.switchSlot(i);
            this._renderInventoryModal();
          }
        });
        slotsEl.appendChild(div);
      }

      const wt = h.getBackpackWeight();
      document.getElementById('inv-bag-fill').style.width = `${Math.min(100, (wt / h.bagCapacity) * 100)}%`;
      document.getElementById('inv-bag-text').textContent = `Backpack Lv.${h.bagLevel} (${wt} / ${h.bagCapacity})`;
      document.getElementById('inv-gear').innerHTML = `
        <div class="gear-pill">Armor Lv.${h.armorLevel} (${Math.round(h.armor)}/${h.maxArmor})</div>
        <div class="gear-pill">Helmet Lv.${h.helmetLevel} (${Math.round(h.helmet)}/${h.maxHelmet})</div>
      `;

      const medsEl = document.getElementById('inv-meds');
      medsEl.innerHTML = '';
      ['bandage', 'firstaid', 'medkit'].forEach(id => {
        const it = VD.ITEMS[id];
        const cnt = h.meds[id] || 0;
        const row = document.createElement('div');
        row.className = 'inv-item-row';
        row.innerHTML = `<span>${it.name} x${cnt}</span><button ${cnt <= 0 ? 'disabled' : ''}>Use</button>`;
        row.querySelector('button').addEventListener('click', () => {
          h.startHeal(id);
          this.toggleInventory(false);
        });
        medsEl.appendChild(row);
      });

      const ammoEl = document.getElementById('inv-ammo');
      ammoEl.innerHTML = Object.keys(h.ammoReserve).map(k => `<div class="ammo-chip">${k}: <strong>${h.ammoReserve[k]}</strong></div>`).join('');
    }

    _onFullMapClick(e) {
      const fm = document.getElementById('fullmap-canvas');
      const rect = fm.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const h = VD.Game.human;
      const cx = this.mapZoom > 1 && h ? h.pos.x : 0;
      const cz = this.mapZoom > 1 && h ? h.pos.z : 0;
      const span = VD.Terrain.size / this.mapZoom;
      this.mapMarker = {
        x: cx + (nx - 0.5) * span,
        z: cz + (ny - 0.5) * span
      };
      this._renderFullMap();
    }

    _renderMapCanvas(ctx, size, centerX, centerZ, worldSpan, fullLabels = false) {
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = VD.Match.mode === 'tdm' ? '#2c323a' : '#1b4965';
      ctx.fillRect(0, 0, size, size);

      const toPx = (wx, wz) => ({
        x: ((wx - centerX) / worldSpan + 0.5) * size,
        y: ((wz - centerZ) / worldSpan + 0.5) * size
      });

      if (VD.Match.mode !== 'tdm') {
        const topLeft = toPx(-800, -800);
        const botRight = toPx(800, 800);
        ctx.fillStyle = '#3b5734';
        ctx.fillRect(topLeft.x, topLeft.y, botRight.x - topLeft.x, botRight.y - topLeft.y);

        const des = toPx(-440, 420);
        ctx.fillStyle = 'rgba(196,168,112,0.42)';
        ctx.beginPath(); ctx.arc(des.x, des.y, (260 / worldSpan) * size, 0, Math.PI * 2); ctx.fill();

        const mtn = toPx(350, 430);
        ctx.fillStyle = 'rgba(130,132,138,0.42)';
        ctx.beginPath(); ctx.arc(mtn.x, mtn.y, (230 / worldSpan) * size, 0, Math.PI * 2); ctx.fill();

        ctx.strokeStyle = 'rgba(75,80,86,0.9)';
        ctx.lineWidth = Math.max(1.5, (8 / worldSpan) * size);
        for (const r of VD.Terrain.roadSegments) {
          const a = toPx(r.ax, r.az), b = toPx(r.bx, r.bz);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }

      for (const poi of VD.Terrain.pois) {
        const p = toPx(poi.x, poi.z);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(3, (poi.radius * 0.45 / worldSpan) * size), 0, Math.PI * 2); ctx.fill();
        if (fullLabels) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(poi.name.toUpperCase(), p.x, p.y + 4);
        }
      }

      if (VD.Deployment.active) {
        const a = toPx(VD.Deployment.startPos.x, VD.Deployment.startPos.z);
        const b = toPx(VD.Deployment.endPos.x, VD.Deployment.endPos.z);
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.restore();
        const pl = toPx(VD.Deployment.planePos.x, VD.Deployment.planePos.z);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(pl.x, pl.y, 5, 0, Math.PI * 2); ctx.fill();
      }

      if (VD.SafeZone.active) {
        const c = toPx(VD.SafeZone.currentX, VD.SafeZone.currentZ);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(c.x, c.y, (VD.SafeZone.currentRadius / worldSpan) * size, 0, Math.PI * 2); ctx.stroke();

        const n = toPx(VD.SafeZone.nextX, VD.SafeZone.nextZ);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(n.x, n.y, (VD.SafeZone.nextRadius / worldSpan) * size, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      for (const gb of VD.Game.gunfireBlips) {
        const gp = toPx(gb.x, gb.z);
        ctx.fillStyle = `rgba(239,68,68,${Math.min(1, gb.timer * 0.6)})`;
        ctx.beginPath(); ctx.arc(gp.x, gp.y, 4, 0, Math.PI * 2); ctx.fill();
      }

      for (const c of VD.Match.combatants) {
        if (!c.alive || c.deployState === 'plane') continue;
        if (!c.isHuman && c.team !== 'blue') continue;
        const cp = toPx(c.pos.x, c.pos.z);
        ctx.save();
        ctx.translate(cp.x, cp.y);
        ctx.rotate(-c.yaw + Math.PI);
        ctx.fillStyle = c.isHuman ? '#fbbf24' : '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(0, -6); ctx.lineTo(4.5, 5); ctx.lineTo(-4.5, 5); ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (this.mapMarker) {
        const mp = toPx(this.mapMarker.x, this.mapMarker.z);
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.arc(mp.x, mp.y, 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }

    _renderFullMap() {
      if (!this.fullmapCtx) return;
      const h = VD.Game.human;
      const cx = this.mapZoom > 1 && h ? h.pos.x : 0;
      const cz = this.mapZoom > 1 && h ? h.pos.z : 0;
      this._renderMapCanvas(this.fullmapCtx, 560, cx, cz, VD.Terrain.size / this.mapZoom, true);
    }

    updateHUD() {
      const h = VD.Game.human;
      if (!h) return;

      const fpsEl = document.getElementById('hud-fps');
      if (fpsEl) {
        fpsEl.classList.toggle('hidden', !VD.Save.data.settings.showFPS);
        fpsEl.textContent = `${VD.Game.fps} FPS`;
      }

      const aliveEl = document.getElementById('hud-alive-box');
      if (VD.Match.mode === 'tdm') {
        const mins = Math.floor(VD.Match.tdmTimeRemaining / 60);
        const secs = Math.floor(VD.Match.tdmTimeRemaining % 60).toString().padStart(2, '0');
        aliveEl.innerHTML = `<span class="blue-score">${VD.Match.tdmScoreBlue}</span> : <span class="red-score">${VD.Match.tdmScoreRed}</span> <small>(${mins}:${secs} | ${VD.Match.tdmKillTarget})</small>`;
      } else if (VD.Match.mode === 'squad') {
        aliveEl.innerHTML = `ALIVE <strong>${VD.Match.totalAlive}</strong> <small>(B:${VD.Match.blueAlive} R:${VD.Match.redAlive})</small>`;
      } else {
        aliveEl.innerHTML = `ALIVE <strong>${VD.Match.totalAlive}</strong>`;
      }
      document.getElementById('hud-kills').textContent = `KILLS ${h.kills}`;

      const deg = Math.round(((-h.yaw * VD.MathUtils.RAD2DEG) % 360 + 360) % 360);
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      const card = dirs[Math.round(deg / 45) % 8];
      document.getElementById('hud-compass').textContent = `${card}  ${deg}°`;

      const zoneEl = document.getElementById('hud-zone-info');
      if (VD.SafeZone.active) {
        const t = Math.ceil(VD.SafeZone.timer);
        const out = !VD.SafeZone.isInside(h.pos.x, h.pos.z);
        zoneEl.textContent = (VD.SafeZone.phase === 'shrink' ? `SHRINKING ${t}s` : `SAFE ZONE ${t}s`) + (out ? ' ⚠ OUTSIDE' : '');
        zoneEl.classList.toggle('danger', out);
      } else {
        zoneEl.textContent = 'CROSSFIRE DEPOT';
        zoneEl.classList.remove('danger');
      }

      document.getElementById('hud-hp-fill').style.width = `${Math.max(0, h.health)}%`;
      document.getElementById('hud-hp-fill').style.background = h.knocked ? '#ef4444' : h.health < 30 ? '#f97316' : '#22c55e';
      document.getElementById('hud-hp-text').textContent = h.knocked ? `KNOCKED ${Math.ceil(h.knockBleedTimer)}s` : `${Math.ceil(h.health)} HP`;
      document.getElementById('hud-armor-text').textContent = `ARM L${h.armorLevel} ${Math.round(h.armor)}`;
      document.getElementById('hud-helmet-text').textContent = `HLM L${h.helmetLevel} ${Math.round(h.helmet)}`;

      const w = h.getActiveWeaponData();
      const sl = h.getActiveWeaponSlot();
      document.getElementById('hud-weapon-name').textContent = w ? w.short : '-';
      document.getElementById('hud-ammo').textContent = w && w.magSize > 0
        ? `${sl.ammo} / ${h.ammoReserve[w.ammoType] || 0}`
        : 'MELEE';
      for (let i = 0; i < 4; i++) {
        const el = document.getElementById(`hud-slot-${i}`);
        const s = h.slots[i];
        const sw = s ? VD.WEAPONS[s.weaponId] : null;
        el.classList.toggle('active', h.activeSlot === i);
        el.querySelector('.slot-name').textContent = sw ? sw.short : 'Empty';
      }
      const nCount = h.grenades[h.selectedGrenade] || 0;
      document.getElementById('hud-grenade-count').textContent = `${h.selectedGrenade === 'frag' ? 'FRG' : 'SMK'} ${nCount}`;
      const tNadeBadge = document.getElementById('tbtn-grenade-badge');
      if (tNadeBadge) tNadeBadge.textContent = nCount;

      // Highlight touch interact button when loot/vehicle/ally is nearby
      const tInteract = document.getElementById('tbtn-interact');
      if (tInteract) {
        const hasAction = !!(VD.PlayerCtrl.nearbyLoot || VD.PlayerCtrl.nearbyVehicle || VD.PlayerCtrl.nearbyDownedAlly || h.vehicle);
        tInteract.classList.toggle('highlight', hasAction);
      }

      // Sync stance active states on touch buttons
      const tCrouch = document.getElementById('tbtn-crouch');
      const tProne = document.getElementById('tbtn-prone');
      if (tCrouch) tCrouch.classList.toggle('active', h.stance === 'crouch');
      if (tProne) tProne.classList.toggle('active', h.stance === 'prone');

      const teamBox = document.getElementById('hud-teammates');
      if (VD.Match.mode === 'squad' || VD.Match.mode === 'tdm') {
        teamBox.classList.remove('hidden');
        const allies = VD.Match.combatants.filter(c => c.team === 'blue');
        teamBox.innerHTML = allies.map(a => `
          <div class="ally-card ${!a.alive ? 'dead' : a.knocked ? 'knocked' : ''}">
            <div class="ally-top"><span>${a.name}</span><span>${a.alive ? (a.knocked ? 'KNOCKED' : Math.ceil(a.health) + 'HP') : 'DEAD'}</span></div>
            <div class="ally-bar"><div style="width:${a.alive ? a.health : 0}%;background:${a.knocked ? '#ef4444' : '#38bdf8'}"></div></div>
          </div>
        `).join('');
        document.getElementById('hud-squad-btn-bar').classList.toggle('hidden', VD.Match.mode !== 'squad');
      } else {
        teamBox.classList.add('hidden');
        document.getElementById('hud-squad-btn-bar').classList.add('hidden');
      }

      const promptEl = document.getElementById('hud-prompt');
      const jumpBtn = document.getElementById('btn-hud-jump');
      let prompt = '';
      if (h.deployState === 'plane') {
        prompt = 'PRESS [SPACE] OR TAP JUMP TO DEPLOY';
        jumpBtn.classList.remove('hidden');
        jumpBtn.textContent = 'JUMP NOW';
      } else if (h.deployState === 'freefall') {
        prompt = 'PRESS [SPACE] OR TAP PARACHUTE';
        jumpBtn.classList.remove('hidden');
        jumpBtn.textContent = 'PARACHUTE';
      } else {
        jumpBtn.classList.add('hidden');
        if (h.reloadTimer > 0) prompt = `RELOADING... ${h.reloadTimer.toFixed(1)}s`;
        else if (h.healTimer > 0) prompt = `HEALING... ${h.healTimer.toFixed(1)}s`;
        else if (VD.PlayerCtrl.nearbyDownedAlly) {
          const pct = Math.round(VD.PlayerCtrl.nearbyDownedAlly.reviveProgress * 100);
          prompt = pct > 0 ? `REVIVING ${VD.PlayerCtrl.nearbyDownedAlly.name}... ${pct}%` : `[HOLD USE / F] REVIVE ${VD.PlayerCtrl.nearbyDownedAlly.name}`;
        } else if (h.vehicle) {
          prompt = `[USE / F] EXIT ${h.vehicle.name} (${Math.abs(Math.round(h.vehicle.speed * 3.6))} km/h)`;
        } else if (VD.PlayerCtrl.nearbyLoot) {
          const p = VD.PlayerCtrl.nearbyLoot;
          prompt = `[USE / F] PICK UP ${p.name.toUpperCase()} (${p.rarity.toUpperCase()})`;
        } else if (VD.PlayerCtrl.nearbyVehicle) {
          prompt = `[USE / F] DRIVE ${VD.PlayerCtrl.nearbyVehicle.name.toUpperCase()}`;
        }
      }
      promptEl.textContent = prompt;
      promptEl.classList.toggle('hidden', !prompt);

      const specEl = document.getElementById('hud-spectator');
      if (!h.alive && VD.Match.mode === 'squad' && VD.PlayerCtrl.spectateTarget) {
        specEl.classList.remove('hidden');
        specEl.textContent = `SPECTATING: ${VD.PlayerCtrl.spectateTarget.name} (Tap to switch)`;
      } else {
        specEl.classList.add('hidden');
      }

      const isScoped = h.alive && h.isAiming && ((w && w.isScoped) || VD.Input.touchScope);
      document.getElementById('scope-overlay').classList.toggle('hidden', !isScoped);
      document.getElementById('crosshair').classList.toggle('hidden', isScoped || h.deployState !== 'landed');

      const hm = document.getElementById('hitmarker');
      hm.classList.toggle('hidden', VD.Game.hitmarkerTimer <= 0);
      hm.classList.toggle('head', VD.Game.hitmarkerHead);

      const dmgVig = document.getElementById('damage-vignette');
      dmgVig.style.opacity = h.health < 30 && h.alive ? 0.55 : Math.min(0.75, VD.Game.damageFlashTimer * 1.6);

      document.getElementById('hud-killfeed').innerHTML = VD.Game.killFeed
        .map(k => `<div class="kf-item ${k.team}">${k.text}</div>`).join('');
      const ban = document.getElementById('hud-banner');
      if (VD.Game.banner.timer > 0) {
        ban.classList.remove('hidden');
        ban.textContent = VD.Game.banner.text;
        ban.style.color = VD.Game.banner.color;
      } else {
        ban.classList.add('hidden');
      }

      if (this.minimapCtx) {
        const span = VD.Match.mode === 'tdm' ? 190 : 340;
        this._renderMapCanvas(this.minimapCtx, 150, h.pos.x, h.pos.z, span, false);
      }
    }

    showResults(res) {
      VD.Input.exitPointerLock();
      this.closeOverlays();
      this.showScreen('results');
      const title = document.getElementById('res-title');
      title.textContent = res.victory ? 'VICTORY!' : 'ELIMINATED';
      title.className = res.victory ? 'res-title win' : 'res-title lose';

      const m = Math.floor(res.survivalTime / 60);
      const s = (res.survivalTime % 60).toString().padStart(2, '0');
      document.getElementById('res-stats').innerHTML = `
        <div class="res-stat"><span>Mode</span><strong>${res.mode.toUpperCase()}</strong></div>
        <div class="res-stat"><span>Placement</span><strong>#${res.placement}</strong></div>
        <div class="res-stat"><span>Eliminations</span><strong>${res.kills}</strong></div>
        <div class="res-stat"><span>Damage Dealt</span><strong>${res.damage}</strong></div>
        <div class="res-stat"><span>Survival Time</span><strong>${m}:${s}</strong></div>
        ${res.mode === 'tdm' ? `<div class="res-stat"><span>Final Score</span><strong>${res.tdmScoreBlue} - ${res.tdmScoreRed}</strong></div>` : ''}
      `;
    }
  }

  VD.UI = new UIManager();
})(window.VD = window.VD || {});
