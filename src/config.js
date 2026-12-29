(function (global) {
  "use strict";

  const WORLD = {
    width: 1120,
    height: 680,
    margin: 44,
    cornerRadius: 34,
    capstanX: 560,
    capstanY: 340,
    capstanRadius: 42,
  };

  const PLAYER = {
    radius: 15,
    accel: 1950,
    drag: 6.2,
    maxSpeed: 490,
    tensionSlowFactor: 0.72,
    mouseFollowGain: 9.5,
    invulnDuration: 1.45,
    maxIntegrity: 4,
    startIntegrity: 3,
    coolDuration: 0.85,
  };

  const TENSION = {
    chargeRate: 0.86, // fills 0 -> 1 in ~1.16s
    decayRate: 1.9,
    minSnapThreshold: 0.22,
    sweetSpotMin: 0.55,
    sweetSpotMax: 0.9,
    snapVisualDuration: 0.28,
    snapHitWidth: 26,
    overloadLimit: 1.0,
  };

  const SCORING = {
    bulbIgnite: 150,
    bulbSnapBonus: 100,
    moteCollect: 45,
    wispDestroy: 120,
    relayCascade: 90,
    waveClearBase: 300,
    comboWindow: 3.4,
    maxCombo: 12,
  };

  const STORAGE_KEY = "tungsten_glow_capsten_highscore_v1";

  const PALETTE = {
    bgOuter: "#0b0807",
    bgInner: "#19120d",
    brassDark: "#4e3516",
    brassMid: "#9c7031",
    brassBright: "#e8c47a",
    copperGlow: "#d96c1f",
    tungstenHot: "#fff7dc",
    tungstenGold: "#ffc14a",
    tungstenAmber: "#ef6d18",
    tungstenCherry: "#9a2a0b",
    oxideCore: "#9be2f5",
    oxideEdge: "#356678",
    dangerRed: "#ff4f33",
  };

  /**
   * Approximate blackbody glow ramp for tungsten temperature t in [0, 1].
   */
  function tungstenColor(t, alpha) {
    const v = Math.max(0, Math.min(1, t));
    let r, g, b;
    if (v < 0.35) {
      const k = v / 0.35;
      r = Math.round(92 + k * 116);
      g = Math.round(28 + k * 54);
      b = Math.round(14 + k * 12);
    } else if (v < 0.72) {
      const k = (v - 0.35) / 0.37;
      r = Math.round(208 + k * 47);
      g = Math.round(82 + k * 114);
      b = Math.round(26 + k * 56);
    } else {
      const k = (v - 0.72) / 0.28;
      r = 255;
      g = Math.round(196 + k * 53);
      b = Math.round(82 + k * 144);
    }
    if (alpha === undefined) {
      return `rgb(${r},${g},${b})`;
    }
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function buildWaveConfig(wave) {
    const bulbCount = Math.min(10, 4 + Math.floor((wave - 1) * 1.15));
    const relayCount = wave >= 2 ? Math.min(4, 1 + Math.floor((wave - 1) / 2)) : 0;
    const wispMax = wave === 1 ? 2 : Math.min(9, 2 + Math.floor(wave * 1.05));
    const wispSpawnInterval = Math.max(1.35, 3.6 - wave * 0.28);
    const wispSpeed = Math.min(185, 76 + wave * 12);
    const moteTarget = Math.min(6, 3 + Math.floor(wave / 2));

    const names = [
      "FIRST FILAMENT",
      "BRASS RELAYS",
      "WARM HARMONICS",
      "ARC OVERDRIVE",
      "HIGH VACUUM",
      "GOLDEN COIL",
      "INCANDESCENT",
      "FULL OUTPUT",
    ];
    const title = names[Math.min(names.length - 1, wave - 1)];

    return {
      wave,
      title,
      bulbCount,
      relayCount,
      wispMax,
      wispSpawnInterval,
      wispSpeed,
      moteTarget,
    };
  }

  global.TGC_CONFIG = {
    WORLD,
    PLAYER,
    TENSION,
    SCORING,
    STORAGE_KEY,
    PALETTE,
    tungstenColor,
    buildWaveConfig,
  };
})(window);
