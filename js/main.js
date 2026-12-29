/**
 * Application Bootstrap
 *
 * Connects the responsive canvas, loading screen, HUD telemetry,
 * Central Cinder-Health Astrolabe panel, keyboard/mouse controls, and workshop loop.
 */
(function bootstrap() {
  const { CONFIG, CanvasManager, Loader, Game } = window.GameApp;

  const hudEl = document.getElementById("hud");
  const hudFpsEl = document.getElementById("hud-fps");
  const hudLevelBadgeEl = document.getElementById("hud-level-badge");
  const hudPlayerEl = document.getElementById("hud-player");
  const hudGravityEl = document.getElementById("hud-gravity");
  const hudActionsEl = document.getElementById("hud-actions");
  const hudAstrolabeEl = document.getElementById("hud-astrolabe");
  const hudDawnEl = document.getElementById("hud-dawn");
  const hudControlsEl = document.getElementById("hud-controls");
  const introBannerEl = document.getElementById("intro-banner");
  const astrolabePanelEl = document.getElementById("astrolabe-panel");
  const titleOverlayEl = document.getElementById("title-overlay");
  const instructionsOverlayEl = document.getElementById("instructions-overlay");
  const pauseOverlayEl = document.getElementById("pause-overlay");
  const victoryOverlayEl = document.getElementById("victory-overlay");
  const defeatOverlayEl = document.getElementById("defeat-overlay");
  const victoryStatsEl = document.getElementById("victory-stats");
  const defeatReasonEl = document.getElementById("defeat-reason");

  // Astrolabe panel elements
  const apPuzzleNameEl = document.getElementById("ap-puzzle-name");
  const apResonancesEl = document.getElementById("ap-resonances");
  const apProgressPipsEl = document.getElementById("ap-progress-pips");
  const apHealthBarEl = document.getElementById("ap-health-bar");
  const apHealthFillEl = document.getElementById("ap-health-fill");
  const apHealthTextEl = document.getElementById("ap-health-text");
  const apOuterDotEl = document.getElementById("ap-outer-dot");
  const apInnerDotEl = document.getElementById("ap-inner-dot");
  const apOuterPosEl = document.getElementById("ap-outer-pos");
  const apOuterTgtEl = document.getElementById("ap-outer-tgt");
  const apInnerPosEl = document.getElementById("ap-inner-pos");
  const apInnerTgtEl = document.getElementById("ap-inner-tgt");
  const btnOuterCCW = document.getElementById("btn-outer-ccw");
  const btnOuterCW = document.getElementById("btn-outer-cw");
  const btnInnerCCW = document.getElementById("btn-inner-ccw");
  const btnInnerCW = document.getElementById("btn-inner-cw");
  const btnVerifyBearing = document.getElementById("btn-verify-bearing");
  const btnNewTarget = document.getElementById("btn-new-target");

  const btnStart = document.getElementById("btn-start");
  const btnStartL2 = document.getElementById("btn-start-l2");
  const btnInstructions = document.getElementById("btn-instructions");
  const btnInstBack = document.getElementById("btn-inst-back");
  const btnLevel = document.getElementById("btn-level");
  const btnMute = document.getElementById("btn-mute");
  const btnDebug = document.getElementById("btn-debug");
  const btnRestart = document.getElementById("btn-restart");
  const btnPause = document.getElementById("btn-pause");
  const btnResume = document.getElementById("btn-resume");
  const btnPauseRestart = document.getElementById("btn-pause-restart");
  const btnPauseMenu = document.getElementById("btn-pause-menu");
  const btnVictoryNext = document.getElementById("btn-victory-next");
  const btnVictoryRestart = document.getElementById("btn-victory-restart");
  const btnVictoryMenu = document.getElementById("btn-victory-menu");
  const btnDefeatRestart = document.getElementById("btn-defeat-restart");
  const btnDefeatMenu = document.getElementById("btn-defeat-menu");

  // Clickable on-screen controls for mouse & touch players
  const ctrlLeft = document.getElementById("ctrl-left");
  const ctrlRight = document.getElementById("ctrl-right");
  const ctrlJump = document.getElementById("ctrl-jump");
  const ctrlInteract = document.getElementById("ctrl-interact");
  const ctrlRestart = document.getElementById("ctrl-restart");

  let canvasManager;
  let game;
  const loader = new Loader(CONFIG);

  const syncUiToState = (state) => {
    titleOverlayEl.classList.toggle("hidden", state !== "ready");
    if (instructionsOverlayEl) instructionsOverlayEl.classList.add("hidden");
    pauseOverlayEl.classList.toggle("hidden", state !== "paused");
    if (victoryOverlayEl) victoryOverlayEl.classList.toggle("hidden", state !== "victory");
    if (defeatOverlayEl) defeatOverlayEl.classList.toggle("hidden", state !== "defeat");
    hudEl.classList.toggle("hidden", state === "loading");

    if (state === "victory" && victoryStatsEl && game) {
      const a = game.workshop.astrolabe.getTelemetry();
      const mins = Math.floor(game.dawnTimeRemaining / 60);
      const secs = String(Math.ceil(game.dawnTimeRemaining % 60)).padStart(2, "0");
      victoryStatsEl.textContent = `Level ${game.workshop.level} Complete! Cinder ${a.health}% • ${game.validActionCount} Actions • Dawn Left 0${mins}:${secs}`;
      if (btnVictoryNext) {
        btnVictoryNext.classList.toggle("hidden", game.workshop.level === 2);
      }
    }
    if (state === "defeat" && defeatReasonEl && game) {
      defeatReasonEl.textContent = game.defeatReason || "Dawn broke before the star bearings were triangulated.";
    }

    if (hudControlsEl) {
      hudControlsEl.classList.toggle("hidden", state !== "playing");
    }
    if (introBannerEl) {
      introBannerEl.classList.toggle("hidden", state !== "playing");
    }
    if (astrolabePanelEl) {
      astrolabePanelEl.classList.toggle("hidden", state !== "playing");
    }
    if (btnPause) {
      btnPause.textContent = state === "paused" ? "Resume" : "Pause";
      btnPause.classList.toggle("hidden", state === "ready");
    }
    if (btnRestart) {
      btnRestart.classList.toggle("hidden", state === "ready");
    }
    if (btnDebug) {
      btnDebug.classList.toggle("hidden", state !== "playing");
    }
    if (hudPlayerEl) {
      hudPlayerEl.classList.toggle("hidden", state === "ready");
    }
    if (hudGravityEl) {
      hudGravityEl.classList.toggle("hidden", state === "ready");
    }
    if (hudActionsEl) {
      hudActionsEl.classList.toggle("hidden", state === "ready");
    }
    if (hudDawnEl) {
      hudDawnEl.classList.toggle("hidden", state === "ready");
    }
    if (hudAstrolabeEl) {
      hudAstrolabeEl.classList.toggle("hidden", state === "ready");
    }
  };

  function bindHoldAction(btn, onChange) {
    if (!btn) return;
    const press = (e) => {
      e.preventDefault();
      btn.classList.add("pressed");
      if (game) onChange(true);
    };
    const release = () => {
      btn.classList.remove("pressed");
      if (game) onChange(false);
    };
    btn.addEventListener("pointerdown", press);
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointerleave", release);
    btn.addEventListener("pointercancel", release);
  }

  function updateAstrolabeHud(a, p = null) {
    if (!a) return;
    if (apPuzzleNameEl && a.puzzleName) {
      const gLabels = ["DOWN", "LEFT", "UP", "RIGHT"];
      const reqG = p && p.level === 2 ? ` • G:${gLabels[a.reqGravity ?? 0]}` : "";
      apPuzzleNameEl.textContent = `${a.puzzleNumber}. ${a.puzzleName}${reqG}`;
    }
    if (hudAstrolabeEl) {
      const total = a.totalPuzzles || 5;
      hudAstrolabeEl.textContent = a.locked
        ? `Puzzle: ${a.puzzlesSolved}/${total} • ALIGNED`
        : `Puzzle: ${a.puzzlesSolved}/${total} • Cinder ${a.health}%`;
      hudAstrolabeEl.classList.toggle("aligned", a.locked);
    }
    if (apResonancesEl) {
      const total = a.totalPuzzles || 5;
      apResonancesEl.textContent = `${a.puzzlesSolved}/${total}`;
    }
    if (apProgressPipsEl) {
      const pips = apProgressPipsEl.querySelectorAll(".ap-pip");
      const solvedInCycle = a.puzzlesSolved > 0 && a.puzzlesSolved % pips.length === 0 ? pips.length : a.puzzlesSolved % pips.length;
      pips.forEach((pip, idx) => {
        pip.classList.toggle("solved", idx < solvedInCycle);
      });
    }
    if (apHealthFillEl) {
      apHealthFillEl.style.width = `${a.health}%`;
      apHealthFillEl.classList.toggle("locked", a.locked);
    }
    if (apHealthTextEl) {
      apHealthTextEl.textContent = a.locked ? `RESONANT ${a.health}%` : `CINDER ${a.health}%`;
    }
    if (apHealthBarEl) {
      apHealthBarEl.setAttribute("aria-valuenow", String(a.health));
    }
    if (apOuterDotEl) apOuterDotEl.classList.toggle("aligned", a.outerAligned);
    if (apInnerDotEl) apInnerDotEl.classList.toggle("aligned", a.innerAligned);
    if (apOuterPosEl) apOuterPosEl.textContent = `${a.outerAngle}°`;
    if (apOuterTgtEl) apOuterTgtEl.textContent = a.outerAligned ? "✓" : `/ ${a.outerTarget}°`;
    if (apInnerPosEl) apInnerPosEl.textContent = `${a.innerAngle}°`;
    if (apInnerTgtEl) apInnerTgtEl.textContent = a.innerAligned ? "✓" : `/ ${a.innerTarget}°`;
  }

  async function init() {
    try {
      await loader.load([
        {
          label: "Configuring HTML5 Canvas...",
          delayMs: 220,
          run: () => {
            canvasManager = new CanvasManager("game-canvas", CONFIG);
          },
        },
        {
          label: "Carving stonework & wooden platforms...",
          delayMs: 240,
        },
        {
          label: "Calibrating Central Cinder-Health Astrolabe...",
          delayMs: 280,
          run: () => {
            game = new Game(canvasManager, CONFIG);
            game.onStateChange = syncUiToState;
            game.onFpsUpdate = (fps) => {
              if (hudFpsEl) hudFpsEl.textContent = `FPS: ${fps}`;
            };
            game.onPlayerUpdate = (p) => {
              if (hudLevelBadgeEl && p.level) {
                hudLevelBadgeEl.textContent = `LVL ${p.level}`;
              }
              if (hudPlayerEl) {
                hudPlayerEl.textContent = `${p.animation.toUpperCase()} • ${p.x},${p.y}`;
              }
              if (hudGravityEl && p.gravityName) {
                hudGravityEl.textContent = `Gravity: ${p.gravityName}`;
              }
              if (hudActionsEl && typeof p.validActionCount === "number") {
                hudActionsEl.textContent = `Actions: ${p.validActionCount} (${p.actionsUntilShift} left)`;
              }
              if (hudDawnEl && typeof p.dawnTimeRemaining === "number") {
                const mins = Math.floor(p.dawnTimeRemaining / 60);
                const secs = String(p.dawnTimeRemaining % 60).padStart(2, "0");
                hudDawnEl.textContent = `Dawn: 0${mins}:${secs}`;
                hudDawnEl.classList.toggle("urgent", p.dawnTimeRemaining <= 30);
              }
              if (introBannerEl && p.introText) {
                introBannerEl.textContent = p.introText;
                introBannerEl.classList.toggle("complete", p.introStep >= 3);
              }
              updateAstrolabeHud(p.astrolabe, p);
              if (btnDebug) {
                btnDebug.classList.toggle("active", p.showDebug);
              }
              if (btnMute) {
                btnMute.textContent = p.muted ? "Sound: OFF" : "Sound: ON";
              }
              if (btnLevel) {
                btnLevel.textContent = p.level === 2 ? "Level 2: Foundry" : "Level 1: Intro";
                btnLevel.classList.toggle("active", p.level === 2);
              }
            };

            btnStart.addEventListener("click", () => game.start(1));
            btnStartL2.addEventListener("click", () => game.start(2));
            btnInstructions.addEventListener("click", () => {
              titleOverlayEl.classList.add("hidden");
              instructionsOverlayEl.classList.remove("hidden");
            });
            btnInstBack.addEventListener("click", () => {
              instructionsOverlayEl.classList.add("hidden");
              titleOverlayEl.classList.remove("hidden");
            });
            btnPauseMenu.addEventListener("click", () => game.goToMenu());
            btnVictoryNext.addEventListener("click", () => game.setLevel(2));
            btnVictoryRestart.addEventListener("click", () => game.restart());
            btnVictoryMenu.addEventListener("click", () => game.goToMenu());
            btnDefeatRestart.addEventListener("click", () => game.restart());
            btnDefeatMenu.addEventListener("click", () => game.goToMenu());
            btnLevel.addEventListener("click", () => {
              const lvl = game.toggleLevel();
              btnLevel.textContent = lvl === 2 ? "Level 2: Foundry" : "Level 1: Intro";
              btnLevel.classList.toggle("active", lvl === 2);
            });
            btnMute.addEventListener("click", () => {
              const muted = game.toggleMute();
              btnMute.textContent = muted ? "Sound: OFF" : "Sound: ON";
            });
            btnRestart.addEventListener("click", () => game.restart());
            btnPauseRestart.addEventListener("click", () => game.restart());
            btnDebug.addEventListener("click", () => {
              const active = game.toggleDebug();
              btnDebug.classList.toggle("active", active);
            });
            btnPause.addEventListener("click", () => game.togglePause());
            btnResume.addEventListener("click", () => game.resume());

            // Wire Astrolabe ring rotation buttons & New Target
            bindHoldAction(btnOuterCCW, (active) => game.setRingButton("outer", -1, active));
            bindHoldAction(btnOuterCW, (active) => game.setRingButton("outer", 1, active));
            bindHoldAction(btnInnerCCW, (active) => game.setRingButton("inner", -1, active));
            bindHoldAction(btnInnerCW, (active) => game.setRingButton("inner", 1, active));
            btnVerifyBearing.addEventListener("click", () => game.verifyBearing());
            btnNewTarget.addEventListener("click", () => game.interactWithAstrolabe());

            // Wire interactive bottom controls bar
            bindHoldAction(ctrlLeft, (active) => game.setVirtualDirection("left", active));
            bindHoldAction(ctrlRight, (active) => game.setVirtualDirection("right", active));
            ctrlJump.addEventListener("click", () => game.jump(false));
            ctrlInteract.addEventListener("click", () => {
              if (game.activeInteractable) {
                game.triggerInteraction();
              } else {
                game.interactWithAstrolabe();
              }
            });
            ctrlRestart.addEventListener("click", () => game.restart());
          },
        },
        {
          label: "Kindling embers & atmospheric lighting...",
          delayMs: 240,
          run: () => {
            game.boot();
          },
        },
      ]);

      await loader.hide();
      syncUiToState(game.state);
    } catch (error) {
      console.error("Workshop initialization failed:", error);
      loader.setProgress(0, `Error: ${error.message}`);
    }
  }

  window.addEventListener("DOMContentLoaded", init);
})();
