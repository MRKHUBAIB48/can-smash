/**
 * Input & Slingshot Aiming Controller
 * Supports mouse, touch (with scroll prevention), pointer capture, and keyboard shortcuts.
 */
(function (global) {
  'use strict';

  const CanSmash = (global.CanSmash = global.CanSmash || {});

  const MAX_PULL = 145;
  const MIN_PULL = 18;
  const MIN_LAUNCH_SPEED = 6.5;
  const MAX_LAUNCH_SPEED = 29.5;

  class InputController {
    constructor(canvas, game) {
      this.canvas = canvas;
      this.game = game;
      this.isDragging = false;
      this.activePointerId = null;
      this.anchorMode = 'ball'; // 'ball' | 'relative'
      this.dragStart = { x: 0, y: 0 };
      this.pullVector = { x: 0, y: 0 }; // Points from pulled position toward launch direction
      this.powerRatio = 0;

      this._bindEvents();
    }

    _toWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const t = this.game.viewTransform;
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - t.offsetX) / t.scale,
        y: (sy - t.offsetY) / t.scale
      };
    }

    _updatePull(worldPt) {
      const Levels = CanSmash.Levels;
      const refX = this.anchorMode === 'ball' ? Levels.LAUNCHER_X : this.dragStart.x;
      const refY = this.anchorMode === 'ball' ? Levels.LAUNCHER_Y : this.dragStart.y;

      let dx = refX - worldPt.x;
      let dy = refY - worldPt.y;
      let dist = Math.hypot(dx, dy);

      if (dist > MAX_PULL) {
        const s = MAX_PULL / dist;
        dx *= s;
        dy *= s;
        dist = MAX_PULL;
      }

      this.pullVector.x = dx;
      this.pullVector.y = dy;
      this.powerRatio = dist < MIN_PULL ? 0 : (dist - MIN_PULL) / (MAX_PULL - MIN_PULL);

      if (this.powerRatio > 0.05) {
        CanSmash.Audio.playStretchTick(this.powerRatio);
      }
      CanSmash.UI.updatePower(this.powerRatio);
    }

    getLaunchVelocity() {
      const dist = Math.hypot(this.pullVector.x, this.pullVector.y);
      if (dist < MIN_PULL) return null;

      const speed = MIN_LAUNCH_SPEED + this.powerRatio * (MAX_LAUNCH_SPEED - MIN_LAUNCH_SPEED);
      const nx = this.pullVector.x / dist;
      const ny = this.pullVector.y / dist;

      return {
        vx: nx * speed,
        vy: ny * speed,
        power: this.powerRatio
      };
    }

    cancelAim() {
      this.isDragging = false;
      this.activePointerId = null;
      this.pullVector.x = 0;
      this.pullVector.y = 0;
      this.powerRatio = 0;
      CanSmash.UI.updatePower(0);
    }

    _bindEvents() {
      const c = this.canvas;

      c.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (this.isDragging) this.cancelAim();
      });

      // Prevent mobile page scrolling / pinch bounce on touch devices
      c.addEventListener(
        'touchstart',
        (e) => {
          if (e.target === c) e.preventDefault();
        },
        { passive: false }
      );
      c.addEventListener(
        'touchmove',
        (e) => {
          if (e.target === c) e.preventDefault();
        },
        { passive: false }
      );

      c.addEventListener('pointerdown', (e) => {
        CanSmash.Audio.unlock();
        if (e.button === 2) {
          this.cancelAim();
          return;
        }
        if (!this.game.canAim() || this.isDragging) return;

        const worldPt = this._toWorld(e.clientX, e.clientY);
        const Levels = CanSmash.Levels;
        const distToBall = Math.hypot(worldPt.x - Levels.LAUNCHER_X, worldPt.y - Levels.LAUNCHER_Y);

        this.isDragging = true;
        this.activePointerId = e.pointerId;
        this.anchorMode = distToBall <= 115 ? 'ball' : 'relative';
        this.dragStart = worldPt;

        try {
          c.setPointerCapture(e.pointerId);
        } catch (_) {}

        this._updatePull(worldPt);
      });

      c.addEventListener('pointermove', (e) => {
        if (!this.isDragging || e.pointerId !== this.activePointerId) return;
        const worldPt = this._toWorld(e.clientX, e.clientY);
        this._updatePull(worldPt);
      });

      const endDrag = (e) => {
        if (!this.isDragging || e.pointerId !== this.activePointerId) return;
        const worldPt = this._toWorld(e.clientX, e.clientY);
        this._updatePull(worldPt);

        const launch = this.getLaunchVelocity();
        this.cancelAim();

        try {
          if (c.hasPointerCapture(e.pointerId)) {
            c.releasePointerCapture(e.pointerId);
          }
        } catch (_) {}

        if (launch && this.game.canAim()) {
          this.game.fireBall(launch.vx, launch.vy, launch.power);
        }
      };

      c.addEventListener('pointerup', endDrag);
      c.addEventListener('pointercancel', () => this.cancelAim());

      // Keyboard accessibility & shortcuts
      global.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (this.isDragging) {
            this.cancelAim();
          } else {
            this.game.togglePause();
          }
        } else if ((e.key === 'p' || e.key === 'P') && this.game.isPlayingOrPaused()) {
          this.game.togglePause();
        } else if ((e.key === 'r' || e.key === 'R') && this.game.state === 'playing') {
          this.game.restartLevel();
        } else if ((e.key === 'f' || e.key === 'F') && !e.repeat) {
          CanSmash.UI.toggleFullscreen();
        }
      });
    }
  }

  CanSmash.InputController = InputController;
})(window);
