/**
 * Dark Fantasy Blacksmith Workshop Renderer
 *
 * Layered procedural HTML5 Canvas environment with:
 * - Offscreen-cached vaulted gothic stone hall, clerestory windows, arches & flagstones
 * - Three glowing furnaces (central master hearth, left smelting hearth, right brass boiler)
 * - Interlocking brass clockwork gears, drive belt, riveted steam pipes & reciprocating bellows
 * - Multi-tier wooden mezzanine platforms, cross-braced supports, railings & ladders
 * - Hero master anvil with glowing forged blade, quenching trough reflection & coal heap
 * - Volumetric cool moonlight rays, warm furnace lighting, swaying lanterns & heat shimmer
 * - Dynamic glowing embers, anvil sparks, rising smoke, steam puffs & floating dust motes
 */
window.GameApp = window.GameApp || {};

window.GameApp.BlacksmithWorkshop = class BlacksmithWorkshop {
  constructor(config) {
    this.config = config;
    this.w = config.VIRTUAL_WIDTH;
    this.h = config.VIRTUAL_HEIGHT;
    this.floorY = 602;
    this.time = 0;

    // Level mode: 1 = Introductory Bellows Room, 2 = Challenging Deep Foundry
    this.level = 1;

    // Moving machinery platforms (active in Level 2)
    this.movingPlatforms = [
      { id: "lift_west", x: 424, y: 340, width: 88, height: 16, baseX: 424, baseY: 340, ampX: 0, ampY: 110, speed: 1.35, phase: 0 },
      { id: "shuttle_east", x: 760, y: 270, width: 92, height: 16, baseX: 780, baseY: 270, ampX: 68, ampY: 0, speed: 1.55, phase: 1.2 },
    ];

    // Dangerous environment areas (active in Level 2)
    this.hazards = [
      { id: "charcoal_pit", x: 112, y: 598, width: 152, height: 22, label: "Glowing Charcoal" },
      { id: "molten_slag", x: 912, y: 598, width: 148, height: 22, label: "Molten Slag" },
    ];

    // Moving dying charcoal drafts (active in Level 2 with predictable patrol paths)
    this.charcoalDrafts = [
      { id: "draft_mid", x: 640, y: 415, baseX: 640, baseY: 415, ampX: 330, ampY: 0, speed: 1.15, phase: 0, radius: 28, label: "Dying Charcoal Draft" },
      { id: "draft_east", x: 960, y: 300, baseX: 960, baseY: 300, ampX: 110, ampY: 130, speed: 1.3, phase: 1.4, radius: 26, label: "Dying Charcoal Draft" },
      { id: "draft_low", x: 640, y: 565, baseX: 640, baseY: 565, ampX: 400, ampY: 0, speed: 0.95, phase: 2.6, radius: 26, label: "Dying Charcoal Draft" },
    ];

    // Seeded PRNG so the workshop masonry and wood grain remain consistent across frames
    this._seed = 13379;

    // Dynamic furnace surge (boosted by bellows beat & user stoke/click)
    this.bellowsPhase = 0;
    this.bellowsPower = 0;
    this.stokeBoost = 0;
    this.screenShake = 0;
    this.anvilHitFlash = 0;

    // Central Cinder-Health Astrolabe suspended directly above the master furnace
    this.astrolabe = new window.GameApp.CinderAstrolabe({
      x: 640,
      y: 248,
      anchorY: 122,
    });
    this.astrolabe.onDualLock = (ax, ay) => {
      this.screenShake = Math.min(6, this.screenShake + 3.2);
      this.stokeBoost = Math.min(1.4, this.stokeBoost + 0.75);
      // Celebrate full dual-ring alignment with radiant celestial ember sparks
      for (let i = 0; i < 36; i++) {
        const ang = (i / 36) * Math.PI * 2;
        const spd = 110 + Math.random() * 190;
        this.sparks.push({
          x: ax,
          y: ay,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          gravity: 90,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.55,
          size: 2 + Math.random() * 2,
        });
      }
    };

    // Subtle click-to-move destination marker on the canvas
    this.moveMarker = {
      active: false,
      x: 0,
      y: 0,
      timer: 0,
    };

    // Pointer state in virtual coordinates (for parallax & ember swirl)
    this.pointer = {
      x: this.w * 0.5,
      y: this.h * 0.5,
      vx: 0,
      vy: 0,
      active: false,
    };
    this.parallax = { x: 0, y: 0 };

    // Define meshing brass gear trains
    this.leftGears = this._buildLeftGearTrain();
    this.rightGears = this._buildRightGearTrain();

    // Particle pools
    this.embers = [];
    this.sparks = [];
    this.smoke = [];
    this.steam = [];
    this.motes = [];

    // Offscreen caches for static heavy geometry
    this.bgCanvas = this._createOffscreenCanvas(this.w, this.h);
    this.platformCanvas = this._createOffscreenCanvas(this.w, this.h);
    this.floorCanvas = this._createOffscreenCanvas(this.w, this.h);

    this._renderStaticBackground(this.bgCanvas.getContext("2d"));
    this._renderStaticPlatforms(this.platformCanvas.getContext("2d"));
    this._renderStaticFloor(this.floorCanvas.getContext("2d"));

    this._initParticles();
  }

  _rand() {
    this._seed = (this._seed * 1664525 + 1013904223) >>> 0;
    return this._seed / 4294967296;
  }

  _randRange(min, max) {
    return min + this._rand() * (max - min);
  }

  _createOffscreenCanvas(width, height) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    return c;
  }

  _buildLeftGearTrain() {
    // Meshed carefully by center-to-center distance ≈ r1 + r2 + tooth allowance
    return [
      { x: 356, y: 248, r: 44, teeth: 14, ratio: 1.0, phase: 0.0, spokes: 6, style: "brass" },
      { x: 422, y: 212, r: 28, teeth: 9, ratio: -14 / 9, phase: 0.34, spokes: 4, style: "bronze" },
      { x: 300, y: 292, r: 24, teeth: 8, ratio: -14 / 8, phase: 0.22, spokes: 4, style: "dark" },
    ];
  }

  _buildRightGearTrain() {
    return [
      { x: 862, y: 218, r: 48, teeth: 16, ratio: -0.9, phase: 0.0, spokes: 6, style: "brass" },
      { x: 938, y: 248, r: 30, teeth: 10, ratio: 0.9 * (16 / 10), phase: 0.3, spokes: 5, style: "bronze" },
      { x: 834, y: 288, r: 26, teeth: 9, ratio: 0.9 * (16 / 9), phase: 0.16, spokes: 4, style: "dark" },
      { x: 974, y: 206, r: 20, teeth: 7, ratio: -0.9 * (16 / 10) * (10 / 7), phase: 0.42, spokes: 3, style: "brass" },
    ];
  }

  _initParticles() {
    for (let i = 0; i < 120; i++) {
      this.embers.push(this._spawnEmber(true));
    }
    for (let i = 0; i < 24; i++) {
      this.smoke.push(this._spawnSmoke(true));
    }
    for (let i = 0; i < 18; i++) {
      this.steam.push(this._spawnSteam(true));
    }
    for (let i = 0; i < 52; i++) {
      this.motes.push({
        x: Math.random() * this.w,
        y: Math.random() * (this.h * 0.85),
        r: 0.8 + Math.random() * 1.8,
        speedX: 4 + Math.random() * 10,
        speedY: -2 + Math.random() * 5,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.18 + Math.random() * 0.42,
      });
    }
  }

  _spawnEmber(randomizeAge = false) {
    // Choose a warm source weighted toward the central master furnace
    const roll = Math.random();
    let x, y, vx, vy, spreadX;

    if (roll < 0.56) {
      // Central furnace mouth
      x = 640 + (Math.random() - 0.5) * 165;
      y = 548 - Math.random() * 48;
      spreadX = 28;
      vy = -(48 + Math.random() * 92);
    } else if (roll < 0.78) {
      // Left smelting hearth & pouring crucible
      x = roll < 0.69 ? 188 + (Math.random() - 0.5) * 86 : 332 + (Math.random() - 0.5) * 32;
      y = 552 - Math.random() * 34;
      spreadX = 24;
      vy = -(38 + Math.random() * 78);
    } else if (roll < 0.9) {
      // Right boiler firebox
      x = 1074 + (Math.random() - 0.5) * 58;
      y = 548 - Math.random() * 20;
      spreadX = 22;
      vy = -(34 + Math.random() * 70);
    } else {
      // Glowing blade on master anvil / coal heap
      x = Math.random() < 0.6 ? 635 + (Math.random() - 0.5) * 75 : 464 + (Math.random() - 0.5) * 58;
      y = 584 - Math.random() * 22;
      spreadX = 20;
      vy = -(32 + Math.random() * 58);
    }

    vx = (Math.random() - 0.5) * spreadX;
    const maxLife = 2.4 + Math.random() * 3.8;
    const life = randomizeAge ? Math.random() * maxLife : 0;

    if (randomizeAge) {
      y += vy * life * 0.55;
      x += vx * life * 0.45;
    }

    return {
      x,
      y,
      vx,
      vy,
      size: 1.2 + Math.random() * 2.8,
      life,
      maxLife,
      swayFreq: 1.2 + Math.random() * 2.6,
      swayAmp: 12 + Math.random() * 26,
      phase: Math.random() * Math.PI * 2,
      heat: 0.65 + Math.random() * 0.35,
    };
  }

  _spawnSmoke(randomizeAge = false) {
    const sources = [640, 188, 1074];
    const sx = sources[Math.floor(Math.random() * sources.length)];
    const maxLife = 4.2 + Math.random() * 3.8;
    const life = randomizeAge ? Math.random() * maxLife : 0;
    const yStart = sx === 640 ? 270 : sx === 188 ? 415 : 400;

    return {
      x: sx + (Math.random() - 0.5) * 65,
      y: yStart - life * 26,
      vx: -8 + Math.random() * 16,
      vy: -(18 + Math.random() * 22),
      r: 22 + Math.random() * 24,
      grow: 18 + Math.random() * 20,
      life,
      maxLife,
      alpha: 0.08 + Math.random() * 0.1,
    };
  }

  _spawnSteam(randomizeAge = false) {
    // Alternates between quenching trough and brass boiler pressure valve
    const isTrough = Math.random() < 0.6;
    const maxLife = 2.6 + Math.random() * 2.2;
    const life = randomizeAge ? Math.random() * maxLife : 0;
    const x = isTrough ? 826 + (Math.random() - 0.5) * 86 : 1126 + (Math.random() - 0.5) * 14;
    const y = isTrough ? 578 : 374;

    return {
      x,
      y: y - life * 24,
      vx: isTrough ? -5 + Math.random() * 10 : -14 + Math.random() * 18,
      vy: isTrough ? -(20 + Math.random() * 16) : -(42 + Math.random() * 28),
      r: isTrough ? 14 + Math.random() * 12 : 7 + Math.random() * 7,
      grow: isTrough ? 15 + Math.random() * 12 : 20 + Math.random() * 16,
      life,
      maxLife,
      alpha: isTrough ? 0.13 : 0.18,
    };
  }

  /**
   * Public hook to feed pointer position into parallax & ember swirl.
   */
  setPointer(x, y, active) {
    if (this.pointer.active) {
      this.pointer.vx = x - this.pointer.x;
      this.pointer.vy = y - this.pointer.y;
    }
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.active = active;
  }

  /**
   * Trigger a lively forge stoke & spark burst at (x, y) or the central forge/anvil.
   */
  stoke(x = 640, y = 550) {
    this.stokeBoost = Math.min(1.4, this.stokeBoost + 0.9);
    this.anvilHitFlash = 0.85;
    this.screenShake = Math.min(6, this.screenShake + 3.4);

    // Emit crisp directional anvil/furnace sparks
    const burstCount = 34;
    for (let i = 0; i < burstCount; i++) {
      const angle = -Math.PI * (0.08 + Math.random() * 0.84);
      const speed = 95 + Math.random() * 280;
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        gravity: 340 + Math.random() * 120,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.7,
        size: 1.4 + Math.random() * 2.2,
      });
    }

    // Also launch extra buoyant embers from the central hearth
    for (let i = 0; i < 16; i++) {
      const e = this._spawnEmber(false);
      e.x = 640 + (Math.random() - 0.5) * 140;
      e.y = 540 - Math.random() * 30;
      e.vy *= 1.65;
      e.vx += (Math.random() - 0.5) * 90;
      this.embers.push(e);
    }
    if (this.embers.length > 210) {
      this.embers.splice(0, this.embers.length - 210);
    }
  }

  /**
   * Release a lush steam cloud from the quenching trough.
   */
  quenchBurst() {
    for (let i = 0; i < 16; i++) {
      const s = this._spawnSteam(false);
      s.x = 826 + (Math.random() - 0.5) * 90;
      s.y = 576;
      s.vy = -(45 + Math.random() * 55);
      s.alpha = 0.24;
      s.r = 16 + Math.random() * 14;
      this.steam.push(s);
    }
    if (this.steam.length > 42) {
      this.steam.splice(0, this.steam.length - 42);
    }
  }

  /**
   * Release a pressurized steam burst from the brass boiler valve.
   */
  valveBurst() {
    this.screenShake = Math.min(5, this.screenShake + 2.2);
    for (let i = 0; i < 14; i++) {
      const s = this._spawnSteam(false);
      s.x = 1126 + (Math.random() - 0.5) * 16;
      s.y = 370;
      s.vx = -25 + Math.random() * 50;
      s.vy = -(75 + Math.random() * 65);
      s.alpha = 0.28;
      s.r = 10 + Math.random() * 10;
      this.steam.push(s);
    }
    if (this.steam.length > 42) {
      this.steam.splice(0, this.steam.length - 42);
    }
  }

  /**
   * Shift the Central Cinder-Health Astrolabe to new alignment target angles.
   */
  interactAstrolabe() {
    const targets = this.astrolabe.cycleTargets();
    this.screenShake = Math.min(5, this.screenShake + 2.2);
    this.stokeBoost = Math.min(1.4, this.stokeBoost + 0.45);

    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const spd = 80 + Math.random() * 140;
      this.sparks.push({
        x: this.astrolabe.x,
        y: this.astrolabe.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        gravity: 40,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.5,
        size: 1.7 + Math.random() * 1.8,
      });
    }

    return targets;
  }

  /**
   * Reset dynamic workshop effects & Central Astrolabe state for a clean restart.
   */
  reset() {
    this.stokeBoost = 0.45;
    this.anvilHitFlash = 0;
    this.screenShake = 0;
    this.sparks = [];
    this.astrolabe.reset();
    this.moveMarker.active = false;
    this.moveMarker.timer = 0;
  }

  /**
   * Update visual click-to-move destination marker.
   */
  setMoveMarker(x, y, active = true) {
    this.moveMarker.x = x;
    this.moveMarker.y = y;
    this.moveMarker.active = active;
    this.moveMarker.timer = active ? 0.9 : 0;
  }

  /**
   * Check whether a virtual canvas point hovers over either altitude ring or core.
   */
  isPointOnAstrolabe(x, y) {
    return this.astrolabe.hitTestRing(x, y) !== null;
  }

  setLevel(level) {
    this.level = level === 2 ? 2 : 1;
    this.astrolabe.level1SafeMode = this.level === 1;
    if (this.level === 2) {
      this.stokeBoost = 0.8;
    }
  }

  /**
   * Return world boundaries, solid/one-way platform colliders, ladders & interactable props.
   */
  getWorldData() {
    const colliders = [
      // --- LEFT WOODEN MEZZANINE (solid slabs + ladder hatch at x:56..104) ---
      { id: "left_platform_end", x: 0, y: 365, width: 56, height: 22, oneWay: false },
      { id: "left_ladder_hatch", x: 56, y: 365, width: 48, height: 22, oneWay: true },
      { id: "left_platform_main", x: 104, y: 365, width: 284, height: 22, oneWay: false },

      // --- RIGHT WOODEN MEZZANINE (solid slabs + ladder hatch at x:1182..1232) ---
      { id: "right_platform_main", x: 886, y: 342, width: 296, height: 22, oneWay: false },
      { id: "right_ladder_hatch", x: 1182, y: 342, width: 50, height: 22, oneWay: true },
      { id: "right_platform_end", x: 1232, y: 342, width: 48, height: 22, oneWay: false },

      // --- SOLID MID-LEVEL STEPPING PLATFORMS (open sky jump path to both mezzanines) ---
      { id: "left_step_platform", x: 356, y: 492, width: 108, height: 18, oneWay: false },
      { id: "right_step_platform", x: 758, y: 482, width: 116, height: 18, oneWay: false },

      // --- SOLID WORKSHOP PROPS (cannot walk or pass through) ---
      { id: "left_crate", x: 152, y: 321, width: 48, height: 44, oneWay: false },
      { id: "right_crate", x: 1020, y: 294, width: 54, height: 48, oneWay: false },
      { id: "anvil_solid", x: 584, y: 552, width: 108, height: 66, oneWay: false },
    ];

    if (this.level === 2) {
      // Additional high-altitude foundry catwalks & moving machinery platforms
      colliders.push(
        { id: "high_catwalk_west", x: 220, y: 215, width: 150, height: 16, oneWay: false },
        { id: "high_catwalk_east", x: 910, y: 210, width: 150, height: 16, oneWay: false },
        { id: "crown_bridge", x: 540, y: 128, width: 200, height: 14, oneWay: true }
      );
      for (const mp of this.movingPlatforms) {
        colliders.push({
          id: mp.id,
          x: mp.x,
          y: mp.y,
          width: mp.width,
          height: mp.height,
          oneWay: true,
        });
      }
    }

    return {
      bounds: { left: 26, right: 1254, top: 24, bottom: 618 },
      colliders,
      hazards: this.level === 2 ? this.hazards : [],
      draftHazards: this.level === 2 ? this.charcoalDrafts : [],
      ladders: [
        { id: "left_ladder", x: 64, y: 365, width: 32, height: 253 },
        { id: "right_ladder", x: 1190, y: 342, width: 34, height: 276 },
      ],
      interactables: [
        { id: "astrolabe", x: 968, y: 318, radius: 74, label: "New Target" },
        { id: "anvil", x: 638, y: 562, radius: 92, label: "Hammer Blade" },
        { id: "central_furnace", x: 508, y: 548, radius: 74, label: "Stoke Furnace" },
        { id: "left_hearth", x: 188, y: 562, radius: 86, label: "Stoke Smelter" },
        { id: "quenching_trough", x: 826, y: 576, radius: 76, label: "Quench Steam" },
        { id: "boiler_valve", x: 1074, y: 520, radius: 88, label: "Vent Boiler" },
      ],
    };
  }

  /**
   * Compute the nearest floor/platform surface directly beneath (x, footY) for grounding shadows.
   */
  getShadowSurfaceY(x, footY) {
    const world = this.getWorldData();
    let bestY = world.bounds.bottom;
    for (const c of world.colliders) {
      if (x >= c.x && x <= c.x + c.width && c.y >= footY - 4 && c.y < bestY) {
        bestY = c.y;
      }
    }
    return bestY;
  }

  /* --------------------------------------------------------------------------
   * STATIC OFFSCREEN CACHING (Stone Hall, Windows, Platforms, Floor)
   * ------------------------------------------------------------------------ */

  _renderStaticBackground(ctx) {
    // Deep cold-to-warm vaulted hall backdrop
    const wallGrad = ctx.createLinearGradient(0, 0, 0, this.floorY);
    wallGrad.addColorStop(0, "#0a0c12");
    wallGrad.addColorStop(0.28, "#161419");
    wallGrad.addColorStop(0.68, "#201718");
    wallGrad.addColorStop(1, "#18100f");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, this.w, this.floorY);

    // Ashlar stone blocks with mortar lines and subtle soot/highlight variation
    const rowH = 34;
    for (let y = 0; y < this.floorY; y += rowH) {
      const rowIndex = Math.floor(y / rowH);
      const offset = (rowIndex % 2) * 34;
      for (let x = -offset; x < this.w; x += 68) {
        const bw = 64 + Math.floor(this._rand() * 4);
        const shade = this._rand();
        const r = Math.round(24 + shade * 20);
        const g = Math.round(19 + shade * 14);
        const b = Math.round(22 + shade * 15);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x + 2, y + 2, bw - 3, rowH - 3);

        // Top bevel highlight
        ctx.fillStyle = "rgba(180, 155, 138, 0.045)";
        ctx.fillRect(x + 2, y + 2, bw - 3, 2);

        // Bottom shadow seam
        ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
        ctx.fillRect(x + 2, y + rowH - 3, bw - 3, 2);

        // Occasional subtle stone cracks
        if (this._rand() < 0.14) {
          ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          const cx = x + 14 + this._rand() * 34;
          const cy = y + 6 + this._rand() * 14;
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + (this._rand() - 0.5) * 14, cy + 7 + this._rand() * 8);
          ctx.stroke();
        }
      }
    }

    // Recessed gothic arched alcoves on left & right back walls
    this._drawGothicWindow(ctx, 210, 92, 92, 168);
    this._drawGothicWindow(ctx, 1070, 92, 92, 168);

    // Tall vaulted stone ceiling ribs & pillars framing the hall
    const pillarXs = [58, 412, 868, 1222];
    for (const px of pillarXs) {
      const pGrad = ctx.createLinearGradient(px - 28, 0, px + 28, 0);
      pGrad.addColorStop(0, "#0b080a");
      pGrad.addColorStop(0.28, "#282022");
      pGrad.addColorStop(0.7, "#181316");
      pGrad.addColorStop(1, "#090708");
      ctx.fillStyle = pGrad;
      ctx.fillRect(px - 26, 0, 52, this.floorY);

      // Pillar seam lines
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      for (let sy = 44; sy < this.floorY; sy += 58) {
        ctx.fillRect(px - 26, sy, 52, 2);
        ctx.fillStyle = "rgba(255, 220, 175, 0.04)";
        ctx.fillRect(px - 25, sy + 2, 50, 1);
        ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      }

      // Iron collar bands hugging stone pillars
      for (const by of [158, 345, 515]) {
        ctx.fillStyle = "#1d1c22";
        ctx.fillRect(px - 30, by, 60, 10);
        ctx.fillStyle = "#524c54";
        ctx.fillRect(px - 30, by, 60, 2);
        this._drawRivets(ctx, px - 22, by + 5, px + 22, by + 5, 4, 2);
      }
    }

    // Sweeping gothic vault arches linking pillars
    ctx.strokeStyle = "#130f12";
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.moveTo(58, 180);
    ctx.quadraticCurveTo(235, -30, 412, 180);
    ctx.moveTo(412, 165);
    ctx.quadraticCurveTo(640, -68, 868, 165);
    ctx.moveTo(868, 180);
    ctx.quadraticCurveTo(1045, -30, 1222, 180);
    ctx.stroke();

    ctx.strokeStyle = "rgba(110, 128, 152, 0.09)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Tattered dark crimson-iron forge banners flanking central bay
    this._drawBanner(ctx, 458, 128, 38, 126);
    this._drawBanner(ctx, 822, 128, 38, 126);

    // Back-wall forged weapon rack (right side, below right platform)
    this._drawWeaponRack(ctx, 898, 466);

    // Overhead heavy timber truss beam spanning entire workshop
    this._drawWoodBeam(ctx, 0, 96, this.w, 26, "#2c1b11", "#160d08");
    // Diagonal ceiling knee braces
    this._drawAngledBrace(ctx, 58, 185, 130, 118, 14);
    this._drawAngledBrace(ctx, 412, 185, 340, 118, 14);
    this._drawAngledBrace(ctx, 412, 185, 484, 118, 14);
    this._drawAngledBrace(ctx, 868, 185, 796, 118, 14);
    this._drawAngledBrace(ctx, 868, 185, 940, 118, 14);
    this._drawAngledBrace(ctx, 1222, 185, 1150, 118, 14);

    // Static riveted stone chimneys & furnace housings (fire tongues drawn dynamically!)
    this._drawStaticFurnaceShells(ctx);
  }

  _drawGothicWindow(ctx, cx, topY, width, height) {
    const hw = width * 0.5;
    const archY = topY + hw * 1.1;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - hw, topY + height);
    ctx.lineTo(cx - hw, archY);
    ctx.quadraticCurveTo(cx - hw, topY + 12, cx, topY);
    ctx.quadraticCurveTo(cx + hw, topY + 12, cx + hw, archY);
    ctx.lineTo(cx + hw, topY + height);
    ctx.closePath();

    // Misty moonlit night sky gradient
    const sky = ctx.createLinearGradient(cx, topY, cx, topY + height);
    sky.addColorStop(0, "#314968");
    sky.addColorStop(0.55, "#4d6d8f");
    sky.addColorStop(1, "#253447");
    ctx.fillStyle = sky;
    ctx.fill();

    ctx.clip();

    // Distant jagged spire silhouette outside the window
    ctx.fillStyle = "rgba(15, 22, 34, 0.55)";
    ctx.beginPath();
    ctx.moveTo(cx - hw, topY + height);
    ctx.lineTo(cx - hw, topY + height - 34);
    ctx.lineTo(cx - 16, topY + height - 68);
    ctx.lineTo(cx - 2, topY + height - 32);
    ctx.lineTo(cx + 18, topY + height - 54);
    ctx.lineTo(cx + hw, topY + height - 26);
    ctx.lineTo(cx + hw, topY + height);
    ctx.closePath();
    ctx.fill();

    // Gothic iron mullions & rose tracery
    ctx.strokeStyle = "#121015";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx, topY + height);
    ctx.moveTo(cx - hw, topY + height * 0.42);
    ctx.lineTo(cx + hw, topY + height * 0.42);
    ctx.moveTo(cx - hw, topY + height * 0.72);
    ctx.lineTo(cx + hw, topY + height * 0.72);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, topY + 46, 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    // Thick recessed stone window surround
    ctx.strokeStyle = "#2b2428";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(cx - hw - 2, topY + height);
    ctx.lineTo(cx - hw - 2, archY);
    ctx.quadraticCurveTo(cx - hw - 2, topY + 8, cx, topY - 4);
    ctx.quadraticCurveTo(cx + hw + 2, topY + 8, cx + hw + 2, archY);
    ctx.lineTo(cx + hw + 2, topY + height);
    ctx.stroke();

    // Window sill
    ctx.fillStyle = "#31292d";
    ctx.fillRect(cx - hw - 12, topY + height - 4, width + 24, 12);
    ctx.fillStyle = "rgba(150, 185, 224, 0.25)";
    ctx.fillRect(cx - hw - 10, topY + height - 4, width + 20, 2);
  }

  _drawBanner(ctx, x, y, w, h) {
    ctx.save();
    // Iron crossbar
    ctx.fillStyle = "#26232a";
    ctx.fillRect(x - w * 0.65, y, w * 1.3, 6);

    ctx.fillStyle = "#3b1414";
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, y + 6);
    ctx.lineTo(x + w * 0.5, y + 6);
    ctx.lineTo(x + w * 0.5, y + h - 22);
    ctx.lineTo(x + w * 0.16, y + h);
    ctx.lineTo(x, y + h - 18);
    ctx.lineTo(x - w * 0.2, y + h + 4);
    ctx.lineTo(x - w * 0.5, y + h - 24);
    ctx.closePath();
    ctx.fill();

    // Gold trim & anvil emblem silhouette
    ctx.strokeStyle = "rgba(212, 166, 82, 0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.34, y + 14);
    ctx.lineTo(x - w * 0.34, y + h - 30);
    ctx.moveTo(x + w * 0.34, y + 14);
    ctx.lineTo(x + w * 0.34, y + h - 30);
    ctx.stroke();

    ctx.fillStyle = "rgba(212, 166, 82, 0.55)";
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 48);
    ctx.lineTo(x + 12, y + 48);
    ctx.lineTo(x + 6, y + 58);
    ctx.lineTo(x + 8, y + 66);
    ctx.lineTo(x - 8, y + 66);
    ctx.lineTo(x - 6, y + 58);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawWeaponRack(ctx, x, y) {
    ctx.save();
    // Wooden frame
    ctx.fillStyle = "#2b1a10";
    ctx.fillRect(x, y, 86, 10);
    ctx.fillRect(x + 4, y + 80, 78, 10);
    ctx.fillRect(x + 6, y, 8, 128);
    ctx.fillRect(x + 72, y, 8, 128);

    // Forged swords & halberd silhouettes resting upright
    const bladeXs = [x + 22, x + 38, x + 54, x + 66];
    for (let i = 0; i < bladeXs.length; i++) {
      const bx = bladeXs[i];
      ctx.fillStyle = "#514e57";
      if (i === 3) {
        // Halberd polearm
        ctx.fillStyle = "#463020";
        ctx.fillRect(bx - 2, y - 34, 4, 122);
        ctx.fillStyle = "#6c6973";
        ctx.beginPath();
        ctx.moveTo(bx, y - 42);
        ctx.lineTo(bx + 14, y - 18);
        ctx.lineTo(bx + 2, y - 6);
        ctx.closePath();
        ctx.fill();
      } else {
        // Broadsword
        const h = 76 + (i % 2) * 14;
        ctx.fillStyle = "#686470";
        ctx.beginPath();
        ctx.moveTo(bx, y - h + 46);
        ctx.lineTo(bx + 4, y - h + 58);
        ctx.lineTo(bx + 3, y + 72);
        ctx.lineTo(bx - 3, y + 72);
        ctx.lineTo(bx - 4, y - h + 58);
        ctx.closePath();
        ctx.fill();

        // Brass crossguard & hilt
        ctx.fillStyle = "#a6752f";
        ctx.fillRect(bx - 9, y + 70, 18, 4);
        ctx.fillStyle = "#2b1c12";
        ctx.fillRect(bx - 2, y + 74, 4, 14);
      }
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawStaticFurnaceShells(ctx) {
    // 1. CENTRAL MASTER FURNACE (x: 472..808)
    const cx = 640;

    // Tapered upper stone chimney rising to ceiling
    const chimGrad = ctx.createLinearGradient(cx - 125, 0, cx + 125, 0);
    chimGrad.addColorStop(0, "#120d0e");
    chimGrad.addColorStop(0.28, "#2c2224");
    chimGrad.addColorStop(0.55, "#3a2d2d");
    chimGrad.addColorStop(1, "#110c0e");
    ctx.fillStyle = chimGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 102, 0);
    ctx.lineTo(cx + 102, 0);
    ctx.lineTo(cx + 148, 290);
    ctx.lineTo(cx - 148, 290);
    ctx.closePath();
    ctx.fill();

    // Heavy iron chimney straps + rivets
    for (const sy of [146, 232]) {
      const half = 112 + (sy / 290) * 32;
      ctx.fillStyle = "#1c1a1f";
      ctx.fillRect(cx - half, sy, half * 2, 13);
      ctx.fillStyle = "#5c5660";
      ctx.fillRect(cx - half, sy, half * 2, 2);
      this._drawRivets(ctx, cx - half + 12, sy + 6, cx + half - 12, sy + 6, 8, 2.2);
    }

    // Sloped wrought-iron forge hood mantle
    const hoodGrad = ctx.createLinearGradient(cx - 180, 290, cx + 180, 358);
    hoodGrad.addColorStop(0, "#181519");
    hoodGrad.addColorStop(0.45, "#2b252a");
    hoodGrad.addColorStop(1, "#141115");
    ctx.fillStyle = hoodGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 154, 286);
    ctx.lineTo(cx + 154, 286);
    ctx.lineTo(cx + 184, 344);
    ctx.lineTo(cx - 184, 344);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#7a6345";
    ctx.fillRect(cx - 184, 340, 368, 4);

    // Massive arched stone masonry furnace body
    const bodyGrad = ctx.createLinearGradient(cx - 172, 344, cx + 172, this.floorY);
    bodyGrad.addColorStop(0, "#1c1415");
    bodyGrad.addColorStop(0.35, "#332524");
    bodyGrad.addColorStop(0.75, "#261b1a");
    bodyGrad.addColorStop(1, "#130d0e");
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(cx - 170, 344, 340, this.floorY - 344);

    // Furnace brick block lines
    ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
    ctx.lineWidth = 1.5;
    for (let by = 368; by < this.floorY; by += 26) {
      ctx.beginPath();
      ctx.moveTo(cx - 170, by);
      ctx.lineTo(cx + 170, by);
      ctx.stroke();
      const shift = ((by / 26) % 2) * 20;
      for (let bx = cx - 150 + shift; bx < cx + 165; bx += 40) {
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, by + 26);
        ctx.stroke();
      }
    }

    // Iron side reinforcement columns on central furnace
    for (const side of [-1, 1]) {
      const ix = cx + side * 164 - 10;
      ctx.fillStyle = "#1d1b21";
      ctx.fillRect(ix, 344, 20, this.floorY - 344);
      ctx.fillStyle = "#564d56";
      ctx.fillRect(ix + 2, 344, 3, this.floorY - 344);
      for (let ry = 364; ry < this.floorY; ry += 36) {
        ctx.fillStyle = "#a6752f";
        ctx.beginPath();
        ctx.arc(ix + 10, ry, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Recessed hearth brick arch surround
    ctx.save();
    ctx.strokeStyle = "#4d352a";
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(cx - 104, this.floorY - 26);
    ctx.lineTo(cx - 104, 492);
    ctx.quadraticCurveTo(cx - 104, 396, cx, 396);
    ctx.quadraticCurveTo(cx + 104, 396, cx + 104, 492);
    ctx.lineTo(cx + 104, this.floorY - 26);
    ctx.stroke();

    // Inner iron rim framing the glowing arch
    ctx.strokeStyle = "#221d20";
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();

    // Keystone shield plate above central furnace arch (glowing rune painted dynamically)
    ctx.fillStyle = "#2b2324";
    ctx.beginPath();
    ctx.moveTo(cx - 24, 360);
    ctx.lineTo(cx + 24, 360);
    ctx.lineTo(cx + 18, 408);
    ctx.lineTo(cx, 418);
    ctx.lineTo(cx - 18, 408);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#9c6d2c";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Stone hearth apron base
    ctx.fillStyle = "#221918";
    ctx.fillRect(cx - 180, this.floorY - 28, 360, 28);
    ctx.fillStyle = "#5c3f2e";
    ctx.fillRect(cx - 180, this.floorY - 28, 360, 3);

    // 2. LEFT SMELTING FURNACE (cx = 188)
    const lx = 188;
    // Chimney pipe behind platform
    ctx.fillStyle = "#191518";
    ctx.fillRect(lx - 34, 0, 68, 440);
    ctx.fillStyle = "#342b2e";
    ctx.fillRect(lx - 20, 0, 14, 440);

    // Domed iron-bound brick smelting furnace
    const leftGrad = ctx.createLinearGradient(lx - 86, 430, lx + 86, this.floorY);
    leftGrad.addColorStop(0, "#1d1515");
    leftGrad.addColorStop(0.5, "#362724");
    leftGrad.addColorStop(1, "#140e0e");
    ctx.fillStyle = leftGrad;
    ctx.beginPath();
    ctx.moveTo(lx - 84, this.floorY);
    ctx.lineTo(lx - 84, 488);
    ctx.quadraticCurveTo(lx - 84, 424, lx, 418);
    ctx.quadraticCurveTo(lx + 84, 424, lx + 84, 488);
    ctx.lineTo(lx + 84, this.floorY);
    ctx.closePath();
    ctx.fill();

    // Iron bands hugging left furnace
    for (const by of [474, 528, 574]) {
      ctx.fillStyle = "#1e1c22";
      ctx.fillRect(lx - 86, by, 172, 9);
      ctx.fillStyle = "#8c6129";
      ctx.fillRect(lx - 86, by, 172, 2);
      this._drawRivets(ctx, lx - 74, by + 4.5, lx + 74, by + 4.5, 6, 2);
    }

    // Molten crucible pour stand beside left furnace
    ctx.fillStyle = "#262124";
    ctx.fillRect(306, 518, 8, 84);
    ctx.fillRect(352, 518, 8, 84);
    ctx.fillRect(298, 594, 70, 8);
    ctx.fillStyle = "#3a3132";
    ctx.beginPath();
    ctx.moveTo(310, 516);
    ctx.lineTo(356, 516);
    ctx.lineTo(348, 558);
    ctx.lineTo(318, 558);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#9c6d2c";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Ingot trough below crucible
    ctx.fillStyle = "#221b1c";
    ctx.fillRect(304, 578, 60, 18);

    // 3. RIGHT BRASS & IRON STEAM BOILER FURNACE (cx = 1074)
    const rx = 1074;
    // Vertical brass exhaust pipes rising behind right platform
    this._drawBrassPipe(ctx, 1028, 0, 1028, 410, 16);
    this._drawBrassPipe(ctx, 1126, 0, 1126, 384, 18);

    // Lower cast-iron firebox base
    const rGrad = ctx.createLinearGradient(rx - 86, 470, rx + 86, this.floorY);
    rGrad.addColorStop(0, "#1c1718");
    rGrad.addColorStop(0.5, "#312627");
    rGrad.addColorStop(1, "#120e0f");
    ctx.fillStyle = rGrad;
    ctx.fillRect(rx - 84, 470, 168, this.floorY - 470);

    // Horizontal brass boiler drum
    const drumGrad = ctx.createLinearGradient(rx, 384, rx, 478);
    drumGrad.addColorStop(0, "#472f12");
    drumGrad.addColorStop(0.28, "#d4a451");
    drumGrad.addColorStop(0.55, "#8f6224");
    drumGrad.addColorStop(1, "#2f1e0b");
    ctx.fillStyle = drumGrad;
    ctx.beginPath();
    ctx.roundRect(rx - 94, 386, 188, 90, 26);
    ctx.fill();
    ctx.strokeStyle = "#2b1b0a";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Boiler brass collar seams + rivets
    for (const bx of [rx - 52, rx, rx + 52]) {
      ctx.fillStyle = "#5b3b15";
      ctx.fillRect(bx - 6, 387, 12, 88);
      ctx.fillStyle = "#f2cb79";
      ctx.fillRect(bx - 4, 387, 2, 88);
      this._drawRivets(ctx, bx, 398, bx, 466, 5, 2.1);
    }

    // Horizontal brass feed pipe connecting right boiler to central chimney manifold
    this._drawBrassPipe(ctx, 812, 268, 1028, 268, 14);
    this._drawBrassPipe(ctx, 356, 200, 502, 200, 12);
    this._drawBrassPipe(ctx, 188, 290, 310, 290, 12);

    // Pipe flange collars
    for (const [fx, fy] of [[500, 200], [820, 268], [1028, 268], [1028, 386], [1126, 376]]) {
      ctx.fillStyle = "#d4a451";
      ctx.fillRect(fx - 12, fy - 5, 24, 10);
      ctx.strokeStyle = "#33210b";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(fx - 12, fy - 5, 24, 10);
    }

    // Right wall valve housing
    ctx.fillStyle = "#8a5d22";
    ctx.fillRect(1118, 368, 16, 16);
    ctx.fillStyle = "#e3b55f";
    ctx.fillRect(1110, 364, 32, 6);
  }

  _drawBrassPipe(ctx, x1, y1, x2, y2, thickness) {
    ctx.save();
    const isVert = Math.abs(x2 - x1) < Math.abs(y2 - y1);
    const half = thickness * 0.5;
    let grad;

    if (isVert) {
      grad = ctx.createLinearGradient(x1 - half, 0, x1 + half, 0);
      grad.addColorStop(0, "#2f1e0b");
      grad.addColorStop(0.32, "#d8a956");
      grad.addColorStop(0.5, "#f7d98b");
      grad.addColorStop(0.75, "#875b21");
      grad.addColorStop(1, "#261809");
      ctx.fillStyle = grad;
      ctx.fillRect(x1 - half, Math.min(y1, y2), thickness, Math.abs(y2 - y1));
    } else {
      grad = ctx.createLinearGradient(0, y1 - half, 0, y1 + half);
      grad.addColorStop(0, "#2f1e0b");
      grad.addColorStop(0.3, "#d8a956");
      grad.addColorStop(0.48, "#f7d98b");
      grad.addColorStop(0.75, "#875b21");
      grad.addColorStop(1, "#261809");
      ctx.fillStyle = grad;
      ctx.fillRect(Math.min(x1, x2), y1 - half, Math.abs(x2 - x1), thickness);
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderStaticPlatforms(ctx) {
    // Left wooden mezzanine platform (x: 0..388, deckY: 365)
    this._drawWoodenPlatform(ctx, 0, 365, 388, 22, [46, 212, 358], true);

    // Right wooden mezzanine platform (x: 886..1280, deckY: 342)
    this._drawWoodenPlatform(ctx, 886, 342, 394, 22, [912, 1112, 1236], false);

    // Vertical iron-runged ladder mounted beside the left mezzanine support post
    this._drawVerticalLadder(ctx, 64, 365, this.floorY, 32);

    // Vertical iron-runged ladder on right
    this._drawVerticalLadder(ctx, 1190, 342, this.floorY, 34);

    // Props resting on LEFT wooden platform (y = 365)
    this._drawWoodenBarrel(ctx, 96, 365, 36, 56);
    this._drawWoodenCrate(ctx, 152, 365, 48, 44);
    this._drawWoodenCrate(ctx, 166, 321, 34, 32);
    this._drawCoalBasket(ctx, 252, 365);

    // Props resting on RIGHT wooden platform (y = 342)
    this._drawBlueprintTable(ctx, 932, 342);
    this._drawWoodenCrate(ctx, 1020, 342, 54, 48);
    this._drawWoodenBarrel(ctx, 1094, 342, 36, 54);

    // Solid mid-level iron-bracketed wooden stepping platforms (exact visual match to colliders)
    this._drawStepPlatform(ctx, 356, 492, 108, 18);
    this._drawStepPlatform(ctx, 758, 482, 116, 18);
  }

  _drawStepPlatform(ctx, x, y, w, h) {
    ctx.save();
    // Forged iron support brackets tucked under the deck
    ctx.strokeStyle = "#242126";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + 16, y + h);
    ctx.lineTo(x + 6, y + h + 20);
    ctx.moveTo(x + w - 16, y + h);
    ctx.lineTo(x + w - 6, y + h + 20);
    ctx.stroke();

    // Heavy wood plank body
    this._drawWoodBeam(ctx, x, y, w, h, "#593822", "#22130b");

    // Iron end caps & brass rivets
    ctx.fillStyle = "#222026";
    ctx.fillRect(x, y - 1, 10, h + 2);
    ctx.fillRect(x + w - 10, y - 1, 10, h + 2);
    this._drawRivets(ctx, x + 5, y + 5, x + 5, y + h - 5, 2, 1.6);
    this._drawRivets(ctx, x + w - 5, y + 5, x + w - 5, y + h - 5, 2, 1.6);

    // Warm rim-light bevel along top surface
    ctx.fillStyle = "rgba(255, 206, 134, 0.24)";
    ctx.fillRect(x + 2, y, w - 4, 2);
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawWoodenPlatform(ctx, x, deckY, width, thickness, postXs, isLeft) {
    // Vertical timber support posts down to the stone floor
    for (const px of postXs) {
      const pGrad = ctx.createLinearGradient(px - 10, 0, px + 10, 0);
      pGrad.addColorStop(0, "#170e09");
      pGrad.addColorStop(0.42, "#4a2e1c");
      pGrad.addColorStop(1, "#1e120b");
      ctx.fillStyle = pGrad;
      ctx.fillRect(px - 10, deckY + thickness - 2, 20, this.floorY - deckY - thickness + 2);

      // Vertical grain lines
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(px - 3, deckY + thickness, 1.5, this.floorY - deckY - thickness);
      ctx.fillRect(px + 4, deckY + thickness, 1.5, this.floorY - deckY - thickness);

      // Diagonal timber knee braces
      if (px > x + 60) {
        this._drawAngledBrace(ctx, px - 6, deckY + 72, px - 56, deckY + thickness, 11);
      }
      if (px < x + width - 60) {
        this._drawAngledBrace(ctx, px + 6, deckY + 72, px + 56, deckY + thickness, 11);
      }

      // Iron footing shoe & top bracket with brass rivets
      ctx.fillStyle = "#1e1d23";
      ctx.fillRect(px - 13, deckY + thickness - 2, 26, 12);
      ctx.fillRect(px - 14, this.floorY - 12, 28, 12);
      this._drawRivets(ctx, px - 8, deckY + thickness + 4, px + 8, deckY + thickness + 4, 2, 1.8);
    }

    // Horizontal cross-beam ties between posts
    ctx.fillStyle = "#2b1a10";
    ctx.fillRect(x, deckY + thickness + 4, width - (isLeft ? 22 : 0), 10);

    // Main wooden safety railing behind platform props
    const railTop = deckY - 54;
    ctx.fillStyle = "#3a2416";
    ctx.fillRect(x, railTop, width, 8);
    ctx.fillStyle = "#5c3b24";
    ctx.fillRect(x, railTop, width, 2);

    ctx.fillStyle = "#2d1b10";
    ctx.fillRect(x, railTop + 26, width, 6);

    // Railing posts
    const step = 64;
    for (let rx = x + 22; rx < x + width - 6; rx += step) {
      ctx.fillStyle = "#331f13";
      ctx.fillRect(rx - 5, railTop - 4, 10, 58);
      ctx.fillStyle = "#5e3d26";
      ctx.fillRect(rx - 4, railTop - 4, 3, 58);
      // Brass cap on railing post
      ctx.fillStyle = "#a6752f";
      ctx.fillRect(rx - 6, railTop - 6, 12, 4);
    }

    // Thick heavy timber deck fascia & individual plank seams
    this._drawWoodBeam(ctx, x, deckY, width, thickness, "#4f311e", "#22130b");

    // Visible plank ends / bolts across fascia
    ctx.fillStyle = "#7a5837";
    for (let bx = x + 16; bx < x + width - 8; bx += 42) {
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.fillRect(bx, deckY + 2, 2, thickness - 4);
      ctx.fillStyle = "#1f1d22";
      ctx.beginPath();
      ctx.arc(bx + 12, deckY + 11, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Upper rim bevel highlight catching warm furnace light
    ctx.fillStyle = "rgba(255, 200, 128, 0.16)";
    ctx.fillRect(x, deckY, width, 2);

    // Iron corner guard strap on exposed open end
    const edgeX = isLeft ? x + width - 16 : x;
    ctx.fillStyle = "#222026";
    ctx.fillRect(edgeX, deckY - 1, 16, thickness + 2);
    this._drawRivets(ctx, edgeX + 8, deckY + 5, edgeX + 8, deckY + thickness - 5, 2, 1.8);
  }

  _drawWoodBeam(ctx, x, y, w, h, topCol, botCol) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, topCol);
    g.addColorStop(0.55, "#362114");
    g.addColorStop(1, botCol);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // Organic horizontal wood grain streaks
    ctx.strokeStyle = "rgba(18, 10, 5, 0.36)";
    ctx.lineWidth = 1;
    for (let gy = y + 5; gy < y + h - 3; gy += 5) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.bezierCurveTo(
        x + w * 0.33,
        gy + (this._rand() - 0.5) * 3,
        x + w * 0.66,
        gy + (this._rand() - 0.5) * 3,
        x + w,
        gy
      );
      ctx.stroke();
    }
  }

  _drawAngledBrace(ctx, x1, y1, x2, y2, thickness) {
    ctx.save();
    ctx.strokeStyle = "#2b1a10";
    ctx.lineWidth = thickness;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 204, 145, 0.1)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1 - 2, y1 - 2);
    ctx.lineTo(x2 - 2, y2 - 2);
    ctx.stroke();
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawSlantedLadder(ctx, xBottom, yBottom, xTop, yTop, width) {
    ctx.save();
    // Two timber side rails
    for (const dx of [0, width]) {
      ctx.strokeStyle = "#3e2516";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(xBottom + dx, yBottom);
      ctx.lineTo(xTop + dx, yTop);
      ctx.stroke();

      ctx.strokeStyle = "#694329";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(xBottom + dx - 2, yBottom);
      ctx.lineTo(xTop + dx - 2, yTop);
      ctx.stroke();
    }

    // Steps / treads
    const steps = 10;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = xBottom + (xTop - xBottom) * t;
      const sy = yBottom + (yTop - yBottom) * t;
      ctx.fillStyle = "#54331d";
      ctx.fillRect(sx - 2, sy - 3, width + 4, 6);
      ctx.fillStyle = "#8a5934";
      ctx.fillRect(sx - 2, sy - 3, width + 4, 1.5);
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawVerticalLadder(ctx, x, yTop, yBottom, width) {
    ctx.save();
    ctx.fillStyle = "#26232a";
    ctx.fillRect(x, yTop - 6, 5, yBottom - yTop + 6);
    ctx.fillRect(x + width, yTop - 6, 5, yBottom - yTop + 6);

    for (let ry = yTop + 20; ry < yBottom - 8; ry += 28) {
      ctx.fillStyle = "#524c55";
      ctx.fillRect(x, ry, width + 5, 4);
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawWoodenBarrel(ctx, cx, baseY, width, height) {
    const hw = width * 0.5;
    const topY = baseY - height;
    ctx.save();
    const bGrad = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
    bGrad.addColorStop(0, "#1c110a");
    bGrad.addColorStop(0.35, "#4f311d");
    bGrad.addColorStop(0.75, "#321e11");
    bGrad.addColorStop(1, "#160d08");
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.moveTo(cx - hw + 3, topY);
    ctx.quadraticCurveTo(cx - hw - 5, topY + height * 0.5, cx - hw + 3, baseY);
    ctx.lineTo(cx + hw - 3, baseY);
    ctx.quadraticCurveTo(cx + hw + 5, topY + height * 0.5, cx + hw - 3, topY);
    ctx.closePath();
    ctx.fill();

    // Iron barrel hoops
    for (const fy of [topY + 11, baseY - 13]) {
      ctx.fillStyle = "#232127";
      ctx.fillRect(cx - hw - 1, fy, width + 2, 6);
      ctx.fillStyle = "#6c6770";
      ctx.fillRect(cx - hw, fy, width, 1.5);
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawWoodenCrate(ctx, x, baseY, w, h) {
    const y = baseY - h;
    ctx.save();
    ctx.fillStyle = "#3c2516";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#1f120b";
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);

    // Diagonal brace slat
    ctx.strokeStyle = "#2b190f";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 4);
    ctx.lineTo(x + w - 4, y + h - 4);
    ctx.stroke();

    // Top warm highlight
    ctx.fillStyle = "rgba(255, 200, 130, 0.16)";
    ctx.fillRect(x + 2, y + 2, w - 4, 2);
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawCoalBasket(ctx, cx, baseY) {
    ctx.save();
    ctx.fillStyle = "#171416";
    ctx.beginPath();
    ctx.arc(cx, baseY - 22, 18, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#2c1c12";
    ctx.beginPath();
    ctx.moveTo(cx - 22, baseY - 22);
    ctx.lineTo(cx + 22, baseY - 22);
    ctx.lineTo(cx + 16, baseY);
    ctx.lineTo(cx - 16, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#8a5d22";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawBlueprintTable(ctx, x, baseY) {
    ctx.save();
    // Legs
    ctx.fillStyle = "#2b1a10";
    ctx.fillRect(x + 4, baseY - 34, 6, 34);
    ctx.fillRect(x + 62, baseY - 34, 6, 34);
    // Top
    ctx.fillStyle = "#4d301d";
    ctx.fillRect(x - 2, baseY - 38, 76, 8);
    // Rolled parchment scroll
    ctx.fillStyle = "#cbb58d";
    ctx.fillRect(x + 12, baseY - 45, 42, 7);
    ctx.fillStyle = "#917954";
    ctx.beginPath();
    ctx.arc(x + 54, baseY - 41.5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderStaticFloor(ctx) {
    const fGrad = ctx.createLinearGradient(0, this.floorY, 0, this.h);
    fGrad.addColorStop(0, "#241917");
    fGrad.addColorStop(0.42, "#191211");
    fGrad.addColorStop(1, "#0a0708");
    ctx.fillStyle = fGrad;
    ctx.fillRect(0, this.floorY, this.w, this.h - this.floorY);

    // Perspective stone flagstone courses
    const rows = [602, 620, 644, 676, 720];
    for (let r = 0; r < rows.length - 1; r++) {
      const y1 = rows[r];
      const y2 = rows[r + 1];
      ctx.strokeStyle = "rgba(0, 0, 0, 0.52)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y1);
      ctx.lineTo(this.w, y1);
      ctx.stroke();

      const count = 14 - r;
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const bxTop = t * this.w + ((r % 2) * 28 - 14);
        const bxBot = (t - 0.5) * this.w * (1.1 + r * 0.08) + this.w * 0.5;
        ctx.beginPath();
        ctx.moveTo(bxTop, y1);
        ctx.lineTo(bxBot, y2);
        ctx.stroke();
      }
    }

    // Subtle ash piles & scattered metal shavings
    ctx.fillStyle = "rgba(70, 58, 52, 0.28)";
    ctx.beginPath();
    ctx.ellipse(640, 608, 128, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(188, 608, 68, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Coal heap near left side of main furnace (static stones; embers pulse dynamically)
    this._drawCoalHeap(ctx, 464, this.floorY + 6);

    // Foreground floor props on left & right corners
    this._drawWoodenBarrel(ctx, 64, 648, 48, 74);
    this._drawWoodenCrate(ctx, 106, 654, 60, 52);
    this._drawWoodenCrate(ctx, 1138, 656, 64, 56);
    this._drawWoodenBarrel(ctx, 1222, 650, 48, 72);

    // Stacked iron ingots on low table beside crucible
    ctx.fillStyle = "#2b2528";
    ctx.fillRect(298, 610, 74, 10);
    ctx.fillRect(306, 620, 8, 16);
    ctx.fillRect(356, 620, 8, 16);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 2 ? "#7a4d30" : "#55515b";
      ctx.beginPath();
      ctx.moveTo(312 + i * 16, 602);
      ctx.lineTo(324 + i * 16, 602);
      ctx.lineTo(327 + i * 16, 610);
      ctx.lineTo(309 + i * 16, 610);
      ctx.closePath();
      ctx.fill();
    }
  }

  _drawCoalHeap(ctx, cx, baseY) {
    ctx.save();
    ctx.fillStyle = "#161213";
    ctx.beginPath();
    ctx.moveTo(cx - 56, baseY);
    ctx.quadraticCurveTo(cx - 18, baseY - 52, cx + 8, baseY - 40);
    ctx.quadraticCurveTo(cx + 38, baseY - 26, cx + 56, baseY);
    ctx.closePath();
    ctx.fill();

    // Faceted coal chunks
    for (let i = 0; i < 16; i++) {
      const ox = (this._rand() - 0.5) * 86;
      const oy = -this._rand() * 26;
      ctx.fillStyle = this._rand() < 0.5 ? "#211c1e" : "#2d2424";
      ctx.beginPath();
      ctx.arc(cx + ox, baseY + oy - 4, 4 + this._rand() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawRivets(ctx, x1, y1, x2, y2, count, radius) {
    ctx.save();
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const rx = x1 + (x2 - x1) * t;
      const ry = y1 + (y2 - y1) * t;
      ctx.fillStyle = "#d9a954";
      ctx.beginPath();
      ctx.arc(rx, ry, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.beginPath();
      ctx.arc(rx + 0.5, ry + 0.7, radius * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* --------------------------------------------------------------------------
   * SIMULATION UPDATE
   * ------------------------------------------------------------------------ */

  update(dt) {
    this.time += dt;

    // Smoothly track subtle camera parallax from pointer
    const targetPx = this.pointer.active ? ((this.pointer.x / this.w) - 0.5) * 14 : Math.sin(this.time * 0.25) * 3;
    const targetPy = this.pointer.active ? ((this.pointer.y / this.h) - 0.5) * 8 : Math.cos(this.time * 0.22) * 2;
    this.parallax.x += (targetPx - this.parallax.x) * Math.min(1, dt * 3.5);
    this.parallax.y += (targetPy - this.parallax.y) * Math.min(1, dt * 3.5);

    // Rhythmic mechanical bellows cycle (~3.2s) drives furnace pulse
    this.bellowsPhase += dt * 1.95;
    const compress = Math.max(0, Math.sin(this.bellowsPhase));
    this.bellowsPower = Math.pow(compress, 2.2);

    this.stokeBoost = Math.max(0, this.stokeBoost - dt * 0.65);
    this.anvilHitFlash = Math.max(0, this.anvilHitFlash - dt * 3.2);
    this.screenShake = Math.max(0, this.screenShake - dt * 12);

    // Update Central Cinder-Health Astrolabe rings & vitality
    this.astrolabe.update(dt);

    // Update Level 2 moving machinery platforms & predictable dying charcoal drafts
    if (this.level === 2) {
      for (const mp of this.movingPlatforms) {
        mp.x = mp.baseX + Math.sin(this.time * mp.speed + mp.phase) * mp.ampX;
        mp.y = mp.baseY + Math.cos(this.time * mp.speed + mp.phase) * mp.ampY;
      }
      for (const d of this.charcoalDrafts) {
        d.x = d.baseX + Math.sin(this.time * d.speed + d.phase) * d.ampX;
        d.y = d.baseY + Math.cos(this.time * d.speed + d.phase) * d.ampY;
      }
    }

    if (this.moveMarker.active) {
      this.moveMarker.timer -= dt;
      if (this.moveMarker.timer <= 0) {
        this.moveMarker.active = false;
      }
    }

    // Update pointer velocity decay
    this.pointer.vx *= 0.85;
    this.pointer.vy *= 0.85;

    // Update embers
    for (let i = this.embers.length - 1; i >= 0; i--) {
      const e = this.embers[i];
      e.life += dt;
      if (e.life >= e.maxLife || e.y < -20) {
        if (this.embers.length > 125) {
          this.embers.splice(i, 1);
        } else {
          this.embers[i] = this._spawnEmber(false);
        }
        continue;
      }

      const swirl = Math.sin(this.time * e.swayFreq + e.phase) * e.swayAmp;
      const surge = 1 + this.bellowsPower * 0.35 + this.stokeBoost * 0.65;

      // Pointer gently stirs nearby embers
      if (this.pointer.active) {
        const dx = e.x - this.pointer.x;
        const dy = e.y - this.pointer.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < 15000 && distSq > 16) {
          const dist = Math.sqrt(distSq);
          const influence = (1 - dist / 122) * 140 * dt;
          e.vx += (dx / dist) * influence + this.pointer.vx * 0.08;
          e.vy += (dy / dist) * influence * 0.4;
        }
      }

      e.x += (e.vx + swirl) * dt;
      e.y += e.vy * surge * dt;
      e.vx *= 0.985;
    }

    // Update high-energy anvil/furnace sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy += s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y > this.floorY + 35 && s.vy > 0) {
        s.y = this.floorY + 35;
        s.vy *= -0.45;
        s.vx *= 0.68;
      }
    }

    // Update rising smoke plumes
    for (let i = 0; i < this.smoke.length; i++) {
      const p = this.smoke[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.smoke[i] = this._spawnSmoke(false);
        continue;
      }
      p.x += (p.vx + Math.sin(this.time * 0.7 + i) * 8) * dt;
      p.y += p.vy * dt;
      p.r += p.grow * dt;
    }

    // Update steam bursts
    for (let i = 0; i < this.steam.length; i++) {
      const s = this.steam[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.steam[i] = this._spawnSteam(false);
        continue;
      }
      s.x += (s.vx + Math.sin(this.time * 1.4 + i) * 6) * dt;
      s.y += s.vy * dt;
      s.r += s.grow * dt;
    }

    // Update floating dust motes catching moonlight
    for (const m of this.motes) {
      m.x += m.speedX * dt;
      m.y += (m.speedY + Math.sin(this.time + m.phase) * 5) * dt;
      if (m.x > this.w + 10) m.x = -10;
      if (m.y < -10) m.y = this.h * 0.85;
      if (m.y > this.h * 0.9) m.y = 0;
    }
  }

  /* --------------------------------------------------------------------------
   * FRAME RENDER
   * ------------------------------------------------------------------------ */

  render(ctx, renderPlayer = null, options = {}) {
    const heatLevel = 0.78 + this.bellowsPower * 0.28 + this.stokeBoost * 0.45 + Math.sin(this.time * 9.5) * 0.04;
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // 1. Background stone walls, arches, windows & furnace shells (slight parallax)
    ctx.save();
    ctx.translate(-this.parallax.x * 0.55, -this.parallax.y * 0.35);
    ctx.drawImage(this.bgCanvas, 0, 0);

    // 2. Dynamic smoke behind brass machinery & upper arches
    this._renderSmoke(ctx);

    // 3. Dynamic blazing fires inside all 3 furnaces + arcane rune keystone
    this._renderFurnaceFires(ctx, heatLevel);

    // 4. Molten pouring crucible stream
    this._renderCruciblePour(ctx, heatLevel);

    // 5. Animated brass clockwork gears, drive belt, pressure gauge & bellows
    this._renderBrassMachinery(ctx);
    ctx.restore();

    // 6. Midground wooden mezzanine platforms, railings, ladders & props
    ctx.save();
    ctx.translate(-this.parallax.x * 0.2, -this.parallax.y * 0.15);
    ctx.drawImage(this.platformCanvas, 0, 0);

    // 7. Swaying brass cage lanterns (center crown stays open for the Cinder Astrolabe)
    this._renderHangingLantern(ctx, 212, 118, 128, heatLevel, 0.0);
    this._renderHangingLantern(ctx, 1066, 118, 114, heatLevel, 1.8);
    ctx.restore();

    // 8. Main stone floor & corner barrels/crates
    ctx.drawImage(this.floorCanvas, 0, 0);

    // 9. Floor bounce glow & glowing hidden embers in coal heap
    this._renderFloorGlowAndCoal(ctx, heatLevel);

    // 9b. Subtle mouse click-to-move destination ring
    if (this.moveMarker.active) {
      this._renderMoveMarker(ctx);
    }

    // 9c. Clear introductory path guide markers (Level 1) or Level 2 Deep Foundry platforms & hazards
    if (this.level === 1) {
      this._renderIntroPathGuides(ctx, heatLevel);
    } else {
      this._renderLevel2MachineryAndHazards(ctx, heatLevel);
    }

    // 10. Hero foreground quenching trough & master anvil with red-hot blade
    this._renderQuenchingTrough(ctx, heatLevel);
    this._renderHeroAnvilAndBlade(ctx, heatLevel);

    // 10b. Player character integrated cleanly inside the workshop lighting layer
    if (typeof renderPlayer === "function") {
      renderPlayer(ctx);
    }

    // 10c. Optional debug overlay showing platform colliders, ladders & interactable zones
    if (options.showDebug) {
      this._renderDebugGeometry(ctx);
    }

    // 11. Steam wisps from quenching trough & brass boiler valve
    this._renderSteam(ctx);

    // 12. Volumetric cool moonlight god rays & dust motes
    this._renderMoonlightRays(ctx);
    this._renderDustMotes(ctx);

    // 13. Glowing embers & high-energy sparks
    this._renderEmbers(ctx);
    this._renderSparks(ctx);

    // 14. Additive atmospheric furnace lighting, heat shimmer & pointer aura
    this._renderAtmosphericLighting(ctx, heatLevel);

    // 14a. Monumental Central Cinder-Health Astrolabe (crisp & interactive above lighting wash)
    this.astrolabe.render(ctx);

    // 14b. Diegetic brass interaction prompt above nearby hotspot
    if (options.activeInteractable) {
      this._renderInteractPrompt(ctx, options.activeInteractable);
    }

    // 15. Foreground dark silhouette framing chains & gothic vignette
    this._renderForegroundFraming(ctx);

    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderMoveMarker(ctx) {
    const t = Math.max(0, Math.min(1, this.moveMarker.timer / 0.9));
    const r = 10 + (1 - t) * 14;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 212, 128, ${t * 0.78})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(this.moveMarker.x, this.moveMarker.y - 2, r, r * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderIntroPathGuides(ctx, heatLevel) {
    // Subtle glowing brass/ember chevrons showing the clear jump/climb path to the Astrolabe puzzle
    const waypoints = [
      { x: 695, y: 575, angle: -0.55 }, // Floor -> Right Step Platform
      { x: 816, y: 452, angle: -0.62 }, // Right Step Platform -> Right Mezzanine
      { x: 912, y: 318, angle: -0.15 }, // Right Mezzanine -> Calibration Lectern / Astrolabe
    ];

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < waypoints.length; i++) {
      const wp = waypoints[i];
      const pulse = 0.28 + 0.22 * Math.sin(this.time * 3.2 - i * 0.9);
      ctx.save();
      ctx.translate(wp.x, wp.y);
      ctx.rotate(wp.angle);
      ctx.strokeStyle = `rgba(255, 204, 112, ${pulse * Math.min(1.2, heatLevel)})`;
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(-7, -6);
      ctx.lineTo(3, 0);
      ctx.lineTo(-7, 6);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderInteractPrompt(ctx, item) {
    const bob = Math.sin(this.time * 4.5) * 4;
    const px = item.x;
    const py = item.y - 78 + bob;
    const text = `[E / Click] ${item.label}`;

    ctx.save();
    ctx.font = '600 12.5px ui-monospace, Menlo, Consolas, monospace';
    const w = ctx.measureText(text).width + 20;
    const h = 26;

    ctx.fillStyle = "rgba(18, 12, 10, 0.86)";
    ctx.strokeStyle = "rgba(223, 175, 92, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px - w * 0.5, py - h * 0.5, w, h, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffe8b8";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, px, py + 0.5);
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderDebugGeometry(ctx) {
    const world = this.getWorldData();
    ctx.save();
    ctx.font = '600 10px ui-monospace, Menlo, Consolas, monospace';

    // Solid vs one-way platform colliders
    for (const c of world.colliders) {
      if (c.oneWay) {
        ctx.strokeStyle = "rgba(167, 139, 250, 0.85)";
        ctx.fillStyle = "rgba(167, 139, 250, 0.14)";
        ctx.setLineDash([5, 3]);
      } else {
        ctx.strokeStyle = "rgba(251, 146, 60, 0.92)";
        ctx.fillStyle = "rgba(251, 146, 60, 0.16)";
        ctx.setLineDash([]);
      }
      ctx.lineWidth = 1.6;
      ctx.fillRect(c.x, c.y, c.width, c.height);
      ctx.strokeRect(c.x, c.y, c.width, c.height);
    }
    ctx.setLineDash([]);

    // Ladders
    for (const l of world.ladders) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.8)";
      ctx.fillStyle = "rgba(56, 189, 248, 0.1)";
      ctx.fillRect(l.x, l.y, l.width, l.height);
      ctx.strokeRect(l.x, l.y, l.width, l.height);
    }

    // Interactable radii
    ctx.setLineDash([4, 4]);
    for (const item of world.interactables) {
      ctx.strokeStyle = "rgba(251, 191, 36, 0.5)";
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Solid outer walls, ceiling & stone floor boundaries
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(
      world.bounds.left,
      world.bounds.top,
      world.bounds.right - world.bounds.left,
      world.bounds.bottom - world.bounds.top
    );
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderFurnaceFires(ctx, heatLevel) {
    // Central Master Hearth (cx = 640, baseY = 574)
    this._drawHearthFire(ctx, 640, 574, 98, 148, heatLevel, true);

    // Left Smelting Hearth (cx = 188, baseY = 588)
    this._drawHearthFire(ctx, 188, 588, 48, 72, heatLevel * 0.92, false);

    // Right Brass Boiler Firebox hatch (cx = 1074, cy = 548)
    ctx.save();
    ctx.beginPath();
    ctx.arc(1074, 548, 34, 0, Math.PI * 2);
    ctx.fillStyle = "#180504";
    ctx.fill();
    ctx.clip();

    const bGrad = ctx.createRadialGradient(1074, 558, 4, 1074, 550, 38);
    bGrad.addColorStop(0, "#fff4c2");
    bGrad.addColorStop(0.4, "#ff962e");
    bGrad.addColorStop(0.85, "#b8240c");
    bGrad.addColorStop(1, "#2b0603");
    ctx.fillStyle = bGrad;
    ctx.fillRect(1038, 512, 72, 72);

    // Flickering flames behind boiler hatch grate
    for (let i = -2; i <= 2; i++) {
      const fx = 1074 + i * 11;
      const fh = (18 + Math.sin(this.time * 11 + i * 2.1) * 8) * heatLevel;
      ctx.fillStyle = "rgba(255, 224, 128, 0.72)";
      ctx.beginPath();
      ctx.moveTo(fx - 7, 582);
      ctx.quadraticCurveTo(fx + Math.sin(this.time * 8 + i) * 5, 582 - fh, fx, 582 - fh - 10);
      ctx.quadraticCurveTo(fx + 6, 582 - fh * 0.5, fx + 7, 582);
      ctx.fill();
    }
    ctx.restore();

    // Heavy iron hatch ring & vertical grate bars
    ctx.strokeStyle = "#262126";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(1074, 548, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#9c6d2c";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#191518";
    for (let gx = 1054; gx <= 1094; gx += 13) {
      ctx.fillRect(gx - 2, 514, 4, 68);
    }

    // Arcane glowing rune etched on central furnace keystone (640, 386)
    ctx.save();
    const runePulse = 0.55 + Math.sin(this.time * 3.4) * 0.2 + this.bellowsPower * 0.25 + this.stokeBoost * 0.3;
    ctx.strokeStyle = `rgba(255, 178, 72, ${Math.min(1, runePulse)})`;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = "#ff781c";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(640, 370);
    ctx.lineTo(640, 404);
    ctx.moveTo(630, 380);
    ctx.lineTo(640, 370);
    ctx.lineTo(650, 380);
    ctx.moveTo(631, 393);
    ctx.lineTo(649, 393);
    ctx.stroke();
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawHearthFire(ctx, cx, baseY, halfW, height, heatLevel, withGrate) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - halfW, baseY);
    ctx.lineTo(cx - halfW, baseY - height * 0.42);
    ctx.quadraticCurveTo(cx - halfW, baseY - height, cx, baseY - height);
    ctx.quadraticCurveTo(cx + halfW, baseY - height, cx + halfW, baseY - height * 0.42);
    ctx.lineTo(cx + halfW, baseY);
    ctx.closePath();
    ctx.fillStyle = "#1b0402";
    ctx.fill();
    ctx.clip();

    // Molten cavity glow gradient
    const cavity = ctx.createRadialGradient(
      cx,
      baseY - 12,
      halfW * 0.14,
      cx,
      baseY - height * 0.36,
      height * 0.95
    );
    cavity.addColorStop(0, "#fff8d4");
    cavity.addColorStop(0.28, "#ffc652");
    cavity.addColorStop(0.58, "#ff5e12");
    cavity.addColorStop(0.84, "#8a1808");
    cavity.addColorStop(1, "#1e0503");
    ctx.fillStyle = cavity;
    ctx.fillRect(cx - halfW, baseY - height, halfW * 2, height);

    // Layered flickering fire tongues
    const layers = [
      { count: withGrate ? 9 : 6, scale: 0.76, col: "rgba(255, 102, 18, 0.78)", speed: 6.5 },
      { count: withGrate ? 7 : 5, scale: 0.56, col: "rgba(255, 188, 66, 0.85)", speed: 9.2 },
      { count: withGrate ? 5 : 3, scale: 0.34, col: "rgba(255, 245, 198, 0.9)", speed: 12.0 },
    ];
    for (const layer of layers) {
      ctx.fillStyle = layer.col;
      for (let i = 0; i < layer.count; i++) {
        const frac = layer.count === 1 ? 0.5 : i / (layer.count - 1);
        const fx = cx - halfW * 0.78 + frac * halfW * 1.56;
        const archFactor = 1 - Math.abs(frac - 0.5) * 0.9;
        const flicker = Math.sin(this.time * layer.speed + i * 2.3 + cx * 0.01) * 14;
        const fh = Math.max(16, (height * layer.scale * archFactor + flicker) * Math.min(1.3, heatLevel));
        const sway = Math.sin(this.time * (layer.speed * 0.6) + i * 1.7) * 9;
        const fw = (halfW / layer.count) * 1.85;

        ctx.beginPath();
        ctx.moveTo(fx - fw, baseY + 4);
        ctx.quadraticCurveTo(fx - fw * 0.4 + sway * 0.4, baseY - fh * 0.65, fx + sway, baseY - fh);
        ctx.quadraticCurveTo(fx + fw * 0.4 + sway * 0.4, baseY - fh * 0.65, fx + fw, baseY + 4);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Incandescent coal bed across the base
    ctx.fillStyle = "#2b0d06";
    ctx.fillRect(cx - halfW, baseY - 18, halfW * 2, 18);
    for (let x = cx - halfW + 10; x < cx + halfW - 6; x += 18) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 5.2 + x * 0.25);
      ctx.fillStyle = `rgba(255, ${130 + Math.round(pulse * 115)}, ${40 + Math.round(pulse * 85)}, 0.85)`;
      ctx.beginPath();
      ctx.ellipse(x, baseY - 8 + (x % 3) * 2, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Heavy silhouetted iron grate bars inside hearth opening
    if (withGrate) {
      ctx.fillStyle = "rgba(18, 12, 12, 0.88)";
      for (let gx = cx - 64; gx <= cx + 64; gx += 32) {
        ctx.fillRect(gx - 3.5, baseY - height, 7, height);
      }
      ctx.fillRect(cx - halfW, baseY - 46, halfW * 2, 6);
    }

    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderCruciblePour(ctx, heatLevel) {
    // Glowing molten metal inside crucible lip and thin glowing trickle into mold
    ctx.save();
    ctx.fillStyle = "#ffae36";
    ctx.beginPath();
    ctx.ellipse(333, 517, 19, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Thin pulsing molten drip stream
    const dripW = 3.5 + Math.sin(this.time * 8) * 1.1;
    const streamGrad = ctx.createLinearGradient(333, 520, 333, 582);
    streamGrad.addColorStop(0, "#fff4bd");
    streamGrad.addColorStop(0.55, "#ff7f1c");
    streamGrad.addColorStop(1, "#ff4b0f");
    ctx.fillStyle = streamGrad;
    ctx.fillRect(333 - dripW * 0.5, 518, dripW, 64);

    // Glowing molten puddle in ingot mold
    ctx.fillStyle = `rgba(255, 168, 52, ${Math.min(1, 0.72 + heatLevel * 0.22)})`;
    ctx.beginPath();
    ctx.ellipse(334, 581, 20, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderBrassMachinery(ctx) {
    const driveAngle = this.time * 0.65;

    // 1. Dark iron mounting plates behind gear trains
    ctx.fillStyle = "#17151a";
    ctx.fillRect(288, 224, 152, 82);
    ctx.strokeStyle = "#4d3820";
    ctx.lineWidth = 2;
    ctx.strokeRect(288, 224, 152, 82);

    ctx.fillRect(816, 194, 174, 118);
    ctx.strokeRect(816, 194, 174, 118);

    // 2. Moving leather-and-brass drive belt connecting right gear train down to boiler flywheel
    this._drawDriveBelt(ctx, 938, 248, 24, 938, 430, 20, driveAngle * 38);

    // 3. Spin all interlocking brass gears
    for (const g of this.leftGears) {
      this._drawBrassGear(ctx, g.x, g.y, g.r, g.teeth, g.spokes, driveAngle * g.ratio + g.phase, g.style);
    }
    for (const g of this.rightGears) {
      this._drawBrassGear(ctx, g.x, g.y, g.r, g.teeth, g.spokes, driveAngle * g.ratio + g.phase, g.style);
    }

    // Small spinning boiler side flywheel
    this._drawBrassGear(ctx, 938, 430, 24, 10, 4, driveAngle * 1.44, "brass");

    // 4. Boiler Pressure Gauge with oscillating brass needle
    this._drawPressureGauge(ctx, 1074, 430, 24);

    // 5. Reciprocating Leather & Brass Bellows attached to main furnace left flank
    this._drawMechanicalBellows(ctx, 470, 496);
  }

  _drawDriveBelt(ctx, x1, y1, r1, x2, y2, r2, scroll) {
    ctx.save();
    ctx.strokeStyle = "#3c2614";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x1 - r1, y1);
    ctx.lineTo(x2 - r2, y2);
    ctx.moveTo(x1 + r1, y1);
    ctx.lineTo(x2 + r2, y2);
    ctx.stroke();

    // Animated brass rivets travelling along the leather belt
    ctx.strokeStyle = "#c99642";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 14]);
    ctx.lineDashOffset = -scroll;
    ctx.beginPath();
    ctx.moveTo(x1 - r1, y1);
    ctx.lineTo(x2 - r2, y2);
    ctx.stroke();
    ctx.lineDashOffset = scroll;
    ctx.beginPath();
    ctx.moveTo(x1 + r1, y1);
    ctx.lineTo(x2 + r2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawBrassGear(ctx, cx, cy, radius, teeth, spokes, angle, style) {
    const outerR = radius + 7;
    const rootR = radius - 3;
    const innerRimR = radius * 0.72;

    const palette =
      style === "bronze"
        ? { rim: "#8f5f28", hi: "#d8a156", dark: "#3b230d" }
        : style === "dark"
          ? { rim: "#5b4831", hi: "#9f8054", dark: "#221a12" }
          : { rim: "#b58233", hi: "#f0c873", dark: "#4a3111" };

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Subtle drop shadow behind gear
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.beginPath();
    ctx.arc(3, 4, outerR - 1, 0, Math.PI * 2);
    ctx.fill();

    // Gear tooth silhouette
    ctx.beginPath();
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.34;
      const a3 = a0 + step * 0.66;
      const a4 = a0 + step * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      else ctx.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      ctx.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
      ctx.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
    }
    ctx.closePath();

    // Cut out interior circle between spokes using evenodd winding
    ctx.moveTo(innerRimR, 0);
    ctx.arc(0, 0, innerRimR, 0, Math.PI * 2, true);

    const gGrad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, radius * 0.2, 0, 0, outerR);
    gGrad.addColorStop(0, palette.hi);
    gGrad.addColorStop(0.55, palette.rim);
    gGrad.addColorStop(1, palette.dark);
    ctx.fillStyle = gGrad;
    ctx.fill("evenodd");
    ctx.strokeStyle = palette.dark;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Internal spokes
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = Math.max(4, radius * 0.16);
    for (let s = 0; s < spokes; s++) {
      const sa = (s * Math.PI * 2) / spokes;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(sa) * (innerRimR + 2), Math.sin(sa) * (innerRimR + 2));
      ctx.stroke();
    }

    // Center axle hub & brass cap rivet
    ctx.fillStyle = palette.dark;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.hi;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawPressureGauge(ctx, cx, cy, r) {
    ctx.save();
    // Brass bezel
    ctx.fillStyle = "#c99640";
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b1b0a";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Aged ivory dial face
    ctx.fillStyle = "#dfd0b0";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Danger red arc
    ctx.strokeStyle = "#b5230e";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, -Math.PI * 0.15, Math.PI * 0.28);
    ctx.stroke();

    // Tick marks
    ctx.strokeStyle = "#261b12";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 0.72 + (i / 8) * Math.PI * 1.56;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
      ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      ctx.stroke();
    }

    // Trembling indicator needle synced with boiler/bellows heat
    const needleVal = 0.56 + Math.sin(this.time * 4.5) * 0.08 + this.bellowsPower * 0.18 + this.stokeBoost * 0.22;
    const na = Math.PI * 0.72 + Math.min(1, needleVal) * Math.PI * 1.56;
    ctx.strokeStyle = "#1a120e";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(na) * (r - 5), cy + Math.sin(na) * (r - 5));
    ctx.stroke();

    ctx.fillStyle = "#7d4f1c";
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawMechanicalBellows(ctx, nozzleX, nozzleY) {
    // Nozzle attached straight into left flank of central furnace
    const open = (1 - this.bellowsPower) * 28 + 10;
    const backX = nozzleX - 112;

    ctx.save();
    // Brass linkage rod descending from upper gear assembly
    ctx.strokeStyle = "#b58233";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(356, 248);
    ctx.lineTo(backX + 18, nozzleY - open - 12);
    ctx.stroke();

    // Brass nozzle tuyere
    ctx.fillStyle = "#8a5d22";
    ctx.fillRect(nozzleX - 16, nozzleY - 8, 22, 16);

    // Accordion leather pleats
    ctx.fillStyle = "#2b1c15";
    ctx.beginPath();
    ctx.moveTo(nozzleX - 14, nozzleY - 9);
    ctx.lineTo(backX, nozzleY - open);
    ctx.lineTo(backX, nozzleY + open * 0.65);
    ctx.lineTo(nozzleX - 14, nozzleY + 9);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#5c3d2e";
    ctx.lineWidth = 2;
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const px = nozzleX - 14 + (backX - (nozzleX - 14)) * t;
      const top = nozzleY - 9 + (-open + 9) * t;
      const bot = nozzleY + 9 + (open * 0.65 - 9) * t;
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px + (i % 2 ? -5 : 4), (top + bot) * 0.5);
      ctx.lineTo(px, bot);
      ctx.stroke();
    }

    // Upper & lower wooden/brass paddles
    ctx.strokeStyle = "#5c3922";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(nozzleX - 12, nozzleY - 10);
    ctx.lineTo(backX - 12, nozzleY - open - 6);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(nozzleX - 12, nozzleY + 10);
    ctx.lineTo(backX - 12, nozzleY + open * 0.65 + 4);
    ctx.stroke();
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderHangingGantry(ctx, heatLevel) {
    // Gently swaying overhead chain holding a glowing crucible cage near the main forge
    const anchorX = 528;
    const anchorY = 122;
    const sway = Math.sin(this.time * 0.85) * 0.05;
    const len = 166;

    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.rotate(sway);

    // Iron pulley mount
    ctx.fillStyle = "#26232a";
    ctx.fillRect(-12, -8, 24, 14);

    // Chain links
    ctx.strokeStyle = "#3a3640";
    ctx.lineWidth = 3;
    for (let cy = 6; cy < len; cy += 12) {
      ctx.beginPath();
      ctx.ellipse(0, cy, 4, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Suspended brass-iron basket holding a red-hot ingot
    ctx.translate(0, len);
    ctx.fillStyle = "#262228";
    ctx.fillRect(-18, 0, 36, 22);
    ctx.fillStyle = `rgba(255, 148, 36, ${0.8 + heatLevel * 0.15})`;
    ctx.fillRect(-12, 4, 24, 12);
    ctx.strokeStyle = "#191519";
    ctx.lineWidth = 3;
    ctx.strokeRect(-18, 0, 36, 22);
    ctx.strokeRect(-6, 0, 12, 22);

    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderHangingLantern(ctx, anchorX, anchorY, len, heatLevel, phase) {
    const sway = Math.sin(this.time * 1.1 + phase) * 0.065;
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.rotate(sway);

    // Chain
    ctx.strokeStyle = "#2b2830";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, len);
    ctx.stroke();

    // Brass cage lantern housing
    ctx.translate(0, len);
    ctx.fillStyle = "#7a521d";
    ctx.beginPath();
    ctx.moveTo(-14, 6);
    ctx.lineTo(14, 6);
    ctx.lineTo(7, -4);
    ctx.lineTo(-7, -4);
    ctx.closePath();
    ctx.fill();

    // Glowing glass pane
    const glow = ctx.createRadialGradient(0, 18, 2, 0, 18, 20);
    glow.addColorStop(0, "#fff4c2");
    glow.addColorStop(0.55, "#ffb13c");
    glow.addColorStop(1, "rgba(255, 110, 20, 0.35)");
    ctx.fillStyle = glow;
    ctx.fillRect(-10, 6, 20, 24);

    // Cage frame & bottom finial
    ctx.strokeStyle = "#33210b";
    ctx.lineWidth = 2;
    ctx.strokeRect(-10, 6, 20, 24);
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, 30);
    ctx.stroke();
    ctx.fillStyle = "#7a521d";
    ctx.fillRect(-13, 30, 26, 5);

    // Additive halo around lantern
    ctx.globalCompositeOperation = "lighter";
    const halo = ctx.createRadialGradient(0, 18, 2, 0, 18, 128 * (0.92 + heatLevel * 0.1));
    halo.addColorStop(0, "rgba(255, 198, 92, 0.34)");
    halo.addColorStop(0.45, "rgba(255, 114, 24, 0.12)");
    halo.addColorStop(1, "rgba(255, 90, 12, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 18, 128, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderFloorGlowAndCoal(ctx, heatLevel) {
    ctx.save();
    // Warm orange bounce light spilling forward across stone flagstones
    ctx.globalCompositeOperation = "lighter";
    const bounce = ctx.createRadialGradient(640, 608, 24, 640, 622, 340);
    bounce.addColorStop(0, `rgba(255, 134, 34, ${Math.min(0.42, 0.22 * heatLevel)})`);
    bounce.addColorStop(0.45, `rgba(200, 64, 14, ${Math.min(0.24, 0.12 * heatLevel)})`);
    bounce.addColorStop(1, "rgba(180, 40, 8, 0)");
    ctx.fillStyle = bounce;
    ctx.beginPath();
    ctx.ellipse(640, 626, 360, 86, 0, 0, Math.PI * 2);
    ctx.fill();

    // Left furnace floor spill
    const lBounce = ctx.createRadialGradient(188, 608, 12, 188, 620, 170);
    lBounce.addColorStop(0, `rgba(255, 110, 22, ${0.18 * heatLevel})`);
    lBounce.addColorStop(1, "rgba(255, 60, 10, 0)");
    ctx.fillStyle = lBounce;
    ctx.beginPath();
    ctx.ellipse(188, 622, 170, 50, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Glowing embers buried inside the coal heap (x: 464)
    const emberSpots = [
      [446, 594],
      [462, 588],
      [476, 598],
      [454, 602],
      [486, 604],
    ];
    for (let i = 0; i < emberSpots.length; i++) {
      const [ex, ey] = emberSpots[i];
      const p = 0.45 + 0.55 * Math.sin(this.time * 3.8 + i * 1.9);
      ctx.fillStyle = `rgba(255, ${85 + Math.round(p * 110)}, 18, ${0.45 + p * 0.45})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _renderQuenchingTrough(ctx, heatLevel) {
    const x = 768;
    const y = 576;
    const w = 116;
    const h = 62;

    ctx.save();
    // Contact shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + h, w * 0.54, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Heavy iron-bound wooden water basin
    const tGrad = ctx.createLinearGradient(x, y, x + w, y);
    tGrad.addColorStop(0, "#1c120b");
    tGrad.addColorStop(0.5, "#3f2616");
    tGrad.addColorStop(1, "#160e09");
    ctx.fillStyle = tGrad;
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.lineTo(x + w, y + 6);
    ctx.lineTo(x + w - 8, y + h);
    ctx.lineTo(x + 8, y + h);
    ctx.closePath();
    ctx.fill();

    // Iron bands
    ctx.fillStyle = "#222026";
    ctx.fillRect(x + 2, y + 18, w - 4, 6);
    ctx.fillRect(x + 6, y + 44, w - 12, 6);

    // Reflective dark water surface rippling with orange furnace light
    ctx.fillStyle = "#16202b";
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + 8, w * 0.48, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    const ripple = Math.sin(this.time * 4.2) * 3;
    ctx.fillStyle = `rgba(255, 134, 34, ${Math.min(0.65, 0.36 * heatLevel)})`;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.42 + ripple, y + 8, 28, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#523522";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.5, y + 8, w * 0.48, 8, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderHeroAnvilAndBlade(ctx, heatLevel) {
    const ax = 638;
    const baseY = 656;

    ctx.save();
    // Deep grounded contact shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.beginPath();
    ctx.ellipse(ax, baseY + 2, 74, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iron-banded oak stump
    const stumpGrad = ctx.createLinearGradient(ax - 44, 0, ax + 44, 0);
    stumpGrad.addColorStop(0, "#170e09");
    stumpGrad.addColorStop(0.45, "#4a2e1a");
    stumpGrad.addColorStop(1, "#1b100a");
    ctx.fillStyle = stumpGrad;
    ctx.fillRect(ax - 40, baseY - 52, 80, 52);

    ctx.fillStyle = "#232127";
    ctx.fillRect(ax - 42, baseY - 40, 84, 7);
    ctx.fillRect(ax - 42, baseY - 16, 84, 7);

    // Classic horned dark-iron blacksmith anvil
    const anY = baseY - 52;
    const ironGrad = ctx.createLinearGradient(ax, anY - 50, ax, anY);
    ironGrad.addColorStop(0, "#68626b");
    ironGrad.addColorStop(0.28, "#312e36");
    ironGrad.addColorStop(1, "#17151a");
    ctx.fillStyle = ironGrad;

    ctx.beginPath();
    ctx.moveTo(ax - 48, anY); // left foot
    ctx.lineTo(ax - 32, anY - 16);
    ctx.lineTo(ax - 24, anY - 30); // waist
    ctx.lineTo(ax - 68, anY - 40); // pointed horn tip
    ctx.quadraticCurveTo(ax - 52, anY - 52, ax - 28, anY - 52);
    ctx.lineTo(ax + 54, anY - 52); // flat face / heel
    ctx.lineTo(ax + 54, anY - 34);
    ctx.lineTo(ax + 24, anY - 30); // right waist
    ctx.lineTo(ax + 32, anY - 16);
    ctx.lineTo(ax + 48, anY); // right foot
    ctx.closePath();
    ctx.fill();

    // Rim-light glint along top anvil face from furnace behind
    ctx.fillStyle = `rgba(255, 210, 128, ${0.42 + heatLevel * 0.2})`;
    ctx.fillRect(ax - 28, anY - 52, 82, 2.5);

    // Glowing red-hot broadsword blade resting on the anvil face
    const bladeY = anY - 56;
    const glowAmt = Math.min(1, 0.72 + Math.sin(this.time * 4.1) * 0.14 + this.anvilHitFlash * 0.35);

    ctx.save();
    ctx.shadowColor = "#ff6814";
    ctx.shadowBlur = 18 * glowAmt;

    // Blade body
    const bGrad = ctx.createLinearGradient(ax - 56, bladeY, ax + 34, bladeY);
    bGrad.addColorStop(0, "#fff4c2");
    bGrad.addColorStop(0.45, "#ff9929");
    bGrad.addColorStop(0.85, "#c92b0e");
    bGrad.addColorStop(1, "#4a1c12");
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.moveTo(ax - 62, bladeY + 2);
    ctx.lineTo(ax - 44, bladeY - 4);
    ctx.lineTo(ax + 34, bladeY - 3);
    ctx.lineTo(ax + 34, bladeY + 7);
    ctx.lineTo(ax - 44, bladeY + 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Cooling tang & tongs silhouette gripping the sword
    ctx.fillStyle = "#26232a";
    ctx.fillRect(ax + 34, bladeY - 1, 20, 6);
    ctx.strokeStyle = "#1d1a20";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(ax + 50, bladeY + 2);
    ctx.lineTo(ax + 92, bladeY + 12);
    ctx.stroke();

    // Leaning forging hammer propped against right side of stump
    ctx.strokeStyle = "#5e3b22";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ax + 56, baseY - 2);
    ctx.lineTo(ax + 36, baseY - 46);
    ctx.stroke();
    ctx.fillStyle = "#3a3740";
    ctx.fillRect(ax + 24, baseY - 52, 22, 11);

    // Bright impact flash ring when user clicks/stokes the anvil
    if (this.anvilHitFlash > 0.02) {
      ctx.globalCompositeOperation = "lighter";
      const r = 30 + (1 - this.anvilHitFlash) * 70;
      const fGrad = ctx.createRadialGradient(ax - 14, bladeY, 2, ax - 14, bladeY, r);
      fGrad.addColorStop(0, `rgba(255, 244, 194, ${this.anvilHitFlash * 0.7})`);
      fGrad.addColorStop(0.5, `rgba(255, 130, 30, ${this.anvilHitFlash * 0.35})`);
      fGrad.addColorStop(1, "rgba(255, 90, 12, 0)");
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.arc(ax - 14, bladeY, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderSmoke(ctx) {
    ctx.save();
    for (const p of this.smoke) {
      const t = p.life / p.maxLife;
      const fade = Math.sin(t * Math.PI);
      ctx.fillStyle = `rgba(22, 17, 18, ${p.alpha * fade})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderSteam(ctx) {
    ctx.save();
    for (const s of this.steam) {
      const t = s.life / s.maxLife;
      const fade = Math.sin(t * Math.PI);
      const grad = ctx.createRadialGradient(s.x, s.y, s.r * 0.2, s.x, s.y, s.r);
      grad.addColorStop(0, `rgba(218, 210, 202, ${s.alpha * fade})`);
      grad.addColorStop(1, "rgba(180, 172, 166, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderMoonlightRays(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";

    // Left clerestory shaft slanting toward center-left
    const rayL = ctx.createLinearGradient(210, 110, 440, 560);
    rayL.addColorStop(0, "rgba(116, 152, 198, 0.16)");
    rayL.addColorStop(0.55, "rgba(92, 126, 168, 0.055)");
    rayL.addColorStop(1, "rgba(80, 110, 150, 0)");
    ctx.fillStyle = rayL;
    ctx.beginPath();
    ctx.moveTo(168, 108);
    ctx.lineTo(254, 108);
    ctx.lineTo(525, 600);
    ctx.lineTo(295, 600);
    ctx.closePath();
    ctx.fill();

    // Right clerestory shaft slanting toward center-right
    const rayR = ctx.createLinearGradient(1070, 110, 840, 560);
    rayR.addColorStop(0, "rgba(116, 152, 198, 0.15)");
    rayR.addColorStop(0.55, "rgba(92, 126, 168, 0.05)");
    rayR.addColorStop(1, "rgba(80, 110, 150, 0)");
    ctx.fillStyle = rayR;
    ctx.beginPath();
    ctx.moveTo(1026, 108);
    ctx.lineTo(1112, 108);
    ctx.lineTo(975, 600);
    ctx.lineTo(745, 600);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderDustMotes(ctx) {
    ctx.save();
    for (const m of this.motes) {
      const twinkle = 0.65 + 0.35 * Math.sin(this.time * 2.2 + m.phase);
      ctx.fillStyle = `rgba(195, 214, 236, ${m.alpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderEmbers(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const e of this.embers) {
      const t = e.life / e.maxLife;
      const alpha = Math.min(1, t * 4) * (1 - t * t);
      if (alpha <= 0.01) continue;

      // Color cools from bright yellow-gold toward deep crimson
      const g = Math.max(40, Math.round(235 * (1 - t * 0.72) * e.heat));
      const b = Math.max(8, Math.round(140 * Math.pow(1 - t, 2)));

      // Soft warm glow halo
      ctx.fillStyle = `rgba(255, ${g}, ${b}, ${alpha * 0.42})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * 2.6, 0, Math.PI * 2);
      ctx.fill();

      // Elongated glowing spark tail
      ctx.strokeStyle = `rgba(255, ${Math.min(255, g + 40)}, ${Math.min(255, b + 50)}, ${alpha * 0.92})`;
      ctx.lineWidth = Math.max(1.1, e.size * 0.85);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x - e.vx * 0.035, e.y - e.vy * 0.035);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderSparks(ctx) {
    if (this.sparks.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const s of this.sparks) {
      const t = s.life / s.maxLife;
      const alpha = 1 - t;
      ctx.strokeStyle = `rgba(255, ${Math.round(235 - t * 145)}, ${Math.round(170 - t * 150)}, ${alpha})`;
      ctx.lineWidth = s.size;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.045, s.y - s.vy * 0.045);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderAtmosphericLighting(ctx, heatLevel) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Dominant warm radial light wash from the central master furnace
    const mainGlow = ctx.createRadialGradient(640, 520, 26, 640, 490, 470);
    mainGlow.addColorStop(0, `rgba(255, 162, 56, ${Math.min(0.4, 0.25 * heatLevel)})`);
    mainGlow.addColorStop(0.38, `rgba(255, 92, 18, ${Math.min(0.24, 0.14 * heatLevel)})`);
    mainGlow.addColorStop(0.75, "rgba(180, 40, 8, 0.04)");
    mainGlow.addColorStop(1, "rgba(120, 20, 4, 0)");
    ctx.fillStyle = mainGlow;
    ctx.fillRect(0, 0, this.w, this.h);

    // Left smelting furnace halo
    const leftGlow = ctx.createRadialGradient(188, 540, 14, 188, 525, 220);
    leftGlow.addColorStop(0, `rgba(255, 134, 34, ${0.24 * heatLevel})`);
    leftGlow.addColorStop(0.55, "rgba(210, 60, 12, 0.08)");
    leftGlow.addColorStop(1, "rgba(180, 40, 8, 0)");
    ctx.fillStyle = leftGlow;
    ctx.beginPath();
    ctx.arc(188, 525, 220, 0, Math.PI * 2);
    ctx.fill();

    // Right boiler firebox glow
    const rightGlow = ctx.createRadialGradient(1074, 548, 8, 1074, 542, 165);
    rightGlow.addColorStop(0, `rgba(255, 130, 32, ${0.2 * heatLevel})`);
    rightGlow.addColorStop(1, "rgba(180, 40, 8, 0)");
    ctx.fillStyle = rightGlow;
    ctx.beginPath();
    ctx.arc(1074, 542, 165, 0, Math.PI * 2);
    ctx.fill();

    // Subtle warm lantern/wisp aura following user pointer when exploring
    if (this.pointer.active) {
      const pGlow = ctx.createRadialGradient(
        this.pointer.x,
        this.pointer.y,
        4,
        this.pointer.x,
        this.pointer.y,
        118
      );
      pGlow.addColorStop(0, "rgba(255, 204, 112, 0.14)");
      pGlow.addColorStop(0.5, "rgba(255, 118, 28, 0.05)");
      pGlow.addColorStop(1, "rgba(255, 90, 12, 0)");
      ctx.fillStyle = pGlow;
      ctx.beginPath();
      ctx.arc(this.pointer.x, this.pointer.y, 118, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _renderForegroundFraming(ctx) {
    // Swaying silhouetted iron chains hanging from top corners for cinematic depth
    this._drawForegroundChain(ctx, 112, 0, 185, 0.2);
    this._drawForegroundChain(ctx, 1172, 0, 165, 2.4);

    // Cinematic dark gothic edge vignette
    const vig = ctx.createRadialGradient(
      this.w * 0.5,
      this.h * 0.54,
      this.h * 0.34,
      this.w * 0.5,
      this.h * 0.5,
      this.w * 0.66
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(0.75, "rgba(6, 4, 5, 0.28)");
    vig.addColorStop(1, "rgba(4, 2, 3, 0.72)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.w, this.h);
  }

  _drawForegroundChain(ctx, x, y, len, phase) {
    const sway = Math.sin(this.time * 0.75 + phase) * 0.04;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sway);
    ctx.strokeStyle = "rgba(10, 7, 9, 0.9)";
    ctx.lineWidth = 4;
    for (let cy = 6; cy < len; cy += 15) {
      ctx.beginPath();
      ctx.ellipse(0, cy, 5, 8.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderLevel2MachineryAndHazards(ctx, heatLevel) {
    // 1. High-altitude catwalks & crown bridge
    this._drawStepPlatform(ctx, 220, 215, 150, 16);
    this._drawStepPlatform(ctx, 910, 210, 150, 16);
    this._drawStepPlatform(ctx, 540, 128, 200, 14);

    // 2. Moving brass & iron counterweight lift + horizontal shuttle
    for (const mp of this.movingPlatforms) {
      ctx.save();
      // Guide rail
      ctx.strokeStyle = "rgba(212, 166, 82, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mp.baseX + mp.width * 0.5 - mp.ampX, mp.baseY + mp.height * 0.5 - mp.ampY);
      ctx.lineTo(mp.baseX + mp.width * 0.5 + mp.ampX, mp.baseY + mp.height * 0.5 + mp.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving brass platform
      ctx.fillStyle = "#4a3214";
      ctx.fillRect(mp.x, mp.y, mp.width, mp.height);
      ctx.strokeStyle = "#dfaf5c";
      ctx.lineWidth = 2;
      ctx.strokeRect(mp.x, mp.y, mp.width, mp.height);
      ctx.fillStyle = "#ffe8a3";
      ctx.fillRect(mp.x + 2, mp.y + 1, mp.width - 4, 2);
      ctx.restore();
    }

    // 3. Dangerous glowing charcoal pit & molten slag channel
    for (const h of this.hazards) {
      const pulse = 0.7 + 0.3 * Math.sin(this.time * 6 + h.x * 0.05);
      ctx.save();
      const grad = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.height);
      grad.addColorStop(0, `rgba(255, 184, 77, ${0.85 * pulse * heatLevel})`);
      grad.addColorStop(0.5, "rgba(255, 72, 16, 0.92)");
      grad.addColorStop(1, "rgba(92, 12, 6, 0.95)");
      ctx.fillStyle = grad;
      ctx.fillRect(h.x, h.y, h.width, h.height);

      // Glowing charcoal chunks
      ctx.fillStyle = "#2b0d06";
      for (let cx = h.x + 8; cx < h.x + h.width - 8; cx += 16) {
        ctx.beginPath();
        ctx.arc(cx, h.y + 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard border
      ctx.strokeStyle = "#ff6614";
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x, h.y, h.width, h.height);
      ctx.restore();
    }

    // 4. Moving dying charcoal drafts with predictable patrol rails & warning animations
    for (const d of this.charcoalDrafts) {
      const warnPulse = 0.5 + 0.5 * Math.sin(this.time * 8 + d.phase);

      ctx.save();
      // Predictable patrol path telegraph line
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(d.baseX - d.ampX, d.baseY - d.ampY);
      ctx.lineTo(d.baseX + d.ampX, d.baseY + d.ampY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Outer pulsing warning ring
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.35 + warnPulse * 0.55})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius + 6 + warnPulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dark-ash & dying-ember vortex core
      const vGrad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.radius);
      vGrad.addColorStop(0, "rgba(251, 146, 60, 0.85)");
      vGrad.addColorStop(0.5, "rgba(51, 65, 85, 0.78)");
      vGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating draft blades
      ctx.translate(d.x, d.y);
      ctx.rotate(this.time * 4.5 + d.phase);
      ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
};
