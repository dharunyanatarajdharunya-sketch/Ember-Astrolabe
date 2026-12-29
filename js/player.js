/**
 * Main Player Character — Ember Keeper / Rune-Smith Apprentice
 *
 * Includes:
 * - Explicit position, velocity, movement speed, jump & physics properties
 * - AABB collision box with axis-separated solid & one-way platform resolution
 * - Smooth ladder climbing, coyote time, jump buffering & variable jump height
 * - Articulated canvas animations: idle, walk, jump (launch/apex/fall), and interact (hammer swing)
 * - Dynamic scarf/cloak trail, squash & stretch, warm furnace rim lighting & step dust
 */
window.GameApp = window.GameApp || {};

window.GameApp.Player = class Player {
  constructor(startX = 528, startY = 618, config = {}) {
    this.config = config;

    // Position (foot-center anchor: x is horizontal center, y is bottom of boots)
    this.x = startX;
    this.y = startY;

    // Velocity (px/s) & acceleration (px/s²) 
    this.vx = 0;
    this.vy = 0;
    this.ax = 0;
    this.ay = 0;

    // Movement & physics speed properties
    this.moveSpeed = 295;
    this.climbSpeed = 195;
    this.groundAccel = 2250;
    this.groundDecel = 2500;
    this.airAccel = 1480;
    this.airDrag = 620;
    this.jumpSpeed = 655; // Reaches ~155px height (clears floor -> mid-step -> mezzanine)
    this.gravity = 1380;
    this.maxFallSpeed = 880;
    this.maxSubStepPx = 6; // Anti-tunneling sub-step threshold

    // Gravity orientation: 0 = Down, 1 = Left (90° CW), 2 = Up (180°), 3 = Right (270°)
    this.gravityDir = 0;
    this.visualAngle = 0;

    // Collision box properties (relative to foot-center anchor x, y)
    this.width = 34;
    this.height = 68;
    this.collider = {
      width: this.width,
      height: this.height,
      offsetX: -this.width * 0.5,
      offsetY: -this.height,
    };

    // Collision & state flags updated each fixed physics step
    this.isGrounded = false;
    this.isOnPlatform = false;
    this.isOnOneWay = false;
    this.isOnLadder = false;
    this.dropThroughTimer = 0;
    this.collisionFlags = {
      top: false,
      bottom: false,
      left: false,
      right: false,
    };

    // Feel helpers
    this.coyoteTimer = 0;
    this.coyoteDuration = 0.11;
    this.jumpBufferTimer = 0;
    this.jumpBufferDuration = 0.12;
    this.facing = 1; // 1 = right, -1 = left

    // Animation state ("idle" | "walk" | "jump" | "interact")
    this.animation = "idle";
    this.animTime = 0;
    this.walkCycle = 0;
    this.lastStepIndex = -1;

    // Interaction swing state
    this.isInteracting = false;
    this.interactTimer = 0;
    this.interactDuration = 0.44;
    this.interactTriggered = false;
    this.onInteractImpact = null;

    // Visual squash/stretch & secondary motion
    this.scaleX = 1;
    this.scaleY = 1;
    this.scarfPoints = Array.from({ length: 5 }, (_, i) => ({
      x: startX - i * 8,
      y: startY - 48 + i * 2,
    }));
    this.dust = [];
  }

  /**
   * Rotate gravity 90 degrees clockwise (Down -> Left -> Up -> Right -> Down).
   */
  setGravityDir(dir) {
    this.gravityDir = ((dir % 4) + 4) % 4;
    this.isGrounded = false;
    this.isOnPlatform = false;
    this.isOnOneWay = false;
    this.isOnLadder = false;
  }

  getGravityVectors() {
    switch (this.gravityDir) {
      case 1: return { gx: -1, gy: 0, rx: 0, ry: 1 };  // Left wall
      case 2: return { gx: 0, gy: -1, rx: -1, ry: 0 }; // Ceiling
      case 3: return { gx: 1, gy: 0, rx: 0, ry: -1 };  // Right wall
      default: return { gx: 0, gy: 1, rx: 1, ry: 0 };  // Floor (0)
    }
  }

  /**
   * Return the player's current world-space AABB collision rectangle (adapts to gravityDir).
   */
  getBounds() {
    if (this.gravityDir === 0) {
      const left = this.x - this.width * 0.5;
      const top = this.y - this.height;
      return {
        x: left, y: top, left, top,
        right: left + this.width, bottom: this.y,
        width: this.width, height: this.height,
        centerX: this.x, centerY: top + this.height * 0.5,
      };
    }
    if (this.gravityDir === 2) {
      const left = this.x - this.width * 0.5;
      const top = this.y;
      return {
        x: left, y: top, left, top,
        right: left + this.width, bottom: top + this.height,
        width: this.width, height: this.height,
        centerX: this.x, centerY: top + this.height * 0.5,
      };
    }
    if (this.gravityDir === 1) {
      // Feet on left, head on right
      const left = this.x;
      const top = this.y - this.width * 0.5;
      return {
        x: left, y: top, left, top,
        right: left + this.height, bottom: top + this.width,
        width: this.height, height: this.width,
        centerX: left + this.height * 0.5, centerY: this.y,
      };
    }
    // gravityDir === 3: Feet on right, head on left
    const left = this.x - this.height;
    const top = this.y - this.width * 0.5;
    return {
      x: left, y: top, left, top,
      right: this.x, bottom: top + this.width,
      width: this.height, height: this.width,
      centerX: left + this.height * 0.5, centerY: this.y,
    };
  }

  /**
   * Check AABB overlap with any { x, y, width, height } rectangle.
   */
  collidesWith(rect) {
    const b = this.getBounds();
    return (
      b.right > rect.x &&
      b.left < rect.x + rect.width &&
      b.bottom > rect.y &&
      b.top < rect.y + rect.height
    );
  }

  /**
   * Current scalar speed magnitude (px/s).
   */
  getSpeed() {
    return Math.hypot(this.vx, this.vy);
  }

  /**
   * Queue a jump (called on key press so jump buffering feels crisp).
   * Drop-through only applies on one-way ladder hatches, never solid platforms.
   */
  requestJump(dropDown = false) {
    if (dropDown && this.isOnOneWay && !this.isOnLadder) {
      this.dropThroughTimer = 0.24;
      this.isGrounded = false;
      this.isOnPlatform = false;
      this.isOnOneWay = false;
      this.y += 4;
      this.vy = 110;
      return;
    }
    this.jumpBufferTimer = this.jumpBufferDuration;
  }

  /**
   * Trigger the forge-hammer interaction animation.
   */
  triggerInteract(targetX = null) {
    if (this.isInteracting) return false;
    if (targetX !== null && Math.abs(targetX - this.x) > 8) {
      this.facing = targetX >= this.x ? 1 : -1;
    }
    this.isInteracting = true;
    this.interactTimer = 0;
    this.interactTriggered = false;
    this.animation = "interact";
    this.scaleX = 1.08;
    this.scaleY = 0.94;
    return true;
  }

  /**
   * Reset player safely to a spawn point.
   */
  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.gravityDir = 0;
    this.visualAngle = 0;
    this.isGrounded = false;
    this.isOnPlatform = false;
    this.isOnLadder = false;
    this.isInteracting = false;
    this.animation = "idle";
    this.scaleX = 1;
    this.scaleY = 1;
    this.scarfPoints.forEach((pt, i) => {
      pt.x = x - i * 8 * this.facing;
      pt.y = y - 48 + i * 2;
    });
  }

  /**
   * Advance player physics, collision resolution, and animations.
   *
   * input: { left, right, up, down, jumpHeld }
   * world: { bounds: { left, right, top, bottom }, colliders: [], ladders: [] }
   */
  update(dt, input, world) {
    this.animTime += dt;

    // Reset per-frame collision flags
    this.collisionFlags.top = false;
    this.collisionFlags.bottom = false;
    this.collisionFlags.left = false;
    this.collisionFlags.right = false;
    this.ax = 0;
    this.ay = 0;

    if (this.dropThroughTimer > 0) {
      this.dropThroughTimer = Math.max(0, this.dropThroughTimer - dt);
    }

    // Smoothly rotate visual sprite toward current gravity orientation
    const targetVisualAngle = this.gravityDir * (Math.PI * 0.5);
    let angleDiff = ((targetVisualAngle - this.visualAngle + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    this.visualAngle += angleDiff * Math.min(1, dt * 14);

    // Local gravity & tangent movement basis
    const { gx, gy, rx, ry } = this.getGravityVectors();

    // Horizontal/tangent directional input (-1, 0, 1)
    let moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (this.isInteracting && this.isGrounded) {
      moveDir = 0;
    }
    if (moveDir !== 0) {
      this.facing = moveDir;
    }

    // Update coyote & jump buffer timers
    if (this.isGrounded || this.isOnLadder) {
      this.coyoteTimer = this.coyoteDuration;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Ladder detection (only active in normal downward gravity)
    const ladders = this.gravityDir === 0 ? (world.ladders || []) : [];
    const activeLadder = this._findOverlappingLadder(ladders);
    const climbDir = (input.down ? 1 : 0) - (input.up ? 1 : 0);

    if (activeLadder && !this.isInteracting) {
      const canClimbUp = climbDir < 0 && this.y > activeLadder.y + 4;
      const canClimbDown = climbDir > 0 && this.y < activeLadder.y + activeLadder.height - 2;
      if (canClimbUp || canClimbDown) {
        this.isOnLadder = true;
        this.x += (activeLadder.x + activeLadder.width * 0.5 - this.x) * Math.min(1, dt * 10);
        this.vx = 0;
      } else if (this.isOnLadder && climbDir < 0 && this.y <= activeLadder.y + 4) {
        this.y = activeLadder.y;
        this.vy = 0;
        this.isOnLadder = false;
        this.isGrounded = true;
        this.isOnPlatform = true;
      }
    } else if (!activeLadder) {
      this.isOnLadder = false;
    }

    // Project velocity onto local tangent (right) and normal (down) axes
    let vTang = this.vx * rx + this.vy * ry;
    let vNorm = this.vx * gx + this.vy * gy;

    // Tangent acceleration & friction
    if (!this.isOnLadder) {
      const accel = this.isGrounded ? this.groundAccel : this.airAccel;
      const decel = this.isGrounded ? this.groundDecel : this.airDrag;

      if (moveDir !== 0) {
        const targetV = moveDir * this.moveSpeed;
        const delta = targetV - vTang;
        const maxStep = accel * dt;
        const dv = Math.abs(delta) <= maxStep ? delta : Math.sign(delta) * maxStep;
        vTang += dv;
      } else {
        const maxStep = decel * dt;
        if (Math.abs(vTang) <= maxStep) {
          vTang = 0;
        } else {
          vTang -= Math.sign(vTang) * maxStep;
        }
      }
    }

    // Execute buffered jump away from current gravity surface
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && !this.isInteracting) {
      vNorm = -this.jumpSpeed;
      this.isGrounded = false;
      this.isOnPlatform = false;
      this.isOnOneWay = false;
      this.isOnLadder = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.scaleX = 0.84;
      this.scaleY = 1.18;
      this._spawnDustBurst(this.x, this.y, 6);
    }

    // Normal velocity (ladder climbing vs gravity acceleration)
    if (this.isOnLadder) {
      vNorm = climbDir * this.climbSpeed;
      this.ay = 0;
      this.isGrounded = false;
      this.isOnPlatform = false;
      this.isOnOneWay = false;
    } else {
      let g = this.gravity;
      if (!input.jumpHeld && vNorm < -180) {
        g += this.gravity * 1.45;
      }
      this.ay = g;
      vNorm = Math.min(this.maxFallSpeed, vNorm + g * dt);
    }

    // Reconstruct world-space velocity
    this.vx = vTang * rx + vNorm * gx;
    this.vy = vTang * ry + vNorm * gy;

    const wasGrounded = this.isGrounded;
    const prevVNorm = vNorm;

    // Anti-tunneling sub-stepped movement & axis-separated solid AABB collision resolution
    const maxDisp = Math.max(Math.abs(this.vx * dt), Math.abs(this.vy * dt));
    const steps = Math.max(1, Math.ceil(maxDisp / this.maxSubStepPx));
    const subDt = dt / steps;

    this.isGrounded = false;
    this.isOnPlatform = false;
    this.isOnOneWay = false;

    for (let s = 0; s < steps; s++) {
      this.x += this.vx * subDt;
      this._resolveHorizontalCollisions(world);

      const prevY = this.y;
      this.y += this.vy * subDt;
      this._resolveVerticalCollisions(world, prevY);
    }

    // Final hard clamp against outer room walls, ceiling & floor
    this._clampToWorldBounds(world);

    // Landing squash & ash puff feedback
    if (!wasGrounded && this.isGrounded && prevVNorm > 180) {
      const impact = Math.min(1, prevVNorm / 650);
      this.scaleX = 1 + 0.22 * impact;
      this.scaleY = 1 - 0.18 * impact;
      this._spawnDustBurst(this.x, this.y, Math.round(5 + impact * 6));
    }

    // Relax squash & stretch smoothly back to (1, 1)
    this.scaleX += (1 - this.scaleX) * Math.min(1, dt * 14);
    this.scaleY += (1 - this.scaleY) * Math.min(1, dt * 14);

    // Interaction swing timing & impact callback
    if (this.isInteracting) {
      this.interactTimer += dt;
      const progress = this.interactTimer / this.interactDuration;
      if (!this.interactTriggered && progress >= 0.42) {
        this.interactTriggered = true;
        if (typeof this.onInteractImpact === "function") {
          this.onInteractImpact(this.x + this.facing * 42, this.y - 28);
        }
      }
      if (this.interactTimer >= this.interactDuration) {
        this.isInteracting = false;
        this.interactTimer = 0;
      }
    }

    // Select active animation state
    if (this.isInteracting) {
      this.animation = "interact";
    } else if (!this.isGrounded && !this.isOnLadder) {
      this.animation = "jump";
    } else if (Math.abs(this.vx) > 14 || (this.isOnLadder && Math.abs(this.vy) > 10)) {
      this.animation = "walk";
      const speedRatio = this.isOnLadder
        ? Math.abs(this.vy) / this.climbSpeed
        : Math.abs(this.vx) / this.moveSpeed;
      this.walkCycle += dt * (7.8 + speedRatio * 4.4);

      // Subtle ash dust puff on footfalls when walking on solid ground/platforms
      if (this.isGrounded) {
        const stepIndex = Math.floor(this.walkCycle / Math.PI);
        if (stepIndex !== this.lastStepIndex) {
          this.lastStepIndex = stepIndex;
          this._spawnDustBurst(this.x - this.facing * 6, this.y, 2);
        }
      }
    } else {
      this.animation = "idle";
      this.lastStepIndex = -1;
    }

    // Update trailing scarf physics & step dust particles
    this._updateScarf(dt);
    this._updateDust(dt);
  }

  _findOverlappingLadder(ladders) {
    const b = this.getBounds();
    for (const l of ladders) {
      const horizOverlap = b.centerX > l.x - 10 && b.centerX < l.x + l.width + 10;
      const vertOverlap = b.bottom >= l.y && b.top <= l.y + l.height - 6;
      if (horizOverlap && vertOverlap) return l;
    }
    return null;
  }

  _resolveHorizontalCollisions(world) {
    const b = this.getBounds();
    const bounds = world.bounds || { left: 22, right: 1258, top: 20, bottom: 618 };

    // Left / right world boundaries
    if (b.left < bounds.left) {
      this.x += bounds.left - b.left;
      this.vx = Math.max(0, this.vx);
      this.collisionFlags.left = true;
      if (this.gravityDir === 1) {
        this.isGrounded = true;
        this.collisionFlags.bottom = true;
      }
    } else if (b.right > bounds.right) {
      this.x -= b.right - bounds.right;
      this.vx = Math.min(0, this.vx);
      this.collisionFlags.right = true;
      if (this.gravityDir === 3) {
        this.isGrounded = true;
        this.collisionFlags.bottom = true;
      }
    }

    // Solid rectangular obstacles (non-oneWay colliders)
    const colliders = world.colliders || [];
    for (const c of colliders) {
      if (c.oneWay) continue;
      if (!this.collidesWith(c)) continue;

      if (this.vx > 0) {
        this.x -= this.getBounds().right - c.x;
        this.vx = 0;
        this.collisionFlags.right = true;
        if (this.gravityDir === 3) this.isGrounded = true;
      } else if (this.vx < 0) {
        this.x += c.x + c.width - this.getBounds().left;
        this.vx = 0;
        this.collisionFlags.left = true;
        if (this.gravityDir === 1) this.isGrounded = true;
      }
    }
  }

  _resolveVerticalCollisions(world, prevBottom) {
    const bounds = world.bounds || { left: 26, right: 1254, top: 24, bottom: 618 };
    const b = this.getBounds();

    // Solid floor plane
    if (b.bottom > bounds.bottom) {
      this.y -= b.bottom - bounds.bottom;
      this.vy = Math.min(0, this.vy);
      if (this.gravityDir === 0) {
        this.isGrounded = true;
        this.collisionFlags.bottom = true;
      }
    }

    // Ceiling plane
    if (b.top < bounds.top) {
      this.y += bounds.top - b.top;
      this.vy = Math.max(0, this.vy);
      this.collisionFlags.top = true;
      if (this.gravityDir === 2) {
        this.isGrounded = true;
        this.collisionFlags.bottom = true;
      }
    }

    const colliders = world.colliders || [];
    for (const c of colliders) {
      const curB = this.getBounds();
      const horizOverlap = curB.right > c.x + 2 && curB.left < c.x + c.width - 2;
      if (!horizOverlap) continue;

      if (c.oneWay) {
        if (this.gravityDir !== 0 || this.dropThroughTimer > 0 || this.isOnLadder) continue;
        if (this.vy >= 0 && prevBottom <= c.y + 8 && this.y >= c.y) {
          this.y = c.y;
          this.vy = 0;
          this.isGrounded = true;
          this.isOnPlatform = true;
          this.isOnOneWay = true;
          this.collisionFlags.bottom = true;
        }
      } else {
        if (!this.collidesWith(c)) continue;
        if (this.vy > 0) {
          this.y -= curB.bottom - c.y;
          this.vy = 0;
          if (this.gravityDir === 0) {
            this.isGrounded = true;
            this.isOnPlatform = true;
            this.collisionFlags.bottom = true;
          }
        } else if (this.vy < 0) {
          this.y += c.y + c.height - curB.top;
          this.vy = 0;
          this.collisionFlags.top = true;
          if (this.gravityDir === 2) {
            this.isGrounded = true;
            this.isOnPlatform = true;
          }
        }
      }
    }
  }

  _clampToWorldBounds(world) {
    const bounds = world.bounds || { left: 26, right: 1254, top: 24, bottom: 618 };
    const b = this.getBounds();

    if (b.left < bounds.left) {
      this.x += bounds.left - b.left;
      if (this.vx < 0) this.vx = 0;
      this.collisionFlags.left = true;
      if (this.gravityDir === 1) this.isGrounded = true;
    } else if (b.right > bounds.right) {
      this.x -= b.right - bounds.right;
      if (this.vx > 0) this.vx = 0;
      this.collisionFlags.right = true;
      if (this.gravityDir === 3) this.isGrounded = true;
    }

    if (b.top < bounds.top) {
      this.y += bounds.top - b.top;
      if (this.vy < 0) this.vy = 0;
      this.collisionFlags.top = true;
      if (this.gravityDir === 2) this.isGrounded = true;
    }
    if (b.bottom > bounds.bottom) {
      this.y -= b.bottom - bounds.bottom;
      if (this.vy > 0) this.vy = 0;
      if (this.gravityDir === 0) this.isGrounded = true;
      this.collisionFlags.bottom = true;
    }
  }

  _updateScarf(dt) {
    // Anchor scarf directly to the player's collar
    const anchorX = this.x - this.facing * 6;
    const anchorY = this.y - 46 * this.scaleY;
    this.scarfPoints[0].x = anchorX;
    this.scarfPoints[0].y = anchorY;

    const breeze = Math.sin(this.animTime * 4.6) * 26 + 18;
    for (let i = 1; i < this.scarfPoints.length; i++) {
      const prev = this.scarfPoints[i - 1];
      const pt = this.scarfPoints[i];
      const targetX = prev.x - this.facing * 8.5 - this.vx * 0.025 + Math.sin(this.animTime * 6 + i) * 2;
      const targetY = prev.y + 4.5 - this.vy * 0.015 + Math.cos(this.animTime * 4.2 + i) * 2.5;
      pt.x += (targetX - pt.x) * Math.min(1, dt * (15 - i * 1.5)) + (-this.facing * breeze * dt * 0.25);
      pt.y += (targetY - pt.y) * Math.min(1, dt * (15 - i * 1.5));
    }
  }

  _spawnDustBurst(x, y, count) {
    for (let i = 0; i < count; i++) {
      this.dust.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - 2 - Math.random() * 5,
        vx: (Math.random() - 0.5) * 75 - this.vx * 0.12,
        vy: -(18 + Math.random() * 44),
        r: 2.5 + Math.random() * 4,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.26,
      });
    }
  }

  _updateDust(dt) {
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.life += dt;
      if (d.life >= d.maxLife) {
        this.dust.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.r += 11 * dt;
      d.vx *= 0.92;
    }
  }

  /* --------------------------------------------------------------------------
   * RENDERING (Articulated Dark Fantasy Blacksmith Hero)
   * ------------------------------------------------------------------------ */

  render(ctx, groundShadowY = null, showDebug = false) {
    // 1. Footstep & landing ash dust puffs
    this._renderDust(ctx);

    // 2. Grounded soft contact shadow directly beneath the player
    const shadowY = groundShadowY !== null ? groundShadowY : this.y;
    const heightAbove = Math.max(0, shadowY - this.y);
    const shadowScale = Math.max(0.35, 1 - heightAbove / 220);
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${0.52 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(this.x, shadowY + 1, 22 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. Flowing crimson-iron scarf drawn behind torso in world space
    this._renderScarf(ctx);

    // 4. Articulated character pose based on current animation
    const pose = this._computePose();
    const lightSide = this.x < 640 ? 1 : -1; // rim light faces central furnace at x=640

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.visualAngle);
    ctx.scale(this.facing * this.scaleX, this.scaleY);

    // Subtle body tilt and vertical bob
    ctx.translate(0, pose.bodyY);
    ctx.rotate(pose.bodyTilt);

    // Back leg
    this._drawLeg(ctx, pose.backLegX, -20, pose.backLegAngle, pose.backKneeBend, "#21191a", "#3d2a1e");

    // Back arm (holds nothing or counterbalances)
    this._drawArm(ctx, -4, -44, pose.backArmAngle, false, pose.hammerGlow);

    // Torso: charcoal smith's tunic + heavy leather apron + brass buckles
    this._drawTorso(ctx, lightSide * this.facing);

    // Front leg
    this._drawLeg(ctx, pose.frontLegX, -20, pose.frontLegAngle, pose.frontKneeBend, "#2d2324", "#543726");

    // Hooded head with glowing amber forge visor/goggles
    this._drawHead(ctx, pose.headY, pose.headTilt);

    // Front arm holding forged blacksmith hammer
    this._drawArm(ctx, 4, -44, pose.frontArmAngle, true, pose.hammerGlow);

    ctx.restore();

    // 5. Golden ember slash arc during hammer interaction swing
    if (this.isInteracting) {
      this._renderInteractArc(ctx);
    }

    // 6. Optional debug collision hitbox & state vector overlay
    if (showDebug) {
      this._renderDebug(ctx);
    }
  }

  _computePose() {
    const t = this.animTime;

    if (this.animation === "interact") {
      const p = Math.min(1, this.interactTimer / this.interactDuration);
      let armAngle, tilt, headTilt, glow = 0;

      if (p < 0.34) {
        // Wind-up overhead
        const k = p / 0.34;
        armAngle = -0.3 - k * 2.15;
        tilt = -0.14 * k;
        headTilt = -0.12 * k;
        glow = k * 0.65;
      } else if (p < 0.56) {
        // Fast decisive hammer smash
        const k = (p - 0.34) / 0.22;
        armAngle = -2.45 + k * 3.15;
        tilt = -0.14 + k * 0.34;
        headTilt = 0.08 * k;
        glow = 1.0;
      } else {
        // Follow-through recovery
        const k = (p - 0.56) / 0.44;
        armAngle = 0.7 - k * 0.95;
        tilt = 0.2 * (1 - k);
        headTilt = 0.08 * (1 - k);
        glow = (1 - k) * 0.5;
      }

      return {
        bodyY: 2 * Math.sin(p * Math.PI),
        bodyTilt: tilt,
        headY: -55,
        headTilt,
        frontLegX: 7,
        frontLegAngle: -0.22,
        frontKneeBend: 0.25,
        backLegX: -8,
        backLegAngle: 0.28,
        backKneeBend: 0.14,
        frontArmAngle: armAngle,
        backArmAngle: 0.45 - Math.sin(p * Math.PI) * 0.6,
        hammerGlow: glow,
      };
    }

    if (this.animation === "jump") {
      const rising = this.vy < -40;
      const apex = Math.abs(this.vy) <= 40;
      return {
        bodyY: rising ? -2 : 0,
        bodyTilt: rising ? 0.09 : apex ? 0.03 : -0.05,
        headY: -55,
        headTilt: rising ? -0.08 : 0.07,
        frontLegX: 4,
        frontLegAngle: rising ? -0.58 : -0.28,
        frontKneeBend: rising ? 0.62 : 0.32,
        backLegX: -4,
        backLegAngle: rising ? 0.42 : 0.22,
        backKneeBend: rising ? 0.25 : 0.18,
        frontArmAngle: rising ? -0.85 : -0.2,
        backArmAngle: rising ? 0.7 : 0.95,
        hammerGlow: 0.25,
      };
    }

    if (this.animation === "walk") {
      const s = Math.sin(this.walkCycle);
      const c = Math.cos(this.walkCycle);
      return {
        bodyY: -Math.abs(c) * 3.8,
        bodyTilt: 0.085,
        headY: -55 + Math.abs(s) * 1.2,
        headTilt: 0.04 * c,
        frontLegX: 0,
        frontLegAngle: s * 0.68,
        frontKneeBend: Math.max(0, -c) * 0.55,
        backLegX: 0,
        backLegAngle: -s * 0.68,
        backKneeBend: Math.max(0, c) * 0.55,
        frontArmAngle: -s * 0.48 - 0.18,
        backArmAngle: s * 0.55,
        hammerGlow: 0.18,
      };
    }

    // Idle breathing cycle
    const breath = Math.sin(t * 2.7);
    return {
      bodyY: breath * 1.5,
      bodyTilt: 0,
      headY: -55 + breath * 0.8,
      headTilt: Math.sin(t * 1.6) * 0.03,
      frontLegX: 4,
      frontLegAngle: -0.06,
      frontKneeBend: 0.08,
      backLegX: -5,
      backLegAngle: 0.08,
      backKneeBend: 0.06,
      frontArmAngle: -0.22 + breath * 0.05,
      backArmAngle: 0.18 - breath * 0.04,
      hammerGlow: 0.18 + Math.sin(t * 3.4) * 0.08,
    };
  }

  _drawLeg(ctx, hipX, hipY, hipAngle, kneeBend, trouserCol, bootCol) {
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(hipAngle);

    // Upper leg
    ctx.fillStyle = trouserCol;
    ctx.beginPath();
    ctx.roundRect(-5.5, 0, 11, 13, 4);
    ctx.fill();

    // Knee joint -> lower shin & boot
    ctx.translate(0, 11);
    ctx.rotate(kneeBend);
    ctx.fillStyle = bootCol;
    ctx.beginPath();
    ctx.roundRect(-5, 0, 10, 10, 3);
    ctx.fill();

    // Heavy iron-toed smith boot
    ctx.fillStyle = "#1b1719";
    ctx.beginPath();
    ctx.moveTo(-5, 6);
    ctx.lineTo(8, 6);
    ctx.quadraticCurveTo(10, 8, 9, 12);
    ctx.lineTo(-5, 12);
    ctx.closePath();
    ctx.fill();

    // Brass boot buckle
    ctx.fillStyle = "#c79642";
    ctx.fillRect(-1, 5, 4, 2.5);
    ctx.restore();
  }

  _drawTorso(ctx, localLightSide) {
    // Broad dark-charcoal blacksmith tunic
    ctx.fillStyle = "#262024";
    ctx.beginPath();
    ctx.roundRect(-12, -47, 24, 28, 6);
    ctx.fill();

    // Heavy dark-oak leather smith's apron
    ctx.fillStyle = "#4d2f1c";
    ctx.beginPath();
    ctx.moveTo(-9, -42);
    ctx.lineTo(10, -42);
    ctx.lineTo(12, -16);
    ctx.lineTo(-11, -16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#21120a";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Crossed brass apron straps & belt
    ctx.strokeStyle = "#8a5f26";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-8, -45);
    ctx.lineTo(8, -28);
    ctx.moveTo(8, -45);
    ctx.lineTo(-8, -28);
    ctx.stroke();

    ctx.fillStyle = "#24160e";
    ctx.fillRect(-12, -25, 24, 5);
    ctx.fillStyle = "#dfaf5c";
    ctx.fillRect(0, -26, 6, 7);

    // Small glowing ember vial strapped at the belt
    ctx.fillStyle = "#ff9d2e";
    ctx.shadowColor = "#ff6814";
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(-7, -21, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Brass pauldron shoulder armor
    ctx.fillStyle = "#9c6d2c";
    ctx.beginPath();
    ctx.arc(-1, -44, 7.5, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.strokeStyle = "#2d1d0a";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Dynamic warm furnace rim-light along edge facing central forge
    const rx = localLightSide >= 0 ? 10 : -11;
    ctx.fillStyle = "rgba(255, 198, 108, 0.48)";
    ctx.fillRect(rx, -45, 2, 26);
  }

  _drawHead(ctx, headY, headTilt) {
    ctx.save();
    ctx.translate(1, headY);
    ctx.rotate(headTilt);

    // Hooded cloak silhouette
    ctx.fillStyle = "#3a1b1b";
    ctx.beginPath();
    ctx.moveTo(-13, 8);
    ctx.quadraticCurveTo(-15, -10, -2, -13);
    ctx.quadraticCurveTo(11, -13, 12, -1);
    ctx.lineTo(10, 9);
    ctx.closePath();
    ctx.fill();

    // Dark shadowed face interior
    ctx.fillStyle = "#161012";
    ctx.beginPath();
    ctx.ellipse(3, -1, 7.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing brass forge goggles / ember eyes
    ctx.fillStyle = "#a6752f";
    ctx.fillRect(2, -5.5, 9, 5);
    ctx.fillStyle = "#ffd778";
    ctx.shadowColor = "#ff851e";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(6.5, -3, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Warm rim glint along hood rim
    ctx.strokeStyle = "rgba(255, 186, 98, 0.5)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.quadraticCurveTo(0, -13, 11, -2);
    ctx.moveTo(-2, -13);
    ctx.quadraticCurveTo(9, -12, 11, -2);
    ctx.stroke();

    ctx.restore();
  }

  _drawArm(ctx, shoulderX, shoulderY, angle, withHammer, hammerGlow) {
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(angle);

    // Sleeve & dark leather bracer
    ctx.fillStyle = withHammer ? "#332629" : "#21191b";
    ctx.beginPath();
    ctx.roundRect(-4.5, 0, 9, 14, 4);
    ctx.fill();

    ctx.fillStyle = "#6e4625";
    ctx.beginPath();
    ctx.roundRect(-4, 12, 8, 9, 3);
    ctx.fill();

    // Gloved hand
    ctx.fillStyle = "#1c1514";
    ctx.beginPath();
    ctx.arc(0, 22, 4, 0, Math.PI * 2);
    ctx.fill();

    if (withHammer) {
      // Forging hammer handle
      ctx.save();
      ctx.translate(0, 22);
      ctx.rotate(-0.55);
      ctx.fillStyle = "#5c3920";
      ctx.fillRect(-2.2, -26, 4.4, 34);

      // Heavy iron-and-brass rune hammer head
      ctx.fillStyle = "#3a3740";
      ctx.fillRect(-10, -34, 20, 11);
      ctx.fillStyle = "#c99642";
      ctx.fillRect(-11, -34, 3, 11);
      ctx.fillRect(8, -34, 3, 11);

      // Glowing ember rune core on hammer face
      if (hammerGlow > 0.05) {
        ctx.fillStyle = `rgba(255, 190, 82, ${Math.min(1, hammerGlow)})`;
        ctx.shadowColor = "#ff6814";
        ctx.shadowBlur = 10 * hammerGlow;
        ctx.fillRect(-4, -31, 8, 5);
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    }

    ctx.restore();
  }

  _renderScarf(ctx) {
    if (this.scarfPoints.length < 2) return;
    ctx.save();
    ctx.strokeStyle = "#7a231c";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let i = 0; i < this.scarfPoints.length - 1; i++) {
      const a = this.scarfPoints[i];
      const b = this.scarfPoints[i + 1];
      ctx.lineWidth = Math.max(3, 9 - i * 1.4);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderInteractArc(ctx) {
    const p = this.interactTimer / this.interactDuration;
    if (p < 0.3 || p > 0.78) return;
    const alpha = Math.sin(((p - 0.3) / 0.48) * Math.PI);

    ctx.save();
    ctx.translate(this.x + this.facing * 12, this.y - 36);
    ctx.scale(this.facing, 1);
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = `rgba(255, 198, 92, ${alpha * 0.85})`;
    ctx.lineWidth = 7 * alpha;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, 48, -Math.PI * 0.65, Math.PI * 0.2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 245, 200, ${alpha})`;
    ctx.lineWidth = 2.5 * alpha;
    ctx.beginPath();
    ctx.arc(0, 0, 48, -Math.PI * 0.52, Math.PI * 0.16);
    ctx.stroke();
    ctx.restore();
  }

  _renderDust(ctx) {
    if (this.dust.length === 0) return;
    ctx.save();
    for (const d of this.dust) {
      const t = d.life / d.maxLife;
      ctx.fillStyle = `rgba(190, 168, 148, ${(1 - t) * 0.34})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderDebug(ctx) {
    const b = this.getBounds();
    ctx.save();
    ctx.strokeStyle = this.isGrounded ? "#4ade80" : "#fbbf24";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(b.left, b.top, b.width, b.height);

    // Foot anchor crosshair
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(this.x, this.y, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Velocity vector
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.centerX, b.centerY);
    ctx.lineTo(b.centerX + this.vx * 0.12, b.centerY + this.vy * 0.12);
    ctx.stroke();

    // Compact telemetry label above head
    ctx.font = '600 10.5px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "#fef3c7";
    ctx.fillText(
      `${this.animation.toUpperCase()} pos(${Math.round(this.x)},${Math.round(this.y)}) v(${Math.round(this.vx)},${Math.round(this.vy)})`,
      this.x,
      b.top - 8
    );
    ctx.restore();
  }
};
