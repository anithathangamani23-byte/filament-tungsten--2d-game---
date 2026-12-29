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
    fixedStep: 1 / 60, // 60 Hz fixed update step for consistent simulation
    maxDelta: 0.05, // Clamp large frame gaps (e.g., tab switch or lag spike)
    maxSubSteps: 5, // Prevent spiral of death on very slow frames
    loadingDuration: 2.2, // seconds
    tubeCount: 6,
    particleCount: 42,
    colors: {
      bgInner: "#141d27",
      bgMid: "#0c1219",
      bgOuter: "#05080b",
      gridLine: "rgba(92, 224, 245, 0.06)",
      gridAccent: "rgba(92, 224, 245, 0.14)",
      brassDark: "#4d3618",
      brassMid: "#a67d39",
      brassBright: "#e8c57a",
      steelDark: "#1c252f",
      steelMid: "#394857",
      steelLight: "#6d8194",
      tungstenHot: "#fff8de",
      tungstenGold: "#ffbe48",
      tungstenAmber: "#e96a1c",
      cyan: "#5ce0f5",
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
    capstanAngle: 0,
    tubes: [],
    particles: [],
  };

  // Cached DOM references
  const dom = {};

  function cacheDomElements() {
    dom.canvas = document.getElementById("game-canvas");
    dom.ctx = dom.canvas ? dom.canvas.getContext("2d") : null;
    dom.labHud = document.getElementById("lab-hud");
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
   * Scene Initialization Helpers
   * --------------------------------------------------------------------- */
  function createVacuumTubes() {
    const tubes = [];
    const count = CONFIG.tubeCount;
    const startX = 160;
    const endX = CONFIG.virtualWidth - 160;
    const spacing = (endX - startX) / (count - 1);

    for (let i = 0; i < count; i++) {
      // Gently arch the tubes around the central capstan
      const norm = (i / (count - 1)) * 2 - 1;
      const height = 165 - Math.abs(norm) * 28;
      tubes.push({
        x: startX + i * spacing,
        baseY: 545,
        width: 48,
        height,
        phase: i * 0.9,
        baseIntensity: 0.72 + (1 - Math.abs(norm)) * 0.22,
      });
    }
    return tubes;
  }

  function createLabParticles() {
    const particles = [];
    for (let i = 0; i < CONFIG.particleCount; i++) {
      particles.push({
        x: Math.random() * CONFIG.virtualWidth,
        y: Math.random() * CONFIG.virtualHeight,
        vx: (Math.random() - 0.5) * 14,
        vy: -6 - Math.random() * 14,
        radius: 1.1 + Math.random() * 2.2,
        alpha: 0.2 + Math.random() * 0.5,
        isWarm: Math.random() > 0.28,
      });
    }
    return particles;
  }

  function initLaboratoryElements() {
    state.tubes = createVacuumTubes();
    state.particles = createLabParticles();
  }

  /* ------------------------------------------------------------------------
   * UI State Transitions
   * --------------------------------------------------------------------- */
  function setMode(nextMode) {
    state.mode = nextMode;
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
        p.y = CONFIG.virtualHeight + 10;
        p.x = Math.random() * CONFIG.virtualWidth;
      }
      if (p.x < -10) p.x = CONFIG.virtualWidth + 10;
      if (p.x > CONFIG.virtualWidth + 10) p.x = -10;
    }
  }

  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;

    state.time += dt;
    state.capstanAngle += dt * (state.mode === "standby" ? 0.55 : 0.32);
    updateLoadingProgress(dt);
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

  function drawLabGrid(ctx) {
    const w = CONFIG.virtualWidth;
    const h = CONFIG.virtualHeight;
    const step = 64;

    ctx.save();
    ctx.strokeStyle = CONFIG.colors.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Laboratory bench horizon line
    const horizonY = 548;
    const benchGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    benchGrad.addColorStop(0, "rgba(25, 36, 48, 0.88)");
    benchGrad.addColorStop(1, "rgba(7, 10, 14, 0.96)");
    ctx.fillStyle = benchGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    ctx.strokeStyle = CONFIG.colors.gridAccent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(48, horizonY);
    ctx.lineTo(w - 48, horizonY);
    ctx.stroke();

    // Subtle corner calibration brackets
    drawCornerBrackets(ctx, 36, 36, w - 72, h - 72, 26);
    ctx.restore();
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

  function drawCapstanUnit(ctx) {
    const cx = CONFIG.virtualWidth * 0.5;
    const cy = 285;
    const warmFactor = state.mode === "loading" ? 0.35 + state.loadProgress * 0.65 : 1;

    ctx.save();
    ctx.translate(cx, cy);

    // Soft central incandescent glow pool
    ctx.globalCompositeOperation = "lighter";
    const glowGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, 210);
    glowGrad.addColorStop(0, `rgba(255, 200, 88, ${0.26 * warmFactor})`);
    glowGrad.addColorStop(0.5, `rgba(233, 106, 28, ${0.09 * warmFactor})`);
    glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 210, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    // Outer diagnostic cyan telemetry ring
    ctx.save();
    ctx.rotate(-state.capstanAngle * 0.45);
    ctx.setLineDash([12, 16]);
    ctx.strokeStyle = "rgba(92, 224, 245, 0.28)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Rotating brass capstan wheel
    ctx.save();
    ctx.rotate(state.capstanAngle);
    const outerR = 82;

    const rimGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
    rimGrad.addColorStop(0, CONFIG.colors.brassBright);
    rimGrad.addColorStop(0.5, CONFIG.colors.brassMid);
    rimGrad.addColorStop(1, CONFIG.colors.brassDark);
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();

    // Precision spokes
    ctx.strokeStyle = CONFIG.colors.steelLight;
    ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
      ctx.lineTo(Math.cos(a) * (outerR - 6), Math.sin(a) * (outerR - 6));
      ctx.stroke();
    }
    ctx.restore();

    // Inner tungsten core ring
    ctx.strokeStyle = `rgba(255, 228, 152, ${0.88 * warmFactor})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 26 + Math.sin(state.time * 3) * 1.5, 0, Math.PI * 2);
    ctx.stroke();

    const coreGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, 18);
    coreGrad.addColorStop(0, CONFIG.colors.tungstenHot);
    coreGrad.addColorStop(0.55, CONFIG.colors.tungstenGold);
    coreGrad.addColorStop(1, "rgba(233, 106, 28, 0.2)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();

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

  function drawStandbyReadout(ctx) {
    if (state.mode !== "standby") return;

    const cx = CONFIG.virtualWidth * 0.5;
    const cy = 626;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '600 15px ui-monospace, "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = "rgba(230, 195, 122, 0.85)";
    ctx.fillText("LABORATORY CANVAS READY — AWAITING GAMEPLAY IMPLEMENTATION", cx, cy);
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

    drawLabGrid(ctx);
    drawVacuumTubes(ctx);
    drawCapstanUnit(ctx);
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

  function handleVisibilityChange() {
    // Prevent a large deltaTime jump when returning to the browser tab
    if (document.hidden) {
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
    state.capstanAngle = 0;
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

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGame);
  } else {
    initGame();
  }
})();
