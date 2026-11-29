// Sandbox Forge configuration: the yard, the physics constants, the gravity presets and the
// catalogue of tools and part materials the player can build with. Everything tunable lives
// here so the rest of the game reads numbers instead of inventing them.

export const VIEW = { width: 1280, height: 800 };
export const GROUND_Y = 736;
export const PIXELS_PER_METER = 50;

export const STEP = 1 / 60;
export const SUBSTEPS = 2;
export const VELOCITY_ITERATIONS = 11;
export const SLOP = 2.0;
export const BAUMGARTE = 0.12;
export const RESTITUTION_VELOCITY = 170;
export const SLEEP_SPEED = 16;
export const SLEEP_ANGULAR = 0.09;
export const SLEEP_TIME = 0.45;
export const MAX_BODIES = 220;

export const GRAVITIES = [
  { name: 'Moon', value: 260 },
  { name: 'Earth', value: 1500 },
  { name: 'Jupiter', value: 3300 },
];

export const MATERIALS = {
  wood: { density: 0.9, friction: 0.55, restitution: 0.08, hue: '#b57e46' },
  crate: { density: 0.8, friction: 0.6, restitution: 0.06, hue: '#c99a58' },
  metal: { density: 2.4, friction: 0.35, restitution: 0.18, hue: '#8fa3b8' },
  rubber: { density: 0.7, friction: 0.9, restitution: 0.72, hue: '#e2543e' },
  stone: { density: 2.0, friction: 0.8, restitution: 0.05, hue: '#9a958c' },
  gold: { density: 1.6, friction: 0.45, restitution: 0.12, hue: '#f2b63c' },
};

// The build toolbar, left to right in the panel. key is the keyboard shortcut, label the
// caption under the icon, hint the one-line help shown at the bottom of the screen.
export const TOOLS = [
  { id: 'drag', key: 'V', label: 'Grab', hint: 'Drag a part to move it — flick and let go to fling it.' },
  { id: 'box', key: '1', label: 'Crate', hint: 'Click or drag to place a wooden crate.' },
  { id: 'plank', key: '2', label: 'Plank', hint: 'Drag to stretch a plank between two points.' },
  { id: 'ball', key: '3', label: 'Ball', hint: 'Click to drop a bouncy rubber ball.' },
  { id: 'wheel', key: '4', label: 'Wheel', hint: 'Click a part to axle a wheel onto it, or the ground for a loose wheel.' },
  { id: 'tri', key: '5', label: 'Wedge', hint: 'Click to place a stone wedge. Press T while placing to flip it.' },
  { id: 'beam', key: '6', label: 'Beam', hint: 'Drag to fix a steel beam in place — it never moves.' },
  { id: 'tnt', key: '7', label: 'TNT', hint: 'Click to place TNT. Click placed TNT with the Fuse tool — or drop it hard — to blow it up.' },
  { id: 'balloon', key: '8', label: 'Balloon', hint: 'Click a part to tie a balloon to it and lift it. Click the sky for a free balloon.' },
  { id: 'thruster', key: '9', label: 'Rocket', hint: 'Click a part to bolt on a rocket. Press T to aim it. Hold SPACE (or the Engines button) to fire all rockets.' },
  { id: 'pin', key: 'Q', label: 'Pin', hint: 'Click two parts (or a part and the world) to pin them with an axle.' },
  { id: 'rope', key: 'W', label: 'Rope', hint: 'Click two parts to join them with a rope that can only pull.' },
  { id: 'spring', key: 'E', label: 'Spring', hint: 'Click two parts to join them with a bouncy spring.' },
  { id: 'glue', key: 'R', label: 'Glue', hint: 'Click two parts to weld them rigidly together.' },
  { id: 'fuse', key: 'F', label: 'Fuse', hint: 'Click TNT to light it. Click anything else to poke it.' },
  { id: 'freeze', key: 'X', label: 'Freeze', hint: 'Click a part to freeze it in mid-air, or unfreeze it.' },
  { id: 'erase', key: 'Z', label: 'Erase', hint: 'Click or sweep to remove parts and joints.' },
];

export const BALLOON_COLORS = ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#c77dff', '#ff8c42'];
