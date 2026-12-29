/**
 * Responsive HTML5 Canvas Manager
 *
 * Maintains a fixed virtual resolution (e.g. 1280x720) scaled cleanly
 * to fit any viewport while honoring devicePixelRatio for sharp output.
 */
window.GameApp = window.GameApp || {};

window.GameApp.CanvasManager = class CanvasManager {
  constructor(canvasId, config) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) {
      throw new Error(`Canvas element "#${canvasId}" not found.`);
    }

    this.ctx = this.canvas.getContext("2d", { alpha: false });
    this.config = config;
    this.virtualWidth = config.VIRTUAL_WIDTH;
    this.virtualHeight = config.VIRTUAL_HEIGHT;
    this.aspectRatio = this.virtualWidth / this.virtualHeight;

    this.displayWidth = this.virtualWidth;
    this.displayHeight = this.virtualHeight;
    this.scale = 1;
    this.dpr = 1;

    this.onResizeCallbacks = [];
    this._boundResize = () => this.resize();
    this._rafResizeId = null;

    this.resize(true);
    window.addEventListener("resize", this._boundResize);
    window.addEventListener("orientationchange", this._boundResize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", this._boundResize);
    }
  }

  /**
   * Register a callback invoked after every canvas resize.
   * Receives { displayWidth, displayHeight, dpr, scale }.
   */
  onResize(callback) {
    if (typeof callback === "function") {
      this.onResizeCallbacks.push(callback);
    }
  }

  /**
   * Recompute canvas CSS dimensions and DPR-scaled backing store.
   * Pass immediate = true to apply synchronously on startup.
   */
  resize(immediate = false) {
    const apply = () => {
      this._rafResizeId = null;

      const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
      const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      const padding = vw <= this.config.MOBILE_BREAKPOINT ? 0 : this.config.DESKTOP_PADDING * 2;

      const availW = Math.max(200, vw - padding);
      const availH = Math.max(150, vh - padding);

      let width = availW;
      let height = width / this.aspectRatio;

      if (height > availH) {
        height = availH;
        width = height * this.aspectRatio;
      }

      this.displayWidth = Math.round(width);
      this.displayHeight = Math.round(height);
      this.dpr = Math.min(window.devicePixelRatio || 1, this.config.MAX_DPR);

      // Backing buffer matches CSS size * DPR for razor-sharp rendering
      this.canvas.width = Math.round(this.displayWidth * this.dpr);
      this.canvas.height = Math.round(this.displayHeight * this.dpr);
      this.canvas.style.width = `${this.displayWidth}px`;
      this.canvas.style.height = `${this.displayHeight}px`;

      this.scale = this.displayWidth / this.virtualWidth;

      // Reset transform so drawing code always uses virtual coordinates
      this.applyVirtualTransform();

      const info = this.getInfo();
      for (const cb of this.onResizeCallbacks) {
        cb(info);
      }
    };

    if (this._rafResizeId !== null) {
      cancelAnimationFrame(this._rafResizeId);
      this._rafResizeId = null;
    }

    if (immediate) {
      apply();
    } else {
      this._rafResizeId = requestAnimationFrame(apply);
    }
  }

  /**
   * Reset canvas transform to map virtual coordinates onto the DPR backing store.
   */
  applyVirtualTransform() {
    const scaleX = this.canvas.width / this.virtualWidth;
    const scaleY = this.canvas.height / this.virtualHeight;
    this.ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  }

  /**
   * Convert a pointer event's client coordinates into virtual canvas coordinates.
   */
  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * this.virtualWidth;
    const y = ((clientY - rect.top) / rect.height) * this.virtualHeight;
    return { x, y };
  }

  getInfo() {
    return {
      virtualWidth: this.virtualWidth,
      virtualHeight: this.virtualHeight,
      displayWidth: this.displayWidth,
      displayHeight: this.displayHeight,
      dpr: this.dpr,
      scale: this.scale,
    };
  }

  destroy() {
    window.removeEventListener("resize", this._boundResize);
    window.removeEventListener("orientationchange", this._boundResize);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener("resize", this._boundResize);
    }
    if (this._rafResizeId !== null) {
      cancelAnimationFrame(this._rafResizeId);
    }
  }
};
