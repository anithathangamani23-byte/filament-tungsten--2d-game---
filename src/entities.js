(function (global) {
  "use strict";

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  /**
   * Shortest distance from point (px, py) to segment (ax, ay) -> (bx, by).
   */
  function pointToSegmentDist(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    const cx = ax + t * abx;
    const cy = ay + t * aby;
    return Math.hypot(px - cx, py - cy);
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function createBulb(x, y) {
    return {
      x,
      y,
      radius: 24,
      heat: 0, // 0 -> 1 ignites
      lit: false,
      ignitePulse: 0,
      phase: Math.random() * Math.PI * 2,
    };
  }

  function createRelay(x, y) {
    return {
      x,
      y,
      radius: 17,
      charge: 0,
      flash: 0,
      angle: Math.random() * Math.PI * 2,
    };
  }

  function createMote(x, y) {
    return {
      x,
      y,
      vx: randRange(-14, 14),
      vy: randRange(-14, 14),
      radius: 8,
      phase: Math.random() * Math.PI * 2,
      life: 16,
      age: 0,
    };
  }

  function createWisp(x, y, speed) {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 16,
      speed,
      wobble: Math.random() * Math.PI * 2,
      spawnFade: 0,
      hp: 1,
    };
  }

  function createDustMote(world) {
    return {
      x: randRange(world.margin, world.width - world.margin),
      y: randRange(world.margin, world.height - world.margin),
      vx: randRange(-9, 9),
      vy: randRange(-11, 5),
      size: randRange(1.0, 2.6),
      alpha: randRange(0.18, 0.55),
      phase: Math.random() * Math.PI * 2,
    };
  }

  function createParticle(x, y, vx, vy, color, size, life, gravity) {
    return {
      x,
      y,
      vx,
      vy,
      color,
      size,
      life,
      maxLife: life,
      gravity: gravity || 0,
    };
  }

  function createFloatingText(x, y, text, color, scale) {
    return {
      x,
      y,
      vy: -48,
      text,
      color: color || "#fff4cc",
      scale: scale || 1,
      life: 0.9,
      maxLife: 0.9,
    };
  }

  global.TGC_Entities = {
    clamp,
    dist,
    pointToSegmentDist,
    randRange,
    createBulb,
    createRelay,
    createMote,
    createWisp,
    createDustMote,
    createParticle,
    createFloatingText,
  };
})(window);
