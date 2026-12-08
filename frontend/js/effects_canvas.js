/**
 * 《澄怀阁夜雨》 - High-FPS HTML5 Canvas Weather & Particle Renderer
 * Supports: none, rain, uv_light, blackout, mist, warm_lamp, fireworks_osmanthus
 */
(function (global) {
  'use strict';

  class WeatherCanvasEngine {
    constructor(canvasEl, initialMode = 'none') {
      this.canvas = canvasEl;
      this.ctx = canvasEl ? canvasEl.getContext('2d') : null;
      this.mode = initialMode;
      this.width = 0;
      this.height = 0;
      this.particles = [];
      this.ripples = [];
      this.fireworks = [];
      this.mistBands = [];
      this.uvAngle = 0;
      this.lightningAlpha = 0;
      this.lastFireworkAt = 0;
      this.rafId = null;
      this.lastTime = performance.now();

      if (this.canvas && this.ctx) {
        this.resize();
        global.addEventListener('resize', () => this.resize());
        this.seedForMode(this.mode);
        this.start();
      }
    }

    resize() {
      if (!this.canvas) return;
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.width = this.canvas.clientWidth || global.innerWidth;
      this.height = this.canvas.clientHeight || global.innerHeight;
      this.canvas.width = Math.floor(this.width * dpr);
      this.canvas.height = Math.floor(this.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    setMode(mode) {
      const raw = (mode || 'none').toLowerCase();
      const aliases = {
        rain_heavy: 'rain',
        drizzle: 'rain',
        uv: 'uv_light',
        dark: 'blackout',
        lamp: 'warm_lamp',
        amber: 'warm_lamp',
        warm: 'warm_lamp',
        fireworks: 'fireworks_osmanthus',
        osmanthus_rain: 'osmanthus',
      };
      const normalized = aliases[raw] || raw;
      if (this.mode === normalized) return;
      this.mode = normalized;
      this.seedForMode(this.mode);
    }

    seedForMode(mode) {
      this.particles = [];
      this.ripples = [];
      this.fireworks = [];
      this.mistBands = [];
      this.lightningAlpha = 0;

      const w = this.width || 1280;
      const h = this.height || 720;

      if (mode === 'rain') {
        for (let i = 0; i < 140; i++) {
          this.particles.push({
            x: Math.random() * (w + 200),
            y: Math.random() * h,
            len: 16 + Math.random() * 24,
            speed: 10 + Math.random() * 9,
            alpha: 0.16 + Math.random() * 0.28,
          });
        }
      } else if (mode === 'uv_light') {
        for (let i = 0; i < 42; i++) {
          this.particles.push({
            x: Math.random() * w,
            y: Math.random() * h,
            r: 1.5 + Math.random() * 3,
            vx: (Math.random() - 0.5) * 0.45,
            vy: -0.2 - Math.random() * 0.4,
            phase: Math.random() * Math.PI * 2,
          });
        }
      } else if (mode === 'mist') {
        for (let i = 0; i < 7; i++) {
          this.mistBands.push({
            x: Math.random() * w,
            y: h * (0.35 + Math.random() * 0.55),
            rx: 220 + Math.random() * 260,
            ry: 45 + Math.random() * 65,
            vx: (Math.random() > 0.5 ? 1 : -1) * (0.25 + Math.random() * 0.4),
            alpha: 0.05 + Math.random() * 0.07,
          });
        }
      } else if (mode === 'warm_lamp') {
        for (let i = 0; i < 55; i++) {
          this.particles.push({
            x: Math.random() * w,
            y: Math.random() * h,
            r: 1.4 + Math.random() * 3.4,
            vx: (Math.random() - 0.5) * 0.35,
            vy: -0.15 - Math.random() * 0.35,
            phase: Math.random() * Math.PI * 2,
          });
        }
      } else if (mode === 'fireworks_osmanthus' || mode === 'osmanthus') {
        for (let i = 0; i < 46; i++) {
          this.particles.push(this.createOsmanthusPetal(w, h, true));
        }
      }
    }

    createOsmanthusPetal(w, h, randomY = false) {
      return {
        x: Math.random() * (w + 120) - 60,
        y: randomY ? Math.random() * h : -20 - Math.random() * 60,
        size: 4 + Math.random() * 4.5,
        vx: -0.6 - Math.random() * 0.9,
        vy: 0.8 + Math.random() * 1.1,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.04,
        swayPhase: Math.random() * Math.PI * 2,
        alpha: 0.55 + Math.random() * 0.4,
      };
    }

    spawnFirework(w, h) {
      const cx = w * (0.18 + Math.random() * 0.64);
      const cy = h * (0.14 + Math.random() * 0.32);
      const hues = [42, 355, 34, 18, 48];
      const hue = hues[Math.floor(Math.random() * hues.length)];
      const sparks = [];
      const count = 42;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.12;
        const speed = 1.6 + Math.random() * 3.2;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
          decay: 0.012 + Math.random() * 0.01,
          hue,
        });
      }
      this.fireworks.push(sparks);
    }

    start() {
      const tick = (now) => {
        const dt = Math.min(34, now - this.lastTime);
        this.lastTime = now;
        this.render(now, dt);
        this.rafId = global.requestAnimationFrame(tick);
      };
      this.rafId = global.requestAnimationFrame(tick);
    }

    render(now, dt) {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      ctx.clearRect(0, 0, w, h);

      switch (this.mode) {
        case 'rain':
          this.renderRain(ctx, w, h);
          break;
        case 'uv_light':
          this.renderUvLight(ctx, w, h, now);
          break;
        case 'blackout':
          this.renderBlackout(ctx, w, h);
          break;
        case 'mist':
          this.renderMist(ctx, w, h);
          break;
        case 'warm_lamp':
          this.renderWarmLamp(ctx, w, h, now);
          break;
        case 'osmanthus':
          this.renderOsmanthus(ctx, w, h, dt);
          break;
        case 'fireworks_osmanthus':
          this.renderFireworks(ctx, w, h, now);
          this.renderOsmanthus(ctx, w, h, dt);
          break;
        default:
          break;
      }
    }

    renderRain(ctx, w, h) {
      ctx.save();
      ctx.strokeStyle = 'rgba(205, 224, 240, 0.45)';
      ctx.lineWidth = 1.2;
      for (const p of this.particles) {
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.len * 0.28, p.y + p.len);
        ctx.stroke();

        p.x -= p.speed * 0.28;
        p.y += p.speed;
        if (p.y > h) {
          if (Math.random() < 0.28) {
            this.ripples.push({
              x: p.x,
              y: h - 10 - Math.random() * 55,
              r: 2,
              alpha: 0.45,
            });
          }
          p.y = -30;
          p.x = Math.random() * (w + 180);
        }
      }

      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        ctx.globalAlpha = rp.alpha;
        ctx.strokeStyle = 'rgba(218, 232, 245, 0.5)';
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rp.r * 2.2, rp.r * 0.7, 0, 0, Math.PI * 2);
        ctx.stroke();
        rp.r += 0.55;
        rp.alpha -= 0.018;
        if (rp.alpha <= 0) this.ripples.splice(i, 1);
      }
      ctx.restore();
    }

    renderUvLight(ctx, w, h, now) {
      ctx.save();
      this.uvAngle = Math.sin(now * 0.00075) * 0.36;
      const originX = w * 0.5;
      const originY = -40;
      const targetX = originX + Math.sin(this.uvAngle) * w * 0.55;
      const grad = ctx.createLinearGradient(originX, originY, targetX, h * 0.92);
      grad.addColorStop(0, 'rgba(138, 72, 255, 0.36)');
      grad.addColorStop(0.55, 'rgba(110, 56, 224, 0.16)');
      grad.addColorStop(1, 'rgba(85, 40, 180, 0.0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(originX - 24, originY);
      ctx.lineTo(originX + 24, originY);
      ctx.lineTo(targetX + w * 0.24, h);
      ctx.lineTo(targetX - w * 0.24, h);
      ctx.closePath();
      ctx.fill();

      for (const p of this.particles) {
        const pulse = 0.45 + 0.55 * Math.sin(now * 0.003 + p.phase);
        ctx.fillStyle = `rgba(182, 134, 255, ${0.42 * pulse})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) {
          p.y = h + 10;
          p.x = Math.random() * w;
        }
      }
      ctx.restore();
    }

    renderBlackout(ctx, w, h) {
      ctx.save();
      if (this.lightningAlpha <= 0.01 && Math.random() < 0.0065) {
        this.lightningAlpha = 0.38;
      }
      ctx.fillStyle = 'rgba(6, 10, 15, 0.68)';
      ctx.fillRect(0, 0, w, h);

      if (this.lightningAlpha > 0.01) {
        ctx.fillStyle = `rgba(210, 226, 255, ${this.lightningAlpha})`;
        ctx.fillRect(0, 0, w, h);
        this.lightningAlpha *= 0.86;
      }
      ctx.restore();
    }

    renderMist(ctx, w, h) {
      ctx.save();
      for (const b of this.mistBands) {
        const grad = ctx.createRadialGradient(b.x, b.y, 10, b.x, b.y, b.rx);
        grad.addColorStop(0, `rgba(228, 236, 240, ${b.alpha})`);
        grad.addColorStop(1, 'rgba(228, 236, 240, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2);
        ctx.fill();

        b.x += b.vx;
        if (b.x - b.rx > w) b.x = -b.rx;
        if (b.x + b.rx < 0) b.x = w + b.rx;
      }
      ctx.restore();
    }

    renderWarmLamp(ctx, w, h, now) {
      ctx.save();
      const ambient = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.45, Math.max(w, h) * 0.7);
      ambient.addColorStop(0, 'rgba(235, 178, 86, 0.14)');
      ambient.addColorStop(1, 'rgba(235, 178, 86, 0)');
      ctx.fillStyle = ambient;
      ctx.fillRect(0, 0, w, h);

      for (const p of this.particles) {
        const glow = 0.45 + 0.55 * Math.sin(now * 0.002 + p.phase);
        ctx.fillStyle = `rgba(248, 206, 122, ${0.48 * glow})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        p.x += p.vx + Math.sin(now * 0.001 + p.phase) * 0.15;
        p.y += p.vy;
        if (p.y < -10) {
          p.y = h + 10;
          p.x = Math.random() * w;
        }
      }
      ctx.restore();
    }

    renderOsmanthus(ctx, w, h, dt) {
      ctx.save();
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.swayPhase += 0.025;
        p.x += p.vx + Math.sin(p.swayPhase) * 0.45;
        p.y += p.vy * (dt / 16.6);
        p.rot += p.vrot;

        if (p.y > h + 25 || p.x < -80) {
          this.particles[i] = this.createOsmanthusPetal(w, h, false);
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = '#EBB854';
        // Four-petal tiny osmanthus blossom silhouette
        for (let k = 0; k < 4; k++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.ellipse(p.size * 0.45, 0, p.size * 0.48, p.size * 0.28, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    renderFireworks(ctx, w, h, now) {
      if (now - this.lastFireworkAt > 1950) {
        this.lastFireworkAt = now;
        this.spawnFirework(w, h);
      }

      ctx.save();
      for (let i = this.fireworks.length - 1; i >= 0; i--) {
        const burst = this.fireworks[i];
        let alive = 0;
        for (const s of burst) {
          if (s.life <= 0) continue;
          alive++;
          s.x += s.vx;
          s.y += s.vy;
          s.vy += 0.032; // gravity
          s.vx *= 0.985;
          s.life -= s.decay;

          ctx.fillStyle = `hsla(${s.hue}, 90%, 70%, ${Math.max(0, s.life)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (alive === 0) {
          this.fireworks.splice(i, 1);
        }
      }
      ctx.restore();
    }
  }

  global.WeatherCanvasEngine = WeatherCanvasEngine;
})(window);
