// Data access for the app. Everything is stored locally in IndexedDB (see db.js).
//
// Data model (also the shape of the JSON backup, see backup.js):
//   workout  { id, startedAt, endedAt|null, note, updatedAt, entries: [entry], timeUnknown?, durationUnknown? }
//            endedAt null = still running. timeUnknown: no clock time was given (startedAt is noon of that day).
//            durationUnknown: finished without an end time (endedAt = startedAt).
//   entry    { id, machineId, machineName, kind: 'strength'|'cardio', unit: 'kg'|'lb',
//              settings: { [settingId]: value }, sets: [{ weight, reps }], note }
//            For cardio machines, duration/distance/level live in `settings` and `sets` is empty.
//   profile  { id: machineId, settings, extraSettings: [{ id, label }], favorite, note, photoId, updatedAt }
//   machine  custom machine, same shape as a catalog machine plus { custom: true }
//   photo    { id, machineId, blob, createdAt }

import * as db from './db.js';
import { uid, copyEntries } from './util.js';

export const DEFAULT_PREFS = { unit: 'kg', stepKg: 2.5, stepLb: 5 };

const now = () => new Date().toISOString();

// ---- preferences ----

export async function getPrefs() {
  const row = await db.get('meta', 'prefs');
  return { ...DEFAULT_PREFS, ...(row?.value || {}) };
}

export async function setPrefs(patch) {
  const prefs = { ...(await getPrefs()), ...patch };
  await db.put('meta', { key: 'prefs', value: prefs });
  return prefs;
}

export function weightStep(prefs) {
  return prefs.unit === 'lb' ? prefs.stepLb : prefs.stepKg;
}

// ---- workouts ----

export async function listWorkouts() {
  const all = await db.getAll('workouts');
  return all.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export const getWorkout = (id) => db.get('workouts', id);

export async function saveWorkout(workout) {
  workout.updatedAt = now();
  return db.put('workouts', workout);
}

export const deleteWorkout = (id) => db.del('workouts', id);

export async function getActiveWorkout() {
  const all = await listWorkouts();
  return all.find((w) => !w.endedAt) || null;
}

export async function startWorkout() {
  const active = await getActiveWorkout();
  if (active) return active;
  return saveWorkout({ id: uid(), startedAt: now(), endedAt: null, note: '', entries: [] });
}

/** A workout that already happened (e.g. yesterday). It is created finished, so it never blocks "Start workout". */
export function createPastWorkout(times) {
  return saveWorkout(setTimes({ id: uid(), note: '', entries: [] }, times));
}

/**
 * Copies the machines, settings and sets of `source` into another workout.
 * With `times` (from util.workoutTimes()) it becomes a finished workout on that date. Without, the
 * entries go into the running workout, or a new one is started now. Resolves the target workout.
 */
export async function copyWorkout(source, times = null) {
  const remembered = {};
  for (const e of source.entries) remembered[e.machineId] ||= (await getProfile(e.machineId)).settings;
  const entries = copyEntries(source.entries, remembered);
  if (times) return saveWorkout(setTimes({ id: uid(), note: '', entries }, times));
  const target = await startWorkout();
  target.entries.push(...entries);
  return saveWorkout(target);
}

/** Applies the result of util.workoutTimes() to a workout; the flags are only stored when true. */
export function setTimes(workout, { startedAt, endedAt, timeUnknown, durationUnknown }) {
  Object.assign(workout, { startedAt, endedAt });
  for (const [key, on] of Object.entries({ timeUnknown, durationUnknown })) {
    if (on) workout[key] = true;
    else delete workout[key];
  }
  return workout;
}

/** Most recent logged entry for a machine, optionally skipping one entry id. */
export async function lastEntryFor(machineId, skipEntryId) {
  for (const w of await listWorkouts()) {
    for (let i = w.entries.length - 1; i >= 0; i--) {
      const e = w.entries[i];
      if (e.machineId === machineId && e.id !== skipEntryId) return { entry: e, workout: w };
    }
  }
  return null;
}

/** All entries for a machine, newest first: [{ entry, workout }]. Used by machine history and (later) progress charts. */
export async function entriesFor(machineId) {
  const out = [];
  for (const w of await listWorkouts()) {
    for (const e of w.entries) if (e.machineId === machineId) out.push({ entry: e, workout: w });
  }
  return out;
}

// ---- per-machine profiles (my settings, favorite, photo) ----

export async function getProfile(machineId) {
  return (await db.get('profiles', machineId)) ||
    { id: machineId, settings: {}, extraSettings: [], favorite: false, note: '', photoId: null };
}

export async function saveProfile(profile) {
  profile.updatedAt = now();
  return db.put('profiles', profile);
}

export async function listProfiles() {
  return db.getAll('profiles');
}

// ---- custom machines ----

export const listCustomMachines = () => db.getAll('machines');

export async function saveCustomMachine(machine) {
  machine.custom = true;
  machine.updatedAt = now();
  return db.put('machines', machine);
}

export async function deleteCustomMachine(id) {
  const profile = await db.get('profiles', id);
  if (profile?.photoId) await db.del('photos', profile.photoId);
  await db.del('profiles', id);
  await db.del('machines', id);
}

// ---- photos ----

const photoUrls = new Map();

export async function setMachinePhoto(machineId, blob) {
  const profile = await getProfile(machineId);
  if (profile.photoId) await removePhoto(profile.photoId);
  const photo = { id: uid(), machineId, blob, createdAt: now() };
  await db.put('photos', photo);
  profile.photoId = photo.id;
  await saveProfile(profile);
}

export async function clearMachinePhoto(machineId) {
  const profile = await getProfile(machineId);
  if (!profile.photoId) return;
  await removePhoto(profile.photoId);
  profile.photoId = null;
  await saveProfile(profile);
}

async function removePhoto(photoId) {
  await db.del('photos', photoId);
  if (photoUrls.has(photoId)) URL.revokeObjectURL(photoUrls.get(photoId));
  photoUrls.delete(photoId);
}

/** Object URL for a stored photo, cached for the page's lifetime. */
export async function photoUrl(photoId) {
  if (!photoId) return null;
  if (photoUrls.has(photoId)) return photoUrls.get(photoId);
  const photo = await db.get('photos', photoId);
  if (!photo) return null;
  const url = URL.createObjectURL(photo.blob);
  photoUrls.set(photoId, url);
  return url;
}

/** Downscales a camera image so local storage stays small. */
export async function shrinkImage(file, maxSide = 1280, quality = 0.82) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

// ---- whole-database access for backup ----

export async function dumpAll() {
  const [workouts, machines, profiles, photos, prefs] = await Promise.all([
    db.getAll('workouts'), db.getAll('machines'), db.getAll('profiles'), db.getAll('photos'), getPrefs(),
  ]);
  return { workouts, machines, profiles, photos, prefs };
}

export async function restoreAll({ workouts, machines, profiles, photos, prefs }, { replace }) {
  for (const url of photoUrls.values()) URL.revokeObjectURL(url);
  photoUrls.clear();
  await db.writeMany(
    { workouts, machines, profiles, photos, meta: [{ key: 'prefs', value: { ...DEFAULT_PREFS, ...prefs } }] },
    { clearFirst: replace },
  );
}
