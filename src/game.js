(function (global) {
  "use strict";

  const { WORLD, PLAYER, TENSION, SCORING, STORAGE_KEY, tungstenColor, buildWaveConfig } =
    global.TGC_CONFIG;
  const {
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
  } = global.TGC_Entities;

  class Game {
    constructor(canvas, ui) {
      this.canvas = canvas;
      this.ui = ui;
      this.renderer = new global.TGC_Renderer(canvas);
      this.audio = new global.TGC_Audio();

      this.rafId = null;
      this.lastTime = 0;

      // Modes: "title" | "playing" | "paused" | "gameover"
      this.mode = "title";

      this.highScore = this._loadHighScore();
      this.keys = new Set();
      this.pointer = {
        active: false,
        down: false,
        x: WORLD.capstanX + 180,
        y: WORLD.capstanY,
        lastMoveTime: -99,
      };
      this.tensionHeld = false;
      this.lastTensionHeld = false;

      this.state = this._createInitialState();
      this._bindEvents();
      this._resize();
      this._syncTitleUI();
      this._syncMuteUI();
    }

    _createInitialState() {
      const dust = [];
      for (let i = 0; i < 64; i++) dust.push(createDustMote(WORLD));

      return {
        time: 0,
        score: 0,
        wave: 1,
        waveConfig: buildWaveConfig(1),
        totalBulbsLit: 0,
        combo: 0,
        comboTimer: 0,
        integrity: PLAYER.startIntegrity,
        maxIntegrity: PLAYER.maxIntegrity,
        tension: 0,
        capstanAngle: 0,
        snapVisual: 0,
        snapFlash: 0,
        hitStop: 0,
        shake: 0,
        waveClearTimer: 0,
        wispSpawnTimer: 1.8,
        moteSpawnTimer: 1.2,
        player: {
          x: WORLD.capstanX + 190,
          y: WORLD.capstanY + 12,
          vx: 0,
          vy: 0,
          radius: PLAYER.radius,
          invuln: 0,
          coolTimer: 0,
        },
        bulbs: [],
        relays: [],
        motes: [],
        wisps: [],
        particles: [],
        texts: [],
        arcs: [],
        dust,
      };
    }

    _loadHighScore() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const parsed = parseInt(raw || "0", 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      } catch {
        return 0;
      }
    }

    _saveHighScore(score) {
      if (score > this.highScore) {
        this.highScore = score;
        try {
          localStorage.setItem(STORAGE_KEY, String(this.highScore));
        } catch {
          // ignore storage quota / privacy errors
        }
      }
    }

    startLoop() {
      if (this.rafId !== null) return;
      this.lastTime = performance.now();
      const tick = (now) => {
        const rawDt = (now - this.lastTime) / 1000;
        this.lastTime = now;
        const dt = Math.min(0.05, Math.max(0.001, rawDt));

        this._update(dt);
        this.renderer.render(this.state);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    startGame() {
      this.audio.unlock();
      this.state = this._createInitialState();
      this.mode = "playing";
      this.tensionHeld = false;
      this.lastTensionHeld = false;
      this.pointer.down = false;
      this._setupWave(1);
      this._updateOverlays();
      this._syncHUD();
      this._showWaveBanner(1, this.state.waveConfig.title);
    }

    pauseGame() {
      if (this.mode !== "playing") return;
      this.mode = "paused";
      this.audio.updateHum(0, false, 0);
      this._updateOverlays();
    }

    resumeGame() {
      if (this.mode !== "paused") return;
      this.audio.unlock();
      this.mode = "playing";
      this._updateOverlays();
    }

    returnToTitle() {
      this.mode = "title";
      this.audio.updateHum(0, false, 0);
      this.state = this._createInitialState();
      this._setupDemoChamber();
      this._syncTitleUI();
      this._updateOverlays();
    }

    toggleMute() {
      this.audio.toggleMute();
      this._syncMuteUI();
    }

    _setupDemoChamber() {
      const cx = WORLD.capstanX;
      const cy = WORLD.capstanY;
      this.state.bulbs = [
        createBulb(cx - 290, cy - 150),
        createBulb(cx + 290, cy - 140),
        createBulb(cx - 260, cy + 160),
        createBulb(cx + 270, cy + 150),
      ];
      this.state.bulbs[0].lit = true;
      this.state.bulbs[3].lit = true;
      this.state.relays = [createRelay(cx, cy - 195)];
    }

    _setupWave(waveNum) {
      const s = this.state;
      s.wave = waveNum;
      s.waveConfig = buildWaveConfig(waveNum);
      s.bulbs = [];
      s.relays = [];
      s.wisps = [];
      s.motes = [];
      s.wispSpawnTimer = Math.max(1.2, s.waveConfig.wispSpawnInterval * 0.75);
      s.moteSpawnTimer = 0.8;

      const cx = WORLD.capstanX;
      const cy = WORLD.capstanY;
      const minX = WORLD.margin + 78;
      const maxX = WORLD.width - WORLD.margin - 78;
      const minY = WORLD.margin + 88;
      const maxY = WORLD.height - WORLD.margin - 78;

      // Place bulbs evenly with organic jitter, avoiding the central capstan
      const count = s.waveConfig.bulbCount;
      const baseAngle = randRange(0, Math.PI * 2);
      for (let i = 0; i < count; i++) {
        let placed = false;
        for (let attempt = 0; attempt < 24; attempt++) {
          const angle = baseAngle + (i / count) * Math.PI * 2 + randRange(-0.22, 0.22);
          const rx = randRange(210, 415);
          const ry = randRange(135, 225);
          const x = clamp(cx + Math.cos(angle) * rx, minX, maxX);
          const y = clamp(cy + Math.sin(angle) * ry, minY, maxY);

          if (dist(x, y, cx, cy) < 135) continue;
          if (s.bulbs.some((b) => dist(x, y, b.x, b.y) < 105)) continue;
          s.bulbs.push(createBulb(x, y));
          placed = true;
          break;
        }
        if (!placed) {
          const angle = (i / count) * Math.PI * 2;
          s.bulbs.push(
            createBulb(
              clamp(cx + Math.cos(angle) * 280, minX, maxX),
              clamp(cy + Math.sin(angle) * 185, minY, maxY)
            )
          );
        }
      }

      // Place brass relay posts for wave 2+
      for (let i = 0; i < s.waveConfig.relayCount; i++) {
        for (let attempt = 0; attempt < 25; attempt++) {
          const angle = (i / Math.max(1, s.waveConfig.relayCount)) * Math.PI * 2 + Math.PI / 4;
          const r = randRange(135, 210);
          const x = clamp(cx + Math.cos(angle) * r, minX, maxX);
          const y = clamp(cy + Math.sin(angle) * r, minY, maxY);
          if (s.bulbs.some((b) => dist(x, y, b.x, b.y) < 76)) continue;
          if (s.relays.some((rl) => dist(x, y, rl.x, rl.y) < 95)) continue;
          s.relays.push(createRelay(x, y));
          break;
        }
      }

      // Seed initial lumen motes
      for (let i = 0; i < Math.min(3, s.waveConfig.moteTarget); i++) {
        this._spawnMote();
      }
    }

    _spawnMote() {
      const s = this.state;
      const minX = WORLD.margin + 60;
      const maxX = WORLD.width - WORLD.margin - 60;
      const minY = WORLD.margin + 70;
      const maxY = WORLD.height - WORLD.margin - 60;
      for (let attempt = 0; attempt < 20; attempt++) {
        const x = randRange(minX, maxX);
        const y = randRange(minY, maxY);
        if (dist(x, y, WORLD.capstanX, WORLD.capstanY) < 95) continue;
        if (dist(x, y, s.player.x, s.player.y) < 90) continue;
        s.motes.push(createMote(x, y));
        return;
      }
    }

    _spawnWisp() {
      const s = this.state;
      const m = WORLD.margin + 28;
      const edge = Math.floor(Math.random() * 4);
      let x, y;
      if (edge === 0) {
        x = randRange(m, WORLD.width - m);
        y = m;
      } else if (edge === 1) {
        x = WORLD.width - m;
        y = randRange(m, WORLD.height - m);
      } else if (edge === 2) {
        x = randRange(m, WORLD.width - m);
        y = WORLD.height - m;
      } else {
        x = m;
        y = randRange(m, WORLD.height - m);
      }
      // Ensure wisps never spawn directly on top of player
      if (dist(x, y, s.player.x, s.player.y) < 160) {
        x = WORLD.width - x;
        y = WORLD.height - y;
      }
      const speed = s.waveConfig.wispSpeed * randRange(0.86, 1.16);
      s.wisps.push(createWisp(x, y, speed));
    }

    _update(dt) {
      const s = this.state;
      s.time += dt;

      // Always drift ambient dust motes
      this._updateDust(dt);

      if (this.mode === "title") {
        // Gentle orbital showcase on live canvas behind title overlay
        s.player.x = WORLD.capstanX + Math.cos(s.time * 0.62) * 215;
        s.player.y = WORLD.capstanY + Math.sin(s.time * 0.94) * 128;
        s.tension = 0.24 + Math.sin(s.time * 1.6) * 0.14;
        s.capstanAngle += dt * 0.9;
        return;
      }

      if (this.mode !== "playing") {
        return;
      }

      if (s.hitStop > 0) {
        s.hitStop = Math.max(0, s.hitStop - dt);
        return;
      }

      // Decay FX timers
      s.shake = Math.max(0, s.shake - dt * 28);
      s.snapVisual = Math.max(0, s.snapVisual - dt);
      s.snapFlash = Math.max(0, s.snapFlash - dt * 3.8);
      s.player.invuln = Math.max(0, s.player.invuln - dt);
      s.player.coolTimer = Math.max(0, s.player.coolTimer - dt);

      if (s.comboTimer > 0) {
        s.comboTimer = Math.max(0, s.comboTimer - dt);
        if (s.comboTimer === 0 && s.combo > 0) {
          s.combo = 0;
          this._syncHUD();
        }
      }

      this._updatePlayer(dt);
      this._updateTension(dt);
      this._updateBulbs(dt);
      this._updateRelays(dt);
      this._updateMotes(dt);
      this._updateWisps(dt);
      this._updateParticles(dt);
      this._updateArcs(dt);
      this._updateTexts(dt);

      // Capstan drum rotation tracks movement + tension winding
      const speed = Math.hypot(s.player.vx, s.player.vy);
      s.capstanAngle += dt * (this.tensionHeld ? -3.4 - s.tension * 5.2 : 0.45 + speed * 0.008);

      // Continuous filament audio hum
      this.audio.updateHum(s.tension, s.player.coolTimer <= 0, dt);

      // Handle wave clear celebration -> next wave
      if (s.waveClearTimer > 0) {
        s.waveClearTimer -= dt;
        if (s.waveClearTimer <= 0) {
          if (s.wave % 2 === 0 && s.integrity < s.maxIntegrity) {
            s.integrity += 1;
            this._spawnText(WORLD.capstanX, WORLD.capstanY - 62, "+1 COIL", "#ffe28a", 1.15);
          }
          this._setupWave(s.wave + 1);
          this._showWaveBanner(s.wave, s.waveConfig.title);
          this._syncHUD();
        }
      }
    }

    _updateDust(dt) {
      const m = WORLD.margin + 8;
      for (const d of this.state.dust) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.x < m) d.x = WORLD.width - m;
        if (d.x > WORLD.width - m) d.x = m;
        if (d.y < m) d.y = WORLD.height - m;
        if (d.y > WORLD.height - m) d.y = m;
      }
    }

    _updatePlayer(dt) {
      const s = this.state;
      const p = s.player;

      let ix = 0;
      let iy = 0;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) iy -= 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) iy += 1;
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) ix -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) ix += 1;

      const usingKeyboard = ix !== 0 || iy !== 0;
      const speedScale = this.tensionHeld && p.coolTimer <= 0 ? PLAYER.tensionSlowFactor : 1;

      if (usingKeyboard) {
        const len = Math.hypot(ix, iy);
        p.vx += (ix / len) * PLAYER.accel * speedScale * dt;
        p.vy += (iy / len) * PLAYER.accel * speedScale * dt;
      } else if (this.pointer.active && s.time - this.pointer.lastMoveTime < 1.8) {
        const dx = this.pointer.x - p.x;
        const dy = this.pointer.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 6) {
          const desired = Math.min(PLAYER.maxSpeed * speedScale, d * PLAYER.mouseFollowGain);
          const tx = (dx / d) * desired;
          const ty = (dy / d) * desired;
          p.vx += (tx - p.vx) * Math.min(1, dt * 11);
          p.vy += (ty - p.vy) * Math.min(1, dt * 11);
        }
      }

      // Exponential velocity damping
      const damping = Math.exp(-PLAYER.drag * dt);
      if (!usingKeyboard && !this.pointer.active) {
        p.vx *= damping;
        p.vy *= damping;
      } else if (usingKeyboard) {
        p.vx *= Math.exp(-3.6 * dt);
        p.vy *= Math.exp(-3.6 * dt);
      }

      // Clamp max speed
      const maxS = PLAYER.maxSpeed * speedScale;
      const curS = Math.hypot(p.vx, p.vy);
      if (curS > maxS) {
        p.vx = (p.vx / curS) * maxS;
        p.vy = (p.vy / curS) * maxS;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Keep inside chamber frame
      const minX = WORLD.margin + p.radius + 6;
      const maxX = WORLD.width - WORLD.margin - p.radius - 6;
      const minY = WORLD.margin + p.radius + 6;
      const maxY = WORLD.height - WORLD.margin - p.radius - 6;
      if (p.x < minX) {
        p.x = minX;
        p.vx = Math.abs(p.vx) * 0.25;
      } else if (p.x > maxX) {
        p.x = maxX;
        p.vx = -Math.abs(p.vx) * 0.25;
      }
      if (p.y < minY) {
        p.y = minY;
        p.vy = Math.abs(p.vy) * 0.25;
      } else if (p.y > maxY) {
        p.y = maxY;
        p.vy = -Math.abs(p.vy) * 0.25;
      }

      // Prevent sitting directly on top of the central capstan axle
      const dx = p.x - WORLD.capstanX;
      const dy = p.y - WORLD.capstanY;
      const dCap = Math.hypot(dx, dy);
      const minCap = WORLD.capstanRadius + p.radius + 6;
      if (dCap < minCap && dCap > 0.001) {
        p.x = WORLD.capstanX + (dx / dCap) * minCap;
        p.y = WORLD.capstanY + (dy / dCap) * minCap;
      }

      // Emit occasional warm trailing embers when moving fast
      if (curS > 220 && Math.random() < dt * 16) {
        this.state.particles.push(
          createParticle(
            p.x + randRange(-5, 5),
            p.y + randRange(-5, 5),
            -p.vx * 0.1 + randRange(-25, 25),
            -p.vy * 0.1 + randRange(-25, 25),
            tungstenColor(randRange(0.55, 0.95)),
            randRange(1.8, 3.4),
            randRange(0.22, 0.45),
            12
          )
        );
      }
    }

    _updateTension(dt) {
      const s = this.state;
      const p = s.player;
      const held =
        (this.keys.has("Space") || this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.pointer.down) &&
        p.coolTimer <= 0;
      this.tensionHeld = held;

      if (held) {
        s.tension += TENSION.chargeRate * dt;
        // Crank sparks from the central capstan drum
        if (Math.random() < dt * (10 + s.tension * 24)) {
          const a = randRange(0, Math.PI * 2);
          s.particles.push(
            createParticle(
              WORLD.capstanX + Math.cos(a) * WORLD.capstanRadius,
              WORLD.capstanY + Math.sin(a) * WORLD.capstanRadius,
              Math.cos(a) * randRange(40, 120),
              Math.sin(a) * randRange(40, 120),
              tungstenColor(0.65 + s.tension * 0.35),
              randRange(1.8, 3.4),
              randRange(0.18, 0.36),
              40
            )
          );
        }

        if (s.tension >= TENSION.overloadLimit) {
          this._triggerOverload();
        }
      } else {
        if (this.lastTensionHeld && s.tension >= TENSION.minSnapThreshold && p.coolTimer <= 0) {
          this._fireSnapPulse(s.tension);
        }
        s.tension = Math.max(0, s.tension - TENSION.decayRate * dt);
      }

      this.lastTensionHeld = held;
    }

    _fireSnapPulse(power) {
      const s = this.state;
      const ax = WORLD.capstanX;
      const ay = WORLD.capstanY;
      const bx = s.player.x;
      const by = s.player.y;
      const isSweet = power >= TENSION.sweetSpotMin && power <= TENSION.sweetSpotMax;

      s.snapVisual = TENSION.snapVisualDuration;
      s.snapFlash = isSweet ? 1.0 : 0.65;
      s.shake = Math.max(s.shake, isSweet ? 9.5 : 5.5);
      s.hitStop = isSweet ? 0.036 : 0.018;
      s.tension = 0;

      this.audio.playSnap(power);
      this._spawnArc(ax, ay, bx, by, 0.26);

      // Burst sparks evenly along the taut line
      const sparkCount = Math.round(14 + power * 20);
      for (let i = 0; i < sparkCount; i++) {
        const t = i / sparkCount;
        const sx = ax + (bx - ax) * t;
        const sy = ay + (by - ay) * t;
        const a = randRange(0, Math.PI * 2);
        const spd = randRange(45, 195);
        s.particles.push(
          createParticle(
            sx,
            sy,
            Math.cos(a) * spd,
            Math.sin(a) * spd,
            tungstenColor(randRange(0.7, 1)),
            randRange(2, 4),
            randRange(0.22, 0.52),
            70
          )
        );
      }

      const hitWidth = TENSION.snapHitWidth + (isSweet ? 12 : 0);

      // Slice oxide wisps intersecting the taut filament
      let wispHits = 0;
      for (let i = s.wisps.length - 1; i >= 0; i--) {
        const w = s.wisps[i];
        const d = pointToSegmentDist(w.x, w.y, ax, ay, bx, by);
        if (d <= w.radius + hitWidth) {
          this._destroyWisp(i, true);
          wispHits++;
        }
      }

      // Snap-charge / ignite bulbs touched by the filament beam
      for (const bulb of s.bulbs) {
        if (bulb.lit) continue;
        const d = pointToSegmentDist(bulb.x, bulb.y, ax, ay, bx, by);
        if (d <= bulb.radius + hitWidth) {
          bulb.heat = Math.min(1, bulb.heat + (isSweet ? 1.0 : 0.72));
          if (bulb.heat >= 1) {
            this._igniteBulb(bulb, true);
          }
        }
      }

      // Collect lumen motes crossed by the beam
      for (let i = s.motes.length - 1; i >= 0; i--) {
        const m = s.motes[i];
        if (pointToSegmentDist(m.x, m.y, ax, ay, bx, by) <= m.radius + hitWidth + 6) {
          this._collectMote(i);
        }
      }

      // Trigger Brass Relays to fire secondary chain-arcs to nearby targets
      for (const relay of s.relays) {
        if (pointToSegmentDist(relay.x, relay.y, ax, ay, bx, by) <= relay.radius + hitWidth) {
          this._triggerRelay(relay);
        }
      }

      if (isSweet && wispHits === 0) {
        this._spawnText(
          (ax + bx) * 0.5,
          (ay + by) * 0.5 - 14,
          "SWEET SNAP",
          "#ffe79c",
          0.92
        );
      }
    }

    _triggerRelay(relay) {
      const s = this.state;
      if (relay.flash > 0.35) return;
      relay.flash = 1;
      const range = 265;
      let hitAny = false;

      // Chain to closest unlit bulb
      for (const bulb of s.bulbs) {
        if (!bulb.lit && dist(relay.x, relay.y, bulb.x, bulb.y) <= range) {
          this._spawnArc(relay.x, relay.y, bulb.x, bulb.y, 0.32);
          bulb.heat = Math.min(1, bulb.heat + 0.85);
          if (bulb.heat >= 1) this._igniteBulb(bulb, true);
          hitAny = true;
        }
      }

      // Chain to nearby oxide wisps
      for (let i = s.wisps.length - 1; i >= 0; i--) {
        const w = s.wisps[i];
        if (dist(relay.x, relay.y, w.x, w.y) <= range) {
          this._spawnArc(relay.x, relay.y, w.x, w.y, 0.28);
          this._destroyWisp(i, true);
          hitAny = true;
        }
      }

      if (hitAny) {
        this._addScore(SCORING.relayCascade, relay.x, relay.y - 20, "RELAY");
      }
    }

    _triggerOverload() {
      const s = this.state;
      s.tension = 0;
      s.player.coolTimer = PLAYER.coolDuration;
      s.shake = 14;
      s.snapFlash = 0.8;
      this.audio.playDamage();
      this._spawnBurst(WORLD.capstanX, WORLD.capstanY, 26, "#ff6842", 210);
      this._spawnText(WORLD.capstanX, WORLD.capstanY - 58, "OVERLOAD!", "#ff7959", 1.15);
      this._damagePlayer(false);
    }

    _updateBulbs(dt) {
      const s = this.state;
      const ax = WORLD.capstanX;
      const ay = WORLD.capstanY;
      const bx = s.player.x;
      const by = s.player.y;
      const cooling = s.player.coolTimer > 0;

      for (const bulb of s.bulbs) {
        if (bulb.ignitePulse > 0) {
          bulb.ignitePulse = Math.max(0, bulb.ignitePulse - dt * 1.9);
        }
        if (bulb.lit) continue;

        const dPlayer = dist(bulb.x, bulb.y, bx, by);
        const dLine = pointToSegmentDist(bulb.x, bulb.y, ax, ay, bx, by);
        const nearCarrier = dPlayer <= bulb.radius + s.player.radius + 18;
        const nearLine = dLine <= bulb.radius + 14;

        if (!cooling && (nearCarrier || nearLine)) {
          const rate = nearCarrier ? 1.45 : 0.72 + s.tension * 0.65;
          bulb.heat = Math.min(1, bulb.heat + rate * dt);
          if (Math.random() < dt * 10) {
            s.particles.push(
              createParticle(
                bulb.x + randRange(-14, 14),
                bulb.y + randRange(-14, 14),
                randRange(-35, 35),
                randRange(-55, -10),
                tungstenColor(0.45 + bulb.heat * 0.5),
                randRange(1.5, 2.8),
                randRange(0.2, 0.4),
                0
              )
            );
          }
          if (bulb.heat >= 1) {
            this._igniteBulb(bulb, false);
          }
        } else {
          bulb.heat = Math.max(0, bulb.heat - dt * 0.2);
        }
      }
    }

    _igniteBulb(bulb, viaSnap) {
      if (bulb.lit) return;
      const s = this.state;
      bulb.lit = true;
      bulb.heat = 1;
      bulb.ignitePulse = 1;
      s.totalBulbsLit += 1;
      s.shake = Math.max(s.shake, viaSnap ? 7.5 : 4.5);

      this._bumpCombo();
      this.audio.playBulbIgnite(s.combo);
      this._spawnBurst(bulb.x, bulb.y, viaSnap ? 28 : 18, "#ffd97d", viaSnap ? 210 : 150);

      const pts = SCORING.bulbIgnite + (viaSnap ? SCORING.bulbSnapBonus : 0);
      this._addScore(pts, bulb.x, bulb.y - 26, viaSnap ? "SNAP!" : null);

      // Check full circuit completion
      if (s.bulbs.length > 0 && s.bulbs.every((b) => b.lit) && s.waveClearTimer <= 0) {
        s.waveClearTimer = 1.45;
        this.audio.playWaveClear();
        const waveBonus = SCORING.waveClearBase + s.wave * 120;
        this._addScore(waveBonus, WORLD.capstanX, WORLD.capstanY - 82, "CIRCUIT LIT");
        s.snapFlash = 1;
        this._spawnBurst(WORLD.capstanX, WORLD.capstanY, 34, "#ffe7a3", 260);
      }

      this._syncHUD();
    }

    _updateRelays(dt) {
      for (const r of this.state.relays) {
        if (r.flash > 0) r.flash = Math.max(0, r.flash - dt * 2.1);
      }
    }

    _updateMotes(dt) {
      const s = this.state;
      if (s.waveClearTimer <= 0) {
        s.moteSpawnTimer -= dt;
        if (s.moteSpawnTimer <= 0 && s.motes.length < s.waveConfig.moteTarget) {
          this._spawnMote();
          s.moteSpawnTimer = randRange(2.4, 4.1);
        }
      }

      const m = WORLD.margin + 28;
      for (let i = s.motes.length - 1; i >= 0; i--) {
        const mote = s.motes[i];
        mote.age += dt;
        mote.x += mote.vx * dt;
        mote.y += mote.vy * dt;
        if (mote.x < m || mote.x > WORLD.width - m) mote.vx *= -1;
        if (mote.y < m || mote.y > WORLD.height - m) mote.vy *= -1;

        if (mote.age >= mote.life) {
          s.motes.splice(i, 1);
          continue;
        }
        if (dist(mote.x, mote.y, s.player.x, s.player.y) <= mote.radius + s.player.radius + 8) {
          this._collectMote(i);
        }
      }
    }

    _collectMote(index) {
      const s = this.state;
      const mote = s.motes[index];
      if (!mote) return;
      s.motes.splice(index, 1);
      this.audio.playMote();
      this._spawnBurst(mote.x, mote.y, 10, "#fff0ad", 95);
      this._addScore(SCORING.moteCollect, mote.x, mote.y - 14);
    }

    _updateWisps(dt) {
      const s = this.state;
      if (s.waveClearTimer <= 0) {
        s.wispSpawnTimer -= dt;
        if (s.wispSpawnTimer <= 0 && s.wisps.length < s.waveConfig.wispMax) {
          this._spawnWisp();
          s.wispSpawnTimer = s.waveConfig.wispSpawnInterval;
        }
      }

      for (let i = s.wisps.length - 1; i >= 0; i--) {
        const w = s.wisps[i];
        w.spawnFade = Math.min(1, w.spawnFade + dt * 2.2);

        const dx = s.player.x - w.x;
        const dy = s.player.y - w.y;
        const d = Math.hypot(dx, dy) || 1;
        const wobbleX = Math.sin(s.time * 2.6 + w.wobble) * 28;
        const wobbleY = Math.cos(s.time * 2.1 + w.wobble) * 28;

        w.vx = (dx / d) * w.speed + wobbleX;
        w.vy = (dy / d) * w.speed + wobbleY;
        w.x += w.vx * dt;
        w.y += w.vy * dt;

        // Player collision with oxide wisp
        if (
          w.spawnFade >= 0.7 &&
          s.waveClearTimer <= 0 &&
          d <= w.radius + s.player.radius - 2
        ) {
          this._spawnBurst(w.x, w.y, 16, "#8ad0e6", 140);
          s.wisps.splice(i, 1);
          this._damagePlayer(true);
        }
      }
    }

    _destroyWisp(index, viaSnap) {
      const s = this.state;
      const w = s.wisps[index];
      if (!w) return;
      s.wisps.splice(index, 1);
      this.audio.playWispShatter();
      this._spawnBurst(w.x, w.y, 18, "#9be2f5", 170);
      this._spawnBurst(w.x, w.y, 8, "#ffe49e", 130);
      if (viaSnap) this._bumpCombo();
      this._addScore(SCORING.wispDestroy, w.x, w.y - 16);
    }

    _damagePlayer(playSound) {
      const s = this.state;
      if (s.player.invuln > 0) return;

      s.integrity = Math.max(0, s.integrity - 1);
      s.combo = 0;
      s.comboTimer = 0;
      s.player.invuln = PLAYER.invulnDuration;
      s.shake = Math.max(s.shake, 13);
      if (playSound) this.audio.playDamage();
      this._spawnBurst(s.player.x, s.player.y, 20, "#ff874d", 180);
      this._syncHUD();

      if (s.integrity <= 0) {
        this.mode = "gameover";
        this._saveHighScore(s.score);
        this.audio.updateHum(0, false, 0);
        this._syncGameOverUI();
        this._updateOverlays();
      }
    }

    _bumpCombo() {
      const s = this.state;
      s.combo = Math.min(SCORING.maxCombo, s.combo + 1);
      s.comboTimer = SCORING.comboWindow;
      if (this.ui.hudComboWrap) {
        this.ui.hudComboWrap.classList.remove("pop");
        // trigger reflow for crisp pop animation
        void this.ui.hudComboWrap.offsetWidth;
        this.ui.hudComboWrap.classList.add("pop");
      }
    }

    _addScore(basePts, x, y, label) {
      const s = this.state;
      const mult = Math.max(1, s.combo);
      const total = basePts * mult;
      s.score += total;
      this._saveHighScore(s.score);
      const txt = label ? `${label} +${total}` : `+${total}`;
      this._spawnText(x, y, txt, mult >= 3 ? "#ffd966" : "#fff4cc", mult >= 3 ? 1.1 : 0.96);
      this._syncHUD();
    }

    _spawnArc(x1, y1, x2, y2, life) {
      this.state.arcs.push({ x1, y1, x2, y2, life, maxLife: life });
    }

    _spawnBurst(x, y, count, color, maxSpeed) {
      for (let i = 0; i < count; i++) {
        const a = randRange(0, Math.PI * 2);
        const spd = randRange(maxSpeed * 0.25, maxSpeed);
        this.state.particles.push(
          createParticle(
            x,
            y,
            Math.cos(a) * spd,
            Math.sin(a) * spd,
            color,
            randRange(1.8, 4.2),
            randRange(0.24, 0.58),
            65
          )
        );
      }
    }

    _spawnText(x, y, text, color, scale) {
      this.state.texts.push(createFloatingText(x, y, text, color, scale));
    }

    _updateParticles(dt) {
      const pts = this.state.particles;
      for (let i = pts.length - 1; i >= 0; i--) {
        const p = pts[i];
        p.life -= dt;
        if (p.life <= 0) {
          pts.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.97;
        p.vy *= 0.97;
      }
    }

    _updateArcs(dt) {
      const arcs = this.state.arcs;
      for (let i = arcs.length - 1; i >= 0; i--) {
        arcs[i].life -= dt;
        if (arcs[i].life <= 0) arcs.splice(i, 1);
      }
    }

    _updateTexts(dt) {
      const texts = this.state.texts;
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i];
        t.life -= dt;
        t.y += t.vy * dt;
        t.vy *= 0.94;
        if (t.life <= 0) texts.splice(i, 1);
      }
    }

    _syncHUD() {
      const s = this.state;
      const litCount = s.bulbs.filter((b) => b.lit).length;
      if (this.ui.hudScore) this.ui.hudScore.textContent = s.score.toLocaleString();
      if (this.ui.hudWave) this.ui.hudWave.textContent = String(s.wave);
      if (this.ui.hudBulbs) this.ui.hudBulbs.textContent = `${litCount} / ${s.bulbs.length}`;

      if (this.ui.hudComboWrap && this.ui.hudCombo) {
        if (s.combo > 1) {
          this.ui.hudComboWrap.classList.remove("hidden");
          this.ui.hudCombo.textContent = `×${s.combo}`;
        } else {
          this.ui.hudComboWrap.classList.add("hidden");
        }
      }

      if (this.ui.hudIntegrity) {
        let html = "";
        for (let i = 0; i < s.maxIntegrity; i++) {
          html += `<span class="lamp${i < s.integrity ? " lit" : ""}"></span>`;
        }
        this.ui.hudIntegrity.innerHTML = html;
      }
    }

    _syncTitleUI() {
      if (this.ui.titleBest) {
        this.ui.titleBest.textContent = this.highScore.toLocaleString();
      }
    }

    _syncGameOverUI() {
      if (this.ui.goScore) this.ui.goScore.textContent = this.state.score.toLocaleString();
      if (this.ui.goBest) this.ui.goBest.textContent = this.highScore.toLocaleString();
      if (this.ui.goWave) this.ui.goWave.textContent = String(this.state.wave);
      if (this.ui.goBulbs) this.ui.goBulbs.textContent = String(this.state.totalBulbsLit);
    }

    _syncMuteUI() {
      const muted = this.audio.muted;
      if (this.ui.iconSoundOn) this.ui.iconSoundOn.classList.toggle("hidden", muted);
      if (this.ui.iconSoundOff) this.ui.iconSoundOff.classList.toggle("hidden", !muted);
    }

    _updateOverlays() {
      this.ui.hud.classList.toggle("hidden", this.mode === "title");
      this.ui.overlayTitle.classList.toggle("hidden", this.mode !== "title");
      this.ui.overlayPause.classList.toggle("hidden", this.mode !== "paused");
      this.ui.overlayGameOver.classList.toggle("hidden", this.mode !== "gameover");
    }

    _showWaveBanner(waveNum, subtitle) {
      const b = this.ui.waveBanner;
      if (!b) return;
      this.ui.waveBannerSub.textContent = `WAVE ${waveNum}`;
      this.ui.waveBannerMain.textContent = subtitle;
      b.classList.remove("hidden");
      b.style.animation = "none";
      void b.offsetWidth;
      b.style.animation = "";
      clearTimeout(this._bannerTimer);
      this._bannerTimer = setTimeout(() => b.classList.add("hidden"), 1950);
    }

    _resize() {
      this.renderer.resize(window.innerWidth, window.innerHeight);
    }

    _bindEvents() {
      window.addEventListener("resize", () => this._resize());

      window.addEventListener("keydown", (e) => {
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
          e.preventDefault();
        }
        this.keys.add(e.code);

        if (e.code === "KeyM" && !e.repeat) {
          this.toggleMute();
          return;
        }
        if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
          if (this.mode === "playing") this.pauseGame();
          else if (this.mode === "paused") this.resumeGame();
          return;
        }
        if (e.code === "KeyR" && !e.repeat && (this.mode === "playing" || this.mode === "paused" || this.mode === "gameover")) {
          this.startGame();
          return;
        }
        if (e.code === "Enter" && !e.repeat && (this.mode === "title" || this.mode === "gameover")) {
          this.startGame();
        }
      });

      window.addEventListener("keyup", (e) => {
        this.keys.delete(e.code);
      });

      window.addEventListener("blur", () => {
        this.keys.clear();
        this.pointer.down = false;
        if (this.mode === "playing") this.pauseGame();
      });

      const onPointerMove = (clientX, clientY) => {
        const pt = this.renderer.screenToWorld(clientX, clientY);
        this.pointer.x = clamp(pt.x, WORLD.margin + 20, WORLD.width - WORLD.margin - 20);
        this.pointer.y = clamp(pt.y, WORLD.margin + 20, WORLD.height - WORLD.margin - 20);
        this.pointer.active = true;
        this.pointer.lastMoveTime = this.state.time;
      };

      this.canvas.addEventListener("pointermove", (e) => {
        onPointerMove(e.clientX, e.clientY);
      });

      this.canvas.addEventListener("pointerdown", (e) => {
        if (this.mode !== "playing") return;
        this.audio.unlock();
        onPointerMove(e.clientX, e.clientY);
        this.pointer.down = true;
      });

      window.addEventListener("pointerup", () => {
        this.pointer.down = false;
      });

      this.canvas.addEventListener("pointerleave", () => {
        this.pointer.active = false;
      });
    }
  }

  global.TGC_Game = Game;
})(window);
