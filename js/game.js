/**
 * Core Game Loop & Starter Scene
 *
 * Uses requestAnimationFrame with a fixed-timestep accumulator so
 * physics/game logic stays consistent across 60Hz, 120Hz, and variable displays.
 */
window.GameApp = window.GameApp || {};

window.GameApp.Game = class Game {
  constructor(canvasManager, config) {
    this.canvasManager = canvasManager;
    this.ctx = canvasManager.ctx;
    this.config = config;
    this.width = config.VIRTUAL_WIDTH;
    this.height = config.VIRTUAL_HEIGHT;

    // Loop state
    this.state = "loading"; // "loading" | "ready" | "playing" | "paused"
    this.rafId = null;
    this.lastTimestamp = 0;
    this.accumulator = 0;
    this.elapsedTime = 0;

    // FPS tracking
    this.frameCount = 0;
    this.fpsTimer = 0;
    this.fps = 60;

    // Pointer position in virtual coordinates (for the interactive demo orb)
    this.pointer = {
      x: this.width * 0.5,
      y: this.height * 0.5,
      active: false,
    };

    // Simple animated scene entities to verify the loop & responsiveness
    this.orb = {
      x: this.width * 0.5,
      y: this.height * 0.5,
      radius: 24,
      angle: 0,
    };
    this.stars = this._createStars(90);

    // Optional UI callback listeners
    this.onStateChange = null;
    this.onFpsUpdate = null;

    this._boundLoop = (ts) => this._loop(ts);
    this._bindEvents();
  }

  _createStars(count) {
    const stars = [];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: 1 + Math.random() * 2.2,
        speed: 14 + Math.random() * 44,
        alpha: 0.25 + Math.random() * 0.65,
      });
    }
    return stars;
  }

  _bindEvents() {
    const canvas = this.canvasManager.canvas;

    const updatePointer = (clientX, clientY) => {
      const worldPos = this.canvasManager.screenToWorld(clientX, clientY);
      this.pointer.x = Math.max(0, Math.min(this.width, worldPos.x));
      this.pointer.y = Math.max(0, Math.min(this.height, worldPos.y));
      this.pointer.active = true;
    };

    canvas.addEventListener("pointermove", (e) => updatePointer(e.clientX, e.clientY));
    canvas.addEventListener("pointerdown", (e) => updatePointer(e.clientX, e.clientY));
    canvas.addEventListener("pointerleave", () => {
      this.pointer.active = false;
    });

    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" && this.state === "ready") {
        e.preventDefault();
        this.start();
      } else if (e.code === "KeyP" || e.code === "Escape") {
        if (this.state === "playing" || this.state === "paused") {
          this.togglePause();
        }
      }
    });

    // Pause loop cleanly when browser tab goes into the background
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.state === "playing") {
        this.pause();
      } else if (!document.hidden) {
        this.lastTimestamp = performance.now();
      }
    });
  }

  _setState(nextState) {
    this.state = nextState;
    if (typeof this.onStateChange === "function") {
      this.onStateChange(nextState);
    }
  }

  /**
   * Begin rendering the live canvas (shows animated scene behind the title overlay).
   */
  boot() {
    this._setState("ready");
    this.lastTimestamp = performance.now();
    this.accumulator = 0;

    if (this.rafId === null) {
      this.rafId = requestAnimationFrame(this._boundLoop);
    }
  }

  start() {
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this._setState("playing");
  }

  pause() {
    if (this.state !== "playing") return;
    this._setState("paused");
  }

  resume() {
    if (this.state !== "paused") return;
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this._setState("playing");
  }

  togglePause() {
    if (this.state === "playing") {
      this.pause();
    } else if (this.state === "paused") {
      this.resume();
    }
  }

  _loop(timestamp) {
    this.rafId = requestAnimationFrame(this._boundLoop);

    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const clampedDt = Math.min(Math.max(rawDt, 0), this.config.MAX_DELTA_TIME);

    // Measure FPS once per ~0.4s for smooth, readable display
    this.frameCount += 1;
    this.fpsTimer += clampedDt;
    if (this.fpsTimer >= 0.4) {
      this.fps = Math.round(this.frameCount / this.fpsTimer);
      this.frameCount = 0;
      this.fpsTimer = 0;
      if (typeof this.onFpsUpdate === "function") {
        this.onFpsUpdate(this.fps);
      }
    }

    // Fixed-timestep simulation updates
    if (this.state !== "paused") {
      const step = this.config.FIXED_TIMESTEP;
      this.accumulator += clampedDt;
      while (this.accumulator >= step) {
        this.update(step);
        this.accumulator -= step;
      }
    }

    this.render();
  }

  /**
   * Update game state with a fixed delta time (seconds).
   * Replace or extend this method with your player, enemies, physics, and collisions.
   */
  update(dt) {
    this.elapsedTime += dt;

    // Drift starfield left to right for subtle parallax motion
    for (const star of this.stars) {
      star.x -= star.speed * dt;
      if (star.x < -4) {
        star.x = this.width + 4;
        star.y = Math.random() * this.height;
      }
    }

    // Smoothly steer the demo orb toward the pointer or a figure-eight idle path
    let targetX = this.width * 0.5 + Math.cos(this.elapsedTime * 0.85) * 210;
    let targetY = this.height * 0.5 + Math.sin(this.elapsedTime * 1.7) * 95;

    if (this.state === "playing" && this.pointer.active) {
      targetX = this.pointer.x;
      targetY = this.pointer.y;
    }

    const follow = 1 - Math.exp(-6.5 * dt);
    this.orb.x += (targetX - this.orb.x) * follow;
    this.orb.y += (targetY - this.orb.y) * follow;
    this.orb.angle += dt * 1.9;
  }

  /**
   * Render the current frame in virtual 1280x720 coordinates.
   */
  render() {
    const ctx = this.ctx;
    const { COLORS } = this.config;

    this.canvasManager.applyVirtualTransform();

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    bgGrad.addColorStop(0, COLORS.backgroundTop);
    bgGrad.addColorStop(1, COLORS.backgroundBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle reference grid
    this._renderGrid(ctx, 64, COLORS.gridLine);

    // Parallax starfield
    for (const star of this.stars) {
      ctx.fillStyle = `rgba(226, 232, 240, ${star.alpha})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated starter focal object
    this._renderOrb(ctx);

    // Subtle bottom prompt during active play
    if (this.state === "playing") {
      ctx.save();
      ctx.fillStyle = "rgba(148, 163, 184, 0.72)";
      ctx.font = '500 16px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(
        "Move pointer or touch to guide the orb  •  Press P / Esc to pause",
        this.width * 0.5,
        this.height - 34
      );
      ctx.restore();
    }
  }

  _renderGrid(ctx, spacing, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = 0; x <= this.width; x += spacing) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }
    for (let y = 0; y <= this.height; y += spacing) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }

    ctx.stroke();
    ctx.restore();
  }

  _renderOrb(ctx) {
    const { x, y, radius, angle } = this.orb;
    const pulse = 1 + Math.sin(this.elapsedTime * 3.5) * 0.08;

    ctx.save();
    ctx.translate(x, y);

    // Soft outer glow
    const glow = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius * 3.2);
    glow.addColorStop(0, "rgba(56, 189, 248, 0.35)");
    glow.addColorStop(0.5, "rgba(167, 139, 250, 0.14)");
    glow.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Rotating orbital ring
    ctx.save();
    ctx.rotate(angle);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.55, 0, Math.PI * 1.35);
    ctx.stroke();

    ctx.strokeStyle = "rgba(167, 139, 250, 0.5)";
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.9, Math.PI * 0.9, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();

    // Core diamond-circle emblem
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(0, 0, radius * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.arc(-radius * 0.24, -radius * 0.24, radius * 0.32, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
};
