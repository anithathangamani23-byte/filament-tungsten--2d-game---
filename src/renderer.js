(function (global) {
  "use strict";

  const { WORLD, PALETTE, tungstenColor } = global.TGC_CONFIG;
  const { pointToSegmentDist } = global.TGC_Entities;

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.viewWidth = 1280;
      this.viewHeight = 720;
      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;
      this.dpr = 1;
    }

    resize(cssWidth, cssHeight) {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewWidth = Math.max(1, cssWidth);
      this.viewHeight = Math.max(1, cssHeight);

      this.canvas.width = Math.round(this.viewWidth * this.dpr);
      this.canvas.height = Math.round(this.viewHeight * this.dpr);
      this.canvas.style.width = `${this.viewWidth}px`;
      this.canvas.style.height = `${this.viewHeight}px`;

      const scaleX = this.viewWidth / WORLD.width;
      const scaleY = this.viewHeight / WORLD.height;
      this.scale = Math.min(scaleX, scaleY);
      this.offsetX = (this.viewWidth - WORLD.width * this.scale) * 0.5;
      this.offsetY = (this.viewHeight - WORLD.height * this.scale) * 0.5;
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - this.offsetX) / this.scale,
        y: (sy - this.offsetY) / this.scale,
      };
    }

    render(state) {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Outer smoked-obsidian workshop backdrop
      const bgGrad = ctx.createRadialGradient(
        this.viewWidth * 0.5,
        this.viewHeight * 0.48,
        Math.min(this.viewWidth, this.viewHeight) * 0.08,
        this.viewWidth * 0.5,
        this.viewHeight * 0.5,
        Math.max(this.viewWidth, this.viewHeight) * 0.72
      );
      bgGrad.addColorStop(0, "#1c130d");
      bgGrad.addColorStop(0.55, "#0d0907");
      bgGrad.addColorStop(1, "#050403");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

      // Apply world framing + subtle screen shake
      const shakeX = state.shake > 0 ? (Math.random() * 2 - 1) * state.shake : 0;
      const shakeY = state.shake > 0 ? (Math.random() * 2 - 1) * state.shake : 0;
      ctx.translate(this.offsetX + shakeX, this.offsetY + shakeY);
      ctx.scale(this.scale, this.scale);

      this._drawChamber(ctx, state);
      this._drawIlluminationPools(ctx, state);
      this._drawDust(ctx, state);
      this._drawWaveCascadeArcs(ctx, state);
      this._drawSnapArcs(ctx, state);
      this._drawFilament(ctx, state);
      this._drawRelays(ctx, state);
      this._drawBulbs(ctx, state);
      this._drawMotes(ctx, state);
      this._drawWisps(ctx, state);
      this._drawCapstan(ctx, state);
      this._drawCarrier(ctx, state);
      this._drawParticles(ctx, state);
      this._drawFloatingTexts(ctx, state);
      this._drawGlassSheen(ctx, state);

      ctx.restore();
    }

    _roundRectPath(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    _drawChamber(ctx, state) {
      const m = WORLD.margin;
      const x = m;
      const y = m;
      const w = WORLD.width - m * 2;
      const h = WORLD.height - m * 2;
      const r = WORLD.cornerRadius;

      // Outer brass bezel shadow
      ctx.save();
      this._roundRectPath(ctx, x - 12, y - 12, w + 24, h + 24, r + 10);
      ctx.fillStyle = "#080605";
      ctx.fill();

      // Brushed brass frame gradient
      const brassGrad = ctx.createLinearGradient(x, y - 12, x + w, y + h + 12);
      brassGrad.addColorStop(0, "#705024");
      brassGrad.addColorStop(0.24, "#cfa256");
      brassGrad.addColorStop(0.5, "#6b4b20");
      brassGrad.addColorStop(0.76, "#e3bc72");
      brassGrad.addColorStop(1, "#4e3516");
      this._roundRectPath(ctx, x - 8, y - 8, w + 16, h + 16, r + 6);
      ctx.fillStyle = brassGrad;
      ctx.fill();

      // Inner dark recess lip
      this._roundRectPath(ctx, x - 2, y - 2, w + 4, h + 4, r + 2);
      ctx.fillStyle = "#1a110b";
      ctx.fill();

      // Smoked vacuum chamber interior
      this._roundRectPath(ctx, x, y, w, h, r);
      const innerGrad = ctx.createRadialGradient(
        WORLD.capstanX,
        WORLD.capstanY,
        30,
        WORLD.capstanX,
        WORLD.capstanY,
        w * 0.65
      );
      innerGrad.addColorStop(0, "#231710");
      innerGrad.addColorStop(0.55, "#120d0a");
      innerGrad.addColorStop(1, "#0a0706");
      ctx.fillStyle = innerGrad;
      ctx.fill();

      // Clip interior details
      ctx.clip();

      // Subtle architectural blueprint / schematic grid
      ctx.strokeStyle = "rgba(214, 166, 86, 0.055)";
      ctx.lineWidth = 1;
      const step = 48;
      ctx.beginPath();
      for (let gx = x; gx <= x + w; gx += step) {
        ctx.moveTo(gx, y);
        ctx.lineTo(gx, y + h);
      }
      for (let gy = y; gy <= y + h; gy += step) {
        ctx.moveTo(x, gy);
        ctx.lineTo(x + w, gy);
      }
      ctx.stroke();

      // Concentric calibration rings around central capstan
      ctx.strokeStyle = "rgba(229, 190, 117, 0.075)";
      ctx.lineWidth = 1.2;
      [120, 220, 320, 440].forEach((radius, idx) => {
        ctx.save();
        if (idx % 2 === 1) ctx.setLineDash([6, 10]);
        ctx.beginPath();
        ctx.arc(WORLD.capstanX, WORLD.capstanY, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Subtle overheat flash tint when cooling down after overload
      if (state.player.coolTimer > 0) {
        const a = Math.min(0.22, state.player.coolTimer * 0.28);
        ctx.fillStyle = `rgba(255, 70, 35, ${a})`;
        ctx.fillRect(x, y, w, h);
      }

      ctx.restore();

      // Brass corner rivets
      const rivetOffsets = [
        [x + 12, y - 4],
        [x + w * 0.5, y - 4],
        [x + w - 12, y - 4],
        [x + 12, y + h + 4],
        [x + w * 0.5, y + h + 4],
        [x + w - 12, y + h + 4],
        [x - 4, y + h * 0.5],
        [x + w + 4, y + h * 0.5],
      ];
      rivetOffsets.forEach(([rx, ry]) => {
        ctx.beginPath();
        ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
        const rg = ctx.createRadialGradient(rx - 1, ry - 1, 0.5, rx, ry, 3.5);
        rg.addColorStop(0, "#fff0c2");
        rg.addColorStop(0.6, "#b5853c");
        rg.addColorStop(1, "#3f2a10");
        ctx.fillStyle = rg;
        ctx.fill();
      });
    }

    _drawIlluminationPools(ctx, state) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Central capstan warm ambient glow
      const basePower = 0.22 + state.tension * 0.32 + Math.sin(state.time * 2.2) * 0.025;
      const cg = ctx.createRadialGradient(
        WORLD.capstanX,
        WORLD.capstanY,
        8,
        WORLD.capstanX,
        WORLD.capstanY,
        240 + state.tension * 110
      );
      cg.addColorStop(0, tungstenColor(0.75 + state.tension * 0.22, basePower));
      cg.addColorStop(0.45, tungstenColor(0.42, basePower * 0.32));
      cg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(WORLD.capstanX, WORLD.capstanY, 350, 0, Math.PI * 2);
      ctx.fill();

      // Player carrier moving light pool
      const p = state.player;
      const pg = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 175 + state.tension * 65);
      pg.addColorStop(0, tungstenColor(0.78 + state.tension * 0.2, 0.28 + state.tension * 0.22));
      pg.addColorStop(0.5, tungstenColor(0.45, 0.1));
      pg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 240, 0, Math.PI * 2);
      ctx.fill();

      // Lit bulbs cast generous incandescent pools
      for (const bulb of state.bulbs) {
        const level = bulb.lit ? 1 : bulb.heat * 0.65;
        if (level <= 0.03) continue;
        const r = bulb.lit ? 155 + Math.sin(state.time * 3.1 + bulb.phase) * 8 : 95 * level;
        const bg = ctx.createRadialGradient(bulb.x, bulb.y, 4, bulb.x, bulb.y, r);
        bg.addColorStop(0, tungstenColor(bulb.lit ? 0.92 : 0.48 + level * 0.35, 0.34 * level));
        bg.addColorStop(0.45, tungstenColor(0.52, 0.13 * level));
        bg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bulb.x, bulb.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Snap flash surge across whole chamber
      if (state.snapFlash > 0) {
        ctx.fillStyle = `rgba(255, 224, 152, ${state.snapFlash * 0.12})`;
        ctx.fillRect(
          WORLD.margin,
          WORLD.margin,
          WORLD.width - WORLD.margin * 2,
          WORLD.height - WORLD.margin * 2
        );
      }

      ctx.restore();
    }

    _drawDust(ctx, state) {
      const p = state.player;
      ctx.save();
      for (const d of state.dust) {
        // Dust glows dramatically when near the filament, carrier, or lit bulbs
        const dLine = pointToSegmentDist(d.x, d.y, WORLD.capstanX, WORLD.capstanY, p.x, p.y);
        let light = Math.max(0, 1 - dLine / 180) * (0.65 + state.tension * 0.6);
        for (const bulb of state.bulbs) {
          if (!bulb.lit) continue;
          const db = Math.hypot(d.x - bulb.x, d.y - bulb.y);
          if (db < 170) light = Math.max(light, 1 - db / 170);
        }

        const alpha = d.alpha * (0.16 + light * 0.95);
        ctx.fillStyle = light > 0.25 ? tungstenColor(0.85, alpha) : `rgba(220, 195, 160, ${alpha})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size * (0.85 + light * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawFilament(ctx, state) {
      const ax = WORLD.capstanX;
      const ay = WORLD.capstanY;
      const bx = state.player.x;
      const by = state.player.y;
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy);
      if (len < 2) return;

      const tension = state.tension;
      const isCooling = state.player.coolTimer > 0;
      const midX = (ax + bx) * 0.5;
      const midY = (ay + by) * 0.5;

      // Perpendicular unit vector
      const nx = -dy / len;
      const ny = dx / len;

      // Natural catenary sag when relaxed; tight straight vibrating wire when tensioned
      const slackSag = (1 - tension) * (1 - tension) * Math.min(48, len * 0.14);
      const vibAmp =
        state.snapVisual > 0
          ? Math.sin(state.time * 95) * (state.snapVisual / 0.28) * 14
          : tension > 0.15
          ? Math.sin(state.time * (38 + tension * 52)) * (1.2 + tension * 3.8)
          : 0;

      const cpx = midX + nx * vibAmp;
      const cpy = midY + slackSag + ny * vibAmp;

      const temp = isCooling ? 0.16 : 0.42 + tension * 0.56 + (state.snapVisual > 0 ? 0.25 : 0);

      ctx.save();
      ctx.lineCap = "round";

      // Additive multi-pass bloom
      ctx.globalCompositeOperation = "lighter";

      // Outer soft amber halo
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cpx, cpy, bx, by);
      ctx.strokeStyle = isCooling
        ? "rgba(180, 70, 40, 0.2)"
        : tungstenColor(Math.min(1, temp * 0.8), 0.2 + tension * 0.28);
      ctx.lineWidth = 22 + tension * 18 + (state.snapVisual > 0 ? 22 : 0);
      ctx.stroke();

      // Mid orange-gold glow
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cpx, cpy, bx, by);
      ctx.strokeStyle = isCooling
        ? "rgba(190, 95, 65, 0.35)"
        : tungstenColor(Math.min(1, temp * 0.92), 0.46 + tension * 0.34);
      ctx.lineWidth = 8.5 + tension * 4.5 + (state.snapVisual > 0 ? 8 : 0);
      ctx.stroke();

      // Crisp incandescent tungsten core
      ctx.globalCompositeOperation = "source-over";
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cpx, cpy, bx, by);
      ctx.strokeStyle = isCooling
        ? "#6d4838"
        : tension > 0.88 && Math.sin(state.time * 40) > 0
        ? "#ff6d4d"
        : tungstenColor(Math.min(1, temp + 0.15), 0.98);
      ctx.lineWidth = 2.4 + tension * 1.4;
      ctx.stroke();

      // Traveling subtle hot bead pulses along filament while charging
      if (!isCooling && len > 60) {
        const pulseCount = tension > 0.3 ? 3 : 2;
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < pulseCount; i++) {
          const speed = 0.55 + tension * 1.4;
          const t = (state.time * speed + i / pulseCount) % 1;
          const inv = 1 - t;
          const px = inv * inv * ax + 2 * inv * t * cpx + t * t * bx;
          const py = inv * inv * ay + 2 * inv * t * cpy + t * t * by;
          ctx.fillStyle = tungstenColor(0.98, 0.45 + tension * 0.35);
          ctx.beginPath();
          ctx.arc(px, py, 3.2 + tension * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    _drawSnapArcs(ctx, state) {
      if (!state.arcs.length) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";

      for (const arc of state.arcs) {
        const a = arc.life / arc.maxLife;
        ctx.beginPath();
        ctx.moveTo(arc.x1, arc.y1);
        const segs = 5;
        for (let i = 1; i < segs; i++) {
          const t = i / segs;
          const jx = (Math.random() - 0.5) * 14 * a;
          const jy = (Math.random() - 0.5) * 14 * a;
          ctx.lineTo(arc.x1 + (arc.x2 - arc.x1) * t + jx, arc.y1 + (arc.y2 - arc.y1) * t + jy);
        }
        ctx.lineTo(arc.x2, arc.y2);

        ctx.strokeStyle = tungstenColor(0.85, a * 0.45);
        ctx.lineWidth = 10 * a + 3;
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 250, 224, ${a * 0.95})`;
        ctx.lineWidth = 2.6 * a + 1;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawWaveCascadeArcs(ctx, state) {
      if (state.waveClearTimer <= 0) return;
      const a = Math.min(1, state.waveClearTimer / 0.8);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const bulb of state.bulbs) {
        ctx.beginPath();
        ctx.moveTo(WORLD.capstanX, WORLD.capstanY);
        ctx.lineTo(bulb.x, bulb.y);
        ctx.strokeStyle = `rgba(255, 210, 110, ${0.42 * a})`;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawBulbs(ctx, state) {
      for (const bulb of state.bulbs) {
        ctx.save();
        ctx.translate(bulb.x, bulb.y);

        // Ignite shockwave ring
        if (bulb.ignitePulse > 0) {
          const k = 1 - bulb.ignitePulse;
          ctx.beginPath();
          ctx.arc(0, 0, bulb.radius + k * 46, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 226, 145, ${bulb.ignitePulse * 0.85})`;
          ctx.lineWidth = 3 * bulb.ignitePulse + 1;
          ctx.stroke();
        }

        // Socket base shadow
        ctx.beginPath();
        ctx.arc(0, 0, bulb.radius + 3, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fill();

        // Brass collar mount
        ctx.beginPath();
        ctx.arc(0, 0, bulb.radius, 0, Math.PI * 2);
        const rimGrad = ctx.createLinearGradient(-bulb.radius, -bulb.radius, bulb.radius, bulb.radius);
        rimGrad.addColorStop(0, bulb.lit ? "#ffe199" : "#9c7238");
        rimGrad.addColorStop(0.5, bulb.lit ? "#c4842f" : "#4d3518");
        rimGrad.addColorStop(1, bulb.lit ? "#ffdf8f" : "#805926");
        ctx.fillStyle = rimGrad;
        ctx.fill();

        // Inner glass chamber
        const glassR = bulb.radius - 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, glassR, 0, Math.PI * 2);
        if (bulb.lit) {
          const g = ctx.createRadialGradient(-3, -4, 2, 0, 0, glassR);
          g.addColorStop(0, "#fffdf2");
          g.addColorStop(0.5, "#ffd066");
          g.addColorStop(1, "#e26a19");
          ctx.fillStyle = g;
        } else {
          const h = bulb.heat;
          const g = ctx.createRadialGradient(-3, -4, 2, 0, 0, glassR);
          g.addColorStop(0, h > 0.05 ? tungstenColor(0.35 + h * 0.45, 0.9) : "#302620");
          g.addColorStop(1, h > 0.05 ? tungstenColor(0.15 + h * 0.25, 0.95) : "#14100d");
          ctx.fillStyle = g;
        }
        ctx.fill();

        // Coiled tungsten filament glyph inside bulb
        ctx.beginPath();
        ctx.moveTo(-8, 7);
        ctx.lineTo(-5, -4);
        ctx.lineTo(-2, 3);
        ctx.lineTo(1, -5);
        ctx.lineTo(4, 3);
        ctx.lineTo(7, -4);
        ctx.lineTo(8, 7);
        ctx.strokeStyle = bulb.lit
          ? "#fffef5"
          : bulb.heat > 0.05
          ? tungstenColor(0.4 + bulb.heat * 0.55)
          : "#5b4a3e";
        ctx.lineWidth = bulb.lit ? 2.4 : 1.7;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke();

        // Glass specular crescent
        ctx.beginPath();
        ctx.arc(-5, -6, glassR * 0.46, Math.PI * 1.05, Math.PI * 1.65);
        ctx.strokeStyle = bulb.lit ? "rgba(255,255,255,0.65)" : "rgba(255,235,205,0.22)";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.stroke();

        // Progress ring when partially heated
        if (!bulb.lit && bulb.heat > 0.02) {
          ctx.beginPath();
          ctx.arc(0, 0, bulb.radius + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * bulb.heat);
          ctx.strokeStyle = tungstenColor(0.5 + bulb.heat * 0.48, 0.95);
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.stroke();
        }

        ctx.restore();
      }
    }

    _drawRelays(ctx, state) {
      for (const relay of state.relays) {
        ctx.save();
        ctx.translate(relay.x, relay.y);
        ctx.rotate(relay.angle + state.time * 0.45);

        if (relay.flash > 0) {
          ctx.beginPath();
          ctx.arc(0, 0, relay.radius + (1 - relay.flash) * 34, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 214, 128, ${relay.flash * 0.85})`;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        // Hexagonal brass capstan post
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const px = Math.cos(a) * relay.radius;
          const py = Math.sin(a) * relay.radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        const g = ctx.createRadialGradient(-3, -3, 2, 0, 0, relay.radius);
        g.addColorStop(0, relay.flash > 0 ? "#fff2c2" : "#e3ba6f");
        g.addColorStop(0.7, "#8f6528");
        g.addColorStop(1, "#4a3214");
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = "#f2d28f";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Inner copper pin
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fillStyle = relay.flash > 0.1 ? "#fff8de" : "#c87128";
        ctx.fill();

        ctx.restore();
      }
    }

    _drawMotes(ctx, state) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const m of state.motes) {
        const pulse = 0.85 + Math.sin(state.time * 5 + m.phase) * 0.18;
        const r = m.radius * pulse;

        const g = ctx.createRadialGradient(m.x, m.y, 1, m.x, m.y, r * 2.9);
        g.addColorStop(0, "rgba(255, 248, 212, 0.95)");
        g.addColorStop(0.35, "rgba(255, 194, 72, 0.55)");
        g.addColorStop(1, "rgba(255, 140, 30, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(m.x, m.y, r * 2.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fff9e2";
        ctx.beginPath();
        ctx.arc(m.x, m.y, r * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawWisps(ctx, state) {
      for (const w of state.wisps) {
        ctx.save();
        ctx.translate(w.x, w.y);
        const alpha = Math.min(1, w.spawnFade);
        ctx.globalAlpha = alpha;

        // Cold oxide aura (contrasts cleanly with warm tungsten)
        const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, w.radius * 2.2);
        aura.addColorStop(0, "rgba(155, 226, 245, 0.42)");
        aura.addColorStop(0.55, "rgba(53, 102, 120, 0.22)");
        aura.addColorStop(1, "rgba(10, 24, 30, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, w.radius * 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Rotating crystalline oxide shards
        ctx.rotate(state.time * 1.4 + w.wobble);
        ctx.beginPath();
        const spikes = 6;
        for (let i = 0; i < spikes * 2; i++) {
          const a = (i / (spikes * 2)) * Math.PI * 2;
          const r = i % 2 === 0 ? w.radius * 1.05 : w.radius * 0.56;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = "#224654";
        ctx.fill();
        ctx.strokeStyle = PALETTE.oxideCore;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Cold inner eye
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = "#d9f6ff";
        ctx.fill();

        ctx.restore();
      }
    }

    _drawCapstan(ctx, state) {
      const cx = WORLD.capstanX;
      const cy = WORLD.capstanY;
      const r = WORLD.capstanRadius;
      const tension = state.tension;

      ctx.save();
      ctx.translate(cx, cy);

      // Diegetic outer tension/heat gauge arc
      const gaugeR = r + 16;
      ctx.beginPath();
      ctx.arc(0, 0, gaugeR, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(229, 190, 117, 0.14)";
      ctx.lineWidth = 5;
      ctx.stroke();

      if (tension > 0.01) {
        const isDanger = tension > 0.85;
        ctx.beginPath();
        ctx.arc(0, 0, gaugeR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * tension);
        ctx.strokeStyle = isDanger ? PALETTE.dangerRed : tungstenColor(0.45 + tension * 0.55);
        ctx.lineWidth = isDanger ? 6.5 : 5;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // Sweet spot indicator ticks on the gauge
      const sweetStart = -Math.PI / 2 + Math.PI * 2 * 0.55;
      const sweetEnd = -Math.PI / 2 + Math.PI * 2 * 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, gaugeR + 6, sweetStart, sweetEnd);
      ctx.strokeStyle = "rgba(255, 224, 138, 0.35)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Rotating brass toothed capstan drum
      ctx.save();
      ctx.rotate(state.capstanAngle);

      const teeth = 12;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const rad = i % 2 === 0 ? r + 3 : r - 3;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const gearGrad = ctx.createRadialGradient(-8, -8, 4, 0, 0, r + 4);
      gearGrad.addColorStop(0, "#f0ce86");
      gearGrad.addColorStop(0.55, "#a37432");
      gearGrad.addColorStop(1, "#4c3214");
      ctx.fillStyle = gearGrad;
      ctx.fill();
      ctx.strokeStyle = "#f7dda0";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Recessed inner drum + wound copper coil rings
      ctx.beginPath();
      ctx.arc(0, 0, r - 9, 0, Math.PI * 2);
      ctx.fillStyle = "#1d140d";
      ctx.fill();

      ctx.strokeStyle = "rgba(218, 132, 48, 0.55)";
      ctx.lineWidth = 2;
      [r - 13, r - 18, r - 23].forEach((cr) => {
        ctx.beginPath();
        ctx.arc(0, 0, cr, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Brass spokes
      ctx.strokeStyle = "#c9984c";
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
        ctx.lineTo(Math.cos(a) * (r - 9), Math.sin(a) * (r - 9));
        ctx.stroke();
      }

      ctx.restore();

      // Center glowing filament jewel
      const coreGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, 14);
      coreGrad.addColorStop(0, "#fffdf2");
      coreGrad.addColorStop(0.55, tungstenColor(0.6 + tension * 0.4));
      coreGrad.addColorStop(1, "#a6450c");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 11 + tension * 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawCarrier(ctx, state) {
      const p = state.player;
      ctx.save();
      ctx.translate(p.x, p.y);

      // Blink softly during post-hit invulnerability
      if (p.invuln > 0 && Math.floor(state.time * 16) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }

      // Subtle trailing glow ring
      if (state.tension > 0.05) {
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 7 + state.tension * 6, 0, Math.PI * 2);
        ctx.strokeStyle = tungstenColor(0.6 + state.tension * 0.4, 0.35 + state.tension * 0.4);
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Outer brass shuttle ring
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      const rg = ctx.createLinearGradient(-p.radius, -p.radius, p.radius, p.radius);
      rg.addColorStop(0, "#f5d790");
      rg.addColorStop(0.5, "#9c6d2c");
      rg.addColorStop(1, "#573a15");
      ctx.fillStyle = rg;
      ctx.fill();

      // Inner incandescent filament sphere
      const isCool = p.coolTimer > 0;
      const cg = ctx.createRadialGradient(-3, -3, 1, 0, 0, p.radius - 3);
      if (isCool) {
        cg.addColorStop(0, "#b88a72");
        cg.addColorStop(1, "#4d2c20");
      } else {
        cg.addColorStop(0, "#fffef6");
        cg.addColorStop(0.48, tungstenColor(0.72 + state.tension * 0.25));
        cg.addColorStop(1, "#c44d10");
      }
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius - 4, 0, Math.PI * 2);
      ctx.fill();

      // Specular glint
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.beginPath();
      ctx.arc(-4.5, -4.5, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawParticles(ctx, state) {
      if (!state.particles.length) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const pt of state.particles) {
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (0.45 + 0.55 * a), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawFloatingTexts(ctx, state) {
      if (!state.texts.length) return;
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const ft of state.texts) {
        const a = Math.max(0, ft.life / ft.maxLife);
        ctx.globalAlpha = Math.min(1, a * 1.35);
        ctx.font = `700 ${Math.round(16 * ft.scale)}px "Segoe UI", system-ui, sans-serif`;
        ctx.fillStyle = "rgba(10, 6, 4, 0.85)";
        ctx.fillText(ft.text, ft.x + 1, ft.y + 1.5);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }

    _drawGlassSheen(ctx, state) {
      const m = WORLD.margin;
      const w = WORLD.width - m * 2;
      const h = WORLD.height - m * 2;
      ctx.save();
      this._roundRectPath(ctx, m, m, w, h, WORLD.cornerRadius);
      ctx.clip();

      // Subtle curved glass reflection along top-left edge
      const sg = ctx.createLinearGradient(m, m, m + w * 0.4, m + h * 0.42);
      sg.addColorStop(0, "rgba(255, 240, 210, 0.055)");
      sg.addColorStop(0.5, "rgba(255, 232, 190, 0.015)");
      sg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sg;
      ctx.fillRect(m, m, w, h);

      // Gentle edge vignette inside chamber
      const vig = ctx.createRadialGradient(
        WORLD.capstanX,
        WORLD.capstanY,
        h * 0.34,
        WORLD.capstanX,
        WORLD.capstanY,
        w * 0.65
      );
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(4,2,1,0.48)");
      ctx.fillStyle = vig;
      ctx.fillRect(m, m, w, h);

      ctx.restore();
      // suppress unused param lint
      void state;
    }
  }

  global.TGC_Renderer = Renderer;
})(window);
