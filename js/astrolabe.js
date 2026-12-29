/**
 * Central Cinder-Health Astrolabe
 *
 * Hero centerpiece suspended above the master furnace featuring:
 * - Two independently adjustable altitude rings (Outer Solar Ring & Inner Astral Ring)
 * - Stationary target brackets + bright dual alignment indicator lamps (amber -> emerald)
 * - Direct pointer click-and-drag rotation AND keyboard/button precision rotation controls
 * - Living Cinder-Health core & circular gauge (drains gently when misaligned, restores when locked)
 * - Resonance beam, degree ticks, and radial celestial sparks upon full dual-ring alignment
 */
window.GameApp = window.GameApp || {};

window.GameApp.CinderAstrolabe = class CinderAstrolabe {
  constructor(options = {}) {
    this.x = options.x ?? 640;
    this.y = options.y ?? 248;
    this.anchorY = options.anchorY ?? 122; // Heavy overhead timber truss beam
    this.frameRadius = 112;
    this.coreRadius = 29;
    this.time = 0;

    // Rotation speed (degrees/sec)
    this.rotateSpeed = 88;
    this.fineRotateSpeed = 30;

    // Cinder Health vitality (0..100)
    this.health = 72;
    this.maxHealth = 100;
    this.resonances = 0;
    this.level1SafeMode = true; // Level 1: no dying charcoal drafts draining Cinder Health

    // Star Bearing Puzzle definitions (with required gravity orientation for Level 2 challenge)
    this.starBearings = [
      { name: "Ignis Prime", outer: 45, inner: 225, reqGravity: 0 },
      { name: "Aether Crown", outer: 120, inner: 300, reqGravity: 1 },
      { name: "Obsidian Zenith", outer: 0, inner: 180, reqGravity: 2 },
      { name: "Ember Crucible", outer: 270, inner: 90, reqGravity: 3 },
      { name: "Solstice Forge", outer: 315, inner: 135, reqGravity: 0 },
    ];
    this.puzzleIndex = 0;
    this.puzzlesSolved = 0;
    this.totalPuzzles = 5;
    this.triangulated = false;

    // Visual pulses & feedback
    this.pulse = 0;
    this.lockFlash = 0;
    this.incorrectFlash = 0;
    this.triangulationFlash = 0;
    this.lastVerification = null; // { correct: bool, message: string }
    this.wasBothAligned = false;
    this.onDualLock = null;
    this.onRingLock = null;

    // Outer Altitude Ring (Solar Brass Meridian)
    this.outer = {
      name: "outer",
      radius: 94,
      thickness: 12,
      angle: 300, // degrees [0, 360)
      targetAngle: 45,
      tolerance: 10,
      aligned: false,
      hovered: false,
      dragging: false,
    };

    // Inner Altitude Ring (Astral Copper-Violet Ecliptic)
    this.inner = {
      name: "inner",
      radius: 62,
      thickness: 11,
      angle: 110, // degrees [0, 360)
      targetAngle: 225,
      tolerance: 11,
      aligned: false,
      hovered: false,
      dragging: false,
    };

    // Back compat alias for any caller reading astrolabe.stage / astrolabe.hovered
    this.hovered = false;
    this._updateAlignment();
  }

  static normalizeDeg(deg) {
    let a = deg % 360;
    if (a < 0) a += 360;
    return a;
  }

  static shortestAngleDiff(a, b) {
    return (((a - b) % 360) + 540) % 360 - 180;
  }

  static degToRad(deg) {
    // 0 deg points straight UP (-PI/2) like a compass/astrolabe dial
    return ((deg - 90) * Math.PI) / 180;
  }

  isBothAligned() {
    return this.outer.aligned && this.inner.aligned;
  }

  getAlignmentCount() {
    return (this.outer.aligned ? 1 : 0) + (this.inner.aligned ? 1 : 0);
  }

  /**
   * Rotate the Outer Altitude Ring (-1 = CCW, +1 = CW).
   */
  rotateOuter(dir, dt, fine = false) {
    if (!dir) return;
    const speed = fine ? this.fineRotateSpeed : this.rotateSpeed;
    this.outer.angle = CinderAstrolabe.normalizeDeg(this.outer.angle + dir * speed * dt);
    this._updateAlignment();
  }

  /**
   * Rotate the Inner Altitude Ring (-1 = CCW, +1 = CW).
   */
  rotateInner(dir, dt, fine = false) {
    if (!dir) return;
    const speed = fine ? this.fineRotateSpeed : this.rotateSpeed;
    this.inner.angle = CinderAstrolabe.normalizeDeg(this.inner.angle + dir * speed * dt);
    this._updateAlignment();
  }

  /**
   * Rotate a specific altitude ring by an exact degree delta (e.g. mouse wheel notch).
   * Keeps both rings completely independent.
   */
  nudgeRing(ringName, deltaDeg) {
    const ring = ringName === "outer" ? this.outer : ringName === "inner" ? this.inner : null;
    if (!ring || !deltaDeg) return;
    ring.angle = CinderAstrolabe.normalizeDeg(ring.angle + deltaDeg);
    this._updateAlignment();
  }

  /**
   * Hit-test a virtual canvas coordinate against the two adjustable rings or core.
   * Returns "outer" | "inner" | "core" | null.
   */
  hitTestRing(px, py) {
    const dist = Math.hypot(px - this.x, py - this.y);
    if (Math.abs(dist - this.outer.radius) <= 18) return "outer";
    if (Math.abs(dist - this.inner.radius) <= 17) return "inner";
    if (dist <= this.coreRadius + 10) return "core";
    return null;
  }

  /**
   * Set hover states for visual cursor & highlight feedback.
   */
  setHover(hit) {
    this.outer.hovered = hit === "outer";
    this.inner.hovered = hit === "inner";
    this.hovered = hit !== null;
  }

  /**
   * Point a ring's pointer directly toward the mouse coordinate while dragging.
   */
  dragRingToPoint(ringName, px, py) {
    const ring = ringName === "outer" ? this.outer : ringName === "inner" ? this.inner : null;
    if (!ring) return;

    const rad = Math.atan2(py - this.y, px - this.x);
    let deg = (rad * 180) / Math.PI + 90;
    deg = CinderAstrolabe.normalizeDeg(deg);

    // Subtle magnetic detent snap when dragged close to the target cradle
    const diff = CinderAstrolabe.shortestAngleDiff(deg, ring.targetAngle);
    if (Math.abs(diff) <= 5.5) {
      deg = ring.targetAngle;
    }

    ring.angle = deg;
    this._updateAlignment();
  }

  /**
   * Assign fresh star bearing targets (cycles through named constellations, then procedural).
   */
  cycleTargets() {
    this.puzzleIndex += 1;
    let newOuter, newInner, name;

    if (this.puzzleIndex < this.starBearings.length) {
      const preset = this.starBearings[this.puzzleIndex];
      newOuter = preset.outer;
      newInner = preset.inner;
      name = preset.name;
    } else {
      const snap = (val) => Math.round(val / 15) * 15;
      newOuter = snap(Math.random() * 360);
      if (Math.abs(CinderAstrolabe.shortestAngleDiff(newOuter, this.outer.angle)) < 45) {
        newOuter = CinderAstrolabe.normalizeDeg(newOuter + 120);
      }
      newInner = snap(Math.random() * 360);
      if (Math.abs(CinderAstrolabe.shortestAngleDiff(newInner, this.inner.angle)) < 45) {
        newInner = CinderAstrolabe.normalizeDeg(newInner + 135);
      }
      name = `Star Bearing #${this.puzzleIndex + 1}`;
      this.starBearings.push({ name, outer: newOuter, inner: newInner });
    }

    this.outer.targetAngle = newOuter;
    this.inner.targetAngle = newInner;
    this.wasBothAligned = false;
    this.lastVerification = null;
    this.pulse = 0.85;
    this._updateAlignment();

    return { name, outerTarget: newOuter, innerTarget: newInner };
  }

  /**
   * Explicitly verify whether both astrolabe rings match the required star bearings.
   * Detects both correct and incorrect alignments with detailed feedback.
   */
  verifyAlignment(currentGravityDir = 0) {
    this._updateAlignment();
    const oDiff = Math.round(CinderAstrolabe.shortestAngleDiff(this.outer.angle, this.outer.targetAngle));
    const iDiff = Math.round(CinderAstrolabe.shortestAngleDiff(this.inner.angle, this.inner.targetAngle));
    const current = this.starBearings[this.puzzleIndex] || { name: "Star Bearing", reqGravity: 0 };
    const gravityNames = ["DOWN (0°)", "LEFT (90°)", "UP (180°)", "RIGHT (270°)"];
    const gravityOk = this.level1SafeMode || currentGravityDir === (current.reqGravity ?? 0);

    if (this.isBothAligned() && gravityOk) {
      this.puzzlesSolved += 1;
      this.lockFlash = 1.0;
      this.pulse = 1.0;
      this.addHealth(15);
      const isTriangulationComplete = this.puzzlesSolved > 0 && this.puzzlesSolved % this.totalPuzzles === 0;
      if (isTriangulationComplete) {
        this.triangulated = true;
        this.triangulationFlash = 1.0;
        this.addHealth(25);
      }
      this.lastVerification = {
        correct: true,
        triangulated: isTriangulationComplete,
        message: isTriangulationComplete
          ? `Triangulation Complete! (${this.puzzlesSolved}/${this.totalPuzzles})`
          : `Correct! ${current.name} Aligned`,
      };
      return {
        correct: true,
        triangulated: isTriangulationComplete,
        message: this.lastVerification.message,
        outerDiff: oDiff,
        innerDiff: iDiff,
      };
    }

    // Incorrect alignment or gravity mismatch detected
    this.incorrectFlash = 1.0;
    this.health = Math.max(8, this.health - (this.level1SafeMode ? 0 : 4));
    const parts = [];
    if (!this.outer.aligned) parts.push(`Outer off ${oDiff > 0 ? "+" : ""}${oDiff}°`);
    if (!this.inner.aligned) parts.push(`Inner off ${iDiff > 0 ? "+" : ""}${iDiff}°`);
    if (!gravityOk) parts.push(`Need Gravity ${gravityNames[current.reqGravity ?? 0]}`);

    this.lastVerification = {
      correct: false,
      message: `Incorrect! ${parts.join(" • ")}`,
    };
    return {
      correct: false,
      message: this.lastVerification.message,
      outerDiff: oDiff,
      innerDiff: iDiff,
    };
  }

  addHealth(amount) {
    this.health = Math.max(0, Math.min(this.maxHealth, this.health + amount));
    if (amount > 0) this.pulse = Math.max(this.pulse, 0.45);
  }

  reset() {
    this.health = 72;
    this.resonances = 0;
    this.puzzleIndex = 0;
    this.puzzlesSolved = 0;
    this.triangulated = false;
    this.pulse = 0.65;
    this.lockFlash = 0;
    this.incorrectFlash = 0;
    this.triangulationFlash = 0;
    this.lastVerification = null;
    this.outer.angle = 300;
    this.outer.targetAngle = this.starBearings[0].outer;
    this.outer.dragging = false;
    this.inner.angle = 110;
    this.inner.targetAngle = this.starBearings[0].inner;
    this.inner.dragging = false;
    this.wasBothAligned = false;
    this._updateAlignment();
  }

  _updateAlignment() {
    const oDiff = Math.abs(CinderAstrolabe.shortestAngleDiff(this.outer.angle, this.outer.targetAngle));
    const iDiff = Math.abs(CinderAstrolabe.shortestAngleDiff(this.inner.angle, this.inner.targetAngle));

    const prevOuter = this.outer.aligned;
    const prevInner = this.inner.aligned;

    this.outer.aligned = oDiff <= this.outer.tolerance;
    this.inner.aligned = iDiff <= this.inner.tolerance;

    // Small crisp pulse when an individual ring locks into its target bracket
    if ((this.outer.aligned && !prevOuter) || (this.inner.aligned && !prevInner)) {
      this.pulse = Math.max(this.pulse, 0.6);
      if (typeof this.onRingLock === "function") {
        this.onRingLock();
      }
    }

    const bothNow = this.isBothAligned();
    if (bothNow && !this.wasBothAligned) {
      this.wasBothAligned = true;
      this.lockFlash = 1.0;
      this.pulse = 1.0;
      this.resonances += 1;
      this.addHealth(12);
      if (typeof this.onDualLock === "function") {
        this.onDualLock(this.x, this.y, this.resonances);
      }
    } else if (!bothNow) {
      this.wasBothAligned = false;
    }
  }

  update(dt) {
    this.time += dt;
    this.pulse = Math.max(0, this.pulse - dt * 1.1);
    this.lockFlash = Math.max(0, this.lockFlash - dt * 1.35);
    this.incorrectFlash = Math.max(0, this.incorrectFlash - dt * 1.8);
    this.triangulationFlash = Math.max(0, this.triangulationFlash - dt * 0.9);

    // Living Cinder-Health response based on alignment status
    const count = this.getAlignmentCount();
    if (count === 2) {
      // Full harmonic lock actively restores cinder health!
      this.health = Math.min(this.maxHealth, this.health + 8.5 * dt);
    } else if (count === 1) {
      // One ring aligned stabilizes and warms gently
      this.health = Math.min(this.maxHealth, this.health + 0.8 * dt);
    } else if (!this.level1SafeMode) {
      // Dying charcoal drafts only drain Cinder Health after Level 1
      this.health = Math.max(12, this.health - 1.15 * dt);
    }
  }

  getTelemetry() {
    const current = this.starBearings[this.puzzleIndex] || { name: "Star Bearing" };
    return {
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      outerAngle: Math.round(this.outer.angle) % 360,
      outerTarget: Math.round(this.outer.targetAngle) % 360,
      outerAligned: this.outer.aligned,
      innerAngle: Math.round(this.inner.angle) % 360,
      innerTarget: Math.round(this.inner.targetAngle) % 360,
      innerAligned: this.inner.aligned,
      alignedCount: this.getAlignmentCount(),
      locked: this.isBothAligned(),
      resonances: this.resonances,
      puzzleName: current.name,
      puzzleNumber: this.puzzleIndex + 1,
      reqGravity: current.reqGravity ?? 0,
      puzzlesSolved: this.puzzlesSolved,
      totalPuzzles: this.totalPuzzles,
      triangulated: this.triangulated,
      incorrectFlash: this.incorrectFlash,
    };
  }

  /* --------------------------------------------------------------------------
   * RENDERING
   * ------------------------------------------------------------------------ */

  render(ctx) {
    const cx = this.x;
    const cy = this.y;
    const both = this.isBothAligned();
    const healthFrac = this.health / this.maxHealth;

    ctx.save();

    // 1. Harmonic vertical energy beam when both altitude rings are locked
    if (both || this.lockFlash > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const beamAlpha = both ? 0.22 + Math.sin(this.time * 4) * 0.05 : this.lockFlash * 0.35;
      const beamGrad = ctx.createLinearGradient(cx, 0, cx, this.y + 180);
      beamGrad.addColorStop(0, `rgba(74, 222, 128, ${beamAlpha * 0.35})`);
      beamGrad.addColorStop(0.45, `rgba(255, 226, 120, ${beamAlpha})`);
      beamGrad.addColorStop(1, "rgba(255, 130, 32, 0)");
      ctx.fillStyle = beamGrad;
      ctx.fillRect(cx - 28, 0, 56, this.y + 180);
      ctx.restore();
    }

    // 2. Forged iron & brass suspension yoke connecting to overhead timber truss beam
    this._renderSuspensionYoke(ctx, cx, cy);

    // 3. Soft radial atmospheric aura matching alignment & Cinder Health
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const auraColor = both
      ? "74, 222, 128"
      : healthFrac > 0.6
        ? "255, 180, 72"
        : healthFrac > 0.32
          ? "255, 110, 28"
          : "215, 42, 24";
    const aura = ctx.createRadialGradient(cx, cy, 12, cx, cy, 152 + this.pulse * 40);
    aura.addColorStop(0, `rgba(${auraColor}, ${0.26 + this.pulse * 0.22})`);
    aura.addColorStop(0.48, `rgba(${auraColor}, 0.09)`);
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, 190, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Outer fixed obsidian-and-brass compass bezel & meridian crosshairs
    this._renderOuterCompassFrame(ctx, cx, cy);

    // 5. Stationary target alignment brackets for BOTH rings
    this._renderTargetBracket(ctx, cx, cy, this.outer, "#f5c26b");
    this._renderTargetBracket(ctx, cx, cy, this.inner, "#c4b5fd");

    // 6. Subtle connecting error arc showing how far each ring is from alignment
    if (!this.outer.aligned) this._renderAlignmentArc(ctx, cx, cy, this.outer, "rgba(255, 198, 92, 0.32)");
    if (!this.inner.aligned) this._renderAlignmentArc(ctx, cx, cy, this.inner, "rgba(196, 181, 253, 0.32)");

    // 7. Two adjustable altitude rings with engraved ticks & glowing pointer chevrons
    this._renderAltitudeRing(ctx, cx, cy, this.outer, "outer");
    this._renderAltitudeRing(ctx, cx, cy, this.inner, "inner");

    // 7b. Glowing Triangulation Geometry connecting both aligned pointers & core
    if (both || this.triangulationFlash > 0.02) {
      const oa = CinderAstrolabe.degToRad(this.outer.angle);
      const ia = CinderAstrolabe.degToRad(this.inner.angle);
      const ox = cx + Math.cos(oa) * this.outer.radius;
      const oy = cy + Math.sin(oa) * this.outer.radius;
      const ix = cx + Math.cos(ia) * this.inner.radius;
      const iy = cy + Math.sin(ia) * this.inner.radius;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const alpha = Math.max(both ? 0.55 : 0, this.triangulationFlash * 0.9);
      ctx.strokeStyle = `rgba(134, 239, 172, ${alpha})`;
      ctx.fillStyle = `rgba(74, 222, 128, ${alpha * 0.16})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ix, iy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 8. Dual stationary Alignment Indicator Lamps with live ring degree positions
    this._renderIndicatorLamp(ctx, cx - this.frameRadius - 28, cy, this.outer, "OUTER", "1·2");
    this._renderIndicatorLamp(ctx, cx + this.frameRadius + 28, cy, this.inner, "INNER", "3·4");

    // 9. Central Cinder-Health circular gauge & living ember core
    this._renderCinderCore(ctx, cx, cy, healthFrac, both);

    // 10. Expanding resonance shockwave ring upon full dual alignment
    if (this.lockFlash > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const r = this.frameRadius * (0.4 + (1 - this.lockFlash) * 1.15);
      ctx.strokeStyle = `rgba(110, 255, 168, ${this.lockFlash * 0.85})`;
      ctx.lineWidth = 4 * this.lockFlash + 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 11. Crimson warning flash ring when an incorrect alignment is verified
    if (this.incorrectFlash > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(248, 113, 113, ${this.incorrectFlash * 0.85})`;
      ctx.lineWidth = 5 * this.incorrectFlash + 1;
      ctx.beginPath();
      ctx.arc(cx, cy, this.frameRadius + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  _renderSuspensionYoke(ctx, cx, cy) {
    ctx.save();
    // Vertical heavy support bracket up to overhead beam
    ctx.strokeStyle = "#262126";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx - 58, this.anchorY);
    ctx.lineTo(cx - 32, cy - this.frameRadius + 4);
    ctx.moveTo(cx + 58, this.anchorY);
    ctx.lineTo(cx + 32, cy - this.frameRadius + 4);
    ctx.stroke();

    ctx.strokeStyle = "#9c6d2c";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Brass mounting clamps along overhead beam
    for (const dx of [-58, 58]) {
      ctx.fillStyle = "#c99640";
      ctx.fillRect(cx + dx - 10, this.anchorY - 4, 20, 12);
      ctx.strokeStyle = "#2b1b0a";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx + dx - 10, this.anchorY - 4, 20, 12);
    }

    // Horizontal side brackets supporting indicator lamps
    ctx.fillStyle = "#282226";
    ctx.fillRect(cx - this.frameRadius - 24, cy - 6, 26, 12);
    ctx.fillRect(cx + this.frameRadius - 2, cy - 6, 26, 12);
    ctx.restore();
  }

  _renderOuterCompassFrame(ctx, cx, cy) {
    const r = this.frameRadius;
    ctx.save();

    // Deep translucent backdrop disk so bright rings pop sharply over stone/smoke
    const disk = ctx.createRadialGradient(cx, cy, 24, cx, cy, r);
    disk.addColorStop(0, "rgba(18, 12, 12, 0.72)");
    disk.addColorStop(0.75, "rgba(12, 9, 12, 0.62)");
    disk.addColorStop(1, "rgba(20, 14, 10, 0.85)");
    ctx.fillStyle = disk;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle meridian crosshair lines through the astrolabe center
    ctx.strokeStyle = "rgba(223, 175, 92, 0.14)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - r + 8, cy);
    ctx.lineTo(cx + r - 8, cy);
    ctx.moveTo(cx, cy - r + 8);
    ctx.lineTo(cx, cy + r - 8);
    ctx.stroke();

    // Heavy riveted brass outer casing ring
    ctx.strokeStyle = "#5b3b15";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = this.isBothAligned() ? "#6ee7b7" : "#d9a954";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
    ctx.stroke();

    // Cardinal degree ticks (N, E, S, W)
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const labels = [
      [0, "0°"],
      [90, "90°"],
      [180, "180°"],
      [270, "270°"],
    ];
    for (const [deg, text] of labels) {
      const a = CinderAstrolabe.degToRad(deg);
      ctx.fillStyle = "#f7e1b0";
      ctx.fillText(text, cx + Math.cos(a) * (r + 17), cy + Math.sin(a) * (r + 17));
    }

    ctx.restore();
  }

  _renderTargetBracket(ctx, cx, cy, ring, color) {
    const a = CinderAstrolabe.degToRad(ring.targetAngle);
    const tolRad = (ring.tolerance * Math.PI) / 180;
    const isHit = ring.aligned;

    ctx.save();
    // Highlighted target notch arc directly on the ring track
    ctx.strokeStyle = isHit ? "#4ade80" : color;
    ctx.lineWidth = isHit ? 8 : 5;
    ctx.lineCap = "round";
    ctx.shadowColor = isHit ? "#22c55e" : color;
    ctx.shadowBlur = isHit ? 16 : 8;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.radius, a - tolRad, a + tolRad);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Sharp target triangle cradle pointing inward at exact target angle
    const tipR = ring.radius - (ring.thickness * 0.5 + 3);
    const baseR = ring.radius + (ring.thickness * 0.5 + 8);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = isHit ? "#4ade80" : "#1a1310";
    ctx.strokeStyle = isHit ? "#dcfce7" : color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(baseR, -6);
    ctx.lineTo(baseR, 6);
    ctx.lineTo(baseR - 7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Small inner notch tick
    ctx.strokeStyle = isHit ? "#4ade80" : color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tipR - 4, 0);
    ctx.lineTo(tipR + 2, 0);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  _renderAlignmentArc(ctx, cx, cy, ring, color) {
    const start = CinderAstrolabe.degToRad(ring.angle);
    const diff = CinderAstrolabe.shortestAngleDiff(ring.targetAngle, ring.angle);
    const end = start + (diff * Math.PI) / 180;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, ring.radius - 13, start, end, diff < 0);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  _renderAltitudeRing(ctx, cx, cy, ring, kind) {
    const isOuter = kind === "outer";
    const aligned = ring.aligned;
    const active = ring.hovered || ring.dragging;

    const strokeMain = aligned
      ? "#4ade80"
      : isOuter
        ? active
          ? "#ffd780"
          : "#c9923d"
        : active
          ? "#ddd6fe"
          : "#9e86cc";

    const trackCol = aligned
      ? "rgba(22, 68, 42, 0.75)"
      : isOuter
        ? "rgba(64, 40, 14, 0.76)"
        : "rgba(42, 30, 62, 0.78)";

    ctx.save();
    ctx.translate(cx, cy);

    // Metallic track body
    ctx.strokeStyle = trackCol;
    ctx.lineWidth = ring.thickness;
    ctx.beginPath();
    ctx.arc(0, 0, ring.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Inner & outer glowing bevel rims
    ctx.strokeStyle = strokeMain;
    ctx.lineWidth = active ? 2.8 : 2;
    if (aligned || active) {
      ctx.shadowColor = aligned ? "#22c55e" : strokeMain;
      ctx.shadowBlur = aligned ? 14 : 9;
    }
    ctx.beginPath();
    ctx.arc(0, 0, ring.radius + ring.thickness * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, ring.radius - ring.thickness * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Rotate engraved degree markings & glowing pointer diamond by ring.angle
    ctx.rotate(CinderAstrolabe.degToRad(ring.angle));

    const tickCount = isOuter ? 24 : 16;
    ctx.strokeStyle = aligned ? "rgba(220, 252, 231, 0.75)" : "rgba(255, 236, 194, 0.48)";
    ctx.lineWidth = 1.4;
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      const major = i % 4 === 0;
      const r1 = ring.radius - (major ? ring.thickness * 0.42 : ring.thickness * 0.22);
      const r2 = ring.radius + (major ? ring.thickness * 0.42 : ring.thickness * 0.22);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }

    // Primary glowing Altitude Pointer Diamond (0° on the ring)
    ctx.fillStyle = aligned ? "#86efac" : isOuter ? "#fff2b2" : "#e9d5ff";
    ctx.strokeStyle = aligned ? "#14532d" : isOuter ? "#6e3d0a" : "#3b0764";
    ctx.lineWidth = 1.8;
    ctx.shadowColor = aligned ? "#4ade80" : isOuter ? "#ffaa2e" : "#a78bfa";
    ctx.shadowBlur = 12;

    const r = ring.radius;
    ctx.beginPath();
    ctx.moveTo(r + 11, 0);
    ctx.lineTo(r, -7.5);
    ctx.lineTo(r - 11, 0);
    ctx.lineTo(r, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Counterweight orb opposite the pointer (180°)
    ctx.fillStyle = strokeMain;
    ctx.beginPath();
    ctx.arc(-r, 0, isOuter ? 4.2 : 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Floating exact degree badge right beside the pointer diamond while hovering/dragging
    if (active) {
      const a = CinderAstrolabe.degToRad(ring.angle);
      const bx = cx + Math.cos(a) * (ring.radius + (isOuter ? 28 : 22));
      const by = cy + Math.sin(a) * (ring.radius + (isOuter ? 28 : 22));
      const degText = `${Math.round(ring.angle) % 360}°`;
      ctx.save();
      ctx.font = '700 10.5px ui-monospace, Menlo, Consolas, monospace';
      const w = ctx.measureText(degText).width + 10;
      ctx.fillStyle = "rgba(14, 10, 9, 0.9)";
      ctx.strokeStyle = strokeMain;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(bx - w * 0.5, by - 9, w, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = aligned ? "#bbf7d0" : "#fef3c7";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(degText, bx, by + 0.5);
      ctx.restore();
    }
  }

  _renderIndicatorLamp(ctx, lx, ly, ring, label, keys) {
    const aligned = ring.aligned;
    const deg = Math.round(ring.angle) % 360;
    const tgt = Math.round(ring.targetAngle) % 360;

    ctx.save();
    // Brass bezel housing enlarged slightly to display live current ring position
    ctx.fillStyle = "rgba(24, 17, 16, 0.92)";
    ctx.strokeStyle = aligned ? "#4ade80" : ring.hovered || ring.dragging ? "#fde68a" : "#b58233";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(lx - 31, ly - 40, 62, 82, 8);
    ctx.fill();
    ctx.stroke();

    // Glowing alignment bulb
    const pulse = aligned ? 0.85 + Math.sin(this.time * 6) * 0.15 : 0.6 + Math.sin(this.time * 4) * 0.25;
    ctx.fillStyle = aligned ? `rgba(74, 222, 128, ${pulse})` : `rgba(255, 92, 42, ${pulse})`;
    ctx.shadowColor = aligned ? "#22c55e" : "#ff4d1a";
    ctx.shadowBlur = aligned ? 14 : 9;
    ctx.beginPath();
    ctx.arc(lx, ly - 20, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Crisp status checkmark / bar inside lamp
    ctx.strokeStyle = aligned ? "#052e16" : "#fff1e6";
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (aligned) {
      ctx.moveTo(lx - 4, ly - 20);
      ctx.lineTo(lx - 1, ly - 17);
      ctx.lineTo(lx + 4.5, ly - 23.5);
    } else {
      ctx.moveTo(lx - 3.5, ly - 20);
      ctx.lineTo(lx + 3.5, ly - 20);
    }
    ctx.stroke();

    // Ring label, live current degree position, target & key hint
    ctx.textAlign = "center";
    ctx.font = '700 8.5px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = aligned ? "#bbf7d0" : "#fde68a";
    ctx.fillText(label, lx, ly - 1);

    ctx.font = '800 13px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = aligned ? "#4ade80" : "#fff5db";
    ctx.fillText(`${deg}°`, lx, ly + 15);

    ctx.font = '600 8px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = aligned ? "#86efac" : "#d6c1a5";
    ctx.fillText(aligned ? "LOCKED" : `→ ${tgt}° [${keys}]`, lx, ly + 30);
    ctx.restore();
  }

  _renderCinderCore(ctx, cx, cy, healthFrac, bothAligned) {
    const r = this.coreRadius;
    ctx.save();

    // Circular Cinder-Health gauge track right around the core
    const gaugeR = r + 10;
    ctx.strokeStyle = "rgba(40, 26, 22, 0.9)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, gaugeR, 0, Math.PI * 2);
    ctx.stroke();

    // Filled Cinder-Health arc (starts at top, clockwise)
    const startA = -Math.PI * 0.5;
    const endA = startA + Math.PI * 2 * Math.max(0.01, healthFrac);
    const gaugeCol = bothAligned
      ? "#4ade80"
      : healthFrac > 0.6
        ? "#ffb84d"
        : healthFrac > 0.32
          ? "#ff6a1a"
          : "#dc2626";

    ctx.strokeStyle = gaugeCol;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.shadowColor = gaugeCol;
    ctx.shadowBlur = bothAligned ? 14 : 8;
    ctx.beginPath();
    ctx.arc(cx, cy, gaugeR, startA, endA);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Living Cinder Core sphere
    const pulseR = r * (0.94 + Math.sin(this.time * (bothAligned ? 6 : 3.5)) * 0.06 + this.pulse * 0.12);
    const coreGrad = ctx.createRadialGradient(cx - 5, cy - 5, 3, cx, cy, pulseR);
    if (bothAligned) {
      coreGrad.addColorStop(0, "#ffffff");
      coreGrad.addColorStop(0.45, "#bbf7d0");
      coreGrad.addColorStop(1, "#16a34a");
    } else if (healthFrac > 0.32) {
      coreGrad.addColorStop(0, "#fff8d6");
      coreGrad.addColorStop(0.48, "#ffb347");
      coreGrad.addColorStop(1, "#b82914");
    } else {
      coreGrad.addColorStop(0, "#ffd2b3");
      coreGrad.addColorStop(0.5, "#ef4444");
      coreGrad.addColorStop(1, "#450a0a");
    }

    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
    ctx.fill();

    // Bold readable Cinder Health percentage inside core
    ctx.font = '800 13px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#160d0b";
    ctx.fillText(`${Math.round(this.health)}%`, cx, cy - 2);

    ctx.font = '700 6.5px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = "rgba(22, 13, 11, 0.85)";
    ctx.fillText(bothAligned ? "LOCKED" : "CINDER", cx, cy + 9);

    ctx.restore();
  }
};
