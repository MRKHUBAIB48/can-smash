/**
 * Persistent Progression & Settings Storage
 * Uses localStorage with safe in-memory fallback for restricted environments.
 */
(function (global) {
  'use strict';

  const CanSmash = (global.CanSmash = global.CanSmash || {});
  const STORAGE_KEY = 'can_smash_arcade_v1';

  const DEFAULT_DATA = {
    unlockedLevel: 1,
    scores: {}, // { [levelId]: number }
    stars: {},  // { [levelId]: 1|2|3 }
    settings: {
      sfx: true,
      music: true,
      shake: true,
      guide: true
    }
  };

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DEFAULT_DATA));
  }

  const Storage = {
    _data: null,

    load() {
      if (this._data) return this._data;
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          this._data = cloneDefaults();
          return this._data;
        }
        const parsed = JSON.parse(raw);
        this._data = {
          unlockedLevel: Math.max(1, Number(parsed.unlockedLevel) || 1),
          scores: parsed.scores && typeof parsed.scores === 'object' ? parsed.scores : {},
          stars: parsed.stars && typeof parsed.stars === 'object' ? parsed.stars : {},
          settings: {
            ...DEFAULT_DATA.settings,
            ...(parsed.settings || {})
          }
        };
      } catch (_) {
        this._data = cloneDefaults();
      }
      return this._data;
    },

    save() {
      if (!this._data) return;
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(this._data));
      } catch (_) {
        // Ignore quota / private browsing errors gracefully
      }
    },

    getUnlockedLevel() {
      return this.load().unlockedLevel;
    },

    getLevelBest(levelId) {
      return Number(this.load().scores[levelId] || 0);
    },

    getLevelStars(levelId) {
      return Number(this.load().stars[levelId] || 0);
    },

    getTotalBestScore() {
      const scores = this.load().scores;
      return Object.values(scores).reduce((sum, val) => sum + (Number(val) || 0), 0);
    },

    getTotalStars() {
      const stars = this.load().stars;
      return Object.values(stars).reduce((sum, val) => sum + (Number(val) || 0), 0);
    },

    recordLevelResult(levelId, score, starsEarned, totalLevels) {
      const data = this.load();
      if (score > (data.scores[levelId] || 0)) {
        data.scores[levelId] = score;
      }
      if (starsEarned > (data.stars[levelId] || 0)) {
        data.stars[levelId] = starsEarned;
      }
      if (starsEarned >= 1 && levelId >= data.unlockedLevel && levelId < totalLevels) {
        data.unlockedLevel = levelId + 1;
      }
      this.save();
    },

    getSettings() {
      return this.load().settings;
    },

    updateSetting(key, value) {
      const data = this.load();
      data.settings[key] = Boolean(value);
      this.save();
    },

    resetProgress() {
      const currentSettings = { ...this.getSettings() };
      this._data = cloneDefaults();
      this._data.settings = currentSettings;
      this.save();
    }
  };

  CanSmash.Storage = Storage;
})(window);
