(function () {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ui = {
    hud: document.getElementById("hud"),
    hudScore: document.getElementById("hud-score"),
    hudWave: document.getElementById("hud-wave"),
    hudBulbs: document.getElementById("hud-bulbs"),
    hudComboWrap: document.getElementById("hud-combo-wrap"),
    hudCombo: document.getElementById("hud-combo"),
    hudIntegrity: document.getElementById("hud-integrity"),
    iconSoundOn: document.getElementById("icon-sound-on"),
    iconSoundOff: document.getElementById("icon-sound-off"),
    overlayTitle: document.getElementById("overlay-title"),
    overlayPause: document.getElementById("overlay-pause"),
    overlayGameOver: document.getElementById("overlay-gameover"),
    titleBest: document.getElementById("title-best"),
    goScore: document.getElementById("go-score"),
    goBest: document.getElementById("go-best"),
    goWave: document.getElementById("go-wave"),
    goBulbs: document.getElementById("go-bulbs"),
    waveBanner: document.getElementById("wave-banner"),
    waveBannerSub: document.getElementById("wave-banner-sub"),
    waveBannerMain: document.getElementById("wave-banner-main"),
  };

  const game = new window.TGC_Game(canvas, ui);
  game._setupDemoChamber();
  game.startLoop();

  document.getElementById("btn-play").addEventListener("click", () => game.startGame());
  document.getElementById("btn-resume").addEventListener("click", () => game.resumeGame());
  document.getElementById("btn-restart-pause").addEventListener("click", () => game.startGame());
  document.getElementById("btn-title-pause").addEventListener("click", () => game.returnToTitle());
  document.getElementById("btn-retry").addEventListener("click", () => game.startGame());
  document.getElementById("btn-title-go").addEventListener("click", () => game.returnToTitle());
  document.getElementById("btn-mute").addEventListener("click", () => game.toggleMute());
  document.getElementById("btn-pause").addEventListener("click", () => {
    if (game.mode === "playing") game.pauseGame();
    else if (game.mode === "paused") game.resumeGame();
  });

  window.__TGC_GAME__ = game;
})();
