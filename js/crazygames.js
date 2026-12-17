/**
 * CrazyGames SDK Integration Adapter
 * Provides safe lifecycle, analytics, and ad integration hooks for CrazyGames HTML5 publishing.
 * Automatically falls back to no-op mode when played locally or outside CrazyGames.
 */
(function (global) {
  'use strict';

  const CanSmash = (global.CanSmash = global.CanSmash || {});

  const CrazyGamesAdapter = {
    initialized: false,
    available: false,
    gameplayActive: false,

    async init() {
      if (this.initialized) return;
      this.initialized = true;

      const sdk = global.CrazyGames && global.CrazyGames.SDK;
      if (!sdk) {
        this.available = false;
        return;
      }

      try {
        if (typeof sdk.init === 'function') {
          await sdk.init();
        }
        this.available = true;
        this.loadingStart();

        // Sync CrazyGames muteAudio setting if supported by SDK v3
        if (sdk.game?.settings?.muteAudio) {
          CanSmash.Audio?.setSfxEnabled?.(false);
          CanSmash.Audio?.setMusicEnabled?.(false);
        }
        sdk.game?.addSettingsChangeListener?.((newSettings) => {
          if (typeof newSettings?.muteAudio === 'boolean') {
            const unmuted = !newSettings.muteAudio;
            CanSmash.Audio?.setSfxEnabled?.(unmuted);
            CanSmash.Audio?.setMusicEnabled?.(unmuted);
            CanSmash.UI?.syncSettingsUI?.();
          }
        });
      } catch (err) {
        this.available = false;
        console.warn('[CrazyGames] SDK init fallback:', err);
      }
    },

    _sdk() {
      return this.available && global.CrazyGames ? global.CrazyGames.SDK : null;
    },

    loadingStart() {
      const sdk = this._sdk();
      try {
        sdk?.game?.loadingStart?.();
      } catch (_) {}
    },

    loadingStop() {
      const sdk = this._sdk();
      try {
        sdk?.game?.loadingStop?.();
      } catch (_) {}
    },

    gameplayStart() {
      if (this.gameplayActive) return;
      this.gameplayActive = true;
      const sdk = this._sdk();
      try {
        sdk?.game?.gameplayStart?.();
      } catch (_) {}
    },

    gameplayStop() {
      if (!this.gameplayActive) return;
      this.gameplayActive = false;
      const sdk = this._sdk();
      try {
        sdk?.game?.gameplayStop?.();
      } catch (_) {}
    },

    happytime() {
      const sdk = this._sdk();
      try {
        sdk?.game?.happytime?.();
      } catch (_) {}
    },

    /**
     * Requests a CrazyGames interstitial (midgame) ad if the SDK is active.
     * Never displays fake ads or interrupts local gameplay when SDK is unavailable.
     */
    async requestInterstitial({ onPause, onResume } = {}) {
      const sdk = this._sdk();
      if (!sdk?.ad?.requestAd) return false;

      return new Promise((resolve) => {
        try {
          sdk.ad.requestAd('midgame', {
            adStarted: () => {
              onPause?.();
            },
            adFinished: () => {
              onResume?.();
              resolve(true);
            },
            adError: () => {
              onResume?.();
              resolve(false);
            }
          });
        } catch (_) {
          onResume?.();
          resolve(false);
        }
      });
    },

    /**
     * Requests a CrazyGames rewarded ad if the SDK is active.
     * Returns true only when an actual SDK rewarded ad completes.
     */
    async requestRewarded({ onPause, onResume } = {}) {
      const sdk = this._sdk();
      if (!sdk?.ad?.requestAd) return false;

      return new Promise((resolve) => {
        try {
          sdk.ad.requestAd('rewarded', {
            adStarted: () => {
              onPause?.();
            },
            adFinished: () => {
              onResume?.();
              resolve(true);
            },
            adError: () => {
              onResume?.();
              resolve(false);
            }
          });
        } catch (_) {
          onResume?.();
          resolve(false);
        }
      });
    }
  };

  CanSmash.CrazyGames = CrazyGamesAdapter;
})(window);
