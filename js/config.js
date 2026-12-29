/**
 * Global namespace and shared configuration for the Dark Fantasy Blacksmith Workshop.
 * All modules attach to window.GameApp so the project works
 * both over HTTP and when opened directly via file://.
 */
window.GameApp = window.GameApp || {};

window.GameApp.CONFIG = {
  // Logical (virtual) coordinate space used for rendering & game logic
  VIRTUAL_WIDTH: 1280,
  VIRTUAL_HEIGHT: 720,

  // Pixel density cap for crisp rendering without excessive GPU load
  MAX_DPR: 2,

  // Minimum outer margin (px) around the canvas on larger desktop screens
  DESKTOP_PADDING: 18,
  MOBILE_BREAKPOINT: 640,

  // Game loop timing (seconds)
  FIXED_TIMESTEP: 1 / 60,
  MAX_DELTA_TIME: 0.05,

  // Dark fantasy blacksmith color palette
  COLORS: {
    voidDark: "#070506",
    stoneDeep: "#120e10",
    stoneMid: "#221a1c",
    stoneLight: "#362b2c",
    ironDark: "#1b1a1e",
    ironMid: "#343238",
    ironRim: "#6c6a74",
    brassDark: "#4a3214",
    brassMid: "#9c6d2c",
    brassLight: "#dfaf5c",
    brassSpec: "#ffe8a3",
    woodDark: "#1e120b",
    woodMid: "#382215",
    woodLight: "#593822",
    emberWhite: "#fff5c8",
    emberGold: "#ffb84d",
    emberOrange: "#ff6614",
    emberRed: "#b5230e",
    moonlight: "#6f8fb3",
    steamTint: "#998f88",
    smokeTint: "#1c1718",
  },

  // Placeholder asset manifests (add image/audio URLs here as you expand the game)
  ASSETS: {
    images: [],
    audio: [],
  },
};
