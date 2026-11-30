// Machine illustrations: our own simple line drawings, one per machine type (catalog `image.key`).
// No manufacturer images or logos (see README, "Images").
//
// Only generic placeholders exist so far. To add a real drawing, add an entry to DRAWINGS
// with the catalog key (e.g. 'leg-press') and an SVG body for a 64×64 viewBox, stroked with currentColor.

const wrap = (body, label) =>
  `<svg viewBox="0 0 64 64" role="img" aria-label="${label}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const GENERIC = {
  // Selectorized machine: frame, weight stack with pin, seat.
  stack: `<path d="M10 56V10h18v46"/><rect x="14" y="30" width="10" height="22" rx="1"/><path d="M14 35.5h10M14 41h10M14 46.5h10"/><path d="M19 14v16"/><circle cx="26" cy="41" r="1.6" fill="currentColor"/><path d="M28 14h14l8 8"/><path d="M36 56V44h16"/><path d="M40 44V30"/>`,
  // Plate-loaded: barbell plate on a sleeve.
  plate: `<circle cx="28" cy="32" r="18"/><circle cx="28" cy="32" r="11"/><circle cx="28" cy="32" r="3"/><path d="M31 32h25"/><path d="M50 27v10"/>`,
  // Cable station: pulley, cable, handle.
  cable: `<path d="M12 56V8h40v48"/><circle cx="32" cy="14" r="4"/><path d="M32 18v24"/><path d="M24 46h16"/><path d="M26 42h12"/><path d="M8 56h48"/>`,
  // Cardio: heart with a pulse line.
  cardio: `<path d="M32 52S10 39 10 24a11 11 0 0 1 22-3 11 11 0 0 1 22 3c0 15-22 28-22 28z"/><path d="M14 32h10l4-7 5 13 4-6h13"/>`,
};

// Real per-type drawings go here, keyed by catalog image.key.
const DRAWINGS = {};

const CABLE_KEYS = new Set(['cable-station']);

export function illustrationSvg(machine) {
  const key = machine?.image?.key;
  if (key && DRAWINGS[key]) return wrap(DRAWINGS[key], machine.name);
  let generic = 'stack';
  if (machine?.category === 'cardio' || machine?.load === 'cardio') generic = 'cardio';
  else if (machine?.load === 'plate') generic = 'plate';
  else if (CABLE_KEYS.has(key)) generic = 'cable';
  return wrap(GENERIC[generic], machine?.name || 'Machine');
}

/** Image keys a custom machine can pick from (shown in the custom machine form). */
export const IMAGE_KEYS = [
  'chest-press', 'shoulder-press', 'pec-fly', 'lateral-raise', 'lat-pulldown', 'seated-row', 'pullover',
  'arm-curl', 'arm-extension', 'dip', 'leg-press', 'hack-squat', 'leg-extension', 'leg-curl', 'leg-curl-lying',
  'calf', 'glute', 'abductor', 'adductor', 'multi-hip', 'ab-crunch', 'rotary-torso', 'lower-back',
  'cable-station', 'smith', 'treadmill', 'bike', 'recumbent', 'elliptical', 'stepper', 'rower',
];
