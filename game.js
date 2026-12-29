/**
 * Tungsten Glow Capsten
 * Basic HTML5 Canvas foundation with a futuristic vacuum tube laboratory theme,
 * responsive layout, loading screen, and reusable rendering functions.
 * No advanced gameplay mechanics are implemented yet.
 */
(function () {
  "use strict";

  const CONFIG = {
    virtualWidth: 1280,
    virtualHeight: 720,
    floorY: 636,
    fixedStep: 1 / 60, // 60 Hz fixed update step for consistent simulation
    maxDelta: 0.05, // Clamp large frame gaps (e.g., tab switch or lag spike)
    maxSubSteps: 5, // Prevent spiral of death on very slow frames
    loadingDuration: 2.2, // seconds
    particleCount: 54,
    steamCount: 28,
    physics: {
      gravity: 1680, // px/s^2 downward acceleration
      jumpStrength: 715, // px/s initial upward impulse (~152px peak jump height)
      maxFallSpeed: 980, // terminal velocity px/s
    },
    capsten: {
      x: 640,
      y: 224,
      outerRadius: 82,
      drumRadius: 54,
      interactionRadius: 175,
      baseRotationSpeed: 0.42,
      engagedRotationSpeed: 4.1,
      ratchetToothCount: 16,
      ratchetClickRate: 3.6, // mechanical clicks per second while pulling
      pullPerClick: 16, // pixels of chain hauled in per ratchet tooth click
    },
    chain: {
      minLength: 96, // retracted just beneath the Capsten bridge (y ~ 370)
      maxLength: 312, // extended cleanly above the steel floor (y ~ 586)
      restLength: 248, // neutral hanging length in the central bay (y ~ 522)
      payoutSpeed: 30, // controlled damped payout when pawl releases
      lockHoldDuration: 0.65, // brief mechanical pawl hold after releasing F
      linkPitch: 12, // center-to-center spacing between adjacent chain links
      linkLength: 16,
      linkWidth: 10,
      maxSwayAngle: 0.14, // strict physical clamp (~8 deg) - no wild whipping
      swayGravity: 26,
      swayDamping: 5.8,
    },
    player: {
      width: 40,
      height: 64,
      speed: 310, // max horizontal speed px/s
      accel: 2400, // smooth ground acceleration px/s^2
      groundDrag: 14, // smooth deceleration factor when stopping on ground
      airAccel: 1650, // responsive air steering px/s^2
      airDrag: 4.5, // gentle air momentum preservation
      footInset: 5, // fair forgiving edge inset for platform landing/departure
      minX: 28, // Inside left structural steel I-beam column
      maxX: 1280 - 28, // Inside right structural steel I-beam column
      minY: 34, // Below overhead steel ceiling gantry beam
    },
    colors: {
      // Futuristic industrial gunmetal, steel, brass, tungsten & cyan palette
      bgInner: "#16202b",
      bgMid: "#0c131a",
      bgOuter: "#05080c",
      wallDark: "#0c1218",
      wallMid: "#131c25",
      wallLight: "#1d2936",
      gridLine: "rgba(82, 220, 242, 0.045)",
      gridAccent: "rgba(82, 220, 242, 0.16)",
      steelShadow: "#141c24",
      steelDark: "#1f2a35",
      steelMid: "#394857",
      steelLight: "#6f8396",
      steelHighlight: "#a6bacb",
      brassDark: "#4e3516",
      brassMid: "#a67b36",
      brassBright: "#e8c47a",
      copper: "#c26d35",
      hazard: "#d9922b",
      tungstenHot: "#fff8de",
      tungstenGold: "#ffbe48",
      tungstenAmber: "#e96a1c",
      cyan: "#52dcf2",
    },
  };

  const LOADING_MESSAGES = [
    "Initializing vacuum chamber...",
    "Sealing glass tube array...",
    "Warming tungsten filaments...",
    "Calibrating capstan ring...",
    "Laboratory ready.",
  ];

  // Shared application state
  const state = {
    initialized: false,
    eventsBound: false,
    isRunning: false,
    rafId: null,
    resizeObserver: null,
    mode: "loading", // "loading" | "title" | "standby"
    time: 0,
    lastFrame: 0,
    accumulator: 0,
    loadProgress: 0,
    viewWidth: 1280,
    viewHeight: 720,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    capsten: null,
    chain: null,
    keys: {
      left: false,
      right: false,
      jumpHeld: false,
      jumpQueued: false,
      capsten: false, // F held for manual ratchet boost
      activateQueued: false, // E pressed to activate when in range
      releaseQueued: false, // H pressed to release active Capsten
    },
    player: null,
    playerDust: [],
    platforms: [],
    pipes: [],
    lamps: [],
    gauges: [],
    tubes: [],
    steam: [],
    particles: [],
  };

  // Cached DOM references
  const dom = {};

  function cacheDomElements() {
    dom.canvas = document.getElementById("game-canvas");
    dom.ctx = dom.canvas ? dom.canvas.getContext("2d") : null;
    dom.labHud = document.getElementById("lab-hud");
    dom.capstenHudBadge = document.getElementById("capsten-hud-badge");
    dom.capstenStatus = document.getElementById("capsten-status");
    dom.chamberStatus = document.getElementById("chamber-status");
    dom.loadingScreen = document.getElementById("loading-screen");
    dom.titleScreen = document.getElementById("title-screen");
    dom.loaderBarWrap = document.getElementById("loader-bar-wrap");
    dom.loaderFill = document.getElementById("loader-fill");
    dom.loaderStatus = document.getElementById("loader-status");
    dom.loaderPercent = document.getElementById("loader-percent");
    dom.btnStart = document.getElementById("btn-start");
    dom.btnBackTitle = document.getElementById("btn-back-title");
  }

  /* ------------------------------------------------------------------------
   * Responsive Canvas Resizing & Clearing System
   * --------------------------------------------------------------------- */
  function resizeCanvas() {
    if (!dom.canvas || !dom.ctx) return false;

    const container = dom.canvas.parentElement;
    const rect = container ? container.getBoundingClientRect() : null;
    const cssWidth = rect && rect.width > 0 ? rect.width : window.innerWidth;
    const cssHeight = rect && rect.height > 0 ? rect.height : window.innerHeight;

    if (!Number.isFinite(cssWidth) || !Number.isFinite(cssHeight) || cssWidth <= 0 || cssHeight <= 0) {
      return false;
    }

    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextViewWidth = Math.max(1, Math.round(cssWidth));
    const nextViewHeight = Math.max(1, Math.round(cssHeight));
    const nextPixelWidth = Math.max(1, Math.round(nextViewWidth * nextDpr));
    const nextPixelHeight = Math.max(1, Math.round(nextViewHeight * nextDpr));

    const sizeChanged =
      dom.canvas.width !== nextPixelWidth ||
      dom.canvas.height !== nextPixelHeight ||
      state.dpr !== nextDpr;

    state.dpr = nextDpr;
    state.viewWidth = nextViewWidth;
    state.viewHeight = nextViewHeight;

    if (sizeChanged) {
      dom.canvas.width = nextPixelWidth;
      dom.canvas.height = nextPixelHeight;
      dom.canvas.style.width = `${state.viewWidth}px`;
      dom.canvas.style.height = `${state.viewHeight}px`;
    }

    // Fit virtual coordinate space cleanly inside any viewport aspect ratio
    const scaleX = state.viewWidth / CONFIG.virtualWidth;
    const scaleY = state.viewHeight / CONFIG.virtualHeight;
    state.scale = Math.max(0.01, Math.min(scaleX, scaleY));
    state.offsetX = (state.viewWidth - CONFIG.virtualWidth * state.scale) * 0.5;
    state.offsetY = (state.viewHeight - CONFIG.virtualHeight * state.scale) * 0.5;

    // Immediately redraw after resize to prevent blank/flashing frames
    if (sizeChanged && state.initialized) {
      render();
    }

    return true;
  }

  function clearCanvas(ctx) {
    if (!ctx || !dom.canvas) return;
    // Reset any active transforms so the full backing buffer is always cleared
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, dom.canvas.width, dom.canvas.height);
  }

  /* ------------------------------------------------------------------------
   * Reusable Platform Factory & Scene Initialization Helpers
   * --------------------------------------------------------------------- */
  function createPlatform(options) {
    const x = Number(options.x) || 0;
    const y = Number(options.y) || 0;
    const w = Math.max(1, Number(options.w) || 100);
    const h = Math.max(1, Number(options.h) || 20);
    return {
      id: options.id || `plat_${x}_${y}`,
      label: options.label || String(options.type || "PLATFORM").toUpperCase(),
      x,
      y,
      w,
      h,
      type: options.type || "catwalk",
      support: options.support || "none",
      oneWay: Boolean(options.oneWay),
      get left() {
        return this.x;
      },
      get right() {
        return this.x + this.w;
      },
      get top() {
        return this.y;
      },
      get bottom() {
        return this.y + this.h;
      },
    };
  }

  function createPlatforms() {
    // Standardized reusable platform objects for rendering and collision
    return [
      createPlatform({
        id: "ground_floor",
        label: "GROUND",
        x: 0,
        y: CONFIG.floorY,
        w: CONFIG.virtualWidth,
        h: 84,
        type: "floor",
        support: "none",
        oneWay: false,
      }),
      createPlatform({
        id: "catwalk_left",
        label: "LEFT CATWALK",
        x: 68,
        y: 508,
        w: 256,
        h: 24,
        type: "catwalk",
        support: "struts",
        oneWay: true,
      }),
      createPlatform({
        id: "catwalk_right",
        label: "RIGHT CATWALK",
        x: 956,
        y: 508,
        w: 256,
        h: 24,
        type: "catwalk",
        support: "struts",
        oneWay: true,
      }),
      createPlatform({
        id: "suspended_left",
        label: "MID-LEFT DECK",
        x: 238,
        y: 392,
        w: 212,
        h: 22,
        type: "suspended",
        support: "cables",
        oneWay: true,
      }),
      createPlatform({
        id: "suspended_right",
        label: "MID-RIGHT DECK",
        x: 830,
        y: 392,
        w: 212,
        h: 22,
        type: "suspended",
        support: "cables",
        oneWay: true,
      }),
      createPlatform({
        id: "capsten_bridge",
        label: "CAPSTEN BRIDGE",
        x: 486,
        y: 336,
        w: 308,
        h: 26,
        type: "bridge",
        support: "pillars",
        oneWay: true,
      }),
      createPlatform({
        id: "ledge_left",
        label: "UPPER-LEFT LEDGE",
        x: 56,
        y: 264,
        w: 184,
        h: 20,
        type: "ledge",
        support: "brackets",
        oneWay: true,
      }),
      createPlatform({
        id: "ledge_right",
        label: "UPPER-RIGHT LEDGE",
        x: 1040,
        y: 264,
        w: 184,
        h: 20,
        type: "ledge",
        support: "brackets",
        oneWay: true,
      }),
    ];
  }

  function createPipes() {
    return [
      // Upper overhead manifold
      { x1: 0, y1: 68, x2: 1280, y2: 68, diameter: 20, color: "steel", flangeStep: 180 },
      { x1: 0, y1: 98, x2: 1280, y2: 98, diameter: 11, color: "brass", flangeStep: 240 },
      // Vertical supply conduits flanking the central bay
      { x1: 420, y1: 68, x2: 420, y2: CONFIG.floorY, diameter: 18, color: "steel", flangeStep: 115 },
      { x1: 860, y1: 68, x2: 860, y2: CONFIG.floorY, diameter: 18, color: "steel", flangeStep: 115 },
      // Copper secondary feed lines
      { x1: 112, y1: 68, x2: 112, y2: CONFIG.floorY, diameter: 14, color: "copper", flangeStep: 130 },
      { x1: 1168, y1: 68, x2: 1168, y2: CONFIG.floorY, diameter: 14, color: "copper", flangeStep: 130 },
      // Lower horizontal steam headers
      { x1: 0, y1: 582, x2: 1280, y2: 582, diameter: 16, color: "steel", flangeStep: 160 },
      { x1: 112, y1: 454, x2: 420, y2: 454, diameter: 12, color: "brass", flangeStep: 110 },
      { x1: 860, y1: 454, x2: 1168, y2: 454, diameter: 12, color: "brass", flangeStep: 110 },
    ];
  }

  function createLamps() {
    return [
      { x: 250, y: 128, cordTop: 0, coneWidth: 260, coneHeight: 420, phase: 0.4 },
      { x: 640, y: 92, cordTop: 0, coneWidth: 390, coneHeight: 490, phase: 1.8 },
      { x: 1030, y: 128, cordTop: 0, coneWidth: 260, coneHeight: 420, phase: 3.1 },
    ];
  }

  function createGauges() {
    return [
      { x: 170, y: 192, r: 22, phase: 0.3 },
      { x: 1110, y: 192, r: 22, phase: 2.1 },
      { x: 420, y: 492, r: 17, phase: 1.2 },
      { x: 860, y: 492, r: 17, phase: 3.6 },
    ];
  }

  function createVacuumTubes() {
    // Grounded vacuum tube banks in open bays + compact under-catwalk + upper ledge tubes
    return [
      { x: 162, baseY: CONFIG.floorY, width: 32, height: 78, phase: 0.1, baseIntensity: 0.8 },
      { x: 356, baseY: CONFIG.floorY, width: 42, height: 128, phase: 1.0, baseIntensity: 0.94 },
      { x: 562, baseY: CONFIG.floorY, width: 36, height: 96, phase: 1.9, baseIntensity: 0.8 },
      { x: 718, baseY: CONFIG.floorY, width: 36, height: 96, phase: 2.7, baseIntensity: 0.8 },
      { x: 924, baseY: CONFIG.floorY, width: 42, height: 128, phase: 3.4, baseIntensity: 0.94 },
      { x: 1118, baseY: CONFIG.floorY, width: 32, height: 78, phase: 4.1, baseIntensity: 0.8 },
      { x: 148, baseY: 264, width: 30, height: 78, phase: 0.7, baseIntensity: 0.85 },
      { x: 1132, baseY: 264, width: 30, height: 78, phase: 2.4, baseIntensity: 0.85 },
    ];
  }

  function createSteamPlumes() {
    const vents = [
      { x: 112, y: 454 },
      { x: 420, y: 582 },
      { x: 860, y: 582 },
      { x: 1168, y: 454 },
    ];
    const plumes = [];
    for (let i = 0; i < CONFIG.steamCount; i++) {
      const vent = vents[i % vents.length];
      plumes.push({
        ventX: vent.x,
        ventY: vent.y,
        x: vent.x + (Math.random() - 0.5) * 14,
        y: vent.y - Math.random() * 95,
        vx: (Math.random() - 0.5) * 16,
        vy: -18 - Math.random() * 24,
        radius: 10 + Math.random() * 18,
        life: Math.random(),
        speed: 0.22 + Math.random() * 0.22,
      });
    }
    return plumes;
  }

  function createLabParticles() {
    const particles = [];
    for (let i = 0; i < CONFIG.particleCount; i++) {
      particles.push({
        x: Math.random() * CONFIG.virtualWidth,
        y: Math.random() * (CONFIG.floorY - 12),
        vx: (Math.random() - 0.5) * 14,
        vy: -5 - Math.random() * 12,
        radius: 1.0 + Math.random() * 2.2,
        alpha: 0.18 + Math.random() * 0.52,
        isWarm: Math.random() > 0.25,
      });
    }
    return particles;
  }

  function createCapsten() {
    const c = CONFIG.capsten;
    return {
      x: c.x,
      y: c.y,
      outerRadius: c.outerRadius,
      drumRadius: c.drumRadius,
      interactionRadius: c.interactionRadius,
      angle: 0, // outer geared flywheel rotation (radians)
      drumAngle: 0, // inner wound tungsten drum rotation (radians)
      rotationSpeed: c.baseRotationSpeed,
      playerInRange: false,
      activated: false, // latched ON with E inside valid range, released with H or leaving range
      engaged: false,
      power: 0, // smooth 0 -> 1 energy ramp
      lastHudKey: "",
      glowIntensity: 0.72,
      pulsePhase: 0,
      distanceToPlayer: Infinity,
      sparkTimer: 0,
      ratchetPhase: 0, // 0 -> 1 builds up to next mechanical click
      ratchetNotch: 0,
      pawlKick: 0, // 0 -> 1 springy lever recoil on click
      clickFlash: 0, // visual ring pulse on each ratchet notch
      lockTimer: 0, // holds position briefly after releasing F
    };
  }

  function createAnchorChain(capsten) {
    const cfg = CONFIG.chain;
    const anchorX = capsten ? capsten.x : CONFIG.capsten.x;
    const anchorY = (capsten ? capsten.y : CONFIG.capsten.y) + CONFIG.capsten.drumRadius - 4;
    const length = cfg.restLength;
    return {
      anchorX,
      anchorY,
      endX: anchorX,
      endY: anchorY + length,
      length,
      targetLength: length,
      minLength: cfg.minLength,
      maxLength: cfg.maxLength,
      restLength: cfg.restLength,
      linkPitch: cfg.linkPitch,
      linkLength: cfg.linkLength,
      linkWidth: cfg.linkWidth,
      tension: 0, // 0 -> 1 normalized pull tension
      loadTension: 0, // external load hook (0 -> 1) ready for barge integration
      swayAngle: 0,
      swayVel: 0,
      maxSwayAngle: cfg.maxSwayAngle,
      effectiveSway: 0,
      stretchOffset: 0, // tiny clamped elastic tug during ratchet clicks
      isHauling: false,
      isLocked: true,
      attachedBarge: null, // future barge object slot
    };
  }

  function attachBargeToChain(barge) {
    const ch = state.chain;
    if (!ch || !barge) return false;
    ch.attachedBarge = barge;
    const mass = Number.isFinite(barge.mass) ? barge.mass : 1;
    ch.loadTension = Math.max(0.15, Math.min(0.65, mass * 0.28));
    return true;
  }

  function detachBargeFromChain() {
    const ch = state.chain;
    if (!ch) return;
    ch.attachedBarge = null;
    ch.loadTension = 0;
  }

  function getChainAnchorPoint() {
    const ch = state.chain;
    if (!ch) return null;
    return {
      x: ch.endX,
      y: ch.endY,
      length: ch.length,
      minLength: ch.minLength,
      maxLength: ch.maxLength,
      tension: ch.tension,
      swayAngle: ch.effectiveSway,
      isRetracted: ch.length <= ch.minLength + 1,
      isExtended: ch.length >= ch.maxLength - 1,
      hasBarge: Boolean(ch.attachedBarge),
    };
  }

  function createPlayer() {
    const { width, height, speed } = CONFIG.player;
    return {
      x: (CONFIG.virtualWidth - width) * 0.5,
      y: CONFIG.floorY - height,
      width,
      height,
      vx: 0,
      vy: 0,
      speed,
      isGrounded: true,
      standingPlatform: null,
      facing: 1, // 1 = right, -1 = left
      state: "idle", // "idle" | "running" | "jumping" | "falling"
      animTime: 0,
      dustTimer: 0,
    };
  }

  function initLaboratoryElements() {
    state.platforms = createPlatforms();
    state.pipes = createPipes();
    state.lamps = createLamps();
    state.gauges = createGauges();
    state.tubes = createVacuumTubes();
    state.steam = createSteamPlumes();
    state.particles = createLabParticles();
    state.capsten = createCapsten();
    state.chain = createAnchorChain(state.capsten);
    state.player = createPlayer();
    state.playerDust = [];
  }

  /* ------------------------------------------------------------------------
   * UI State Transitions
   * --------------------------------------------------------------------- */
  function setMode(nextMode) {
    state.mode = nextMode;
    if (nextMode !== "standby") {
      resetInput();
    }
    if (dom.loadingScreen) {
      dom.loadingScreen.classList.toggle("hidden", nextMode !== "loading");
    }
    if (dom.titleScreen) {
      dom.titleScreen.classList.toggle("hidden", nextMode !== "title");
    }
    if (dom.labHud) {
      dom.labHud.classList.toggle("hidden", nextMode !== "standby");
    }
  }

  function updateLoadingProgress(dt) {
    if (state.mode !== "loading") return;

    state.loadProgress = Math.min(1, state.loadProgress + dt / CONFIG.loadingDuration);
    const percent = Math.round(state.loadProgress * 100);

    if (dom.loaderFill) dom.loaderFill.style.width = `${percent}%`;
    if (dom.loaderPercent) dom.loaderPercent.textContent = `${percent}%`;
    if (dom.loaderBarWrap) dom.loaderBarWrap.setAttribute("aria-valuenow", String(percent));

    const msgIndex = Math.min(
      LOADING_MESSAGES.length - 1,
      Math.floor(state.loadProgress * LOADING_MESSAGES.length)
    );
    if (dom.loaderStatus) dom.loaderStatus.textContent = LOADING_MESSAGES[msgIndex];

    if (state.loadProgress >= 1) {
      setMode("title");
    }
  }

  /* ------------------------------------------------------------------------
   * Update Function (fixed-timestep simulation)
   * --------------------------------------------------------------------- */
  function updateParticles(dt) {
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.y < -10) {
        p.y = CONFIG.floorY - 8;
        p.x = Math.random() * CONFIG.virtualWidth;
      }
      if (p.x < -10) p.x = CONFIG.virtualWidth + 10;
      if (p.x > CONFIG.virtualWidth + 10) p.x = -10;
    }
  }

  function updateSteam(dt) {
    for (const s of state.steam) {
      s.life += s.speed * dt;
      if (s.life >= 1) {
        s.life = 0;
        s.x = s.ventX + (Math.random() - 0.5) * 10;
        s.y = s.ventY;
        s.vx = (Math.random() - 0.5) * 16;
        s.vy = -18 - Math.random() * 22;
      } else {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
    }
  }

  function spawnFootBurst(x, y, count, speedX, speedY) {
    for (let i = 0; i < count; i++) {
      state.playerDust.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - 2,
        vx: (Math.random() - 0.5) * speedX,
        vy: -14 - Math.random() * speedY,
        radius: 2.2 + Math.random() * 2.5,
        life: 0.28 + Math.random() * 0.16,
        maxLife: 0.44,
        isSpark: Math.random() > 0.5,
      });
    }
  }

  /* ------------------------------------------------------------------------
   * Platform Collision Helpers (swept landing, solid walls, boundary clamps)
   * --------------------------------------------------------------------- */
  function getPlayerFootSpan(p) {
    const inset = CONFIG.player.footInset;
    return {
      left: p.x + inset,
      right: p.x + p.width - inset,
    };
  }

  function overlapsHorizontally(aLeft, aRight, bLeft, bRight) {
    return aRight > bLeft && aLeft < bRight;
  }

  function resolveHorizontalCollisions(p, prevLeft, prevRight) {
    const minX = CONFIG.player.minX;
    const maxX = CONFIG.player.maxX - p.width;

    // Chamber side wall boundaries
    if (p.x < minX) {
      p.x = minX;
      p.vx = 0;
    } else if (p.x > maxX) {
      p.x = maxX;
      p.vx = 0;
    }

    // Solid (non-one-way) elevated platform side collision prevention
    const pTop = p.y + 4;
    const pBottom = p.y + p.height - 4;
    for (const plat of state.platforms) {
      if (plat.oneWay || plat.type === "floor") continue;
      if (pBottom <= plat.top || pTop >= plat.bottom) continue;

      if (p.vx > 0 && prevRight <= plat.left && p.x + p.width > plat.left) {
        p.x = plat.left - p.width;
        p.vx = 0;
      } else if (p.vx < 0 && prevLeft >= plat.right && p.x < plat.right) {
        p.x = plat.right;
        p.vx = 0;
      }
    }
  }

  function resolveVerticalCollisions(p, prevBottom, wasGrounded, prevPlatform) {
    // Overhead ceiling boundary (below steel gantry beam)
    if (p.y < CONFIG.player.minY) {
      p.y = CONFIG.player.minY;
      if (p.vy < 0) p.vy = 0;
    }

    const nextBottom = p.y + p.height;
    const span = getPlayerFootSpan(p);
    let landedPlatform = null;

    if (p.vy >= 0) {
      for (const plat of state.platforms) {
        if (!overlapsHorizontally(span.left, span.right, plat.left, plat.right)) continue;

        // Swept top-surface detection prevents tunneling through thin platforms
        const crossedTop = prevBottom <= plat.top + 6 && nextBottom >= plat.top;
        // Maintain stable ground contact when running across the same platform
        const stayedOnSame =
          wasGrounded &&
          prevPlatform &&
          prevPlatform.id === plat.id &&
          Math.abs(nextBottom - plat.top) <= 10;

        if (crossedTop || stayedOnSame) {
          if (!landedPlatform || plat.top < landedPlatform.top) {
            landedPlatform = plat;
          }
        }
      }
    }

    // Hard safety fallback at the main steel floor so the player can never fall out
    if (!landedPlatform && nextBottom >= CONFIG.floorY) {
      landedPlatform =
        state.platforms.find((plat) => plat.type === "floor") || {
          id: "ground_floor",
          label: "GROUND",
          top: CONFIG.floorY,
        };
    }

    if (landedPlatform) {
      p.y = landedPlatform.top - p.height;
      if (!wasGrounded && p.vy > 140) {
        spawnFootBurst(p.x + p.width * 0.5, landedPlatform.top, 8, 120, 42);
      }
      p.vy = 0;
      p.isGrounded = true;
      p.standingPlatform = landedPlatform;
    } else {
      p.isGrounded = false;
      p.standingPlatform = null;
    }
  }

  function findSupportBelow(centerX, footY) {
    let closestY = CONFIG.floorY;
    for (const plat of state.platforms) {
      if (centerX >= plat.left - 8 && centerX <= plat.right + 8) {
        if (plat.top >= footY - 4 && plat.top < closestY) {
          closestY = plat.top;
        }
      }
    }
    return closestY;
  }

  function triggerRatchetClick(c, ch) {
    const toothStep = (Math.PI * 2) / CONFIG.capsten.ratchetToothCount;
    c.ratchetNotch = (c.ratchetNotch + 1) % CONFIG.capsten.ratchetToothCount;
    c.angle += toothStep;
    c.drumAngle -= toothStep * 1.35;
    c.pawlKick = 1;
    c.clickFlash = 1;

    // Haul chain upward by one mechanical ratchet click (clamped cleanly)
    const nextTarget = Math.max(ch.minLength, ch.targetLength - CONFIG.capsten.pullPerClick);
    const pulled = nextTarget < ch.targetLength;
    ch.targetLength = nextTarget;

    // Crisp tug impulse on tension and tiny bounded sway kick
    ch.tension = Math.min(1, ch.tension + (pulled ? 0.24 : 0.12));
    ch.stretchOffset = Math.min(3.5, ch.stretchOffset + (pulled ? 2.2 : 1.0));
    ch.swayVel += (Math.random() - 0.5) * 0.22;

    // Mechanical spark burst right at the ratchet pawl tooth contact point
    const pawlAngle = -Math.PI * 0.25;
    const sx = c.x + Math.cos(pawlAngle) * (c.outerRadius + 2);
    const sy = c.y + Math.sin(pawlAngle) * (c.outerRadius + 2);
    for (let i = 0; i < 6; i++) {
      const a = pawlAngle + (Math.random() - 0.5) * 1.3;
      const spd = 45 + Math.random() * 85;
      state.playerDust.push({
        x: sx,
        y: sy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        radius: 1.8 + Math.random() * 2.0,
        life: 0.22 + Math.random() * 0.16,
        maxLife: 0.38,
        isSpark: true,
      });
    }
  }

  function updateAnchorChain(dt, c) {
    const ch = state.chain;
    if (!ch || !c) return;

    const cfg = CONFIG.chain;
    ch.anchorX = c.x;
    ch.anchorY = c.y + c.drumRadius - 4;

    if (c.engaged) {
      ch.isHauling = true;
      ch.isLocked = false;
      c.lockTimer = cfg.lockHoldDuration;
    } else {
      ch.isHauling = false;
      if (c.lockTimer > 0) {
        c.lockTimer = Math.max(0, c.lockTimer - dt);
        ch.isLocked = true;
      } else {
        ch.isLocked = false;
        // Controlled damped payout back toward resting length (or load limit)
        const targetRest = ch.attachedBarge ? ch.maxLength - 18 : ch.restLength;
        if (ch.targetLength < targetRest) {
          ch.targetLength = Math.min(targetRest, ch.targetLength + cfg.payoutSpeed * dt);
          // Reverse drum smoothly while paying out slack
          const payoutStep = cfg.payoutSpeed * dt * 0.014;
          c.angle -= payoutStep;
          c.drumAngle += payoutStep * 1.35;
        }
      }
    }

    // Smoothly approach targetLength with no snapping or overshoot
    const diff = ch.targetLength - ch.length;
    ch.length += diff * Math.min(1, dt * 11);
    ch.length = Math.max(ch.minLength, Math.min(ch.maxLength, ch.length));

    // Calculate physical normalized tension (pull + height strain + future barge load)
    const retractRatio =
      1 - (ch.length - ch.minLength) / Math.max(1, ch.maxLength - ch.minLength);
    const targetTension = Math.min(
      1,
      ch.loadTension +
        (c.engaged ? 0.52 + retractRatio * 0.42 : ch.isLocked ? retractRatio * 0.35 : retractRatio * 0.14)
    );
    ch.tension += (targetTension - ch.tension) * Math.min(1, dt * 4.8);
    ch.stretchOffset *= Math.exp(-16 * dt);

    // Subtle damped pendulum sway (straightens cleanly under high tension)
    const restSway = Math.sin(state.time * 1.15) * 0.012 * (1 - ch.tension * 0.7);
    const swayAccel =
      -cfg.swayGravity * (ch.swayAngle - restSway) - cfg.swayDamping * ch.swayVel;
    ch.swayVel += swayAccel * dt;
    ch.swayAngle += ch.swayVel * dt;
    ch.swayAngle = Math.max(-ch.maxSwayAngle, Math.min(ch.maxSwayAngle, ch.swayAngle));
    ch.effectiveSway = ch.swayAngle * (1 - ch.tension * 0.85);

    // Apply subtle sway only below the bridge fairlead (y = 362) so chain never clips deck
    const fairleadY = 362;
    const freeLen = Math.max(0, ch.anchorY + ch.length - fairleadY);
    ch.endX = ch.anchorX + Math.sin(ch.effectiveSway) * freeLen;
    ch.endY = Math.min(
      CONFIG.floorY - 22,
      fairleadY + Math.cos(ch.effectiveSway) * freeLen - ch.stretchOffset
    );
  }

  function updateCapstenHud(c) {
    if (!dom.capstenHudBadge || !dom.capstenStatus || !c) return;

    let label = "STANDBY";
    let modeClass = "";
    if (c.activated && c.engaged) {
      label = c.hauling ? "RATCHETING" : "ACTIVE";
      modeClass = "active";
    } else if (c.playerInRange) {
      label = "IN RANGE [E]";
      modeClass = "in-range";
    } else if (state.mode === "standby") {
      label = "OUT OF RANGE";
    }

    const hudKey = `${label}|${modeClass}`;
    if (c.lastHudKey === hudKey) return;
    c.lastHudKey = hudKey;

    dom.capstenStatus.textContent = label;
    dom.capstenHudBadge.classList.remove("in-range", "active");
    if (modeClass) {
      dom.capstenHudBadge.classList.add(modeClass);
    }

    if (dom.chamberStatus) {
      dom.chamberStatus.textContent = c.activated ? "ACTIVE" : "STANDBY";
    }
  }

  function updateCapstenEngagement(dt) {
    const c = state.capsten;
    const ch = state.chain;
    if (!c) return;

    const p = state.player;
    if (p) {
      const px = p.x + p.width * 0.5;
      const py = p.y + p.height * 0.5;
      c.distanceToPlayer = Math.hypot(px - c.x, py - c.y);
      c.playerInRange = state.mode === "standby" && c.distanceToPlayer <= c.interactionRadius;
    } else {
      c.distanceToPlayer = Infinity;
      c.playerInRange = false;
    }

    // Release automatically if player leaves valid interaction range (small hysteresis prevents edge flicker)
    const releaseRadius = c.interactionRadius + 24;
    if (state.mode !== "standby" || c.distanceToPlayer > releaseRadius) {
      c.activated = false;
    }

    // E activates only when player is strictly inside the valid interaction range
    if (state.keys.activateQueued) {
      if (state.mode === "standby" && c.playerInRange) {
        c.activated = true;
      }
      state.keys.activateQueued = false;
    }

    // H explicitly releases the Capsten from active state
    if (state.keys.releaseQueued) {
      c.activated = false;
      state.keys.releaseQueued = false;
    }

    // Active when latched via E (player moves freely on bridge), or when holding F in range
    const manualPull = c.playerInRange && state.keys.capsten;
    c.hauling = (c.activated && state.keys.capsten) || manualPull;
    c.engaged = c.activated || manualPull;

    if (c.engaged) {
      c.power = Math.min(1, c.power + dt * 3.4);
      // Ratchet drives continuously at normal pace when activated (E), faster when holding F
      const rateScale = c.hauling ? 1.15 : 0.72;
      c.ratchetPhase += dt * CONFIG.capsten.ratchetClickRate * rateScale;
      if (c.ratchetPhase >= 1) {
        c.ratchetPhase -= 1;
        if (ch) triggerRatchetClick(c, ch);
      }
    } else {
      c.power = Math.max(0, c.power - dt * 2.2);
      c.ratchetPhase = Math.max(0, c.ratchetPhase - dt * 2.5);
      // Gentle idle ambient wheel drift only when not locked after hauling
      if (c.lockTimer <= 0 && (!ch || Math.abs(ch.targetLength - ch.length) < 0.8)) {
        const idleSpin =
          state.mode === "standby"
            ? CONFIG.capsten.baseRotationSpeed * (c.playerInRange ? 0.55 : 0.35)
            : 0.25;
        c.angle += idleSpin * dt;
        c.drumAngle -= idleSpin * 1.2 * dt;
      }
    }

    // Decay visual pawl kick & click pulse cleanly
    c.pawlKick = Math.max(0, c.pawlKick - dt * 6.5);
    c.clickFlash = Math.max(0, c.clickFlash - dt * 3.8);
    c.pulsePhase += dt * (2.4 + c.power * 5.2);

    const warmFactor = state.mode === "loading" ? 0.32 + state.loadProgress * 0.68 : 1;
    const breath = 0.88 + Math.sin(c.pulsePhase) * 0.12;
    c.glowIntensity =
      warmFactor * (0.68 + c.power * 0.52 + c.clickFlash * 0.28 + (c.playerInRange ? 0.12 : 0)) * breath;

    // Emit crisp golden tungsten sparks from the spinning drum when engaged
    if (c.power > 0.2) {
      c.sparkTimer -= dt;
      if (c.sparkTimer <= 0) {
        c.sparkTimer = Math.max(0.035, 0.13 - c.power * 0.08);
        const a = Math.random() * Math.PI * 2;
        const r = c.drumRadius + 6;
        state.playerDust.push({
          x: c.x + Math.cos(a) * r,
          y: c.y + Math.sin(a) * r,
          vx: Math.cos(a) * (40 + Math.random() * 65),
          vy: Math.sin(a) * (40 + Math.random() * 65) - 20,
          radius: 1.8 + Math.random() * 2.2,
          life: 0.26 + Math.random() * 0.18,
          maxLife: 0.44,
          isSpark: true,
        });
      }
    }

    if (ch) {
      updateAnchorChain(dt, c);
    }

    updateCapstenHud(c);
  }

  function updatePlayer(dt) {
    const p = state.player;
    if (!p) return;

    // 1. Read responsive directional input (active only in standby mode)
    let moveDir = 0;
    if (state.mode === "standby") {
      if (state.keys.left) moveDir -= 1;
      if (state.keys.right) moveDir += 1;
    }

    // 2. Smooth horizontal acceleration & drag (responsive on ground and in air)
    const accel = p.isGrounded ? CONFIG.player.accel : CONFIG.player.airAccel;
    const drag = p.isGrounded ? CONFIG.player.groundDrag : CONFIG.player.airDrag;

    if (moveDir !== 0) {
      p.facing = moveDir;
      p.vx += moveDir * accel * dt;
      if (Math.abs(p.vx) > p.speed) {
        p.vx = Math.sign(p.vx) * p.speed;
      }
    } else {
      p.vx *= Math.exp(-drag * dt);
      if (Math.abs(p.vx) < 6) {
        p.vx = 0;
      }
    }

    // 3. Single grounded jump check (prevents repeated jumping while airborne)
    if (state.mode === "standby" && state.keys.jumpQueued && p.isGrounded) {
      p.vy = -CONFIG.physics.jumpStrength;
      p.isGrounded = false;
      p.standingPlatform = null;
      spawnFootBurst(p.x + p.width * 0.5, p.y + p.height, 6, 95, 36);
    }
    state.keys.jumpQueued = false;

    // 4. Horizontal integration, side wall collisions & chamber boundary clamping
    const prevLeft = p.x;
    const prevRight = p.x + p.width;
    p.x += p.vx * dt;
    resolveHorizontalCollisions(p, prevLeft, prevRight);

    // 5. Gravity, vertical velocity integration & swept platform collision resolution
    const prevBottom = p.y + p.height;
    const wasGrounded = p.isGrounded;
    const prevPlatform = p.standingPlatform;
    p.vy = Math.min(CONFIG.physics.maxFallSpeed, p.vy + CONFIG.physics.gravity * dt);
    p.y += p.vy * dt;
    resolveVerticalCollisions(p, prevBottom, wasGrounded, prevPlatform);

    // 7. Visual state & animation timing
    if (!p.isGrounded) {
      p.state = p.vy < 0 ? "jumping" : "falling";
      p.animTime += dt * 4.5;
      p.dustTimer = 0;
    } else if (Math.abs(p.vx) > 18) {
      p.state = "running";
      const speedRatio = Math.min(1.2, Math.abs(p.vx) / p.speed);
      p.animTime += dt * (8 + speedRatio * 5);

      // Subtle warm spark/dust puffs kicked up behind running boots
      p.dustTimer -= dt;
      if (p.dustTimer <= 0) {
        p.dustTimer = 0.085;
        state.playerDust.push({
          x: p.x + p.width * 0.5 - p.facing * 10 + (Math.random() - 0.5) * 6,
          y: p.y + p.height - 3,
          vx: -p.facing * (28 + Math.random() * 32),
          vy: -16 - Math.random() * 24,
          radius: 2.2 + Math.random() * 2.4,
          life: 0.34,
          maxLife: 0.34,
          isSpark: Math.random() > 0.55,
        });
      }
    } else {
      p.state = "idle";
      p.animTime += dt * 2.6;
      p.dustTimer = 0;
    }

    // 8. Update foot dust/spark particles
    for (let i = state.playerDust.length - 1; i >= 0; i--) {
      const d = state.playerDust[i];
      d.life -= dt;
      if (d.life <= 0) {
        state.playerDust.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 45 * dt;
    }
  }

  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;

    state.time += dt;
    updateLoadingProgress(dt);
    updateCapstenEngagement(dt);
    updateSteam(dt);
    updatePlayer(dt);
    updateParticles(dt);
  }

  /* ------------------------------------------------------------------------
   * Reusable Drawing Functions
   * --------------------------------------------------------------------- */
  function drawBackdrop(ctx) {
    const grad = ctx.createRadialGradient(
      state.viewWidth * 0.5,
      state.viewHeight * 0.44,
      Math.min(state.viewWidth, state.viewHeight) * 0.06,
      state.viewWidth * 0.5,
      state.viewHeight * 0.5,
      Math.max(state.viewWidth, state.viewHeight) * 0.72
    );
    grad.addColorStop(0, CONFIG.colors.bgInner);
    grad.addColorStop(0.55, CONFIG.colors.bgMid);
    grad.addColorStop(1, CONFIG.colors.bgOuter);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, state.viewWidth, state.viewHeight);
  }

  function drawIndustrialWall(ctx) {
    const w = CONFIG.virtualWidth;
    const h = CONFIG.floorY;

    ctx.save();

    // Base recessed metallic chamber wall
    const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
    wallGrad.addColorStop(0, "#0a1016");
    wallGrad.addColorStop(0.5, "#111a23");
    wallGrad.addColorStop(1, "#0b1117");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, h);

    // Structural bay panels in background
    const bayWidth = 213.33;
    for (let i = 0; i < 6; i++) {
      const bx = i * bayWidth;
      ctx.fillStyle = i % 2 === 0 ? "rgba(24, 34, 45, 0.38)" : "rgba(15, 23, 31, 0.35)";
      ctx.fillRect(bx + 16, 48, bayWidth - 32, h - 70);
      ctx.strokeStyle = "rgba(82, 220, 242, 0.06)";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 16, 48, bayWidth - 32, h - 70);

      // Horizontal structural rib line per bay
      ctx.strokeStyle = "rgba(120, 145, 168, 0.08)";
      ctx.beginPath();
      ctx.moveTo(bx + 20, 286);
      ctx.lineTo(bx + bayWidth - 20, 286);
      ctx.stroke();

      // Subtle glowing wall louver vents near the lower wall
      ctx.fillStyle = "rgba(255, 174, 62, 0.05)";
      for (let v = 0; v < 3; v++) {
        ctx.fillRect(bx + 42, h - 98 + v * 12, bayWidth - 84, 5);
      }
    }

    // Subtle schematic grid overlay
    ctx.strokeStyle = CONFIG.colors.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 64; x < w; x += 64) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 64; y < h; y += 64) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Heavy vertical steel I-beam columns framing the lab bays
    const columns = [0, 310, 970, w - 26];
    for (const cx of columns) {
      const colGrad = ctx.createLinearGradient(cx, 0, cx + 26, 0);
      colGrad.addColorStop(0, "#121a22");
      colGrad.addColorStop(0.35, "#2b3947");
      colGrad.addColorStop(0.7, "#1a2530");
      colGrad.addColorStop(1, "#0d1319");
      ctx.fillStyle = colGrad;
      ctx.fillRect(cx, 0, 26, h);

      // Subtle rivet dots along steel column
      ctx.fillStyle = "rgba(166, 186, 203, 0.25)";
      for (let ry = 42; ry < h - 20; ry += 72) {
        ctx.beginPath();
        ctx.arc(cx + 6, ry, 2, 0, Math.PI * 2);
        ctx.arc(cx + 20, ry, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Distant cyan laboratory diagnostic wall screens centered between bridge pillars
    drawWallMonitor(ctx, 550, 444, 82, 48, 0);
    drawWallMonitor(ctx, 648, 444, 82, 48, 1.8);

    // Subtle overhead steel ceiling gantry beam
    const gantryGrad = ctx.createLinearGradient(0, 0, 0, 36);
    gantryGrad.addColorStop(0, "#24303c");
    gantryGrad.addColorStop(1, "#10171e");
    ctx.fillStyle = gantryGrad;
    ctx.fillRect(0, 0, w, 34);
    ctx.strokeStyle = "rgba(232, 196, 122, 0.2)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 34);
    ctx.lineTo(w, 34);
    ctx.stroke();

    // Subtle outer viewport calibration brackets
    drawCornerBrackets(ctx, 20, 44, w - 40, CONFIG.virtualHeight - 60, 22);
    ctx.restore();
  }

  function drawWallMonitor(ctx, x, y, w, h, phase) {
    ctx.save();
    ctx.fillStyle = "#0b141a";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(82, 220, 242, 0.28)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);

    // Animated sine waveform readout
    ctx.strokeStyle = "rgba(82, 220, 242, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const px = x + 6 + (i / 20) * (w - 12);
      const py = y + h * 0.52 + Math.sin(state.time * 2.4 + phase + i * 0.48) * 11;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Tiny amber status bar
    ctx.fillStyle = "rgba(255, 190, 72, 0.5)";
    ctx.fillRect(x + 6, y + 6, 22, 3);
    ctx.restore();
  }

  function drawPipeSegment(ctx, pipe) {
    const isHorizontal = Math.abs(pipe.y2 - pipe.y1) < 1;
    const d = pipe.diameter;
    const half = d * 0.5;

    ctx.save();
    const grad = isHorizontal
      ? ctx.createLinearGradient(0, pipe.y1 - half, 0, pipe.y1 + half)
      : ctx.createLinearGradient(pipe.x1 - half, 0, pipe.x1 + half, 0);

    if (pipe.color === "brass") {
      grad.addColorStop(0, "#5c401a");
      grad.addColorStop(0.32, "#d8af60");
      grad.addColorStop(0.65, "#926828");
      grad.addColorStop(1, "#3b280e");
    } else if (pipe.color === "copper") {
      grad.addColorStop(0, "#4f2511");
      grad.addColorStop(0.34, "#cf7b43");
      grad.addColorStop(0.68, "#8c481f");
      grad.addColorStop(1, "#36180a");
    } else {
      grad.addColorStop(0, "#151e27");
      grad.addColorStop(0.32, "#516578");
      grad.addColorStop(0.68, "#293542");
      grad.addColorStop(1, "#10171e");
    }

    ctx.fillStyle = grad;
    if (isHorizontal) {
      ctx.fillRect(pipe.x1, pipe.y1 - half, pipe.x2 - pipe.x1, d);
    } else {
      ctx.fillRect(pipe.x1 - half, pipe.y1, d, pipe.y2 - pipe.y1);
    }

    // Bolted flanges along the pipe
    const flangeColor = pipe.color === "steel" ? "#465868" : "#c79b52";
    const step = pipe.flangeStep || 140;
    ctx.fillStyle = flangeColor;
    ctx.strokeStyle = "rgba(8, 12, 16, 0.7)";
    ctx.lineWidth = 1;

    if (isHorizontal) {
      for (let fx = pipe.x1 + step * 0.5; fx < pipe.x2 - 20; fx += step) {
        ctx.fillRect(fx - 4, pipe.y1 - half - 4, 8, d + 8);
        ctx.strokeRect(fx - 4, pipe.y1 - half - 4, 8, d + 8);
      }
    } else {
      for (let fy = pipe.y1 + step * 0.5; fy < pipe.y2 - 20; fy += step) {
        ctx.fillRect(pipe.x1 - half - 4, fy - 4, d + 8, 8);
        ctx.strokeRect(pipe.x1 - half - 4, fy - 4, d + 8, 8);
      }
    }
    ctx.restore();
  }

  function drawBackgroundPipes(ctx) {
    for (const pipe of state.pipes) {
      drawPipeSegment(ctx, pipe);
    }

    // Small decorative valve wheels on lower junctions
    drawValveWheel(ctx, 420, 582, 12);
    drawValveWheel(ctx, 860, 582, 12);
    drawValveWheel(ctx, 112, 454, 10);
    drawValveWheel(ctx, 1168, 454, 10);
  }

  function drawValveWheel(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = "#b8442a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.moveTo(0, -r);
    ctx.lineTo(0, r);
    ctx.stroke();

    ctx.fillStyle = "#e3bc74";
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPowerCables(ctx) {
    ctx.save();
    ctx.strokeStyle = "#161f28";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";

    const cables = [
      [112, 68, 320, 178, 560, 180],
      [1168, 68, 960, 178, 720, 180],
      [420, 152, 490, 224, 575, 210],
      [860, 152, 790, 224, 705, 210],
    ];
    for (const [x1, y1, cx, cy, x2, y2] of cables) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(255, 190, 72, 0.22)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = "#161f28";
      ctx.lineWidth = 4;
    }
    ctx.restore();
  }

  function drawPressureGauge(ctx, gauge) {
    const { x, y, r, phase } = gauge;
    ctx.save();
    ctx.translate(x, y);

    // Outer brass bezel
    ctx.beginPath();
    ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
    ctx.fillStyle = CONFIG.colors.brassMid;
    ctx.fill();

    // Dark dial face
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = "#121a21";
    ctx.fill();

    // Dial arc ticks
    ctx.strokeStyle = "rgba(245, 237, 224, 0.45)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r - 4, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();

    // Slowly oscillating pressure needle
    const angle = Math.PI * 1.38 + Math.sin(state.time * 1.15 + phase) * 0.55;
    ctx.strokeStyle = "#ffbe48";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * (r - 6), Math.sin(angle) * (r - 6));
    ctx.stroke();

    ctx.fillStyle = "#fff4cf";
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWallCapacitors(ctx) {
    const warm = state.mode === "loading" ? 0.3 + state.loadProgress * 0.7 : 1;
    const banks = [
      { x: 48, y: 344, w: 34, h: 120 },
      { x: 1198, y: 344, w: 34, h: 120 },
    ];
    for (const b of banks) {
      ctx.save();
      ctx.fillStyle = "#1e2934";
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = "rgba(232, 196, 122, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(b.x, b.y, b.w, b.h);

      // Glowing tungsten indicator bars inside capacitor housing
      for (let i = 0; i < 4; i++) {
        const pulse = 0.7 + 0.3 * Math.sin(state.time * 3 + i * 0.8);
        ctx.fillStyle = `rgba(255, 190, 72, ${0.72 * pulse * warm})`;
        ctx.fillRect(b.x + 7, b.y + 16 + i * 24, b.w - 14, 10);
      }
      ctx.restore();
    }
  }

  function drawCornerBrackets(ctx, x, y, w, h, len) {
    ctx.strokeStyle = "rgba(92, 224, 245, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x, y + len);
    ctx.lineTo(x, y);
    ctx.lineTo(x + len, y);
    // Top-right
    ctx.moveTo(x + w - len, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + len);
    // Bottom-left
    ctx.moveTo(x, y + h - len);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x + len, y + h);
    // Bottom-right
    ctx.moveTo(x + w - len, y + h);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w, y + h - len);
    ctx.stroke();
  }

  function drawVacuumTube(ctx, tube, warmFactor) {
    const x = tube.x;
    const baseY = tube.baseY;
    const w = tube.width;
    const h = tube.height;
    const topY = baseY - h;
    const r = w * 0.5;
    const pulse = 0.9 + Math.sin(state.time * 2.2 + tube.phase) * 0.1;
    const glow = tube.baseIntensity * pulse * warmFactor;

    ctx.save();

    // Ambient warm light pool cast behind the tube
    ctx.globalCompositeOperation = "lighter";
    const halo = ctx.createRadialGradient(x, baseY - h * 0.52, 6, x, baseY - h * 0.52, h * 0.95);
    halo.addColorStop(0, `rgba(255, 190, 72, ${0.28 * glow})`);
    halo.addColorStop(0.5, `rgba(233, 106, 28, ${0.1 * glow})`);
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, baseY - h * 0.52, h * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    // Glass envelope path
    ctx.beginPath();
    ctx.moveTo(x - r, baseY - 22);
    ctx.lineTo(x - r, topY + r);
    ctx.arc(x, topY + r, r, Math.PI, 0, false);
    ctx.lineTo(x + r, baseY - 22);
    ctx.closePath();

    const glassGrad = ctx.createLinearGradient(x - r, 0, x + r, 0);
    glassGrad.addColorStop(0, "rgba(92, 224, 245, 0.14)");
    glassGrad.addColorStop(0.25, "rgba(18, 26, 36, 0.72)");
    glassGrad.addColorStop(0.75, "rgba(14, 20, 28, 0.78)");
    glassGrad.addColorStop(1, "rgba(255, 205, 120, 0.16)");
    ctx.fillStyle = glassGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(150, 190, 210, 0.34)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Internal glowing vertical tungsten filament coil
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const coilTop = topY + r * 0.95;
    const coilBottom = baseY - 28;
    ctx.beginPath();
    ctx.moveTo(x - 6, coilBottom);
    ctx.lineTo(x - 6, coilTop + 14);
    ctx.lineTo(x, coilTop);
    ctx.lineTo(x + 6, coilTop + 14);
    ctx.lineTo(x + 6, coilBottom);

    ctx.strokeStyle = `rgba(255, 165, 52, ${0.42 * glow})`;
    ctx.lineWidth = 10;
    ctx.lineJoin = "round";
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 244, 205, ${0.95 * glow})`;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    // Glass specular highlight streak
    ctx.beginPath();
    ctx.moveTo(x - r + 8, baseY - 34);
    ctx.lineTo(x - r + 8, topY + r + 4);
    ctx.strokeStyle = "rgba(225, 245, 255, 0.24)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.stroke();

    // Brushed steel & brass socket base
    const baseGrad = ctx.createLinearGradient(x - r - 6, 0, x + r + 6, 0);
    baseGrad.addColorStop(0, CONFIG.colors.steelDark);
    baseGrad.addColorStop(0.35, CONFIG.colors.steelLight);
    baseGrad.addColorStop(0.65, CONFIG.colors.steelMid);
    baseGrad.addColorStop(1, CONFIG.colors.steelDark);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(x - r - 6, baseY - 22, w + 12, 22);

    ctx.fillStyle = CONFIG.colors.brassMid;
    ctx.fillRect(x - r - 8, baseY - 4, w + 16, 6);

    ctx.restore();
  }

  function drawVacuumTubes(ctx) {
    // Smoothly warm tubes up during the loading screen
    const warmFactor = state.mode === "loading" ? 0.25 + state.loadProgress * 0.75 : 1;
    for (const tube of state.tubes) {
      drawVacuumTube(ctx, tube, warmFactor);
    }
  }

  function drawCapstenInteractionRange(ctx, c) {
    const inRange = c.playerInRange;
    const engaged = c.engaged;
    const r = c.interactionRadius;
    const alpha = engaged ? 0.72 : inRange ? 0.52 : 0.18;

    ctx.save();
    ctx.translate(c.x, c.y);

    // Subtle field fill only when player steps inside interaction range
    if (inRange) {
      const fieldGrad = ctx.createRadialGradient(0, 0, c.outerRadius * 0.8, 0, 0, r);
      fieldGrad.addColorStop(0, "rgba(255, 190, 72, 0)");
      fieldGrad.addColorStop(
        0.85,
        engaged ? "rgba(255, 190, 72, 0.08)" : "rgba(82, 220, 242, 0.05)"
      );
      fieldGrad.addColorStop(
        1,
        engaged ? "rgba(255, 190, 72, 0.18)" : "rgba(82, 220, 242, 0.12)"
      );
      ctx.fillStyle = fieldGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rotating sci-fi dashed perimeter ring
    ctx.save();
    ctx.rotate(-c.angle * 0.22);
    ctx.setLineDash(engaged ? [16, 10] : [10, 14]);
    ctx.strokeStyle = engaged
      ? `rgba(255, 206, 98, ${alpha})`
      : inRange
      ? `rgba(82, 220, 242, ${alpha})`
      : `rgba(82, 220, 242, ${alpha})`;
    ctx.lineWidth = inRange ? 2 : 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 4 cardinal sci-fi caliper tick markers
    ctx.strokeStyle = engaged
      ? "rgba(255, 224, 138, 0.85)"
      : inRange
      ? "rgba(120, 235, 250, 0.72)"
      : "rgba(82, 220, 242, 0.24)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
      ctx.lineTo(Math.cos(a) * (r + 6), Math.sin(a) * (r + 6));
      ctx.stroke();
    }

    // Diegetic interaction prompt shown only when the player is inside range
    if (state.mode === "standby" && inRange) {
      const promptY = -c.outerRadius - 28;
      const text = c.activated
        ? "[H] RELEASE  ·  HOLD [F] BOOST"
        : engaged
        ? "RATCHET PULL ACTIVE"
        : "[E] ACTIVATE CAPSTEN";
      ctx.font = '700 11.5px ui-monospace, "Cascadia Mono", Consolas, monospace';
      const padX = 12;
      const tw = ctx.measureText(text).width + padX * 2;

      ctx.fillStyle = "rgba(10, 16, 22, 0.82)";
      roundRectPath(ctx, -tw * 0.5, promptY - 12, tw, 24, 12);
      ctx.fill();
      ctx.strokeStyle = engaged ? "rgba(255, 206, 98, 0.85)" : "rgba(82, 220, 242, 0.72)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = engaged ? "#ffe9a8" : "#9ff0ff";
      ctx.fillText(text, 0, promptY + 0.5);
    }

    ctx.restore();
  }

  function drawCapstanUnit(ctx) {
    const c = state.capsten;
    if (!c) return;

    const glow = c.glowIntensity;
    const outerR = c.outerRadius;
    const drumR = c.drumRadius;

    // 1. Interaction range perimeter (drawn behind the physical housing)
    drawCapstenInteractionRange(ctx, c);

    ctx.save();
    ctx.translate(c.x, c.y);

    // 2. Heavy industrial mounting stanchions connecting to gantry & bridge
    ctx.fillStyle = "#1c2631";
    ctx.fillRect(-16, -outerR - 110, 32, 110); // upper gantry mount
    ctx.fillRect(-26, outerR - 8, 16, 40); // lower left bridge strut
    ctx.fillRect(10, outerR - 8, 16, 40); // lower right bridge strut
    ctx.strokeStyle = "rgba(111, 131, 150, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-16, -outerR - 110, 32, 110);

    // 3. Outer bolted gunmetal casing ring
    const housingR = outerR + 18;
    const housingGrad = ctx.createRadialGradient(-18, -18, outerR - 6, 0, 0, housingR);
    housingGrad.addColorStop(0, "#354554");
    housingGrad.addColorStop(0.65, "#1b2530");
    housingGrad.addColorStop(1, "#0d131a");
    ctx.fillStyle = housingGrad;
    ctx.beginPath();
    ctx.arc(0, 0, housingR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(130, 155, 178, 0.42)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 8 housing bolts + 4 glowing status indicator LEDs
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bx = Math.cos(a) * (housingR - 9);
      const by = Math.sin(a) * (housingR - 9);
      if (i % 2 === 0) {
        ctx.fillStyle = c.engaged
          ? "#ffdf85"
          : c.playerInRange
          ? "#6cecff"
          : "rgba(82, 220, 242, 0.48)";
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#5f7386";
        ctx.beginPath();
        ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Additive incandescent tungsten glow halo
    ctx.globalCompositeOperation = "lighter";
    const glowR = 175 + c.power * 75;
    const glowGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, glowR);
    glowGrad.addColorStop(0, `rgba(255, 206, 96, ${Math.min(0.6, 0.32 * glow)})`);
    glowGrad.addColorStop(0.42, `rgba(233, 106, 28, ${Math.min(0.32, 0.13 * glow)})`);
    glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    // 5. Rotating outer toothed brass gear flywheel
    ctx.save();
    ctx.rotate(c.angle);

    const teeth = 16;
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? outerR + 4 : outerR - 5;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const gearGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
    gearGrad.addColorStop(0, CONFIG.colors.brassBright);
    gearGrad.addColorStop(0.5, CONFIG.colors.brassMid);
    gearGrad.addColorStop(1, CONFIG.colors.brassDark);
    ctx.fillStyle = gearGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 232, 174, 0.65)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Recessed dark cavity inside flywheel
    ctx.fillStyle = "#10171f";
    ctx.beginPath();
    ctx.arc(0, 0, outerR - 14, 0, Math.PI * 2);
    ctx.fill();

    // 6 heavy steel spokes linking flywheel to inner drum
    ctx.strokeStyle = CONFIG.colors.steelLight;
    ctx.lineWidth = 4.5;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (drumR - 4), Math.sin(a) * (drumR - 4));
      ctx.lineTo(Math.cos(a) * (outerR - 13), Math.sin(a) * (outerR - 13));
      ctx.stroke();
    }
    ctx.restore();

    // 6. Counter-rotating mechanical drum with glowing tungsten coil windings
    ctx.save();
    ctx.rotate(c.drumAngle);

    const drumGrad = ctx.createRadialGradient(-10, -10, 4, 0, 0, drumR);
    drumGrad.addColorStop(0, "#2f3e4d");
    drumGrad.addColorStop(0.75, "#19222c");
    drumGrad.addColorStop(1, "#0f151b");
    ctx.fillStyle = drumGrad;
    ctx.beginPath();
    ctx.arc(0, 0, drumR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = CONFIG.colors.brassMid;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Wound glowing incandescent tungsten coil arcs around the rotating drum
    ctx.globalCompositeOperation = "lighter";
    const coilRings = [drumR - 10, drumR - 19, drumR - 28];
    coilRings.forEach((cr, idx) => {
      const segs = 3;
      for (let s = 0; s < segs; s++) {
        const start = (s / segs) * Math.PI * 2 + idx * 0.6;
        const end = start + Math.PI * 0.44;
        ctx.strokeStyle = `rgba(255, 166, 48, ${Math.min(0.9, 0.48 * glow)})`;
        ctx.lineWidth = 5.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, cr, start, end);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 245, 206, ${Math.min(1, 0.85 * glow)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, cr, start + 0.05, end - 0.05);
        ctx.stroke();
      }
    });
    ctx.globalCompositeOperation = "source-over";

    // Drum flange grip pins so rotation reads crisply
    ctx.fillStyle = CONFIG.colors.brassBright;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (drumR - 5), Math.sin(a) * (drumR - 5), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 7. Central tungsten core hub
    ctx.strokeStyle = `rgba(255, 228, 152, ${Math.min(1, 0.92 * glow)})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 20 + Math.sin(c.pulsePhase) * 1.4, 0, Math.PI * 2);
    ctx.stroke();

    const coreGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, 16);
    coreGrad.addColorStop(0, CONFIG.colors.tungstenHot);
    coreGrad.addColorStop(0.55, CONFIG.colors.tungstenGold);
    coreGrad.addColorStop(1, "rgba(233, 106, 28, 0.28)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();

    // 8. Ratchet click pulse ring
    if (c.clickFlash > 0.02) {
      const expand = (1 - c.clickFlash) * 28;
      ctx.strokeStyle = `rgba(255, 224, 132, ${c.clickFlash * 0.78})`;
      ctx.lineWidth = 2.5 * c.clickFlash + 0.8;
      ctx.beginPath();
      ctx.arc(0, 0, outerR + 6 + expand, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 9. Articulated mechanical steel ratchet pawl arm on upper-right tooth rim
    ctx.save();
    const pivotX = outerR + 18;
    const pivotY = -outerR + 6;
    ctx.translate(pivotX, pivotY);
    ctx.rotate(-0.68 - c.pawlKick * 0.34);

    ctx.fillStyle = c.clickFlash > 0.2 ? "#e8c47a" : "#4b5f72";
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(-42, -3);
    ctx.lineTo(-48, 3);
    ctx.lineTo(-34, 6);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#9db3c6";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Brass pivot pin
    ctx.fillStyle = CONFIG.colors.brassBright;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawAnchorChain(ctx) {
    const ch = state.chain;
    if (!ch) return;

    const fairleadY = 362;
    const ax = ch.anchorX;
    const ay = ch.anchorY;
    const ex = ch.endX;
    const ey = ch.endY;
    const dx = ex - ax;
    const dy = ey - fairleadY;
    const freeLen = Math.hypot(dx, dy);
    const angle = Math.atan2(dx, Math.max(1, dy));

    // Upper vertical span from Capsten drum through the bridge deck fairlead
    const upperCount = Math.max(1, Math.ceil((fairleadY - ay) / ch.linkPitch));
    for (let i = 0; i < upperCount; i++) {
      const ly = ay + i * ch.linkPitch;
      drawChainLink(ctx, ax, ly, 0, i % 2 === 0, ch.tension, i === 0);
    }

    // Lower swinging span from fairlead bottom down to mooring shackle
    if (freeLen > 2) {
      const lowerCount = Math.max(1, Math.floor(freeLen / ch.linkPitch));
      for (let i = 0; i <= lowerCount; i++) {
        const t = lowerCount > 0 ? i / lowerCount : 0;
        const lx = ax + dx * t;
        const ly = fairleadY + dy * t;
        // Subtle tension heat tint climbs near top links when hauling under strain
        const heatFactor = Math.max(0, ch.tension * (1 - t * 0.72));
        drawChainLink(ctx, lx, ly, -angle, (upperCount + i) % 2 === 0, heatFactor, false);
      }
    }

    // Heavy industrial barge-ready mooring shackle / anchor hook at chain end
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(-angle);

    // Subtle coupling beacon ring for future barge attachment
    ctx.strokeStyle = ch.attachedBarge
      ? "rgba(82, 220, 242, 0.85)"
      : ch.tension > 0.35
      ? `rgba(255, 198, 86, ${0.35 + ch.tension * 0.45})`
      : "rgba(82, 220, 242, 0.25)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 14, 15, 0, Math.PI * 2);
    ctx.stroke();

    // Forged steel shackle collar
    ctx.fillStyle = "#2b3947";
    roundRectPath(ctx, -9, -4, 18, 12, 4);
    ctx.fill();
    ctx.strokeStyle = "#8aa0b5";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Heavy curved brass-tipped mooring hook
    ctx.strokeStyle = ch.tension > 0.5 ? "#e8c47a" : "#b38945";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 14, 9, Math.PI * 1.15, Math.PI * 0.18, true);
    ctx.stroke();

    // Lock pin bolt
    ctx.fillStyle = "#ffbe48";
    ctx.beginPath();
    ctx.arc(0, 2, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawChainLink(ctx, x, y, angle, isFront, tensionGlow) {
    const pitch = state.chain.linkPitch;
    const lw = state.chain.linkWidth;
    const lh = state.chain.linkLength;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    if (isFront) {
      // Subtle warm glow under high mechanical haul tension
      if (tensionGlow > 0.2) {
        ctx.strokeStyle = `rgba(255, 178, 56, ${tensionGlow * 0.34})`;
        ctx.lineWidth = 6.5;
        roundRectPath(ctx, -lw * 0.5, -lh * 0.5 + pitch * 0.15, lw, lh, lw * 0.48);
        ctx.stroke();
      }
      // Hollow forged iron front-facing oval link
      ctx.strokeStyle = "#161f28";
      ctx.lineWidth = 4.2;
      roundRectPath(ctx, -lw * 0.5, -lh * 0.5 + pitch * 0.15, lw, lh, lw * 0.48);
      ctx.stroke();

      ctx.strokeStyle = tensionGlow > 0.45 ? "#e8c47a" : "#7c91a6";
      ctx.lineWidth = 2.0;
      roundRectPath(ctx, -lw * 0.5, -lh * 0.5 + pitch * 0.15, lw, lh, lw * 0.48);
      ctx.stroke();
    } else {
      // Edge-on solid profile bar connecting adjacent front links
      ctx.fillStyle = "#1b2631";
      roundRectPath(ctx, -2.6, -lh * 0.46 + pitch * 0.15, 5.2, lh * 0.92, 2);
      ctx.fill();
      ctx.fillStyle = tensionGlow > 0.45 ? "#d8af60" : "#62778b";
      ctx.fillRect(-1.2, -lh * 0.38 + pitch * 0.15, 2.2, lh * 0.76);
    }

    ctx.restore();
  }

  function drawChainFairlead(ctx) {
    const ch = state.chain;
    if (!ch) return;
    const x = ch.anchorX;

    ctx.save();
    // Machined brass guide collar bolted to the Capsten Bridge slot
    ctx.fillStyle = "#2b3947";
    roundRectPath(ctx, x - 20, 333, 40, 8, 3);
    ctx.fill();
    ctx.fillStyle = CONFIG.colors.brassMid;
    roundRectPath(ctx, x - 18, 358, 36, 9, 3);
    ctx.fill();
    ctx.strokeStyle = "#f0d08a";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Compact diegetic chain tension meter mounted beside the fairlead (clear of chain & pillar)
    const barW = 72;
    const barH = 7;
    const bx = x + 23;
    const by = 374;

    if (state.mode === "standby") {
      ctx.fillStyle = "rgba(8, 13, 18, 0.84)";
      roundRectPath(ctx, bx - 6, by - 5, barW + 12, barH + 22, 6);
      ctx.fill();
      ctx.strokeStyle = ch.isHauling
        ? "rgba(255, 206, 98, 0.7)"
        : "rgba(82, 220, 242, 0.28)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Tension fill bar
      ctx.fillStyle = "#18232d";
      roundRectPath(ctx, bx, by, barW, barH, 4);
      ctx.fill();
      const fillW = Math.max(0, Math.min(barW, barW * ch.tension));
      if (fillW > 1) {
        const tg = ctx.createLinearGradient(bx, 0, bx + barW, 0);
        tg.addColorStop(0, "#52dcf2");
        tg.addColorStop(0.55, "#ffbe48");
        tg.addColorStop(1, "#ff6838");
        ctx.fillStyle = tg;
        roundRectPath(ctx, bx, by, fillW, barH, 4);
        ctx.fill();
      }

      // Crisp length & tension numeric readout
      ctx.font = '700 8.5px ui-monospace, "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = ch.isHauling ? "#ffe8a3" : "#9db8c9";
      const pct = Math.round(ch.tension * 100);
      ctx.fillText(`L:${Math.round(ch.length)} T:${pct}%`, bx + barW * 0.5, by + barH + 10);
    }

    ctx.restore();
  }

  function drawHangingLamps(ctx) {
    const warm = state.mode === "loading" ? 0.3 + state.loadProgress * 0.7 : 1;

    for (const lamp of state.lamps) {
      const sway = Math.sin(state.time * 0.8 + lamp.phase) * 2.5;
      const lx = lamp.x + sway;
      const ly = lamp.y;

      ctx.save();

      // Volumetric downward tungsten light cone
      ctx.globalCompositeOperation = "lighter";
      const coneGrad = ctx.createLinearGradient(lx, ly + 8, lx, ly + lamp.coneHeight);
      coneGrad.addColorStop(0, `rgba(255, 210, 118, ${0.2 * warm})`);
      coneGrad.addColorStop(0.42, `rgba(235, 134, 42, ${0.07 * warm})`);
      coneGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(lx - 18, ly + 8);
      ctx.lineTo(lx + 18, ly + 8);
      ctx.lineTo(lx + lamp.coneWidth * 0.5, ly + lamp.coneHeight);
      ctx.lineTo(lx - lamp.coneWidth * 0.5, ly + lamp.coneHeight);
      ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";

      // Suspension cord
      ctx.strokeStyle = "#2b3744";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(lamp.x, lamp.cordTop);
      ctx.lineTo(lx, ly - 10);
      ctx.stroke();

      // Brass/steel industrial lamp shade
      ctx.fillStyle = "#263340";
      ctx.beginPath();
      ctx.moveTo(lx - 10, ly - 10);
      ctx.lineTo(lx + 10, ly - 10);
      ctx.lineTo(lx + 24, ly + 8);
      ctx.lineTo(lx - 24, ly + 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = CONFIG.colors.brassMid;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Glowing tungsten filament bulb beneath shade
      ctx.fillStyle = `rgba(255, 244, 200, ${0.95 * warm})`;
      ctx.beginPath();
      ctx.arc(lx, ly + 9, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawPlatformSupports(ctx, p) {
    ctx.save();
    if (p.support === "struts") {
      ctx.strokeStyle = "#2e3d4c";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(p.x + 36, p.y + p.h);
      ctx.lineTo(p.x + 36, CONFIG.floorY);
      ctx.moveTo(p.x + p.w - 36, p.y + p.h);
      ctx.lineTo(p.x + p.w - 36, CONFIG.floorY);
      ctx.stroke();

      ctx.strokeStyle = "#1f2a35";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x + 36, p.y + p.h + 18);
      ctx.lineTo(p.x + 88, CONFIG.floorY);
      ctx.moveTo(p.x + p.w - 36, p.y + p.h + 18);
      ctx.lineTo(p.x + p.w - 88, CONFIG.floorY);
      ctx.stroke();
    } else if (p.support === "cables") {
      ctx.strokeStyle = "#48596a";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(p.x + 22, 34);
      ctx.lineTo(p.x + 22, p.y);
      ctx.moveTo(p.x + p.w - 22, 34);
      ctx.lineTo(p.x + p.w - 22, p.y);
      ctx.stroke();
    } else if (p.support === "pillars") {
      const pillarW = 22;
      const pillars = [p.x + 28, p.x + p.w - 28 - pillarW];
      for (const px of pillars) {
        const pg = ctx.createLinearGradient(px, 0, px + pillarW, 0);
        pg.addColorStop(0, "#151d25");
        pg.addColorStop(0.4, "#3b4c5c");
        pg.addColorStop(1, "#121920");
        ctx.fillStyle = pg;
        ctx.fillRect(px, p.y + p.h, pillarW, CONFIG.floorY - (p.y + p.h));

        // Subtle glowing conduit stripe inside bridge pillars
        ctx.fillStyle = "rgba(255, 190, 72, 0.25)";
        ctx.fillRect(px + pillarW * 0.5 - 1.5, p.y + p.h + 8, 3, CONFIG.floorY - (p.y + p.h) - 16);
      }
    } else if (p.support === "brackets") {
      ctx.strokeStyle = "#354554";
      ctx.lineWidth = 5;
      ctx.beginPath();
      const leftWall = p.x < CONFIG.virtualWidth * 0.5;
      if (leftWall) {
        ctx.moveTo(0, p.y + p.h + 46);
        ctx.lineTo(p.x + p.w * 0.65, p.y + p.h);
      } else {
        ctx.moveTo(CONFIG.virtualWidth, p.y + p.h + 46);
        ctx.lineTo(p.x + p.w * 0.35, p.y + p.h);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlatforms(ctx) {
    for (const p of state.platforms) {
      drawPlatformSupports(ctx, p);

      ctx.save();
      if (p.type === "floor") {
        // Solid industrial deck floor
        const floorGrad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        floorGrad.addColorStop(0, "#293542");
        floorGrad.addColorStop(0.18, "#1b242e");
        floorGrad.addColorStop(1, "#0b1015");
        ctx.fillStyle = floorGrad;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Crisp walkable surface edge highlight
        ctx.fillStyle = "#8aa0b5";
        ctx.fillRect(p.x, p.y, p.w, 3);

        // Warm tungsten floor reflection strip
        ctx.fillStyle = "rgba(255, 190, 72, 0.25)";
        ctx.fillRect(p.x, p.y + 3, p.w, 2);

        // Segmented floor deck plate seams + rivets
        ctx.strokeStyle = "rgba(8, 12, 16, 0.65)";
        ctx.lineWidth = 2;
        for (let sx = 80; sx < p.w; sx += 80) {
          ctx.beginPath();
          ctx.moveTo(sx, p.y + 5);
          ctx.lineTo(sx, p.y + 38);
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(166, 186, 203, 0.22)";
        for (let rx = 18; rx < p.w; rx += 80) {
          ctx.beginPath();
          ctx.arc(rx, p.y + 18, 2, 0, Math.PI * 2);
          ctx.arc(rx + 44, p.y + 18, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Drop shadow under floating/elevated platform
        ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
        ctx.fillRect(p.x + 3, p.y + 5, p.w, p.h);

        // Metallic girder body
        const bodyGrad = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
        bodyGrad.addColorStop(0, "#4b5e70");
        bodyGrad.addColorStop(0.26, "#2c3947");
        bodyGrad.addColorStop(0.82, "#19222b");
        bodyGrad.addColorStop(1, "#10161d");
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Crisp high-contrast walkable top plate for 2D platformer readability
        const isActive =
          state.player &&
          state.player.isGrounded &&
          state.player.standingPlatform &&
          state.player.standingPlatform.id === p.id;
        ctx.fillStyle = isActive
          ? "#fff0b8"
          : p.type === "bridge"
          ? "#e5c278"
          : "#9db3c6";
        ctx.fillRect(p.x, p.y, p.w, isActive ? 4 : 3.5);

        // Subtle industrial hazard stripes on platform ends
        ctx.fillStyle = CONFIG.colors.hazard;
        ctx.fillRect(p.x + 4, p.y + 6, 10, p.h - 10);
        ctx.fillRect(p.x + p.w - 14, p.y + 6, 10, p.h - 10);

        // Center grating ticks & rivets
        ctx.fillStyle = "rgba(18, 26, 34, 0.65)";
        for (let gx = p.x + 24; gx < p.x + p.w - 22; gx += 18) {
          ctx.fillRect(gx, p.y + 9, 10, 6);
        }

        // Subtle glowing underside strip light
        ctx.fillStyle = p.type === "bridge"
          ? "rgba(255, 194, 78, 0.55)"
          : "rgba(82, 220, 242, 0.34)";
        ctx.fillRect(p.x + 18, p.y + p.h - 2, p.w - 36, 2);

        // Metallic frame border
        ctx.strokeStyle = "rgba(15, 22, 29, 0.9)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.x, p.y, p.w, p.h);
      }
      ctx.restore();
    }
  }

  function drawSteamPlumes(ctx) {
    ctx.save();
    for (const s of state.steam) {
      const fade = Math.sin(s.life * Math.PI);
      const alpha = fade * 0.085;
      if (alpha <= 0.002) continue;

      const r = s.radius * (0.6 + s.life * 0.9);
      const g = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, r);
      g.addColorStop(0, `rgba(210, 228, 238, ${alpha})`);
      g.addColorStop(1, "rgba(210, 228, 238, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAtmosphericLighting(ctx) {
    const w = CONFIG.virtualWidth;
    const h = CONFIG.virtualHeight;
    const warm = state.mode === "loading" ? 0.35 + state.loadProgress * 0.65 : 1;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Subtle warm incandescent bounce along the center bridge & floor
    const centerBounce = ctx.createRadialGradient(640, 325, 10, 640, 325, 260);
    centerBounce.addColorStop(0, `rgba(255, 188, 72, ${0.14 * warm})`);
    centerBounce.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = centerBounce;
    ctx.fillRect(360, 60, 560, 520);

    // Subtle cool cyan depth haze near upper outer bays
    const hazeL = ctx.createRadialGradient(140, 140, 10, 140, 140, 290);
    hazeL.addColorStop(0, "rgba(82, 220, 242, 0.05)");
    hazeL.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = hazeL;
    ctx.fillRect(0, 0, 440, 440);

    const hazeR = ctx.createRadialGradient(w - 140, 140, 10, w - 140, 140, 290);
    hazeR.addColorStop(0, "rgba(82, 220, 242, 0.05)");
    hazeR.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = hazeR;
    ctx.fillRect(w - 440, 0, 440, 440);

    ctx.restore();

    // Soft atmospheric vignette framing the 2D platformer chamber
    ctx.save();
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, h * 0.36, w * 0.5, h * 0.5, w * 0.64);
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(4, 7, 10, 0.44)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function drawParticles(ctx) {
    ctx.save();
    for (const p of state.particles) {
      ctx.fillStyle = p.isWarm
        ? `rgba(255, 206, 102, ${p.alpha})`
        : `rgba(92, 224, 245, ${p.alpha * 0.7})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayerDust(ctx) {
    if (!state.playerDust.length) return;
    ctx.save();
    for (const d of state.playerDust) {
      const alpha = Math.max(0, d.life / d.maxLife);
      ctx.globalAlpha = alpha * (d.isSpark ? 0.85 : 0.45);
      ctx.fillStyle = d.isSpark ? CONFIG.colors.tungstenGold : "#a6bacb";
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius * (0.45 + 0.55 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawCapstenLink(ctx) {
    const c = state.capsten;
    const p = state.player;
    if (!c || !p || c.power <= 0.02) return;

    const power = c.power;
    const ax = c.x;
    const ay = c.y;
    const bx = p.x + p.width * 0.5 - p.facing * 11;
    const by = p.y + 28;
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const vib = Math.sin(state.time * 42) * 5 * power;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";

    // Outer amber glow beam
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(mx + vib, my + (1 - power) * 28, bx, by);
    ctx.strokeStyle = `rgba(255, 168, 48, ${0.32 * power})`;
    ctx.lineWidth = 14 * power + 4;
    ctx.stroke();

    // Bright incandescent tungsten core line
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(mx + vib, my + (1 - power) * 28, bx, by);
    ctx.strokeStyle = `rgba(255, 245, 206, ${0.9 * power})`;
    ctx.lineWidth = 2.6 * power + 1;
    ctx.stroke();

    ctx.restore();
  }

  function drawPlayer(ctx) {
    const p = state.player;
    if (!p) return;

    const isRunning = p.state === "running";
    const isJumping = p.state === "jumping";
    const isFalling = p.state === "falling";
    const isAirborne = isJumping || isFalling;
    const centerX = p.x + p.width * 0.5;
    const footY = p.y + p.height;

    // Animation offsets for idle, running, jumping & falling visual states
    const stride = isRunning ? Math.sin(p.animTime) : 0;
    const bob = isAirborne
      ? 0
      : isRunning
      ? Math.abs(Math.sin(p.animTime)) * 4.5
      : Math.sin(p.animTime) * 2.2;
    const lean = isRunning ? 0.14 : isJumping ? 0.08 : isFalling ? -0.05 : 0;
    const armSwing = isRunning
      ? stride * 0.72
      : isJumping
      ? -0.65
      : isFalling
      ? -1.05
      : Math.sin(p.animTime * 0.9) * 0.08;
    const backLegAngle = isRunning ? -stride * 0.68 : isJumping ? 0.36 : isFalling ? -0.25 : 0;
    const frontLegAngle = isRunning ? stride * 0.68 : isJumping ? -0.45 : isFalling ? 0.28 : 0;
    const glowPulse =
      (isRunning || isAirborne
        ? 0.92 + Math.sin(p.animTime * 1.4) * 0.08
        : 0.78 + Math.sin(p.animTime * 1.1) * 0.12) +
      state.capsten.power * 0.25;

    // Grounded contact shadow projected onto the nearest platform/floor below
    const shadowY = findSupportBelow(centerX, footY);
    const heightAbove = Math.max(0, shadowY - footY);
    const shadowScale = Math.max(0.32, 1 - heightAbove / 240);
    ctx.save();
    const shadowW = (isRunning ? 22 + Math.abs(stride) * 4 : 20) * shadowScale;
    ctx.fillStyle = `rgba(0, 0, 0, ${0.45 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(centerX, shadowY + 1, shadowW, 4.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Soft ambient tungsten glow around the player
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const haloR = 58 + state.capsten.power * 26;
    const halo = ctx.createRadialGradient(
      centerX + p.facing * 4,
      p.y + 18 - bob,
      4,
      centerX + p.facing * 4,
      p.y + 18 - bob,
      haloR
    );
    halo.addColorStop(0, `rgba(255, 198, 86, ${Math.min(0.55, 0.24 * glowPulse)})`);
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(centerX + p.facing * 4, p.y + 18 - bob, haloR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(centerX, footY);
    // Flip horizontally to match player facing direction (1 = right, -1 = left)
    ctx.scale(p.facing, 1);

    // Back leg
    drawPlayerLeg(ctx, backLegAngle, -1, "#1e2934", "#5c401a");
    // Front leg
    drawPlayerLeg(ctx, frontLegAngle, 1, "#354656", "#b38945");

    // Torso, backpack, head & arms with subtle lean + breathing bob
    ctx.save();
    ctx.translate(0, -bob);
    ctx.rotate(lean);

    // Back arm (behind torso)
    drawPlayerArm(ctx, -armSwing, "#22303c", "#8f692f");

    // Mini glowing vacuum-tube backpack mounted on rear
    ctx.fillStyle = "#1b2631";
    ctx.fillRect(-16, -42, 9, 22);
    ctx.strokeStyle = CONFIG.colors.brassMid;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-16, -42, 9, 22);
    ctx.fillStyle = `rgba(255, 196, 78, ${0.88 * glowPulse})`;
    ctx.fillRect(-14, -39, 5, 15);

    // Anodized steel torso
    const torsoGrad = ctx.createLinearGradient(-10, -44, 10, -18);
    torsoGrad.addColorStop(0, "#4b5f72");
    torsoGrad.addColorStop(0.55, "#2b3947");
    torsoGrad.addColorStop(1, "#172029");
    ctx.fillStyle = torsoGrad;
    roundRectPath(ctx, -10, -43, 20, 26, 5);
    ctx.fill();
    ctx.strokeStyle = "#8aa0b5";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Brass collar ring
    ctx.fillStyle = CONFIG.colors.brassBright;
    ctx.fillRect(-8, -45, 16, 4);

    // Small diagnostic cyan chest LED
    ctx.fillStyle = isRunning ? "#7ff2ff" : CONFIG.colors.cyan;
    ctx.beginPath();
    ctx.arc(4, -32, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Glowing tungsten glass dome head
    ctx.save();
    ctx.translate(1, -55);

    // Outer glass bulb helmet
    const domeGrad = ctx.createRadialGradient(-3, -4, 2, 0, 0, 12.5);
    domeGrad.addColorStop(0, "#3a4d5e");
    domeGrad.addColorStop(0.65, "#18232d");
    domeGrad.addColorStop(1, "#0f171f");
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = CONFIG.colors.brassBright;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Directional glowing tungsten visor pointing forward
    ctx.fillStyle = `rgba(255, 210, 102, ${glowPulse})`;
    roundRectPath(ctx, -1, -4.5, 11.5, 8.5, 3.5);
    ctx.fill();

    // Bright hot filament bar inside visor
    ctx.fillStyle = CONFIG.colors.tungstenHot;
    ctx.fillRect(1.5, -1.6, 7.2, 2.8);

    // Tiny glass dome specular highlight
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(-2.5, -2.5, 7, Math.PI * 1.05, Math.PI * 1.55);
    ctx.stroke();
    ctx.restore();

    // Front arm
    drawPlayerArm(ctx, armSwing, "#3c4f61", "#d6ad60");

    ctx.restore();
    ctx.restore();
  }

  function drawPlayerLeg(ctx, angle, offsetDir, steelColor, bootColor) {
    ctx.save();
    ctx.translate(offsetDir * 3.5, -19);
    ctx.rotate(angle);

    // Leg strut
    ctx.fillStyle = steelColor;
    ctx.fillRect(-3.2, 0, 6.4, 15);

    // Brass-trimmed laboratory boot oriented forward
    ctx.fillStyle = bootColor;
    roundRectPath(ctx, -3.5, 13, 10, 6, 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlayerArm(ctx, angle, steelColor, cuffColor) {
    ctx.save();
    ctx.translate(0, -39);
    ctx.rotate(angle);

    ctx.fillStyle = steelColor;
    ctx.fillRect(-2.8, 0, 5.6, 14);
    ctx.fillStyle = cuffColor;
    ctx.beginPath();
    ctx.arc(0, 15, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStandbyReadout(ctx) {
    if (state.mode !== "standby") return;

    const cx = CONFIG.virtualWidth * 0.5;
    const cy = 682;
    const statusText = state.player ? state.player.state.toUpperCase() : "IDLE";
    const surfaceText =
      state.player && state.player.isGrounded && state.player.standingPlatform
        ? state.player.standingPlatform.label
        : "AIRBORNE";
    const capstenText = !state.capsten
      ? "STANDBY"
      : state.capsten.activated
      ? "ACTIVE [H] RELEASE"
      : state.capsten.engaged
      ? "RATCHET PULL"
      : state.capsten.playerInRange
      ? "[E] ACTIVATE"
      : "OUT OF RANGE";
    const chainText = state.chain ? `CHAIN ${Math.round(state.chain.length)}m` : "";
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '600 11.5px ui-monospace, "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = state.capsten && state.capsten.engaged
      ? "rgba(255, 224, 132, 0.95)"
      : "rgba(230, 195, 122, 0.82)";
    ctx.fillText(
      `MOVE: A/D ←/→  |  JUMP: SPACE/↑  |  CAPSTEN: E / H / F (${capstenText})  |  ${chainText}  |  ${surfaceText}`,
      cx,
      cy
    );
    ctx.restore();
  }

  function render() {
    if (!dom.ctx || !dom.canvas) return;
    const ctx = dom.ctx;

    // 1. Always clear the full physical canvas before drawing the next frame
    clearCanvas(ctx);

    // 2. Apply consistent DPR scaling for crisp rendering on all displays
    ctx.save();
    ctx.scale(state.dpr, state.dpr);
    ctx.imageSmoothingEnabled = true;

    drawBackdrop(ctx);

    // 3. Apply responsive framing transform for the virtual laboratory space
    ctx.translate(state.offsetX, state.offsetY);
    ctx.scale(state.scale, state.scale);

    // Layered back-to-front 2D platformer environment
    drawIndustrialWall(ctx);
    drawBackgroundPipes(ctx);
    drawPowerCables(ctx);
    drawWallCapacitors(ctx);
    for (const gauge of state.gauges) {
      drawPressureGauge(ctx, gauge);
    }
    drawVacuumTubes(ctx);
    drawAnchorChain(ctx);
    drawCapstanUnit(ctx);
    drawHangingLamps(ctx);
    drawSteamPlumes(ctx);
    drawPlatforms(ctx);
    drawChainFairlead(ctx);
    drawCapstenLink(ctx);
    drawPlayerDust(ctx);
    drawPlayer(ctx);
    drawAtmosphericLighting(ctx);
    drawParticles(ctx);
    drawStandbyReadout(ctx);

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
   * requestAnimationFrame Game Loop
   * --------------------------------------------------------------------- */
  function gameLoop(timestamp) {
    if (!state.isRunning) return;

    const now = Number.isFinite(timestamp) ? timestamp : performance.now();
    if (state.lastFrame <= 0) {
      state.lastFrame = now;
    }

    const rawDt = Math.max(0, (now - state.lastFrame) / 1000);
    state.lastFrame = now;
    const clampedDt = Math.min(CONFIG.maxDelta, rawDt);

    // Fixed-timestep accumulator keeps updates consistent across refresh rates
    state.accumulator += clampedDt;
    let steps = 0;
    while (state.accumulator >= CONFIG.fixedStep && steps < CONFIG.maxSubSteps) {
      update(CONFIG.fixedStep);
      state.accumulator -= CONFIG.fixedStep;
      steps++;
    }
    if (steps === CONFIG.maxSubSteps) {
      state.accumulator = 0;
    }

    render();
    state.rafId = window.requestAnimationFrame(gameLoop);
  }

  function startGameLoop() {
    if (state.isRunning) return;
    state.isRunning = true;
    state.lastFrame = 0;
    state.accumulator = 0;
    state.rafId = window.requestAnimationFrame(gameLoop);
  }

  function stopGameLoop() {
    state.isRunning = false;
    if (state.rafId !== null) {
      window.cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  function resetInput() {
    state.keys.left = false;
    state.keys.right = false;
    state.keys.jumpHeld = false;
    state.keys.jumpQueued = false;
    state.keys.capsten = false;
    state.keys.activateQueued = false;
    state.keys.releaseQueued = false;
  }

  function setMovementKey(event, isDown) {
    const code = event.code || "";
    const key = typeof event.key === "string" ? event.key.toLowerCase() : "";

    if (code === "ArrowLeft" || code === "KeyA" || key === "arrowleft" || key === "a") {
      if (event.cancelable) event.preventDefault();
      state.keys.left = isDown;
    } else if (code === "ArrowRight" || code === "KeyD" || key === "arrowright" || key === "d") {
      if (event.cancelable) event.preventDefault();
      state.keys.right = isDown;
    } else if (
      code === "Space" ||
      code === "ArrowUp" ||
      code === "KeyW" ||
      key === " " ||
      key === "arrowup" ||
      key === "w"
    ) {
      if (event.cancelable) event.preventDefault();
      if (isDown) {
        // Queue a single jump only on fresh key press (ignore auto-repeat while held)
        if (!event.repeat && !state.keys.jumpHeld) {
          state.keys.jumpQueued = true;
        }
        state.keys.jumpHeld = true;
      } else {
        state.keys.jumpHeld = false;
      }
    } else if (code === "KeyE" || key === "e") {
      if (isDown && !event.repeat) {
        state.keys.activateQueued = true;
      }
    } else if (code === "KeyH" || key === "h") {
      if (isDown && !event.repeat) {
        state.keys.releaseQueued = true;
      }
    } else if (code === "KeyF" || key === "f") {
      state.keys.capsten = isDown;
    }
  }

  function handleKeyDown(event) {
    setMovementKey(event, true);
  }

  function handleKeyUp(event) {
    setMovementKey(event, false);
  }

  function handleWindowBlur() {
    resetInput();
  }

  function handleVisibilityChange() {
    // Prevent stuck keys or a large deltaTime jump when returning to the browser tab
    if (document.hidden) {
      resetInput();
      state.lastFrame = 0;
      state.accumulator = 0;
    } else {
      state.lastFrame = performance.now();
    }
  }

  function bindEvents() {
    if (state.eventsBound) return;
    state.eventsBound = true;

    window.addEventListener("resize", resizeCanvas);
    window.addEventListener("orientationchange", resizeCanvas);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (typeof ResizeObserver !== "undefined" && dom.canvas && dom.canvas.parentElement) {
      state.resizeObserver = new ResizeObserver(() => resizeCanvas());
      state.resizeObserver.observe(dom.canvas.parentElement);
    }

    if (dom.btnStart) {
      dom.btnStart.addEventListener("click", () => setMode("standby"));
    }

    if (dom.btnBackTitle) {
      dom.btnBackTitle.addEventListener("click", () => setMode("title"));
    }
  }

  function initGame() {
    if (state.initialized) return;

    cacheDomElements();
    if (!dom.canvas || !dom.ctx) {
      console.error("Tungsten Glow Capsten: 2D canvas context could not be initialized.");
      return;
    }

    state.loadProgress = 0;
    state.time = 0;
    state.accumulator = 0;
    state.lastFrame = 0;

    resizeCanvas();
    initLaboratoryElements();
    bindEvents();
    setMode("loading");

    state.initialized = true;
    render();
    startGameLoop();
  }

  // Public integration hooks ready for future barge coupling
  window.TungstenGlowCapsten = {
    attachBargeToChain,
    detachBargeFromChain,
    getChainAnchorPoint,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGame);
  } else {
    initGame();
  }
})();
