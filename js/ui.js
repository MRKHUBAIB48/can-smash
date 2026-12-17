/**
 * User Interface, Screen Transitions, HUD Updates, Level Grid, Settings & Fullscreen
 */
(function (global) {
  'use strict';

  const CanSmash = (global.CanSmash = global.CanSmash || {});

  const UI = {
    game: null,
    _previousScreenBeforeSettings: 'menu',

    init(game) {
      this.game = game;
      this._cacheElements();
      this._bindButtons();
      this.syncSettingsUI();
      this.refreshMenuSummary();
      this.renderLevelsGrid();
    },

    _cacheElements() {
      this.screens = {
        menu: document.getElementById('screen-menu'),
        levels: document.getElementById('screen-levels'),
        settings: document.getElementById('screen-settings'),
        pause: document.getElementById('screen-pause'),
        complete: document.getElementById('screen-complete'),
        gameover: document.getElementById('screen-gameover')
      };

      this.hud = document.getElementById('hud');
      this.hudLevel = document.getElementById('hud-level');
      this.hudScore = document.getElementById('hud-score');
      this.hudTarget = document.getElementById('hud-target');
      this.hudBalls = document.getElementById('hud-balls');
      this.hudPowerFill = document.getElementById('hud-power-fill');
      this.hudPowerPct = document.getElementById('hud-power-pct');
      this.hudHint = document.getElementById('hud-hint');

      this.menuBestScore = document.getElementById('menu-best-score');
      this.menuTotalStars = document.getElementById('menu-total-stars');
      this.btnPlayText = document.getElementById('btn-play-text');
      this.menuSoundLabel = document.getElementById('menu-sound-label');
      this.btnHudSound = document.getElementById('btn-hud-sound');

      this.levelsGrid = document.getElementById('levels-grid');
      this.levelsTotalStars = document.getElementById('levels-total-stars');

      this.toggleSfx = document.getElementById('toggle-sfx');
      this.toggleMusic = document.getElementById('toggle-music');
      this.toggleShake = document.getElementById('toggle-shake');
      this.toggleGuide = document.getElementById('toggle-guide');

      this.completeLevelName = document.getElementById('complete-level-name');
      this.completeStars = document.getElementById('complete-stars');
      this.completeCans = document.getElementById('complete-cans');
      this.completeAccuracy = document.getElementById('complete-accuracy');
      this.completeScore = document.getElementById('complete-score');
      this.completeBest = document.getElementById('complete-best');
      this.btnNextLevel = document.getElementById('btn-next-level');

      this.gameoverReason = document.getElementById('gameover-reason');
      this.gameoverCans = document.getElementById('gameover-cans');
      this.gameoverTarget = document.getElementById('gameover-target');
      this.gameoverScore = document.getElementById('gameover-score');
    },

    _onClick(id, handler) {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', () => {
        CanSmash.Audio.unlock();
        CanSmash.Audio.playClick();
        handler();
      });
    },

    _bindButtons() {
      // Main menu
      this._onClick('btn-play', () => {
        const unlocked = CanSmash.Storage.getUnlockedLevel();
        this.game.startLevel(unlocked);
      });
      this._onClick('btn-levels', () => {
        this.renderLevelsGrid();
        this.showScreen('levels');
      });
      this._onClick('btn-settings', () => {
        this._previousScreenBeforeSettings = 'menu';
        this.showScreen('settings');
      });
      this._onClick('btn-menu-sound', () => this.toggleAllAudio());
      this._onClick('btn-menu-fullscreen', () => this.toggleFullscreen());

      // Level select
      this._onClick('btn-levels-back', () => {
        this.refreshMenuSummary();
        this.showScreen('menu');
      });

      // HUD
      this._onClick('btn-hud-sound', () => this.toggleAllAudio());
      this._onClick('btn-hud-fullscreen', () => this.toggleFullscreen());
      this._onClick('btn-pause', () => this.game.pause());

      // Settings
      const closeSettings = () => {
        if (this._previousScreenBeforeSettings === 'pause') {
          this.showScreen('pause');
        } else {
          this.refreshMenuSummary();
          this.showScreen('menu');
        }
      };
      this._onClick('btn-settings-close', closeSettings);
      this._onClick('btn-settings-done', closeSettings);

      this._onClick('toggle-sfx', () => {
        const next = !CanSmash.Storage.getSettings().sfx;
        CanSmash.Storage.updateSetting('sfx', next);
        CanSmash.Audio.setSfxEnabled(next);
        this.syncSettingsUI();
      });
      this._onClick('toggle-music', () => {
        const next = !CanSmash.Storage.getSettings().music;
        CanSmash.Storage.updateSetting('music', next);
        CanSmash.Audio.setMusicEnabled(next);
        this.syncSettingsUI();
      });
      this._onClick('toggle-shake', () => {
        const next = !CanSmash.Storage.getSettings().shake;
        CanSmash.Storage.updateSetting('shake', next);
        this.syncSettingsUI();
      });
      this._onClick('toggle-guide', () => {
        const next = !CanSmash.Storage.getSettings().guide;
        CanSmash.Storage.updateSetting('guide', next);
        this.syncSettingsUI();
      });
      this._onClick('btn-reset-progress', () => {
        CanSmash.Storage.resetProgress();
        this.refreshMenuSummary();
        this.renderLevelsGrid();
      });

      // Pause modal
      this._onClick('btn-resume', () => this.game.resume());
      this._onClick('btn-pause-restart', () => this.game.restartLevel());
      this._onClick('btn-pause-settings', () => {
        this._previousScreenBeforeSettings = 'pause';
        this.showScreen('settings');
      });
      this._onClick('btn-pause-levels', () => {
        this.game.exitToMenu();
        this.renderLevelsGrid();
        this.showScreen('levels');
      });
      this._onClick('btn-pause-menu', () => {
        this.game.exitToMenu();
        this.refreshMenuSummary();
        this.showScreen('menu');
      });

      // Complete modal
      this._onClick('btn-next-level', () => {
        const nextId = this.game.currentLevel.id + 1;
        if (nextId <= CanSmash.Levels.getCount()) {
          this.game.startLevel(nextId);
        } else {
          this.game.exitToMenu();
          this.renderLevelsGrid();
          this.showScreen('levels');
        }
      });
      this._onClick('btn-complete-replay', () => this.game.restartLevel());
      this._onClick('btn-complete-menu', () => {
        this.game.exitToMenu();
        this.refreshMenuSummary();
        this.showScreen('menu');
      });

      // Game Over modal
      this._onClick('btn-retry', () => this.game.restartLevel());
      this._onClick('btn-gameover-levels', () => {
        this.game.exitToMenu();
        this.renderLevelsGrid();
        this.showScreen('levels');
      });
      this._onClick('btn-gameover-menu', () => {
        this.game.exitToMenu();
        this.refreshMenuSummary();
        this.showScreen('menu');
      });
    },

    showScreen(name) {
      Object.keys(this.screens).forEach((key) => {
        const el = this.screens[key];
        if (!el) return;
        if (key === name) {
          el.classList.add('active');
        } else {
          el.classList.remove('active');
        }
      });
    },

    hideAllScreens() {
      this.showScreen(null);
    },

    setHudVisible(visible) {
      if (visible) {
        this.hud.classList.remove('hidden');
        this.hud.setAttribute('aria-hidden', 'false');
      } else {
        this.hud.classList.add('hidden');
        this.hud.setAttribute('aria-hidden', 'true');
      }
    },

    updateHud({ levelId, totalLevels, score, targetScore, ballsLeft, maxBalls }) {
      this.hudLevel.textContent = `${levelId} / ${totalLevels}`;
      this.hudScore.textContent = score.toLocaleString();
      this.hudTarget.textContent = targetScore.toLocaleString();

      this.hudBalls.innerHTML = '';
      for (let i = 0; i < maxBalls; i++) {
        const dot = document.createElement('span');
        dot.className = 'ball-dot' + (i >= ballsLeft ? ' used' : '');
        this.hudBalls.appendChild(dot);
      }
    },

    updatePower(ratio) {
      const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
      this.hudPowerFill.style.width = `${pct}%`;
      this.hudPowerPct.textContent = `${pct}%`;
    },

    setHintFaded(faded) {
      if (faded) {
        this.hudHint.classList.add('faded');
      } else {
        this.hudHint.classList.remove('faded');
      }
    },

    refreshMenuSummary() {
      const totalStars = CanSmash.Storage.getTotalStars();
      const maxStars = CanSmash.Levels.getCount() * 3;
      const unlocked = CanSmash.Storage.getUnlockedLevel();

      this.menuBestScore.textContent = CanSmash.Storage.getTotalBestScore().toLocaleString();
      this.menuTotalStars.textContent = `${totalStars} / ${maxStars}`;
      this.btnPlayText.textContent = unlocked > 1 ? `PLAY (LVL ${unlocked})` : 'PLAY';
    },

    renderLevelsGrid() {
      const levels = CanSmash.Levels.getAll();
      const unlocked = CanSmash.Storage.getUnlockedLevel();
      const totalStars = CanSmash.Storage.getTotalStars();
      this.levelsTotalStars.textContent = `${totalStars} / ${levels.length * 3}`;

      this.levelsGrid.innerHTML = '';
      levels.forEach((lvl) => {
        const isLocked = lvl.id > unlocked;
        const stars = CanSmash.Storage.getLevelStars(lvl.id);
        const best = CanSmash.Storage.getLevelBest(lvl.id);

        const tile = document.createElement('button');
        tile.className =
          'level-tile' +
          (isLocked ? ' locked' : '') +
          (stars > 0 ? ' completed' : '');
        tile.disabled = isLocked;

        let starsHtml = '';
        for (let s = 1; s <= 3; s++) {
          starsHtml += `<span class="${s <= stars ? 'earned' : ''}">\u2605</span>`;
        }

        tile.innerHTML = `
          <div class="level-num">${isLocked ? '\u{1f512}' : lvl.id}</div>
          <div class="level-name">${lvl.name}</div>
          <div class="level-stars">${starsHtml}</div>
          <div class="level-best">${best > 0 ? best.toLocaleString() : `Goal ${lvl.targetScore}`}</div>
        `;

        if (!isLocked) {
          tile.addEventListener('click', () => {
            CanSmash.Audio.unlock();
            CanSmash.Audio.playClick();
            this.game.startLevel(lvl.id);
          });
        }

        this.levelsGrid.appendChild(tile);
      });
    },

    toggleAllAudio() {
      const settings = CanSmash.Storage.getSettings();
      const anyOn = settings.sfx || settings.music;
      const next = !anyOn;
      CanSmash.Storage.updateSetting('sfx', next);
      CanSmash.Storage.updateSetting('music', next);
      CanSmash.Audio.setSfxEnabled(next);
      CanSmash.Audio.setMusicEnabled(next);
      this.syncSettingsUI();
    },

    syncSettingsUI() {
      const s = CanSmash.Storage.getSettings();
      const applyToggle = (el, val) => {
        if (!el) return;
        el.textContent = val ? 'ON' : 'OFF';
        el.classList.toggle('on', Boolean(val));
      };

      applyToggle(this.toggleSfx, s.sfx);
      applyToggle(this.toggleMusic, s.music);
      applyToggle(this.toggleShake, s.shake);
      applyToggle(this.toggleGuide, s.guide);

      const soundActive = s.sfx || s.music;
      if (this.menuSoundLabel) {
        this.menuSoundLabel.textContent = soundActive ? '\u{1f50a} SOUND: ON' : '\u{1f507} SOUND: OFF';
      }
      if (this.btnHudSound) {
        this.btnHudSound.innerHTML = soundActive ? '<span>\u{1f50a}</span>' : '<span>\u{1f507}</span>';
      }
    },

    showLevelComplete({ level, knockedCount, totalCans, accuracyBonus, totalScore, stars, bestScore, hasNext }) {
      this.completeLevelName.textContent = `Level ${level.id}: ${level.name}`;
      this.completeCans.textContent = `${knockedCount} / ${totalCans}`;
      this.completeAccuracy.textContent = `+${accuracyBonus.toLocaleString()}`;
      this.completeScore.textContent = totalScore.toLocaleString();
      this.completeBest.textContent = bestScore.toLocaleString();
      this.btnNextLevel.textContent = hasNext ? 'NEXT LEVEL \u25b6' : 'ALL LEVELS CLEARED! \u25a6';

      const starEls = this.completeStars.querySelectorAll('.big-star');
      starEls.forEach((el) => el.classList.remove('earned'));

      this.showScreen('complete');

      // Staggered star pop animation
      starEls.forEach((el, idx) => {
        if (idx < stars) {
          global.setTimeout(() => {
            el.classList.add('earned');
          }, 180 + idx * 220);
        }
      });
    },

    showGameOver({ level, knockedCount, totalCans, score }) {
      this.gameoverReason.textContent = `Level ${level.id}: Need ${level.targetScore.toLocaleString()} pts to advance!`;
      this.gameoverCans.textContent = `${knockedCount} / ${totalCans}`;
      this.gameoverTarget.textContent = level.targetScore.toLocaleString();
      this.gameoverScore.textContent = score.toLocaleString();
      this.showScreen('gameover');
    },

    toggleFullscreen() {
      const target = document.getElementById('game-wrapper') || document.documentElement;
      if (!document.fullscreenElement) {
        if (target.requestFullscreen) {
          target.requestFullscreen().catch(() => {});
        }
      } else {
        if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      }
    }
  };

  CanSmash.UI = UI;
})(window);
