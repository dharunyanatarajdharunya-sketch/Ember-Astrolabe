/**
 * Core Game Loop & Dark Fantasy Blacksmith Workshop Controller
 *
 * Uses requestAnimationFrame with a fixed-timestep accumulator so
 * animations and particle physics stay consistent across all displays.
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

    // FPS tracking
    this.frameCount = 0;
    this.fpsTimer = 0;
    this.fps = 60;

    // Dark fantasy blacksmith workshop scene
    this.workshop = new window.GameApp.BlacksmithWorkshop(config);

    // Optional UI callback listeners
    this.onStateChange = null;
    this.onFpsUpdate = null;

    this._boundLoop = (ts) => this._loop(ts);
    this._bindEvents();
  }

  _bindEvents() {
    const canvas = this.canvasManager.canvas;

    const toWorld = (clientX, clientY) => {
      const worldPos = this.canvasManager.screenToWorld(clientX, clientY);
      return {
        x: Math.max(0, Math.min(this.width, worldPos.x)),
        y: Math.max(0, Math.min(this.height, worldPos.y)),
      };
    };

    canvas.addEventListener("pointermove", (e) => {
      const pos = toWorld(e.clientX, e.clientY);
      this.workshop.setPointer(pos.x, pos.y, true);
    });

    canvas.addEventListener("pointerdown", (e) => {
      const pos = toWorld(e.clientX, e.clientY);
      this.workshop.setPointer(pos.x, pos.y, true);
      if (this.state === "playing") {
        this.workshop.stoke(pos.x, pos.y);
      }
    });

    canvas.addEventListener("pointerleave", () => {
      this.workshop.setPointer(this.width * 0.5, this.height * 0.5, false);
    });

    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" && this.state === "ready") {
        e.preventDefault();
        this.start();
      } else if (e.code === "KeyF" && this.state === "playing") {
        this.stokeForge();
      } else if (e.code === "KeyP" || e.code === "Escape") {
        if (this.state === "playing" || this.state === "paused") {
          this.togglePause();
        }
      }
    });

    // Pause cleanly when browser tab goes into the background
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
    this.workshop.stoke(638, 550);
  }

  stokeForge() {
    this.workshop.stoke(638, 548);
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

    // Measure FPS smoothly (~0.4s window)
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

  update(dt) {
    this.workshop.update(dt);
  }

  render() {
    this.canvasManager.applyVirtualTransform();
    this.workshop.render(this.ctx);
  }
};
