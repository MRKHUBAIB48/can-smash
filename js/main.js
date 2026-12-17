/**
 * Application Bootstrap & Lifecycle Management
 */
(function (global) {
  'use strict';

  const CanSmash = (global.CanSmash = global.CanSmash || {});

  async function bootstrap() {
    const settings = CanSmash.Storage.getSettings();
    CanSmash.Audio.init(settings);

    await CanSmash.CrazyGames.init();

    const canvas = document.getElementById('game-canvas');
    const game = new CanSmash.Game(canvas);

    CanSmash.UI.init(game);
    CanSmash.UI.showScreen('menu');
    CanSmash.UI.setHudVisible(false);

    // Responsive resize & visibility pause handling
    global.addEventListener('resize', () => game.resize());
    document.addEventListener('fullscreenchange', () => game.resize());

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && game.state === 'playing') {
        game.pause();
      }
    });

    game.startLoop();
    CanSmash.CrazyGames.loadingStop();

    // Expose handle cleanly for diagnostics if needed
    CanSmash.instance = game;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
