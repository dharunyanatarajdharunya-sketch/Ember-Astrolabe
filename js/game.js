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
    this.sound = new window.GameApp.SoundEngine();
    this.workshop.astrolabe.onRingLock = () => this.sound.playRingLock();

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
      shift: false,
      outerCCW: false,
      outerCW: false,
      innerCCW: false,
      innerCW: false,
    };

    // On-screen button hold state (works cleanly with mouse/touch)
    this.virtualInput = {
      left: false,
      right: false,
      outerCCW: false,
      outerCW: false,
      innerCCW: false,
      innerCW: false,
    };

    // Active ring being dragged with the mouse ("outer" | "inner" | null)
    this.draggingRing = null;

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
    this.validActionCount = 0;
    this.hazardCooldown = 0;
    this.introStep = 0;
    this.dawnTimeRemaining = this.dawnDuration;
    this.workshop.astrolabe.level1SafeMode = this.workshop.level === 1;
    this.toast = { text: "", x: 0, y: 0, timer: 0, duration: 1.6 };
    this.showDebug = false;

    // Special Gravity Mechanic: rotates 90° clockwise after every 5th valid player action
    this.validActionCount = 0;
    this.gravityNames = ["DOWN (0°)", "LEFT (90°)", "UP (180°)", "RIGHT (270°)"];

    // Time Remaining Before Dawn (seconds)
    this.dawnDuration = 180; // 3:00 until dawn
    this.dawnTimeRemaining = this.dawnDuration;

    // Level 1 Introductory Puzzle Guide (0: Movement, 1: Ring Alignment, 2: Star Triangulation, 3: Complete)
    this.introStep = 0;
    this.hazardCooldown = 0;
    this.introSteps = [
      "Step 1/3 — Movement: Use A/D (or click) to walk & W/Space to jump onto the right platform.",
      "Step 2/3 — Ring Alignment: Rotate Outer (1/2 or drag) & Inner (3/4 or drag) until both lamps glow green.",
      "Step 3/3 — Star Triangulation: Press V (or click the Cinder Core / Verify) to triangulate the star bearing!",
      "Level 1 Complete! Keep aligning star bearings or press R to replay.",
    ];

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

      // Dragging an Astrolabe altitude ring rotates it directly under the cursor
      if (this.state === "playing" && this.draggingRing) {
        this.workshop.astrolabe.dragRingToPoint(this.draggingRing, pos.x, pos.y);
        this.sound.playRingRotate();
        canvas.style.cursor = "grabbing";
        this._emitTelemetry();
        return;
      }

      const ringHit = this.state === "playing" ? this.workshop.astrolabe.hitTestRing(pos.x, pos.y) : null;
      this.workshop.astrolabe.setHover(ringHit);
      canvas.style.cursor = ringHit === "outer" || ringHit === "inner" ? "grab" : ringHit === "core" ? "pointer" : "crosshair";

      // Holding left mouse button on the workshop floor smoothly steers toward cursor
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

      // Left-click directly on either Central Astrolabe altitude ring = drag to rotate!
      if (e.button === 0) {
        const ringHit = this.workshop.astrolabe.hitTestRing(pos.x, pos.y);
        if (ringHit === "outer" || ringHit === "inner") {
          this.draggingRing = ringHit;
          if (ringHit === "outer") this.workshop.astrolabe.outer.dragging = true;
          if (ringHit === "inner") this.workshop.astrolabe.inner.dragging = true;
          this.mouseMoveTarget.active = false;
          this.mouseMoveTarget.dragging = false;
          this.workshop.astrolabe.dragRingToPoint(ringHit, pos.x, pos.y);
          canvas.style.cursor = "grabbing";
          this._emitTelemetry();
          return;
        }
        if (ringHit === "core") {
          this.mouseMoveTarget.active = false;
          this.mouseMoveTarget.dragging = false;
          this.verifyBearing();
          return;
        }
      }

      // Left-click anywhere else on the workshop canvas = Move toward cursor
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
      if (this.draggingRing) {
        this.workshop.astrolabe.outer.dragging = false;
        this.workshop.astrolabe.inner.dragging = false;
        this.draggingRing = null;
      }
    });

    canvas.addEventListener("pointerleave", () => {
      this.workshop.astrolabe.setHover(null);
      this.workshop.setPointer(this.width * 0.5, this.height * 0.5, false);
    });

    // Mouse wheel independently nudges whichever altitude ring the cursor hovers over
    canvas.addEventListener(
      "wheel",
      (e) => {
        if (this.state !== "playing") return;
        const pos = toWorld(e.clientX, e.clientY);
        const ringHit = this.workshop.astrolabe.hitTestRing(pos.x, pos.y);
        if (ringHit === "outer" || ringHit === "inner") {
          e.preventDefault();
          const dir = e.deltaY > 0 ? 1 : -1;
          const stepDeg = e.shiftKey ? 1.5 : 6;
          this.workshop.astrolabe.nudgeRing(ringHit, dir * stepDeg);
          this.workshop.astrolabe.setHover(ringHit);
          this.sound.playRingRotate();
          this._emitTelemetry();
        }
      },
      { passive: false }
    );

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
            this.sound.playJump();
            this.recordValidAction();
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
            this.sound.playJump();
            this.recordValidAction();
          }
          break;
        case "KeyE":
        case "KeyF":
          if (!e.repeat) {
            this.triggerInteraction();
          }
          break;
        case "KeyV":
          if (!e.repeat) {
            this.verifyBearing();
          }
          break;
        case "KeyM":
          if (!e.repeat) {
            this.toggleMute();
          }
          break;
        case "Digit1":
          this.input.outerCCW = true;
          break;
        case "Digit2":
          this.input.outerCW = true;
          break;
        case "Digit3":
          this.input.innerCCW = true;
          break;
        case "Digit4":
          this.input.innerCW = true;
          break;
        case "ShiftLeft":
        case "ShiftRight":
          this.input.shift = true;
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
        case "Digit1":
          this.input.outerCCW = false;
          break;
        case "Digit2":
          this.input.outerCW = false;
          break;
        case "Digit3":
          this.input.innerCCW = false;
          break;
        case "Digit4":
          this.input.innerCW = false;
          break;
        case "ShiftLeft":
        case "ShiftRight":
          this.input.shift = false;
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
    this.input.shift = false;
    this.input.outerCCW = false;
    this.input.outerCW = false;
    this.input.innerCCW = false;
    this.input.innerCW = false;
    this.virtualInput.left = false;
    this.virtualInput.right = false;
    this.virtualInput.outerCCW = false;
    this.virtualInput.outerCW = false;
    this.virtualInput.innerCCW = false;
    this.virtualInput.innerCW = false;
    this.draggingRing = null;
    this.mouseMoveTarget.active = false;
    this.mouseMoveTarget.dragging = false;
  }

  /**
   * Used by clickable on-screen Astrolabe ring rotation buttons.
   */
  setRingButton(ring, dir, active) {
    if (ring === "outer" && dir < 0) this.virtualInput.outerCCW = active;
    if (ring === "outer" && dir > 0) this.virtualInput.outerCW = active;
    if (ring === "inner" && dir < 0) this.virtualInput.innerCCW = active;
    if (ring === "inner" && dir > 0) this.virtualInput.innerCW = active;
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
   * Register a valid player action; every 5th action rotates gravity 90° clockwise.
   */
  recordValidAction() {
    if (this.state !== "playing") return;
    this.validActionCount += 1;
    if (this.validActionCount % 5 === 0) {
      const nextDir = (this.player.gravityDir + 1) % 4;
      this.player.setGravityDir(nextDir);
      this.workshop.screenShake = Math.min(6, this.workshop.screenShake + 3.5);
      this.sound.playRingLock();
      this._showToast(
        `Gravity Shifted: ${this.gravityNames[nextDir]}`,
        this.player.x,
        Math.max(70, Math.min(this.height - 70, this.player.y - 54))
      );
    }
    this._emitTelemetry();
  }

  /**
   * Trigger a jump from keyboard, right-click, or on-screen button.
   */
  jump(dropDown = false) {
    if (this.state !== "playing") return;
    this.buttonJumpTimer = 0.28;
    this.player.requestJump(dropDown);
    this.sound.playJump();
    this.recordValidAction();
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
      this.recordValidAction();
    }
  }

  /**
   * Verify the current Star Bearing alignment and show Correct / Incorrect / Triangulation feedback.
   */
  verifyBearing() {
    if (this.state !== "playing") return;
    const result = this.workshop.astrolabe.verifyAlignment(this.player.gravityDir);
    if (result.correct) {
      if (this.introStep === 2) {
        this.introStep = 3;
      }
      if (result.triangulated) {
        this.sound.playTriangulationSuccess();
        this.workshop.stoke(this.workshop.astrolabe.x, this.workshop.astrolabe.y);
        this._setState("victory");
        this._emitTelemetry();
        return;
      } else {
        this.sound.playCorrectAlignment();
        this.workshop.stoke(this.workshop.astrolabe.x, this.workshop.astrolabe.y);
      }
      const next = this.workshop.interactAstrolabe();
      this._showToast(
        `${result.message} → Next: ${next.name}`,
        this.workshop.astrolabe.x,
        this.workshop.astrolabe.y - 134
      );
    } else {
      this.sound.playIncorrectAlignment();
      this.workshop.screenShake = Math.min(5, this.workshop.screenShake + 2.4);
      this._showToast(result.message, this.workshop.astrolabe.x, this.workshop.astrolabe.y - 134);
    }
    this._emitTelemetry();
  }

  toggleMute() {
    const muted = this.sound.toggleMute();
    this._emitTelemetry();
    return muted;
  }

  /**
   * Directly interact with & advance to the next Star Bearing target.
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
          `New Target: ${res.outerTarget}° / ${res.innerTarget}°`,
          this.workshop.astrolabe.x,
          this.workshop.astrolabe.y - 134
        );
        this._emitTelemetry();
        break;
      }
      case "anvil":
        this.workshop.stoke(632, 548);
        this.workshop.astrolabe.addHealth(6);
        this.sound.playHammerStrike();
        this._showToast("Clang! +6 Cinder", 638, 492);
        break;
      case "central_furnace":
        this.workshop.stoke(640, 520);
        this.workshop.astrolabe.addHealth(8);
        this.sound.playHammerStrike();
        this._showToast("Furnace Stoked! +8 Cinder", 640, 466);
        break;
      case "left_hearth":
        this.workshop.stoke(188, 536);
        this.workshop.astrolabe.addHealth(5);
        this.sound.playHammerStrike();
        this._showToast("Smelter Blazing! +5 Cinder", 188, 476);
        break;
      case "quenching_trough":
        this.workshop.quenchBurst();
        this.sound.playSteamHiss();
        this._showToast("Hiss! Steam Rising", 826, 514);
        break;
      case "boiler_valve":
        this.workshop.valveBurst();
        this.sound.playSteamHiss();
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

  goToMenu() {
    this._clearInputs();
    this._setState("ready");
    this._emitTelemetry();
  }

  start(level = null) {
    if (level !== null) {
      this.workshop.setLevel(level);
      this.worldData = this.workshop.getWorldData();
    }
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this._setState("playing");
    this.sound.startAmbience();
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
    this.validActionCount = 0;
    this.hazardCooldown = 0;
    this.introStep = 0;
    this.dawnTimeRemaining = this.dawnDuration;
    this.workshop.astrolabe.level1SafeMode = this.workshop.level === 1;
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this._showToast("Workshop Restarted", this.spawnX, this.spawnY - 96);
    this._setState("playing");
    this._emitTelemetry();
  }

  stokeForge() {
    this.workshop.stoke(638, 548);
  }

  setLevel(level) {
    this.workshop.setLevel(level);
    this.worldData = this.workshop.getWorldData();
    this.restart();
    this._showToast(
      level === 2 ? "Level 2: Deep Foundry (Hazards Active!)" : "Level 1: Introductory Bellows Room",
      this.player.x,
      this.player.y - 84
    );
  }

  toggleLevel() {
    const next = this.workshop.level === 1 ? 2 : 1;
    this.setLevel(next);
    return next;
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
    this.onPlayerUpdate({
      x: Math.round(this.player.x),
      y: Math.round(this.player.y),
      speed: Math.round(this.player.getSpeed()),
      animation: this.player.animation,
      isGrounded: this.player.isGrounded,
      showDebug: this.showDebug,
      muted: this.sound.muted,
      level: this.workshop.level,
      gravityDir: this.player.gravityDir,
      gravityName: this.gravityNames[this.player.gravityDir],
      validActionCount: this.validActionCount,
      actionsUntilShift: 5 - (this.validActionCount % 5),
      dawnTimeRemaining: Math.max(0, Math.ceil(this.dawnTimeRemaining)),
      defeatReason: this.defeatReason || "",
      introStep: this.introStep,
      introText: this.introSteps[this.introStep],
      astrolabe: this.workshop.astrolabe.getTelemetry(),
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

    // Apply continuous keyboard / button rotation controls to the two Astrolabe rings
    if (this.state === "playing") {
      const outerDir =
        (this.input.outerCW || this.virtualInput.outerCW ? 1 : 0) -
        (this.input.outerCCW || this.virtualInput.outerCCW ? 1 : 0);
      const innerDir =
        (this.input.innerCW || this.virtualInput.innerCW ? 1 : 0) -
        (this.input.innerCCW || this.virtualInput.innerCCW ? 1 : 0);

      if (outerDir !== 0) {
        this.workshop.astrolabe.rotateOuter(outerDir, dt, this.input.shift);
        this.sound.playRingRotate();
      }
      if (innerDir !== 0) {
        this.workshop.astrolabe.rotateInner(innerDir, dt, this.input.shift);
        this.sound.playRingRotate();
      }
    }

    if (this.buttonJumpTimer > 0) {
      this.buttonJumpTimer = Math.max(0, this.buttonJumpTimer - dt);
    }
    if (this.hazardCooldown > 0) {
      this.hazardCooldown = Math.max(0, this.hazardCooldown - dt);
    }
    if (this.state === "playing" && this.dawnTimeRemaining > 0) {
      this.dawnTimeRemaining = Math.max(0, this.dawnTimeRemaining - dt);
      if (this.dawnTimeRemaining === 0) {
        this.defeatReason = "Dawn broke before the star bearings were triangulated.";
        this.sound.playDefeat();
        this._setState("defeat");
        this._emitTelemetry();
      }
    }
    if (this.state === "playing" && this.workshop.astrolabe.health <= 0) {
      this.defeatReason = "The Cinder Core went cold.";
      this.sound.playDefeat();
      this._setState("defeat");
      this._emitTelemetry();
    }

    this.worldData = this.workshop.getWorldData();
    const idleInput = { left: false, right: false, up: false, down: false, jumpHeld: false };
    const effective = this.state === "playing" ? this._buildEffectiveInput() : idleInput;
    this.player.update(dt, effective, this.worldData);

    // Check Level 2 dangerous environment hazards (glowing charcoal pit & molten slag)
    if (this.state === "playing" && this.hazardCooldown <= 0 && this.worldData.hazards) {
      for (const h of this.worldData.hazards) {
        if (this.player.collidesWith(h)) {
          this.hazardCooldown = 0.85;
          this.player.vy = -380;
          this.workshop.astrolabe.addHealth(-12);
          this.workshop.screenShake = Math.min(6, this.workshop.screenShake + 4);
          this.sound.playIncorrectAlignment();
          this._showToast(`Burned by ${h.label}! -12 Cinder`, this.player.x, this.player.y - 72);
          break;
        }
      }
    }

    // Check Level 2 moving dying charcoal drafts
    if (this.state === "playing" && this.hazardCooldown <= 0 && this.worldData.draftHazards) {
      const pb = this.player.getBounds();
      for (const d of this.worldData.draftHazards) {
        const dist = Math.hypot(pb.centerX - d.x, pb.centerY - d.y);
        if (dist <= d.radius + 16) {
          this.hazardCooldown = 0.85;
          this.player.vy = -320;
          this.player.vx = (pb.centerX >= d.x ? 1 : -1) * 260;
          this.workshop.astrolabe.addHealth(-10);
          this.workshop.screenShake = Math.min(6, this.workshop.screenShake + 3.5);
          this.sound.playIncorrectAlignment();
          this._showToast("Chilled by Dying Charcoal Draft! -10 Cinder", this.player.x, this.player.y - 72);
          break;
        }
      }
    }

    this.activeInteractable = this.state === "playing" ? this._findNearestInteractable() : null;

    // Advance Level 1 Introductory Puzzle tutorial steps
    if (this.state === "playing") {
      if (this.introStep === 0 && (this.player.y <= 495 || this.player.x >= 740)) {
        this.introStep = 1;
        this._showToast("Step 1 Complete! Now align both rings", this.player.x, this.player.y - 70);
      } else if (this.introStep === 1 && this.workshop.astrolabe.isBothAligned()) {
        this.introStep = 2;
        this._showToast("Rings Aligned! Press V to Triangulate", this.workshop.astrolabe.x, this.workshop.astrolabe.y - 134);
      }
    }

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
