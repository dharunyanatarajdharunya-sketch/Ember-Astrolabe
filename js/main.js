/**
 * Application Bootstrap
 *
 * Connects the responsive canvas, loading screen, HUD telemetry, player controls, and workshop loop.
 */
(function bootstrap() {
  const { CONFIG, CanvasManager, Loader, Game } = window.GameApp;

  const hudEl = document.getElementById("hud");
  const hudFpsEl = document.getElementById("hud-fps");
  const hudResEl = document.getElementById("hud-res");
  const hudPlayerEl = document.getElementById("hud-player");
  const hudControlsEl = document.getElementById("hud-controls");
  const titleOverlayEl = document.getElementById("title-overlay");
  const pauseOverlayEl = document.getElementById("pause-overlay");
  const btnStart = document.getElementById("btn-start");
  const btnStoke = document.getElementById("btn-stoke");
  const btnDebug = document.getElementById("btn-debug");
  const btnPause = document.getElementById("btn-pause");
  const btnResume = document.getElementById("btn-resume");

  let canvasManager;
  let game;
  const loader = new Loader(CONFIG);

  const updateResolutionHud = (info) => {
    if (hudResEl) {
      hudResEl.textContent = `${info.displayWidth}×${info.displayHeight}`;
    }
  };

  const syncUiToState = (state) => {
    titleOverlayEl.classList.toggle("hidden", state !== "ready");
    pauseOverlayEl.classList.toggle("hidden", state !== "paused");
    hudEl.classList.toggle("hidden", state === "loading");
    if (hudControlsEl) {
      hudControlsEl.classList.toggle("hidden", state !== "playing");
    }

    if (btnPause) {
      btnPause.textContent = state === "paused" ? "Resume" : "Pause";
      btnPause.classList.toggle("hidden", state === "ready");
    }
    if (btnStoke) {
      btnStoke.classList.toggle("hidden", state !== "playing");
    }
    if (btnDebug) {
      btnDebug.classList.toggle("hidden", state !== "playing");
    }
    if (hudPlayerEl) {
      hudPlayerEl.classList.toggle("hidden", state === "ready");
    }
  };

  async function init() {
    try {
      await loader.load([
        {
          label: "Configuring HTML5 Canvas...",
          delayMs: 220,
          run: () => {
            canvasManager = new CanvasManager("game-canvas", CONFIG);
            canvasManager.onResize(updateResolutionHud);
            updateResolutionHud(canvasManager.getInfo());
          },
        },
        {
          label: "Carving stonework & wooden platforms...",
          delayMs: 240,
        },
        {
          label: "Assembling furnaces, brass gears & player rig...",
          delayMs: 280,
          run: () => {
            game = new Game(canvasManager, CONFIG);
            game.onStateChange = syncUiToState;
            game.onFpsUpdate = (fps) => {
              if (hudFpsEl) hudFpsEl.textContent = `FPS: ${fps}`;
            };
            game.onPlayerUpdate = (p) => {
              if (hudPlayerEl) {
                hudPlayerEl.textContent = `${p.animation.toUpperCase()} • ${p.x},${p.y} • ${p.speed}px/s`;
              }
              if (btnDebug) {
                btnDebug.classList.toggle("active", p.showDebug);
              }
            };

            btnStart.addEventListener("click", () => game.start());
            btnStoke.addEventListener("click", () => game.stokeForge());
            btnDebug.addEventListener("click", () => {
              const active = game.toggleDebug();
              btnDebug.classList.toggle("active", active);
            });
            btnPause.addEventListener("click", () => game.togglePause());
            btnResume.addEventListener("click", () => game.resume());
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
