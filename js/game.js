/**
 * Core Game Loop, State Machine, Scoring & 3D-Styled Canvas Renderer
 */
(function (global) {
  'use strict';

  const CanSmash = (global.CanSmash = global.CanSmash || {});

  const CAN_PALETTES = {
    red: { dark: '#7f1d1d', mid: '#dc2626', light: '#fca5a5', label: '#fef2f2', stripe: '#b91c1c' },
    blue: { dark: '#1e3a8a', mid: '#2563eb', light: '#93c5fd', label: '#eff6ff', stripe: '#1d4ed8' },
    emerald: { dark: '#064e3b', mid: '#10b981', light: '#6ee7b7', label: '#ecfdf5', stripe: '#047857' },
    orange: { dark: '#7c2d12', mid: '#f97316', light: '#fdba74', label: '#fff7ed', stripe: '#c2410c' },
    purple: { dark: '#4c1d95', mid: '#8b5cf6', light: '#ddd6fe', label: '#f5f3ff', stripe: '#6d28d9' },
    gold: { dark: '#854d0e', mid: '#eab308', light: '#fef08a', label: '#fefce8', stripe: '#ca8a04' },
    steel: { dark: '#1e293b', mid: '#64748b', light: '#e2e8f0', label: '#94a3b8', stripe: '#334155' }
  };

  class CanSmashGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.viewTransform = { scale: 1, offsetX: 0, offsetY: 0, width: 1280, height: 720, dpr: 1 };

      this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'complete' | 'gameover'
      this.turnPhase = 'aiming'; // 'aiming' | 'flying' | 'ending'
      this.currentLevel = CanSmash.Levels.getById(1);
      this.score = 0;
      this.ballsLeft = 0;
      this.knockedCount = 0;
      this.comboCount = 0;
      this.allClearAwarded = false;
      this.shotElapsed = 0;
      this.endDelayTimer = 0;
      this.ballPopAnim = 1;

      this.particles = [];
      this.popups = [];
      this.clouds = this._createClouds();
      this.shakeTime = 0;
      this.shakeMagnitude = 0;
      this.bgTime = 0;
      this._lastFrameTime = 0;
      this._rafId = null;

      this.physics = new CanSmash.PhysicsWorld((evt) => this._handleCollision(evt));
      this.input = new CanSmash.InputController(canvas, this);

      this.resize();
      // Load level 1 visually behind main menu
      this.physics.initLevel(this.currentLevel);
    }

    _createClouds() {
      return [
        { x: 140, y: 115, scale: 1.0, speed: 9 },
        { x: 510, y: 80, scale: 0.78, speed: 6.5 },
        { x: 890, y: 130, scale: 1.15, speed: 8 },
        { x: 1180, y: 92, scale: 0.85, speed: 5.5 }
      ];
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const cssW = Math.max(320, rect.width);
      const cssH = Math.max(240, rect.height);

      this.canvas.width = Math.round(cssW * dpr);
      this.canvas.height = Math.round(cssH * dpr);

      const scale = Math.min(cssW / CanSmash.Levels.WORLD_W, cssH / CanSmash.Levels.WORLD_H);
      const offsetX = (cssW - CanSmash.Levels.WORLD_W * scale) * 0.5;
      const offsetY = (cssH - CanSmash.Levels.WORLD_H * scale) * 0.5;

      this.viewTransform = { scale, offsetX, offsetY, width: cssW, height: cssH, dpr };
    }

    startLoop() {
      if (this._rafId) return;
      this._lastFrameTime = performance.now();
      const tick = (now) => {
        const dtMs = Math.min(50, Math.max(0, now - this._lastFrameTime));
        this._lastFrameTime = now;
        this.update(dtMs);
        this.render();
        this._rafId = global.requestAnimationFrame(tick);
      };
      this._rafId = global.requestAnimationFrame(tick);
    }

    startLevel(levelId) {
      this.currentLevel = CanSmash.Levels.getById(levelId);
      this.score = 0;
      this.ballsLeft = this.currentLevel.balls;
      this.knockedCount = 0;
      this.comboCount = 0;
      this.allClearAwarded = false;
      this.turnPhase = 'aiming';
      this.shotElapsed = 0;
      this.endDelayTimer = 0;
      this.ballPopAnim = 0;
      this.particles = [];
      this.popups = [];
      this.shakeTime = 0;
      this.input.cancelAim();

      this.physics.initLevel(this.currentLevel);

      this.state = 'playing';
      CanSmash.UI.hideAllScreens();
      CanSmash.UI.setHudVisible(true);
      CanSmash.UI.setHintFaded(levelId > 1);
      this._syncHud();
      CanSmash.CrazyGames.gameplayStart();
    }

    restartLevel() {
      this.startLevel(this.currentLevel.id);
    }

    exitToMenu() {
      this.input.cancelAim();
      this.state = 'menu';
      CanSmash.UI.setHudVisible(false);
      CanSmash.CrazyGames.gameplayStop();
      this.physics.initLevel(CanSmash.Levels.getById(1));
    }

    pause() {
      if (this.state !== 'playing') return;
      this.input.cancelAim();
      this.state = 'paused';
      CanSmash.UI.showScreen('pause');
      CanSmash.CrazyGames.gameplayStop();
    }

    resume() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      CanSmash.UI.hideAllScreens();
      CanSmash.CrazyGames.gameplayStart();
    }

    togglePause() {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
    }

    isPlayingOrPaused() {
      return this.state === 'playing' || this.state === 'paused';
    }

    canAim() {
      return this.state === 'playing' && this.turnPhase === 'aiming' && this.ballsLeft > 0;
    }

    fireBall(vx, vy, powerRatio) {
      if (!this.canAim()) return;

      const Levels = CanSmash.Levels;
      this.ballsLeft--;
      this.comboCount = 0;
      this.shotElapsed = 0;
      this.turnPhase = 'flying';

      CanSmash.UI.setHintFaded(true);
      this._syncHud();

      this.physics.launchBall(Levels.LAUNCHER_X, Levels.LAUNCHER_Y, vx, vy);
      CanSmash.Audio.playLaunch(powerRatio);
    }

    _syncHud() {
      CanSmash.UI.updateHud({
        levelId: this.currentLevel.id,
        totalLevels: CanSmash.Levels.getCount(),
        score: this.score,
        targetScore: this.currentLevel.targetScore,
        ballsLeft: this.ballsLeft,
        maxBalls: this.currentLevel.balls
      });
    }

    _handleCollision({ bodyA, bodyB, impactSpeed, x, y }) {
      if (this.state !== 'playing') return;

      const labels = [bodyA.label, bodyB.label];
      const hasBall = labels.includes('ball');
      const hasCan = labels.includes('can');
      const intensity = Math.min(1, impactSpeed / 18);

      if (hasBall && hasCan) {
        CanSmash.Audio.playBallHitCan(intensity);
        const can = bodyA.label === 'can' ? bodyA : bodyB;
        can.customData.hitFlash = 1;
        this._spawnSparks(x, y, 10, '#fde047');
        this._triggerShake(intensity * 9, 170);
      } else if (hasCan) {
        CanSmash.Audio.playCanClatter(intensity);
        if (impactSpeed > 4.5) {
          this._spawnSparks(x, y, 4, '#e2e8f0');
        }
      } else if (hasBall && impactSpeed > 5) {
        CanSmash.Audio.playCanClatter(intensity * 0.6);
        this._spawnDust(x, y, 6);
      }
    }

    _triggerShake(magnitude, durationMs) {
      if (!CanSmash.Storage.getSettings().shake) return;
      this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
      this.shakeTime = Math.max(this.shakeTime, durationMs);
    }

    _spawnSparks(x, y, count, color) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 5.2;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          size: 2.5 + Math.random() * 3.5,
          life: 1,
          decay: 0.028 + Math.random() * 0.02,
          color,
          kind: 'spark'
        });
      }
    }

    _spawnDust(x, y, count) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 18,
          y,
          vx: (Math.random() - 0.5) * 2.5,
          vy: -0.6 - Math.random() * 1.6,
          size: 5 + Math.random() * 6,
          life: 1,
          decay: 0.024,
          color: '#e2e8f0',
          kind: 'dust'
        });
      }
    }

    _spawnConfetti() {
      const colors = ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8', '#a855f7', '#f97316'];
      for (let i = 0; i < 48; i++) {
        this.particles.push({
          x: 780 + (Math.random() - 0.5) * 420,
          y: 260 + (Math.random() - 0.5) * 180,
          vx: (Math.random() - 0.5) * 9,
          vy: -3 - Math.random() * 6,
          size: 5 + Math.random() * 5,
          life: 1,
          decay: 0.011 + Math.random() * 0.008,
          color: colors[i % colors.length],
          kind: 'confetti',
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.25
        });
      }
    }

    _addPopup(x, y, text, color = '#fde047', scale = 1) {
      this.popups.push({
        x,
        y,
        text,
        color,
        scale,
        life: 1
      });
    }

    update(dtMs) {
      const dtSec = dtMs / 1000;
      this.bgTime += dtSec;

      // Drift background clouds
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.x += c.speed * dtSec;
        if (c.x > CanSmash.Levels.WORLD_W + 180) {
          c.x = -180;
        }
      }

      if (this.ballPopAnim < 1) {
        this.ballPopAnim = Math.min(1, this.ballPopAnim + dtSec * 4.5);
      }

      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dtMs);
        if (this.shakeTime === 0) this.shakeMagnitude = 0;
      }

      this._updateParticlesAndPopups(dtSec);

      if (this.state !== 'playing') return;

      this.physics.step(dtMs);

      // Process newly knocked-down cans
      const knocked = this.physics.checkKnockdowns();
      if (knocked.length > 0) {
        for (let i = 0; i < knocked.length; i++) {
          const can = knocked[i];
          this.knockedCount++;
          this.comboCount++;
          const basePts = can.customData.points;
          const comboBonus = this.comboCount >= 2 ? (this.comboCount - 1) * 25 : 0;
          const gained = basePts + comboBonus;
          this.score += gained;

          const label =
            this.comboCount >= 2 ? `+${gained} x${this.comboCount}!` : `+${gained}`;
          const color =
            can.customData.kind === 'gold'
              ? '#fde047'
              : this.comboCount >= 2
              ? '#4ade80'
              : '#ffffff';

          this._addPopup(can.position.x, can.position.y - 24, label, color, this.comboCount >= 2 ? 1.15 : 1);
          this._spawnDust(can.position.x, can.position.y, 4);
          CanSmash.Audio.playKnockdown(this.comboCount);
        }
        this._syncHud();
      }

      const totalCans = this.physics.cans.length;
      if (this.knockedCount >= totalCans && !this.allClearAwarded) {
        this.allClearAwarded = true;
        this.score += 300;
        this._addPopup(900, 260, 'ALL CLEAR! +300', '#fde047', 1.4);
        this._spawnConfetti();
        this._syncHud();
        this.turnPhase = 'ending';
        this.endDelayTimer = 950;
      }

      if (this.turnPhase === 'ending') {
        this.endDelayTimer -= dtMs;
        if (this.endDelayTimer <= 0) {
          this._finishLevelWin();
        }
        return;
      }

      if (this.turnPhase === 'flying') {
        this.shotElapsed += dtMs;
        const settled = this.shotElapsed > 750 && this.physics.isWorldSettled();
        const timedOut = this.shotElapsed > 4200;

        if (settled || timedOut) {
          if (this.knockedCount >= totalCans) {
            this._finishLevelWin();
          } else if (this.ballsLeft > 0) {
            this.turnPhase = 'aiming';
            this.ballPopAnim = 0;
          } else if (this.score >= this.currentLevel.targetScore) {
            this._finishLevelWin();
          } else {
            this._finishLevelLose();
          }
        }
      }
    }

    _updateParticlesAndPopups(dtSec) {
      const frameScale = dtSec * 60;
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * frameScale;
        p.y += p.vy * frameScale;
        if (p.kind === 'spark' || p.kind === 'confetti') {
          p.vy += 0.16 * frameScale;
        }
        if (p.kind === 'confetti') {
          p.rot += p.rotSpeed * frameScale;
        }
        p.life -= p.decay * frameScale;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y -= 0.95 * frameScale;
        pop.life -= 0.018 * frameScale;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
    }

    _finishLevelWin() {
      if (this.state !== 'playing') return;
      this.state = 'complete';
      this.input.cancelAim();

      const accuracyBonus = this.ballsLeft * 150;
      if (accuracyBonus > 0) {
        this.score += accuracyBonus;
        this._syncHud();
      }

      const [s1, s2, s3] = this.currentLevel.starThresholds;
      let stars = 1;
      if (this.score >= s3) stars = 3;
      else if (this.score >= s2) stars = 2;
      else if (this.score >= s1) stars = 1;

      CanSmash.Storage.recordLevelResult(
        this.currentLevel.id,
        this.score,
        stars,
        CanSmash.Levels.getCount()
      );
      const bestScore = CanSmash.Storage.getLevelBest(this.currentLevel.id);

      CanSmash.Audio.playWin();
      CanSmash.CrazyGames.gameplayStop();
      if (stars === 3) CanSmash.CrazyGames.happytime();

      CanSmash.UI.showLevelComplete({
        level: this.currentLevel,
        knockedCount: this.knockedCount,
        totalCans: this.physics.cans.length,
        accuracyBonus,
        totalScore: this.score,
        stars,
        bestScore,
        hasNext: this.currentLevel.id < CanSmash.Levels.getCount()
      });
    }

    _finishLevelLose() {
      if (this.state !== 'playing') return;
      this.state = 'gameover';
      this.input.cancelAim();

      CanSmash.Audio.playLose();
      CanSmash.CrazyGames.gameplayStop();

      CanSmash.UI.showGameOver({
        level: this.currentLevel,
        knockedCount: this.knockedCount,
        totalCans: this.physics.cans.length,
        score: this.score
      });
    }

    // =========================================================================
    // Canvas Rendering (3D-Styled Carnival Environment, Cans, Balls & FX)
    // =========================================================================

    render() {
      const ctx = this.ctx;
      const vt = this.viewTransform;
      const Levels = CanSmash.Levels;

      ctx.save();
      ctx.setTransform(vt.dpr, 0, 0, vt.dpr, 0, 0);

      // 1. Full-viewport sky gradient (extends cleanly beyond 1280x720)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, vt.height);
      skyGrad.addColorStop(0, '#0284c7');
      skyGrad.addColorStop(0.55, '#38bdf8');
      skyGrad.addColorStop(0.84, '#bae6fd');
      skyGrad.addColorStop(1, '#fef3c7');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, vt.width, vt.height);

      // Apply world transform + camera shake
      const sx = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeMagnitude : 0;
      const sy = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeMagnitude : 0;

      ctx.translate(vt.offsetX + sx * vt.scale, vt.offsetY + sy * vt.scale);
      ctx.scale(vt.scale, vt.scale);

      // 2. Carnival backdrop (sun, clouds, hills, Ferris wheel, tents, bunting)
      this._drawBackdrop(ctx, vt);

      // 3. Ground wooden carnival counter (extending full viewport width)
      this._drawGround(ctx, vt);

      // 4. Wooden throwing pedestal
      this._drawLauncherStand(ctx);

      // 5. Platforms & obstacle barriers
      this._drawPlatforms(ctx);
      this._drawObstacles(ctx);

      // 6. Trajectory guide & slingshot pull visuals
      this._drawAimingGuide(ctx);

      // 7. Ready ball on pedestal (when aiming)
      if (this.canAim() || this.state === 'menu') {
        this._drawReadyBall(ctx);
      }

      // 8. Physics Cans
      for (let i = 0; i < this.physics.cans.length; i++) {
        this._drawCan(ctx, this.physics.cans[i]);
      }

      // 9. Active flying balls + trails
      for (let i = 0; i < this.physics.activeBalls.length; i++) {
        this._drawFlyingBall(ctx, this.physics.activeBalls[i]);
      }

      // 10. Particles & score popups
      this._drawParticles(ctx);
      this._drawPopups(ctx);

      ctx.restore();
    }

    _drawBackdrop(ctx, vt) {
      const Levels = CanSmash.Levels;
      const worldLeft = -vt.offsetX / vt.scale - 60;
      const worldRight = (vt.width - vt.offsetX) / vt.scale + 60;

      // Warm sun glow
      const sunGrad = ctx.createRadialGradient(220, 120, 12, 220, 120, 140);
      sunGrad.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
      sunGrad.addColorStop(0.35, 'rgba(253, 224, 71, 0.45)');
      sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(220, 120, 140, 0, Math.PI * 2);
      ctx.fill();

      // Fluffy clouds
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.scale, c.scale);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, Math.PI * 2);
        ctx.arc(28, -8, 34, 0, Math.PI * 2);
        ctx.arc(62, 0, 26, 0, Math.PI * 2);
        ctx.arc(30, 10, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Distant slowly rotating Ferris wheel silhouette
      ctx.save();
      ctx.translate(1060, 440);
      ctx.strokeStyle = 'rgba(14, 116, 144, 0.24)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 155, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 115, 0, Math.PI * 2);
      ctx.stroke();
      for (let s = 0; s < 12; s++) {
        const ang = this.bgTime * 0.14 + (s * Math.PI * 2) / 12;
        const gx = Math.cos(ang) * 155;
        const gy = Math.sin(ang) * 155;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(gx, gy);
        ctx.stroke();
        ctx.fillStyle = 'rgba(249, 115, 22, 0.25)';
        ctx.fillRect(gx - 8, gy, 16, 14);
      }
      // Ferris wheel legs
      ctx.beginPath();
      ctx.moveTo(-75, 210);
      ctx.lineTo(0, 0);
      ctx.lineTo(75, 210);
      ctx.stroke();
      ctx.restore();

      // Rolling pastel hills
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.moveTo(worldLeft, Levels.GROUND_Y);
      ctx.quadraticCurveTo(260, 520, 620, Levels.GROUND_Y);
      ctx.quadraticCurveTo(960, 500, worldRight, Levels.GROUND_Y);
      ctx.lineTo(worldRight, Levels.GROUND_Y + 40);
      ctx.lineTo(worldLeft, Levels.GROUND_Y + 40);
      ctx.closePath();
      ctx.fill();

      // Carnival tent silhouettes in midground
      const tents = [
        { x: 430, y: 540, w: 170, h: 110, c1: '#ef4444', c2: '#fef2f2' },
        { x: 1160, y: 550, w: 190, h: 100, c1: '#2563eb', c2: '#fef08a' }
      ];
      tents.forEach((t) => {
        ctx.save();
        ctx.fillStyle = t.c1;
        ctx.beginPath();
        ctx.moveTo(t.x - t.w / 2, t.y + t.h);
        ctx.lineTo(t.x - t.w / 2 + 12, t.y + 38);
        ctx.lineTo(t.x, t.y);
        ctx.lineTo(t.x + t.w / 2 - 12, t.y + 38);
        ctx.lineTo(t.x + t.w / 2, t.y + t.h);
        ctx.closePath();
        ctx.fill();

        // Center stripe
        ctx.fillStyle = t.c2;
        ctx.beginPath();
        ctx.moveTo(t.x - 24, t.y + t.h);
        ctx.lineTo(t.x - 16, t.y + 38);
        ctx.lineTo(t.x, t.y);
        ctx.lineTo(t.x + 16, t.y + 38);
        ctx.lineTo(t.x + 24, t.y + t.h);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });

      // Overhead swaying carnival bunting flags
      const flagColors = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f97316'];
      ctx.save();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-40, 26);
      ctx.quadraticCurveTo(640, 84, 1320, 26);
      ctx.stroke();

      const flagCount = 22;
      for (let i = 0; i < flagCount; i++) {
        const t = (i + 0.5) / flagCount;
        const fx = -40 + t * 1360;
        const sag = 4 * t * (1 - t) * 58;
        const fy = 26 + sag;
        const sway = Math.sin(this.bgTime * 2.4 + i * 0.6) * 3.5;

        ctx.fillStyle = flagColors[i % flagColors.length];
        ctx.beginPath();
        ctx.moveTo(fx - 16, fy);
        ctx.lineTo(fx + 16, fy);
        ctx.lineTo(fx + sway, fy + 28);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawGround(ctx, vt) {
      const Levels = CanSmash.Levels;
      const worldLeft = -vt.offsetX / vt.scale - 60;
      const worldRight = (vt.width - vt.offsetX) / vt.scale + 60;
      const worldBottom = (vt.height - vt.offsetY) / vt.scale + 60;
      const w = worldRight - worldLeft;

      // Top wooden deck lip
      const topGrad = ctx.createLinearGradient(0, Levels.GROUND_Y, 0, Levels.GROUND_Y + 24);
      topGrad.addColorStop(0, '#d97706');
      topGrad.addColorStop(1, '#92400e');
      ctx.fillStyle = topGrad;
      ctx.fillRect(worldLeft, Levels.GROUND_Y, w, 24);

      // Highlight edge
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(worldLeft, Levels.GROUND_Y, w, 4);

      // Front wooden counter face
      const bodyGrad = ctx.createLinearGradient(0, Levels.GROUND_Y + 24, 0, worldBottom);
      bodyGrad.addColorStop(0, '#78350f');
      bodyGrad.addColorStop(1, '#451a03');
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(worldLeft, Levels.GROUND_Y + 24, w, worldBottom - Levels.GROUND_Y);

      // Vertical plank seams
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 2;
      for (let x = Math.floor(worldLeft / 90) * 90; x < worldRight; x += 90) {
        ctx.beginPath();
        ctx.moveTo(x, Levels.GROUND_Y + 24);
        ctx.lineTo(x, worldBottom);
        ctx.stroke();
      }
    }

    _drawLauncherStand(ctx) {
      const { LAUNCHER_X, LAUNCHER_Y, GROUND_Y } = CanSmash.Levels;
      const standTop = LAUNCHER_Y + 42;
      const standH = GROUND_Y - standTop;

      // Shadow on floor
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.ellipse(LAUNCHER_X, GROUND_Y + 6, 48, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pedestal pillar
      const pillarGrad = ctx.createLinearGradient(LAUNCHER_X - 24, 0, LAUNCHER_X + 24, 0);
      pillarGrad.addColorStop(0, '#78350f');
      pillarGrad.addColorStop(0.35, '#b45309');
      pillarGrad.addColorStop(1, '#451a03');
      ctx.fillStyle = pillarGrad;
      this._roundRect(ctx, LAUNCHER_X - 20, standTop, 40, standH, 6);
      ctx.fill();

      // Top cradle cap
      ctx.fillStyle = '#d97706';
      this._roundRect(ctx, LAUNCHER_X - 38, standTop - 10, 76, 16, 7);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(LAUNCHER_X - 32, standTop - 8, 64, 3);

      // Subtle glowing aiming ring when ready
      if (this.canAim()) {
        const pulse = 0.5 + 0.5 * Math.sin(this.bgTime * 4);
        ctx.strokeStyle = `rgba(253, 224, 71, ${0.22 + pulse * 0.25})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(LAUNCHER_X, LAUNCHER_Y, 32 + pulse * 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    _drawPlatforms(ctx) {
      const { GROUND_Y } = CanSmash.Levels;

      for (let i = 0; i < this.physics.platforms.length; i++) {
        const p = this.physics.platforms[i];
        const { w, h } = p.customData;
        const x = p.position.x - w / 2;
        const y = p.position.y - h / 2;

        // Metal support brackets underneath
        ctx.fillStyle = '#334155';
        const bracketInset = Math.min(28, w * 0.2);
        const legBottom = GROUND_Y;
        if (legBottom > y + h) {
          ctx.fillRect(x + bracketInset - 4, y + h, 8, Math.min(26, legBottom - (y + h)));
          ctx.fillRect(x + w - bracketInset - 4, y + h, 8, Math.min(26, legBottom - (y + h)));
        }

        // Drop shadow under shelf
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        this._roundRect(ctx, x + 4, y + 6, w, h, 6);
        ctx.fill();

        // Main wooden shelf
        const woodGrad = ctx.createLinearGradient(0, y, 0, y + h);
        woodGrad.addColorStop(0, '#f59e0b');
        woodGrad.addColorStop(0.25, '#b45309');
        woodGrad.addColorStop(1, '#78350f');
        ctx.fillStyle = woodGrad;
        this._roundRect(ctx, x, y, w, h, 6);
        ctx.fill();

        // Top bevel highlight
        ctx.fillStyle = 'rgba(254, 243, 199, 0.45)';
        ctx.fillRect(x + 4, y + 1.5, w - 8, 3);
      }
    }

    _drawObstacles(ctx) {
      for (let i = 0; i < this.physics.obstacles.length; i++) {
        const o = this.physics.obstacles[i];
        const { w, h } = o.customData;

        ctx.save();
        ctx.translate(o.position.x, o.position.y);
        ctx.rotate(o.angle);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        this._roundRect(ctx, -w / 2 + 4, -h / 2 + 5, w, h, 5);
        ctx.fill();

        const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
        grad.addColorStop(0, '#64748b');
        grad.addColorStop(0.5, '#475569');
        grad.addColorStop(1, '#1e293b');
        ctx.fillStyle = grad;
        this._roundRect(ctx, -w / 2, -h / 2, w, h, 5);
        ctx.fill();

        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        this._roundRect(ctx, -w / 2 + 1, -h / 2 + 1, w - 2, h - 2, 4);
        ctx.stroke();

        // Corner bolts
        ctx.fillStyle = '#cbd5e1';
        const bx = Math.max(0, w / 2 - 7);
        const by = Math.max(0, h / 2 - 7);
        ctx.beginPath();
        ctx.arc(-bx, -by, 2.5, 0, Math.PI * 2);
        ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    _getReadyBallPosition() {
      const { LAUNCHER_X, LAUNCHER_Y } = CanSmash.Levels;
      if (this.input.isDragging) {
        return {
          x: LAUNCHER_X - this.input.pullVector.x * 0.55,
          y: LAUNCHER_Y - this.input.pullVector.y * 0.55
        };
      }
      return { x: LAUNCHER_X, y: LAUNCHER_Y };
    }

    _drawAimingGuide(ctx) {
      if (!this.input.isDragging || !this.canAim()) return;

      const { LAUNCHER_X, LAUNCHER_Y } = CanSmash.Levels;
      const ballPos = this._getReadyBallPosition();
      const launch = this.input.getLaunchVelocity();

      // Elastic slingshot bands from pedestal to pulled ball
      ctx.save();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(LAUNCHER_X - 18, LAUNCHER_Y + 34);
      ctx.lineTo(ballPos.x, ballPos.y);
      ctx.lineTo(LAUNCHER_X + 18, LAUNCHER_Y + 34);
      ctx.stroke();

      // Power ring around ball
      if (launch) {
        const powerColor =
          launch.power < 0.45 ? '#22c55e' : launch.power < 0.8 ? '#eab308' : '#ef4444';
        ctx.strokeStyle = powerColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ballPos.x, ballPos.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * launch.power);
        ctx.stroke();

        // Dotted trajectory prediction
        if (CanSmash.Storage.getSettings().guide) {
          const pts = this.physics.predictTrajectory(ballPos.x, ballPos.y, launch.vx, launch.vy, 30);
          for (let i = 0; i < pts.length; i++) {
            const alpha = Math.max(0.12, 1 - i / pts.length);
            const r = Math.max(2.5, 6 - i * 0.22);
            ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.9})`;
            ctx.beginPath();
            ctx.arc(pts[i].x, pts[i].y, r, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = `rgba(15, 23, 42, ${alpha * 0.35})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    _drawReadyBall(ctx) {
      const pos = this._getReadyBallPosition();
      const s = 0.4 + 0.6 * this._easeOutBack(this.ballPopAnim);
      this._drawBallSprite(ctx, pos.x, pos.y, CanSmash.Levels.BALL_RADIUS * s, 0);
    }

    _drawFlyingBall(ctx, ball) {
      const trail = ball.customData.trail;
      for (let i = 0; i < trail.length; i++) {
        const t = (i + 1) / trail.length;
        ctx.fillStyle = `rgba(253, 224, 71, ${t * 0.28})`;
        ctx.beginPath();
        ctx.arc(trail[i].x, trail[i].y, ball.customData.radius * t * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
      this._drawBallSprite(ctx, ball.position.x, ball.position.y, ball.customData.radius, ball.angle);
    }

    _drawBallSprite(ctx, x, y, r, angle) {
      ctx.save();
      ctx.translate(x, y);

      // Soft ambient drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.beginPath();
      ctx.arc(3, 5, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(angle);

      // 3D Sphere gradient
      const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.35, r * 0.12, 0, 0, r);
      grad.addColorStop(0, '#fef9c3');
      grad.addColorStop(0.28, '#facc15');
      grad.addColorStop(0.75, '#ea580c');
      grad.addColorStop(1, '#7c2d12');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Decorative spinning stripe
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = r * 0.28;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.65, -0.5, 1.4);
      ctx.stroke();
      ctx.restore();

      // Glossy specular shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.26, r * 0.15, -0.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawCan(ctx, can) {
      const { CAN_W, CAN_H } = CanSmash.Levels;
      const data = can.customData;
      const palette = CAN_PALETTES[data.color] || CAN_PALETTES.red;
      const w = CAN_W;
      const h = CAN_H;

      ctx.save();
      ctx.translate(can.position.x, can.position.y);
      ctx.rotate(can.angle);

      // Subtle shadow behind can
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      this._roundRect(ctx, -w / 2 + 3, -h / 2 + 3, w, h, 5);
      ctx.fill();

      // Cylindrical horizontal metallic gradient
      const bodyGrad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      bodyGrad.addColorStop(0, palette.dark);
      bodyGrad.addColorStop(0.22, palette.mid);
      bodyGrad.addColorStop(0.4, palette.light);
      bodyGrad.addColorStop(0.62, palette.mid);
      bodyGrad.addColorStop(1, palette.dark);

      ctx.fillStyle = bodyGrad;
      this._roundRect(ctx, -w / 2, -h / 2 + 3, w, h - 6, 4);
      ctx.fill();

      // Label wrap band
      ctx.fillStyle = palette.label;
      ctx.globalAlpha = 0.24;
      ctx.fillRect(-w / 2 + 1, -h * 0.2, w - 2, h * 0.42);
      ctx.globalAlpha = 1;

      // Diagonal stripe accent
      ctx.fillStyle = palette.stripe;
      ctx.fillRect(-w / 2 + 2, -3, w - 4, 6);

      // Center emblem (Star for gold, bolt/circle for normal, rivets for heavy)
      if (data.kind === 'gold') {
        ctx.fillStyle = '#fef08a';
        this._drawStar(ctx, 0, 0, 5, 8, 4);
      } else if (data.kind === 'heavy') {
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(-10, -14, 2, 0, Math.PI * 2);
        ctx.arc(10, -14, 2, 0, Math.PI * 2);
        ctx.arc(-10, 14, 2, 0, Math.PI * 2);
        ctx.arc(10, 14, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Vertical specular metal highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.fillRect(-w * 0.2, -h / 2 + 6, 5, h - 12);

      // Metallic bottom rim
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.ellipse(0, h / 2 - 2.5, w / 2 - 1, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Metallic top rim + dark lid recess (3D cylinder illusion)
      const rimGrad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      rimGrad.addColorStop(0, '#94a3b8');
      rimGrad.addColorStop(0.4, '#f8fafc');
      rimGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.ellipse(0, -h / 2 + 3.5, w / 2, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.ellipse(0, -h / 2 + 3.5, w / 2 - 4, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Impact hit flash overlay
      if (data.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${data.hitFlash * 0.55})`;
        this._roundRect(ctx, -w / 2, -h / 2, w, h, 4);
        ctx.fill();
      }

      ctx.restore();
    }

    _drawParticles(ctx) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;

        if (p.kind === 'confetti') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (p.kind === 'dust' ? 1.4 - p.life * 0.4 : p.life), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawPopups(ctx) {
      for (let i = 0; i < this.popups.length; i++) {
        const pop = this.popups[i];
        ctx.save();
        ctx.globalAlpha = Math.min(1, pop.life * 1.4);
        ctx.font = `900 ${Math.round(24 * pop.scale)}px "Segoe UI", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    _drawStar(ctx, cx, cy, spikes, outerR, innerR) {
      let rot = (Math.PI / 2) * 3;
      const step = Math.PI / spikes;
      ctx.beginPath();
      ctx.moveTo(cx, cy - outerR);
      for (let i = 0; i < spikes; i++) {
        ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
        rot += step;
        ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
        rot += step;
      }
      ctx.closePath();
      ctx.fill();
    }

    _easeOutBack(x) {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
  }

  CanSmash.Game = CanSmashGame;
})(window);
