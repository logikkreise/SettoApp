// Machine illustrations: our own simple line drawings, one per machine type (catalog `image.key`).
// No manufacturer images or logos (see README, "Images").
//
// Each DRAWINGS entry is an SVG body for a 64×64 viewBox, stroked with currentColor.
// GENERIC is the fallback for custom machines whose key has no drawing.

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

// Per-type drawings, keyed by catalog image.key.
// Shared parts. Side views face right unless noted; the floor is y=58.
const FLOOR = '<path d="M6 58h52"/>';
const up = (x, y) => `<path d="M${x} ${y + 10}V${y}M${x - 3} ${y + 3}l3-3 3 3"/>`;
const down = (x, y) => `<path d="M${x} ${y}v10M${x - 3} ${y + 7}l3 3 3-3"/>`;
const left = (x, y) => `<path d="M${x} ${y}h-10M${x - 7} ${y - 3}l-3 3 3 3"/>`;
const right = (x, y) => `<path d="M${x} ${y}h10M${x + 7} ${y - 3}l3 3-3 3"/>`;
// Upright seat: back pad, seat pad and post. x = front edge of the back pad.
const chair = (x = 18, seatY = 40, backTop = 18) =>
  `<rect x="${x}" y="${backTop}" width="5" height="${seatY - backTop}" rx="2"/><rect x="${x}" y="${seatY}" width="18" height="5" rx="2"/><path d="M${x + 9} ${seatY + 5}V58"/>`;
// Front view of a seat: back pad, seat, post.
const frontChair = '<rect x="26" y="14" width="12" height="22" rx="2"/><path d="M20 40h24M32 40v18M24 58h16"/>';

const DRAWINGS = {
  'chest-press': `${FLOOR}<path d="M10 58V10h18"/>${chair()}<path d="M28 10l14 18"/><path d="M40 30h10"/>${right(46, 40)}`,
  'shoulder-press': `${FLOOR}<path d="M10 58V8h14"/>${chair(18, 40, 12)}<path d="M24 8l12 10"/><path d="M34 20h10"/>${up(48, 22)}`,
  'pec-fly': `${FLOOR}${frontChair}<path d="M26 20H12M38 20h14"/><rect x="9" y="20" width="5" height="16" rx="2"/><rect x="50" y="20" width="5" height="16" rx="2"/><path d="M16 46h6M19 43l3 3-3 3M48 46h-6M45 43l-3 3 3 3"/>`,
  'lateral-raise': `${FLOOR}${frontChair}<path d="M26 24L12 16M38 24l14-8"/><path d="M10 13l-1 7M54 13l1 7"/>${up(10, 26)}${up(54, 26)}`,
  'lat-pulldown': `${FLOOR}<path d="M12 58V6h32"/><rect x="14" y="34" width="8" height="20" rx="1"/><circle cx="42" cy="9" r="2.5"/><path d="M42 12v12"/><path d="M32 26q10-4 20 0"/><circle cx="44" cy="37" r="3"/><rect x="34" y="42" width="18" height="5" rx="2"/><path d="M43 47v11"/>${down(56, 32)}`,
  'seated-row': `${FLOOR}<path d="M52 58V20"/><rect x="40" y="24" width="5" height="16" rx="2"/><rect x="18" y="42" width="18" height="5" rx="2"/><path d="M27 47v11"/><path d="M52 26l-4 6h-6"/>${left(28, 30)}`,
  pullover: `${FLOOR}<path d="M10 58V10"/>${chair(16, 40, 18)}<circle cx="22" cy="14" r="6"/><path d="M28 14h16"/><rect x="40" y="10" width="5" height="8" rx="2"/><path d="M52 10a16 16 0 0 1-6 18"/><path d="M46 24l0 4 4-1"/>`,
  'arm-curl': `${FLOOR}<rect x="8" y="44" width="16" height="5" rx="2"/><path d="M16 49v9"/><path d="M24 40l14-12 4 4-14 12z"/><path d="M34 40v18"/><circle cx="42" cy="32" r="2"/><path d="M42 30l-2-14"/><path d="M36 16h8"/><path d="M52 34a14 14 0 0 0-6-16"/><path d="M45 21l1-3 3 1"/>`,
  'arm-extension': `${FLOOR}<rect x="8" y="44" width="16" height="5" rx="2"/><path d="M16 49v9"/><path d="M24 40l14-12 4 4-14 12z"/><path d="M34 40v18"/><circle cx="42" cy="32" r="2"/><path d="M42 30l6-12"/><path d="M45 17h7"/>${down(54, 26)}`,
  dip: `${FLOOR}<path d="M10 58V10h8"/>${chair(16, 40, 16)}<path d="M18 10l20 16"/><path d="M38 24v8"/>${down(48, 22)}`,
  'leg-press': `${FLOOR}<path d="M8 52h46M12 52v6M50 52v6"/><rect x="12" y="20" width="5" height="22" rx="2" transform="rotate(-20 14 31)"/><rect x="18" y="40" width="16" height="5" rx="2"/><path d="M26 45v7"/><rect x="46" y="20" width="5" height="24" rx="2"/><path d="M48 44v8"/>${right(28, 28)}`,
  'hack-squat': `${FLOOR}<path d="M14 58L44 8"/><rect x="26" y="18" width="6" height="22" rx="2" transform="rotate(31 29 29)"/><path d="M34 14l7 4"/><path d="M26 56l16-5"/><path d="M42 51v7"/><path d="M50 36L42 22M42 22l1 5M42 22l5 1"/>`,
  'leg-extension': `${FLOOR}${chair(12, 36, 14)}<circle cx="34" cy="38" r="2"/><path d="M34 40l6 10"/><circle cx="42" cy="52" r="3"/><path d="M52 50a14 14 0 0 0-6-14"/><path d="M45 39l1-3 3 1"/>`,
  'leg-curl': `${FLOOR}${chair(12, 36, 14)}<rect x="20" y="28" width="14" height="4" rx="2"/><path d="M36 26v6"/><circle cx="36" cy="38" r="2"/><path d="M38 39l6 4"/><circle cx="47" cy="45" r="3"/><path d="M54 40a12 12 0 0 1-6 12"/><path d="M47 49l1 3 3-1"/>`,
  'leg-curl-lying': `${FLOOR}<rect x="8" y="34" width="34" height="5" rx="2"/><path d="M14 39v19M36 39v19"/><path d="M10 34v-6h4"/><circle cx="46" cy="36" r="2"/><path d="M46 34v-8"/><circle cx="46" cy="23" r="3"/><path d="M36 20a14 14 0 0 1 8-8"/><path d="M42 11l3 1-1 3"/>`,
  calf: `${FLOOR}<path d="M12 58V8h10"/><path d="M22 8l8 8"/><rect x="26" y="16" width="16" height="5" rx="2"/><rect x="26" y="50" width="16" height="8" rx="1"/><path d="M42 50v-4"/>${up(50, 22)}`,
  glute: `${FLOOR}<rect x="24" y="44" width="14" height="5" rx="2"/><path d="M31 49v9"/><rect x="36" y="28" width="16" height="5" rx="2"/><path d="M48 33v25"/><circle cx="20" cy="44" r="2"/><path d="M20 42l-6-10"/><path d="M10 31l8-3"/><path d="M22 22a12 12 0 0 0-10 2"/><path d="M14 21l-2 3 3 2"/>`,
  abductor: `${FLOOR}${frontChair}<rect x="21" y="28" width="5" height="12" rx="2"/><rect x="38" y="28" width="5" height="12" rx="2"/>${left(17, 34)}${right(47, 34)}`,
  adductor: `${FLOOR}${frontChair}<rect x="8" y="28" width="5" height="12" rx="2"/><rect x="51" y="28" width="5" height="12" rx="2"/><path d="M16 46h8M21 43l3 3-3 3M48 46h-8M43 43l-3 3 3 3"/>`,
  'multi-hip': `${FLOOR}<rect x="24" y="52" width="22" height="6" rx="1"/><path d="M46 52V20h-8"/><circle cx="30" cy="36" r="3"/><path d="M28 38l-10 8"/><circle cx="16" cy="48" r="3"/><path d="M10 34a14 14 0 0 1 8-10"/><path d="M15 23l3 1-1 3"/>`,
  'ab-crunch': `${FLOOR}${chair(16, 40, 14)}<circle cx="18" cy="12" r="2"/><path d="M20 12q14-6 18 8"/><rect x="34" y="20" width="8" height="5" rx="2"/><path d="M48 18a12 12 0 0 1 0 14"/><path d="M45 31l3 1 1-3"/>`,
  'rotary-torso': `<circle cx="32" cy="36" r="10"/><rect x="24" y="16" width="16" height="5" rx="2"/><path d="M14 22a22 22 0 0 0 0 28"/><path d="M11 47l3 3 3-3"/><path d="M50 50a22 22 0 0 0 0-28"/><path d="M47 25l3-3 3 3"/>`,
  'lower-back': `${FLOOR}<rect x="26" y="40" width="18" height="5" rx="2"/><path d="M35 45v13"/><path d="M44 52h8"/><circle cx="24" cy="40" r="2"/><path d="M23 38l-5-18"/><rect x="12" y="16" width="10" height="5" rx="2" transform="rotate(-15 17 18)"/>${left(14, 32)}`,
  'cable-station': `${FLOOR}<path d="M10 58V8h44v50"/><circle cx="14" cy="22" r="2.5"/><circle cx="50" cy="22" r="2.5"/><path d="M16 24l10 12M48 24L38 36"/><path d="M24 38l4-4M40 38l-4-4"/>`,
  smith: `${FLOOR}<path d="M16 58V6M48 58V6"/><path d="M6 26h52"/><rect x="8" y="19" width="4" height="14" rx="1"/><rect x="52" y="19" width="4" height="14" rx="1"/><path d="M16 26l4 4M48 26l-4 4"/><rect x="22" y="44" width="20" height="5" rx="2"/><path d="M26 49v9M38 49v9"/>`,
  treadmill: `${FLOOR}<path d="M8 52h38l6-4"/><circle cx="12" cy="52" r="3"/><circle cx="44" cy="52" r="3"/><path d="M12 49h32"/><path d="M48 49l4-31"/><path d="M46 18h12"/><path d="M50 28H36"/>`,
  bike: `${FLOOR}<path d="M16 58h36"/><circle cx="42" cy="44" r="8"/><path d="M42 44L28 30M28 30v-8M22 22h12M24 58l4-28M44 36l2-18M42 18h8"/><path d="M42 44l3 5"/>`,
  recumbent: `${FLOOR}<path d="M8 54h46"/><rect x="12" y="20" width="5" height="18" rx="2" transform="rotate(-15 14 29)"/><rect x="16" y="38" width="16" height="5" rx="2"/><path d="M24 43v11"/><path d="M48 54V36"/><circle cx="48" cy="42" r="6"/><path d="M48 42l5-5"/><path d="M48 36l-2-10h8"/>`,
  elliptical: `${FLOOR}<path d="M8 56h46"/><path d="M14 52l32-6"/><circle cx="50" cy="48" r="6"/><path d="M50 42l-4-28h8"/><path d="M38 47L32 14"/><path d="M20 50h10"/><path d="M14 52v4"/>`,
  stepper: `${FLOOR}<path d="M10 58v-6h8v-6h8v-6h8v-6"/><path d="M40 58V10"/><path d="M36 10h10"/><path d="M40 22H24"/>`,
  rower: `${FLOOR}<path d="M6 50h42"/><path d="M8 50v8M44 50v8"/><circle cx="50" cy="42" r="8"/><rect x="16" y="44" width="10" height="4" rx="1"/><path d="M38 50l-4-8"/><path d="M44 38H28M28 34v8"/>`,
};

const CABLE_KEYS = new Set(['cable-station']);

export { DRAWINGS };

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
