/**
 * Initial Loading Screen & Asset Preloader
 *
 * Runs startup tasks and preloads any images/audio listed in CONFIG.ASSETS,
 * updating the progress bar smoothly before fading out the loading screen.
 */
window.GameApp = window.GameApp || {};

window.GameApp.Loader = class Loader {
  constructor(config) {
    this.config = config;
    this.screenEl = document.getElementById("loading-screen");
    this.fillEl = document.getElementById("loading-fill");
    this.statusEl = document.getElementById("loading-status");
    this.percentEl = document.getElementById("loading-percent");
    this.progressBarEl = document.getElementById("loading-progressbar");

    this.loadedImages = new Map();
    this.loadedAudio = new Map();
  }

  setProgress(fraction, message) {
    const clamped = Math.max(0, Math.min(1, fraction));
    const percent = Math.round(clamped * 100);

    if (this.fillEl) this.fillEl.style.width = `${percent}%`;
    if (this.percentEl) this.percentEl.textContent = `${percent}%`;
    if (this.statusEl && message) this.statusEl.textContent = message;
    if (this.progressBarEl) {
      this.progressBarEl.setAttribute("aria-valuenow", String(percent));
    }
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  preloadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.loadedImages.set(src, img);
        resolve(img);
      };
      img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
      img.src = src;
    });
  }

  preloadAudio(src) {
    return new Promise((resolve, reject) => {
      const audio = new Audio();
      audio.oncanplaythrough = () => {
        this.loadedAudio.set(src, audio);
        resolve(audio);
      };
      audio.onerror = () => reject(new Error(`Failed to load audio: ${src}`));
      audio.src = src;
      audio.load();
    });
  }

  /**
   * Execute staged initialization and preload configured assets.
   * Accepts an optional onStage hook for custom setup steps.
   */
  async load(steps = []) {
    const images = this.config.ASSETS.images || [];
    const audio = this.config.ASSETS.audio || [];
    const totalTasks = Math.max(1, steps.length + images.length + audio.length);
    let completed = 0;

    const advance = (label) => {
      completed += 1;
      this.setProgress(completed / totalTasks, label);
    };

    this.setProgress(0, "Initializing engine...");
    await this.delay(180);

    for (const step of steps) {
      this.setProgress(completed / totalTasks, step.label);
      if (typeof step.run === "function") {
        await step.run();
      }
      await this.delay(step.delayMs ?? 260);
      advance(step.label);
    }

    for (const src of images) {
      await this.preloadImage(src);
      advance(`Loaded image: ${src.split("/").pop()}`);
    }

    for (const src of audio) {
      await this.preloadAudio(src);
      advance(`Loaded audio: ${src.split("/").pop()}`);
    }

    this.setProgress(1, "Ready!");
    await this.delay(280);
  }

  hide() {
    if (!this.screenEl) return Promise.resolve();

    return new Promise((resolve) => {
      this.screenEl.classList.add("fade-out");
      window.setTimeout(() => {
        this.screenEl.style.display = "none";
        resolve();
      }, 480);
    });
  }
};
