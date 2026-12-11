'use strict';

(function (VD) {
  class InputManager {
    constructor() {
      this.keys = new Set();
      this.justPressed = new Set();
      this.mouseButtons = new Set();
      this.mouseJustPressed = new Set();
      this.mouseDX = 0;
      this.mouseDY = 0;
      this.wheelDelta = 0;
      this.pointerLocked = false;
      this.canvas = null;
      this.rebindingAction = null;
      this.rebindCallback = null;

      // Mobile / Touch virtual state (multi-touch independent!)
      this.isTouchDevice = this._detectTouch();
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchLookDX = 0;
      this.touchLookDY = 0;
      this.touchFire = false;
      this.touchAim = false;
      this.touchScope = false;
      this.touchSprint = false;
      this.touchSprintLock = false;
      this.touchReviveHold = false;
      this.virtualActions = new Set();
      this.usingTouchLook = false;
    }

    _detectTouch() {
      return ('ontouchstart' in window) ||
        (navigator.maxTouchPoints > 0) ||
        (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    }

    isMobileLayoutActive() {
      const mode = VD.Save.data.settings.controlMode || 'auto';
      if (mode === 'mobile') return true;
      if (mode === 'desktop') return false;
      return !!VD.Save.data.settings.mobileControls || this.isTouchDevice;
    }

    init(canvas) {
      this.canvas = canvas;
      window.addEventListener('keydown', (e) => this._onKeyDown(e));
      window.addEventListener('keyup', (e) => this._onKeyUp(e));
      window.addEventListener('blur', () => this.clearAll());

      canvas.addEventListener('mousedown', (e) => {
        if (this.rebindingAction || this.isMobileLayoutActive()) return;
        if (VD.Game && VD.Game.state === 'PLAYING' && (!VD.UI || !VD.UI.hasOpenOverlay()) && !this.pointerLocked) {
          this.requestPointerLock();
        }
        this.mouseButtons.add(e.button);
        this.mouseJustPressed.add(e.button);
      });
      window.addEventListener('mouseup', (e) => {
        this.mouseButtons.delete(e.button);
      });
      window.addEventListener('mousemove', (e) => {
        if (this.pointerLocked) {
          this.mouseDX += e.movementX || 0;
          this.mouseDY += e.movementY || 0;
        }
      });
      canvas.addEventListener('wheel', (e) => {
        this.wheelDelta += Math.sign(e.deltaY);
      }, { passive: true });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      document.addEventListener('pointerlockchange', () => {
        this.pointerLocked = document.pointerLockElement === this.canvas;
      });
    }

    requestPointerLock() {
      if (!this.canvas || this.isMobileLayoutActive()) return;
      if (document.pointerLockElement !== this.canvas) {
        try {
          const p = this.canvas.requestPointerLock();
          if (p && p.catch) p.catch(() => {});
        } catch (e) {}
      }
    }

    exitPointerLock() {
      if (document.pointerLockElement) {
        try { document.exitPointerLock(); } catch (e) {}
      }
    }

    startRebind(action, cb) {
      this.rebindingAction = action;
      this.rebindCallback = cb;
    }

    _onKeyDown(e) {
      if (this.rebindingAction) {
        e.preventDefault();
        e.stopPropagation();
        if (e.code !== 'Escape') {
          VD.Save.data.controls[this.rebindingAction] = e.code;
          VD.Save.save();
        }
        const cb = this.rebindCallback;
        this.rebindingAction = null;
        this.rebindCallback = null;
        if (cb) cb(e.code);
        return;
      }

      if (e.code === 'Tab' || e.code === 'Space') {
        if (VD.Game && VD.Game.state === 'PLAYING') e.preventDefault();
      }
      if (!this.keys.has(e.code)) this.justPressed.add(e.code);
      this.keys.add(e.code);
    }

    _onKeyUp(e) {
      this.keys.delete(e.code);
    }

    triggerVirtualAction(action) {
      this.virtualActions.add(action);
    }

    isActionDown(action) {
      const code = VD.Save.data.controls[action];
      return (code && this.keys.has(code)) ||
        (action === 'sprint' && (this.touchSprint || this.touchSprintLock)) ||
        (action === 'interact' && this.touchReviveHold);
    }

    wasActionPressed(action) {
      const code = VD.Save.data.controls[action];
      return (code && this.justPressed.has(code)) || this.virtualActions.has(action);
    }

    isFireDown() {
      return (this.pointerLocked && this.mouseButtons.has(0)) || this.touchFire;
    }

    wasFirePressed() {
      return (this.pointerLocked && this.mouseJustPressed.has(0)) || this.virtualActions.has('fire');
    }

    isAimDown() {
      return (this.pointerLocked && this.mouseButtons.has(2)) || this.touchAim || this.touchScope;
    }

    isScopeActive() {
      return this.touchScope;
    }

    consumeLookDelta() {
      const hasTouch = Math.abs(this.touchLookDX) > 0.001 || Math.abs(this.touchLookDY) > 0.001;
      this.usingTouchLook = hasTouch || this.isMobileLayoutActive();
      const dx = this.mouseDX + this.touchLookDX;
      const dy = this.mouseDY + this.touchLookDY;
      this.mouseDX = 0; this.mouseDY = 0;
      this.touchLookDX = 0; this.touchLookDY = 0;
      return { dx, dy, isTouch: hasTouch };
    }

    consumeWheel() {
      const w = this.wheelDelta;
      this.wheelDelta = 0;
      return w;
    }

    getMoveAxes() {
      let x = this.touchMoveX;
      let y = this.touchMoveY;
      if (this.isActionDown('right')) x += 1;
      if (this.isActionDown('left')) x -= 1;
      if (this.isActionDown('forward')) y += 1;
      if (this.isActionDown('backward')) y -= 1;
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      return { x, y };
    }

    endFrame() {
      this.justPressed.clear();
      this.mouseJustPressed.clear();
      this.virtualActions.clear();
      this.wheelDelta = 0;
    }

    clearAll() {
      this.keys.clear();
      this.justPressed.clear();
      this.mouseButtons.clear();
      this.mouseJustPressed.clear();
      this.virtualActions.clear();
      this.touchFire = false;
      this.touchAim = false;
      this.touchScope = false;
      this.touchSprint = false;
      this.touchReviveHold = false;
    }

    static formatKeyCode(code) {
      if (!code) return '-';
      return code
        .replace('Key', '')
        .replace('Digit', '')
        .replace('Left', 'L-')
        .replace('Right', 'R-')
        .replace('Escape', 'ESC');
    }
  }

  VD.Input = new InputManager();
})(window.VD = window.VD || {});
