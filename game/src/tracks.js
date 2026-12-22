// Track definitions for STACKED!: three circuits sharing one pseudo-3D road
// engine, each with its own curve script, palette, roadside props and sky.
// A curve script is a list of [enter, hold, leave, curve, hill] road pieces.

export const TRACKS = [
  {
    id: 'harbor',
    name: 'Harbor Dusk',
    tagline: 'Cranes, containers and a sinking sun',
    laps: 3,
    sky: ['#2b1d5e', '#7b2d6b', '#e2603f', '#ffb347'],
    sun: '#ffd97a',
    far: '#4a2a63',
    mid: '#33204f',
    groundA: '#8a5a3b',
    groundB: '#7c4f33',
    water: '#274b73',
    roadA: '#4b4257',
    roadB: '#443c50',
    rumbleA: '#e8e3d8',
    rumbleB: '#c73e3a',
    lane: '#ffd97a',
    props: ['palm', 'lamp', 'container', 'crate-stack', 'bunting'],
    fog: 'rgba(226,96,63,',
    script: [
      [25, 25, 25, 0, 0], [30, 30, 30, 2, 12], [25, 25, 25, -3, -8],
      [35, 35, 35, 0, 18], [30, 30, 30, 4, -14], [25, 25, 25, -2, 6],
      [40, 40, 40, 3, 10], [25, 25, 25, 0, -16], [30, 30, 30, -4, 4],
      [25, 25, 25, 1, 0],
    ],
  },
  {
    id: 'canyon',
    name: 'Canyon Noon',
    tagline: 'Red rock, dust and vultures',
    laps: 3,
    sky: ['#3a7bd5', '#7ec8e3', '#cfe8d8', '#f7e3ac'],
    sun: '#fff3c4',
    far: '#b56545',
    mid: '#96503a',
    groundA: '#c98a52',
    groundB: '#bb7c46',
    water: '#c98a52',
    roadA: '#5b4a42',
    roadB: '#534239',
    rumbleA: '#f2e8d5',
    rumbleB: '#b5502f',
    lane: '#f7e3ac',
    props: ['cactus', 'rock', 'sign', 'bones', 'cactus'],
    fog: 'rgba(247,227,172,',
    script: [
      [25, 25, 25, 0, 6], [35, 35, 35, -4, 16], [25, 25, 25, 3, -12],
      [30, 30, 30, 5, 8], [25, 25, 25, 0, -18], [40, 40, 40, -3, 14],
      [25, 25, 25, 2, -6], [35, 35, 35, -5, 10], [25, 25, 25, 0, -4],
      [30, 30, 30, 2, 0],
    ],
  },
  {
    id: 'neon',
    name: 'Neon Night',
    tagline: 'Rain-slick streets under pink signs',
    laps: 3,
    sky: ['#070b26', '#141b4d', '#3b1d63', '#7b2d6b'],
    sun: '#f4f1ff',
    far: '#1c2450',
    mid: '#12173a',
    groundA: '#232946',
    groundB: '#1e2340',
    water: '#141b4d',
    roadA: '#2c2f45',
    roadB: '#272a3f',
    rumbleA: '#37e0d4',
    rumbleB: '#ff4fa3',
    lane: '#37e0d4',
    props: ['neon-sign', 'lamp', 'cone', 'neon-sign', 'billboard'],
    fog: 'rgba(59,29,99,',
    script: [
      [25, 25, 25, 0, 0], [30, 30, 30, 3, 8], [25, 25, 25, -5, -6],
      [35, 35, 35, 2, 14], [25, 25, 25, -3, -12], [40, 40, 40, 5, 6],
      [25, 25, 25, 0, -8], [30, 30, 30, -4, 12], [35, 35, 35, 3, -10],
      [25, 25, 25, 0, 0],
    ],
  },
];

export const RACER_NAMES = [
  'YOU', 'TEAL TERROR', 'MANGO', 'CAPTAIN CRATE', 'PEPPER', 'BISCUIT', 'NOODLE', 'DUCHESS',
];

export const RACER_COLORS = [
  { body: '#e23b3b', dark: '#8f1f24', accent: '#ffd97a', suit: '#7c1d2e', helmet: '#ffd97a' },
  { body: '#1fa8a0', dark: '#0f5f5c', accent: '#f4f1ff', suit: '#123c3a', helmet: '#f4f1ff' },
  { body: '#f59b23', dark: '#9c5c10', accent: '#7b2d6b', suit: '#3b1d63', helmet: '#e23b3b' },
  { body: '#7b4fd0', dark: '#472a80', accent: '#37e0d4', suit: '#f4f1ff', helmet: '#37e0d4' },
  { body: '#3fae4a', dark: '#22662b', accent: '#ffd97a', suit: '#173d1c', helmet: '#f59b23' },
  { body: '#ff6fa5', dark: '#a83a66', accent: '#f4f1ff', suit: '#5e2140', helmet: '#f4f1ff' },
  { body: '#3b7de2', dark: '#214f8f', accent: '#ffb347', suit: '#16294d', helmet: '#ffb347' },
  { body: '#e8e3d8', dark: '#8a8378', accent: '#e23b3b', suit: '#33204f', helmet: '#e23b3b' },
];

// The five item kinds. Crates stack on the kart; the rest are held and fired
// with the item button. Every kind has a distinct silhouette and colour so a
// screenshot reads at a glance.
export const ITEM_KINDS = {
  crate:  { label: 'CRATE',  color: '#f2b234', glow: 'rgba(255,190,60,0.55)' },
  chili:  { label: 'CHILI BOOST', color: '#e23b3b', glow: 'rgba(255,80,60,0.55)' },
  oil:    { label: 'OIL SLICK', color: '#3b3f5e', glow: 'rgba(90,100,180,0.55)' },
  spring: { label: 'SPRING HOP', color: '#37e0d4', glow: 'rgba(55,224,212,0.55)' },
  magnet: { label: 'MAGNET', color: '#ff4fa3', glow: 'rgba(255,79,163,0.55)' },
};
