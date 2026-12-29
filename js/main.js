/**
 * Application Bootstrap
 *
 * Connects the responsive canvas, loading screen, HUD controls, and game loop.
 */
(function bootstrap() {
  const { CONFIG, CanvasManager, Loader, Game } = window.GameApp;

  const hudEl = document.getElementById("hud");
  const hudFpsEl = document.getElementById("hud-fps");
  const hudResEl = document.getElementById("hud-res");
  const hudDprEl = document.getElementById("hud-dpr");
  const titleOverlayEl = document.getElementById("title-overlay");
  const pauseOverlayEl = document.getElementById("pause-overlay");
  const btnStart = document.getElementById("btn-start");
  const btnPause = document.getElementById("btn-pause");
  const btnResume = document.getElementById("btn-resume");

  let canvasManager;
  let game;
  const loader = new Loader(CONFIG);

  const updateResolutionHud = (info) => {
    if (hudResEl) {
      hudResEl.textContent = `${info.displayWidth}×${info.displayHeight}`;
    }
    if (hudDprEl) {
      hudDprEl.textContent = `DPR: ${info.dpr.toFixed(info.dpr % 1 === 0 ? 0 : 1)}`;
    }
  };

  const syncUiToState = (state) => {
    titleOverlayEl.classList.toggle("hidden", state !== "ready");
    pauseOverlayEl.classList.toggle("hidden", state !== "paused");
    hudEl.classList.toggle("hidden", state === "loading");

    if (btnPause) {
      btnPause.textContent = state === "paused" ? "Resume" : "Pause";
      btnPause.classList.toggle("hidden", state === "ready");
    }
  };

  async function init() {
    try {
      await loader.load([
        {
          label: "Configuring HTML5 Canvas...",
          delayMs: 280,
          run: () => {
            canvasManager = new CanvasManager("game-canvas", CONFIG);
            canvasManager.onResize(updateResolutionHud);
            updateResolutionHud(canvasManager.getInfo());
          },
        },
        {
          label: "Setting up responsive viewport...",
          delayMs: 280,
        },
        {
          label: "Initializing game loop...",
          delayMs: 320,
          run: () => {
            game = new Game(canvasManager, CONFIG);
            game.onStateChange = syncUiToState;
            game.onFpsUpdate = (fps) => {
              if (hudFpsEl) hudFpsEl.textContent = `FPS: ${fps}`;
            };

            btnStart.addEventListener("click", () => game.start());
            btnPause.addEventListener("click", () => game.togglePause());
            btnResume.addEventListener("click", () => game.resume());
          },
        },
        {
          label: "Preparing scene...",
          delayMs: 260,
          run: () => {
            game.boot();
          },
        },
      ]);

      await loader.hide();
      syncUiToState(game.state);
    } catch (error) {
      console.error("Game initialization failed:", error);
      loader.setProgress(0, `Error: ${error.message}`);
    }
  }

  window.addEventListener("DOMContentLoaded", init);
})();
