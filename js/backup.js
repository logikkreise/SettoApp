// JSON export / import. Kept free of DOM and IndexedDB so it can be unit-tested in Node.
//
// File format:
// { app: 'setto', format: 1, exportedAt, data: { workouts, machines, profiles, photos, prefs } }
// photos are { id, machineId, createdAt, dataUrl } and only present when exported with photos.

export const BACKUP_APP = 'setto';
export const BACKUP_FORMAT = 1;

export async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`;
}

export function dataUrlToBlob(dataUrl) {
  const match = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(dataUrl || '');
  if (!match) throw new Error('Invalid photo data');
  const [, type, isBase64, payload] = match;
  const binary = isBase64 ? atob(payload) : decodeURIComponent(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: type || 'application/octet-stream' });
}

/** Turns a database dump (from store.dumpAll) into the exportable object. */
export async function buildBackup(dump, { includePhotos = true } = {}) {
  let photos = [];
  let profiles = dump.profiles;
  if (includePhotos) {
    photos = await Promise.all(dump.photos.map(async (p) => ({
      id: p.id, machineId: p.machineId, createdAt: p.createdAt, dataUrl: await blobToDataUrl(p.blob),
    })));
  } else {
    // Without photos, drop the references so an import doesn't point at missing images.
    profiles = profiles.map((p) => ({ ...p, photoId: null }));
  }
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    data: { workouts: dump.workouts, machines: dump.machines, profiles, photos, prefs: dump.prefs },
  };
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Checks an imported object. Returns { ok, errors, data, counts }; errors are { key, vars } for t().
 * `data` is normalised (missing lists become []), photos are still data URLs.
 */
export function validateBackup(obj) {
  const errors = [];
  if (!isObj(obj) || obj.app !== BACKUP_APP) {
    return { ok: false, errors: [{ key: 'import.notSetto' }] };
  }
  if (typeof obj.format !== 'number' || obj.format > BACKUP_FORMAT) {
    return { ok: false, errors: [{ key: 'import.newer' }] };
  }
  const src = isObj(obj.data) ? obj.data : {};
  const list = (name) => (Array.isArray(src[name]) ? src[name] : []);
  const data = {
    workouts: list('workouts'),
    machines: list('machines'),
    profiles: list('profiles'),
    photos: list('photos'),
    prefs: isObj(src.prefs) ? src.prefs : {},
  };

  data.workouts.forEach((w, i) => {
    if (!isObj(w) || typeof w.id !== 'string' || typeof w.startedAt !== 'string' || !Array.isArray(w.entries)) {
      errors.push({ key: 'import.badWorkout', vars: { n: i + 1 } });
      return;
    }
    w.entries.forEach((e, j) => {
      if (!isObj(e) || typeof e.id !== 'string' || typeof e.machineId !== 'string') {
        errors.push({ key: 'import.badEntry', vars: { n: i + 1, m: j + 1 } });
      } else {
        e.settings = isObj(e.settings) ? e.settings : {};
        e.sets = Array.isArray(e.sets) ? e.sets : [];
      }
    });
  });
  data.machines.forEach((m, i) => {
    if (!isObj(m) || typeof m.id !== 'string' || typeof m.name !== 'string') errors.push({ key: 'import.badMachine', vars: { n: i + 1 } });
  });
  data.profiles.forEach((p, i) => {
    if (!isObj(p) || typeof p.id !== 'string') errors.push({ key: 'import.badProfile', vars: { n: i + 1 } });
  });
  data.photos.forEach((p, i) => {
    if (!isObj(p) || typeof p.id !== 'string' || typeof p.dataUrl !== 'string' || !p.dataUrl.startsWith('data:image/')) {
      errors.push({ key: 'import.badPhoto', vars: { n: i + 1 } });
    }
  });

  return {
    ok: errors.length === 0,
    errors,
    data,
    counts: {
      workouts: data.workouts.length,
      machines: data.machines.length,
      profiles: data.profiles.length,
      photos: data.photos.length,
    },
  };
}

function newer(a, b) {
  // Prefer the record changed most recently; on a tie or without timestamps, the incoming one wins.
  return (a.updatedAt || '') > (b.updatedAt || '') ? a : b;
}

function mergeById(current, incoming) {
  const map = new Map(current.map((x) => [x.id, x]));
  for (const item of incoming) {
    const existing = map.get(item.id);
    map.set(item.id, existing ? newer(existing, item) : item);
  }
  return [...map.values()];
}

/** Merges imported data into current data by id. Current preferences are kept. */
export function mergeData(current, incoming) {
  return {
    workouts: mergeById(current.workouts, incoming.workouts),
    machines: mergeById(current.machines, incoming.machines),
    profiles: mergeById(current.profiles, incoming.profiles),
    photos: mergeById(current.photos, incoming.photos),
    prefs: current.prefs,
  };
}
