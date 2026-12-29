/**
 * Core Game Loop — Ember Astrolabe (Keyboard & Mouse Controls)
 *
 * Supports:
 * - Keyboard: A/D or Arrows (move), W/Up/Space (jump & climb), S+Space (drop),
 *   E/F (interact with Astrolabe & forge props), R (restart), H (hitboxes), P/Esc (pause)
 * - Mouse: Left-click/hold canvas (move left/right toward cursor), Right-click (jump),
 *   Click Ember Astrolabe (align & interact), plus clickable on-screen control buttons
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

    // Scene & world geometry
    this.workshop = new window.GameApp.BlacksmithWorkshop(config);
    this.worldData = this.workshop.getWorldData();

    // Main player character spawned near the hero anvil on the stone floor
    this.spawnX = 540;
    this.spawnY = this.worldData.bounds.bottom;
    this.player = new window.GameApp.Player(this.spawnX, this.spawnY, config);
    this.player.onInteractImpact = (impactX, impactY) => this._handleInteractImpact(impactX, impactY);

    // Keyboard input state
    this.input = {
      left: false,
      right: false,
      up: false,
      down: false,
      jumpHeld: false,
    };

    // On-screen button hold state (works cleanly with mouse/touch)
    this.virtualInput = {
      left: false,
      right: false,
    };

    // Mouse steering & click-to-move state
    this.mouseMoveTarget = {
      active: false,
      x: this.spawnX,
      dragging: false,
    };
    this.buttonJumpTimer = 0;

    // Active nearby interactable & floating status feedback toast
    this.activeInteractable = null;
    this.pendingInteractTarget = null;
    this.toast = { text: "", x: 0, y: 0, timer: 0, duration: 1.6 };
    this.showDebug = false;

    // Optional UI callback listeners
    this.onStateChange = null;
    this.onFpsUpdate = null;
    this.onPlayerUpdate = null;
    this.telemetryTimer = 0;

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

    // Prevent browser context menu so right-click can cleanly jump
    canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });

    canvas.addEventListener("pointermove", (e) => {
      const pos = toWorld(e.clientX, e.clientY);
      this.workshop.setPointer(pos.x, pos.y, true);

      const overAstrolabe = this.workshop.isPointOnAstrolabe(pos.x, pos.y);
      this.workshop.astrolabe.hovered = this.state === "playing" && overAstrolabe;
      canvas.style.cursor = overAstrolabe ? "pointer" : "crosshair";

      // Holding left mouse button smoothly steers toward cursor
      if (this.state === "playing" && this.mouseMoveTarget.dragging) {
        this.mouseMoveTarget.x = pos.x;
        this.mouseMoveTarget.active = true;
      }
    });

    canvas.addEventListener("pointerdown", (e) => {
      const pos = toWorld(e.clientX, e.clientY);
      this.workshop.setPointer(pos.x, pos.y, true);

      if (this.state !== "playing") return;

      // Right-click = Jump
      if (e.button === 2) {
        this.jump(this.input.down);
        return;
      }

      // Left-click directly on the Ember Astrolabe = Interact & Align immediately
      if (e.button === 0 && this.workshop.isPointOnAstrolabe(pos.x, pos.y)) {
        this.mouseMoveTarget.active = false;
        this.mouseMoveTarget.dragging = false;
        this.interactWithAstrolabe();
        return;
      }

      // Left-click anywhere else on the workshop canvas = Move toward cursor + subtle spark
      if (e.button === 0) {
        this.mouseMoveTarget.x = Math.max(this.worldData.bounds.left, Math.min(this.worldData.bounds.right, pos.x));
        this.mouseMoveTarget.active = true;
        this.mouseMoveTarget.dragging = true;
        const markerY = this.workshop.getShadowSurfaceY(this.mouseMoveTarget.x, Math.min(pos.y, this.worldData.bounds.bottom));
        this.workshop.setMoveMarker(this.mouseMoveTarget.x, markerY, true);
      }
    });

    window.addEventListener("pointerup", () => {
      this.mouseMoveTarget.dragging = false;
    });

    canvas.addEventListener("pointerleave", () => {
      this.workshop.astrolabe.hovered = false;
      this.workshop.setPointer(this.width * 0.5, this.height * 0.5, false);
    });

    window.addEventListener("keydown", (e) => {
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        e.preventDefault();
      }

      if (e.code === "Space" && this.state === "ready") {
        this.start();
        return;
      }

      if (e.code === "KeyP" || e.code === "Escape") {
        if (this.state === "playing" || this.state === "paused") {
          this.togglePause();
        }
        return;
      }

      if (e.code === "KeyR" && !e.repeat && (this.state === "playing" || this.state === "paused")) {
        this.restart();
        return;
      }

      if (e.code === "KeyH" && !e.repeat) {
        this.toggleDebug();
        return;
      }

      if (this.state !== "playing") return;

      switch (e.code) {
        case "KeyA":
        case "ArrowLeft":
          this.input.left = true;
          this.mouseMoveTarget.active = false;
          break;
        case "KeyD":
        case "ArrowRight":
          this.input.right = true;
          this.mouseMoveTarget.active = false;
          break;
        case "KeyW":
        case "ArrowUp":
          this.input.up = true;
          if (!e.repeat && !this._isOverLadder()) {
            this.player.requestJump(false);
            this.input.jumpHeld = true;
          }
          break;
        case "KeyS":
        case "ArrowDown":
          this.input.down = true;
          break;
        case "Space":
          this.input.jumpHeld = true;
          if (!e.repeat) {
            this.player.requestJump(this.input.down);
          }
          break;
        case "KeyE":
        case "KeyF":
          if (!e.repeat) {
            this.triggerInteraction();
          }
          break;
      }
    });

    window.addEventListener("keyup", (e) => {
      switch (e.code) {
        case "KeyA":
        case "ArrowLeft":
          this.input.left = false;
          break;
        case "KeyD":
        case "ArrowRight":
          this.input.right = false;
          break;
        case "KeyW":
        case "ArrowUp":
          this.input.up = false;
          this.input.jumpHeld = false;
          break;
        case "KeyS":
        case "ArrowDown":
          this.input.down = false;
          break;
        case "Space":
          this.input.jumpHeld = false;
          break;
      }
    });

    window.addEventListener("blur", () => {
      this._clearInputs();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.state === "playing") {
        this._clearInputs();
        this.pause();
      } else if (!document.hidden) {
        this.lastTimestamp = performance.now();
      }
    });
  }

  _clearInputs() {
    this.input.left = false;
    this.input.right = false;
    this.input.up = false;
    this.input.down = false;
    this.input.jumpHeld = false;
    this.virtualInput.left = false;
    this.virtualInput.right = false;
    this.mouseMoveTarget.active = false;
    this.mouseMoveTarget.dragging = false;
  }

  /**
   * Used by clickable on-screen directional controls.
   */
  setVirtualDirection(dir, active) {
    if (dir === "left") {
      this.virtualInput.left = active;
      if (active) this.mouseMoveTarget.active = false;
    } else if (dir === "right") {
      this.virtualInput.right = active;
      if (active) this.mouseMoveTarget.active = false;
    }
  }

  /**
   * Trigger a jump from keyboard, right-click, or on-screen button.
   */
  jump(dropDown = false) {
    if (this.state !== "playing") return;
    this.buttonJumpTimer = 0.28;
    this.player.requestJump(dropDown);
  }

  _isOverLadder() {
    const b = this.player.getBounds();
    for (const l of this.worldData.ladders) {
      if (
        b.centerX > l.x - 10 &&
        b.centerX < l.x + l.width + 10 &&
        b.bottom > l.y + 4 &&
        b.top <= l.y + l.height - 6
      ) {
        return true;
      }
    }
    return false;
  }

  _findNearestInteractable() {
    const center = this.player.getBounds();
    let nearest = null;
    let bestDist = Infinity;

    for (const item of this.worldData.interactables) {
      const dist = Math.hypot(center.centerX - item.x, center.centerY - item.y);
      if (dist <= item.radius && dist < bestDist) {
        bestDist = dist;
        nearest = item;
      }
    }
    return nearest;
  }

  /**
   * Interact with the nearest workshop prop (or swing the forging hammer).
   */
  triggerInteraction() {
    if (this.state !== "playing") return;
    const target = this.activeInteractable;
    if (this.player.triggerInteract(target ? target.x : null)) {
      this.pendingInteractTarget = target;
    }
  }

  /**
   * Directly interact with & align the Ember Astrolabe (via mouse click or HUD).
   */
  interactWithAstrolabe() {
    if (this.state !== "playing") return;
    const astrolabeItem = this.worldData.interactables.find((i) => i.id === "astrolabe");
    this.player.triggerInteract(this.workshop.astrolabe.x);
    this.pendingInteractTarget = astrolabeItem || null;
  }

  _handleInteractImpact(impactX, impactY) {
    const target = this.pendingInteractTarget || this.activeInteractable;
    this.pendingInteractTarget = null;

    if (!target) {
      this.workshop.stoke(impactX, impactY);
      return;
    }

    switch (target.id) {
      case "astrolabe": {
        const res = this.workshop.interactAstrolabe();
        this._showToast(
          `Astrolabe: ${res.name} (${res.stage}/${res.maxStage})`,
          this.workshop.astrolabe.x,
          this.workshop.astrolabe.centerY - 68
        );
        this._emitTelemetry();
        break;
      }
      case "anvil":
        this.workshop.stoke(632, 548);
        this._showToast("Clang! Blade Tempered", 638, 492);
        break;
      case "central_furnace":
        this.workshop.stoke(640, 520);
        this._showToast("Master Furnace Stoked", 640, 466);
        break;
      case "left_hearth":
        this.workshop.stoke(188, 536);
        this._showToast("Smelter Blazing", 188, 476);
        break;
      case "quenching_trough":
        this.workshop.quenchBurst();
        this._showToast("Hiss! Steam Rising", 826, 514);
        break;
      case "boiler_valve":
        this.workshop.valveBurst();
        this._showToast("Pressure Vented", 1074, 444);
        break;
      default:
        this.workshop.stoke(impactX, impactY);
    }
  }

  _showToast(text, x, y) {
    this.toast.text = text;
    this.toast.x = x;
    this.toast.y = y;
    this.toast.timer = this.toast.duration;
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
    this._emitTelemetry();
  }

  /**
   * Restart the game cleanly: reset player, astrolabe alignment, inputs & effects.
   */
  restart() {
    this._clearInputs();
    this.player.reset(this.spawnX, this.spawnY);
    this.workshop.reset();
    this.workshop.stoke(this.spawnX, this.spawnY - 40);
    this.activeInteractable = null;
    this.pendingInteractTarget = null;
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this._showToast("Workshop Restarted", this.spawnX, this.spawnY - 96);
    this._setState("playing");
    this._emitTelemetry();
  }

  stokeForge() {
    this.workshop.stoke(638, 548);
  }

  toggleDebug() {
    this.showDebug = !this.showDebug;
    this._emitTelemetry();
    return this.showDebug;
  }

  pause() {
    if (this.state !== "playing") return;
    this._clearInputs();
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

  _buildEffectiveInput() {
    let left = this.input.left || this.virtualInput.left;
    let right = this.input.right || this.virtualInput.right;

    // Apply click-to-move steering if no directional key/button is held
    if (!left && !right && this.mouseMoveTarget.active) {
      const dx = this.mouseMoveTarget.x - this.player.x;
      if (Math.abs(dx) <= 10) {
        this.mouseMoveTarget.active = false;
      } else if (dx < 0) {
        left = true;
      } else {
        right = true;
      }
    }

    return {
      left,
      right,
      up: this.input.up,
      down: this.input.down,
      jumpHeld: this.input.jumpHeld || this.buttonJumpTimer > 0,
    };
  }

  _emitTelemetry() {
    if (typeof this.onPlayerUpdate !== "function") return;
    const a = this.workshop.astrolabe;
    this.onPlayerUpdate({
      x: Math.round(this.player.x),
      y: Math.round(this.player.y),
      speed: Math.round(this.player.getSpeed()),
      animation: this.player.animation,
      isGrounded: this.player.isGrounded,
      showDebug: this.showDebug,
      astrolabeStage: a.stage,
      astrolabeName: a.stageNames[a.stage],
      astrolabeMax: a.stageNames.length - 1,
    });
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

    // Throttle HUD telemetry updates (~15 Hz) so DOM writes stay light
    this.telemetryTimer += clampedDt;
    if (this.telemetryTimer >= 0.065) {
      this.telemetryTimer = 0;
      this._emitTelemetry();
    }

    this.render();
  }

  update(dt) {
    this.workshop.update(dt);

    if (this.buttonJumpTimer > 0) {
      this.buttonJumpTimer = Math.max(0, this.buttonJumpTimer - dt);
    }

    const idleInput = { left: false, right: false, up: false, down: false, jumpHeld: false };
    const effective = this.state === "playing" ? this._buildEffectiveInput() : idleInput;
    this.player.update(dt, effective, this.worldData);

    this.activeInteractable = this.state === "playing" ? this._findNearestInteractable() : null;

    if (this.toast.timer > 0) {
      this.toast.timer = Math.max(0, this.toast.timer - dt);
      this.toast.y -= 18 * dt;
    }
  }

  render() {
    this.canvasManager.applyVirtualTransform();

    const shadowY = this.workshop.getShadowSurfaceY(this.player.x, this.player.y);

    this.workshop.render(
      this.ctx,
      (ctx) => this.player.render(ctx, shadowY, this.showDebug),
      {
        showDebug: this.showDebug,
        activeInteractable: this.activeInteractable,
      }
    );

    if (this.toast.timer > 0) {
      const alpha = Math.min(1, this.toast.timer * 2.2);
      this.ctx.save();
      this.ctx.font = '700 13px "Palatino Linotype", Georgia, serif';
      this.ctx.textAlign = "center";
      this.ctx.fillStyle = `rgba(255, 232, 180, ${alpha})`;
      this.ctx.shadowColor = "rgba(255, 102, 20, 0.7)";
      this.ctx.shadowBlur = 10;
      this.ctx.fillText(this.toast.text, this.toast.x, this.toast.y);
      this.ctx.restore();
    }
  }
};
