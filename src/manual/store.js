// Generic manually managed games, stored separately from Nintendo's legacy file.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { normTitle, round1 } from '../util.js';
import { validDate } from '../lists.js';

export const MANUAL_PLATFORMS = ['pc', 'emulator', 'playstation', 'xbox', 'nintendo', 'mobile', 'other'];
export const MANUAL_STORES = ['steam', 'gog', 'epic', 'ea', 'ubisoft', 'itch', 'other'];
export const MAX_MANUAL_GAMES = 5000;

const DEFAULT_SYSTEM = {
  pc: 'PC', emulator: 'Emulator', playstation: 'PlayStation', xbox: 'Xbox',
  nintendo: 'Nintendo', mobile: 'Mobile', other: 'Other',
};
const TEXT_CONTROLS = /[\u0000-\u001f\u007f]/g;
const HTTPS_URL = /^https:\/\/[^\s"'<>\u0000-\u001f\u007f]{4,500}$/;

export function manualFile(dataDir) {
  return path.join(dataDir, 'manual.json');
}

export const validManualId = (id) => typeof id === 'string' && /^manual-[a-f0-9]{12}$/.test(id);

const invalid = (message, code = 'invalid') => Object.assign(new Error(message), { code });
const text = (value, max) => (typeof value === 'string' ? value.replace(TEXT_CONTROLS, ' ').trim().slice(0, max) : '');
const optionalText = (value, max) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw invalid('Invalid text field');
  return text(value, max) || null;
};
const optionalUrl = (value) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !HTTPS_URL.test(value)) throw invalid('URLs must use HTTPS');
  return value;
};
const optionalPositiveNumber = (value, max, label) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' && typeof value !== 'string') throw invalid(`Invalid ${label}`);
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0.1 || number > max) throw invalid(`Invalid ${label}`);
  return round1(number);
};

export function readManual(dataDir) {
  const file = manualFile(dataDir);
  if (!fs.existsSync(file)) return { version: 1, games: [] };
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`data/manual.json is not valid JSON: ${e.message}`);
  }
  if (!manualShapeOk(data)) throw new Error('data/manual.json has an invalid structure');
  return data;
}

function writeManual(dataDir, data) {
  const file = manualFile(dataDir);
  fs.mkdirSync(dataDir, { recursive: true });
  const hex = crypto.randomBytes(6).toString('hex');
  const tmp = `${file}.${process.pid}.${hex}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch {}
    throw e;
  }
}

function cleanEntry(input, previous = {}) {
  const title = text(input?.title ?? previous.title, 150);
  if (!normTitle(title)) throw invalid('A title is required');

  const platform = input?.platform ?? previous.platform;
  if (!MANUAL_PLATFORMS.includes(platform)) throw invalid('Unknown platform');

  const rawSystem = input?.system ?? previous.system;
  const system = optionalText(rawSystem, 60) || DEFAULT_SYSTEM[platform];
  let rawStore = input?.store ?? (platform === 'pc' ? previous.store : null);
  if (platform === 'pc') {
    if (rawStore === '' || rawStore === undefined || rawStore === null) rawStore = 'other';
    if (!MANUAL_STORES.includes(rawStore)) throw invalid('Unknown PC store');
  }
  const rawEmulator = input?.emulator ?? (platform === 'emulator' ? previous.emulator : null);

  let hours = input?.hours;
  if (hours === undefined) hours = previous.hours;
  if (typeof hours === 'string') hours = hours.trim();
  if (hours === '' || hours === null) hours = null;
  else if (hours !== undefined) {
    if (typeof hours !== 'number' && typeof hours !== 'string') throw invalid('Invalid playtime');
    hours = Number(hours);
    if (!Number.isFinite(hours) || hours < 0 || hours > 100000) throw invalid('Invalid playtime');
    hours = round1(hours);
  } else hours = null;

  let lastPlayed = input?.lastPlayed;
  if (lastPlayed === undefined) lastPlayed = previous.lastPlayed;
  if (lastPlayed === '' || lastPlayed === null || lastPlayed === undefined) lastPlayed = null;
  else if (validDate(lastPlayed) === null) throw invalid('Invalid last played date');

  const bool = (key) => {
    const value = input?.[key] === undefined ? previous[key] : input[key];
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'boolean') throw invalid(`Invalid ${key} value`);
    return value;
  };

  let igdbId = input?.igdbId;
  if (igdbId === undefined) igdbId = previous.igdbId;
  if (igdbId === '' || igdbId === null || igdbId === undefined) igdbId = null;
  else if ((typeof igdbId !== 'number' && typeof igdbId !== 'string') || !Number.isInteger(Number(igdbId)) || Number(igdbId) <= 0) throw invalid('Invalid IGDB id');
  else igdbId = Number(igdbId);

  return {
    title,
    platform,
    system,
    store: platform === 'pc' ? (rawStore || 'other') : null,
    emulator: platform === 'emulator' ? optionalText(rawEmulator, 60) : null,
    hours,
    lastPlayed,
    completed: bool('completed'),
    online: bool('online'),
    cover: optionalUrl(input?.cover === undefined ? previous.cover : input.cover),
    banner: optionalUrl(input?.banner === undefined ? previous.banner : input.banner),
    igdbId,
    timeToBeat: optionalPositiveNumber(input?.timeToBeat === undefined ? previous.timeToBeat : input.timeToBeat, 10000, 'time to beat'),
    note: optionalText(input?.note === undefined ? previous.note : input.note, 300),
    url: optionalUrl(input?.url === undefined ? previous.url : input.url),
  };
}

/** Adds or edits a game. Its generated ID remains stable when its title changes. */
export function upsertManual(dataDir, input, existingId = null, library = null) {
  const data = readManual(dataDir);
  const index = existingId ? data.games.findIndex((game) => game.id === existingId) : -1;
  if (existingId && index < 0) throw invalid('Game not found', 'notFound');
  if (!existingId && data.games.length >= MAX_MANUAL_GAMES) throw invalid('Too many manual games');

  const previous = index >= 0 ? data.games[index] : {};
  const entry = {
    ...previous,
    ...cleanEntry(input, previous),
    id: previous.id || `manual-${crypto.randomBytes(6).toString('hex')}`,
    createdAt: previous.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const key = (game) => `${normTitle(game.title)}\0${game.platform}\0${String(game.system || '').toLowerCase()}`;
  if (!existingId && Array.isArray(library?.games)) {
    const existing = library.games.find((game) => !game.manual
      && game.platform === entry.platform
      && normTitle(game.title) === normTitle(entry.title));
    if (existing) throw invalid(`This title already exists on ${entry.platform}: ${existing.title}`, 'exists');
  }
  if (data.games.some((game, i) => i !== index && key(game) === key(entry))) {
    throw invalid('A game with this title, platform and system already exists', 'exists');
  }

  if (index >= 0) data.games[index] = entry;
  else data.games.push(entry);
  writeManual(dataDir, data);
  return { id: entry.id, entry };
}

export function removeManual(dataDir, id) {
  const data = readManual(dataDir);
  const index = data.games.findIndex((game) => game.id === id);
  if (index < 0) throw invalid('Game not found', 'notFound');
  data.games.splice(index, 1);
  writeManual(dataDir, data);
}

const isoDate = (date) => (date ? new Date(`${date}T00:00:00.000Z`).toISOString() : null);
const isoTimestamp = (date) => (date && Number.isFinite(Date.parse(date)) ? new Date(date).toISOString() : null);

export function syncManual(dataDir) {
  const data = readManual(dataDir);
  const games = data.games.map((g) => ({
    id: g.id,
    manual: true,
    igdbId: g.igdbId ?? null,
    raw: {
      title: g.title, platform: g.platform, system: g.system, store: g.store ?? null,
      emulator: g.emulator ?? null, hours: g.hours ?? '', lastPlayed: g.lastPlayed || '',
      completed: Boolean(g.completed), online: g.online ?? null, cover: g.cover || '',
      banner: g.banner || '', igdbId: g.igdbId ?? null, timeToBeat: g.timeToBeat ?? null,
      note: g.note || '', url: g.url || '',
    },
    platform: g.platform,
    system: g.system,
    ...(g.platform === 'pc' ? { store: g.store || 'other' } : {}),
    ...(g.platform === 'emulator' && g.emulator ? { emulator: g.emulator } : {}),
    title: g.title,
    cover: g.cover || null,
    coverFallback: null,
    hero: g.banner || null,
    online: typeof g.online === 'boolean' ? g.online : null,
    ...(g.timeToBeat ? { timeToBeat: g.timeToBeat } : {}),
    hours: g.hours ?? null,
    lastPlayed: isoDate(g.lastPlayed),
    achievements: null,
    completed: Boolean(g.completed),
    completedAt: isoTimestamp(g.completedAt),
    note: g.note || null,
    url: g.url || null,
  }));
  return { profile: { name: 'Manual', avatar: null, url: null }, games };
}

export function manualShapeOk(value) {
  if (!value || Array.isArray(value) || value.version !== 1 || !Array.isArray(value.games) || value.games.length > MAX_MANUAL_GAMES) return false;
  const ids = new Set();
  const keys = new Set();
  return value.games.every((game) => {
    if (!game || Array.isArray(game) || typeof game !== 'object'
      || !validManualId(game.id) || ids.has(game.id)
      || typeof game.title !== 'string' || !normTitle(game.title) || game.title.length > 150
      || typeof game.system !== 'string' || game.system.length > 60
      || !MANUAL_PLATFORMS.includes(game.platform)) return false;
    ids.add(game.id);
    const key = `${normTitle(game.title)}\0${game.platform}\0${game.system.toLowerCase()}`;
    if (keys.has(key)) return false;
    keys.add(key);
    const timestamp = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v));
    const optional = (v, check) => v === undefined || v === null || check(v);
    return timestamp(game.createdAt) && timestamp(game.updatedAt)
      && optional(game.store, (v) => MANUAL_STORES.includes(v))
      && optional(game.emulator, (v) => typeof v === 'string' && v.length <= 60)
      && optional(game.hours, (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100000)
      && optional(game.lastPlayed, validDate)
      && optional(game.completed, (v) => typeof v === 'boolean')
      && optional(game.online, (v) => typeof v === 'boolean')
      && optional(game.cover, (v) => typeof v === 'string' && HTTPS_URL.test(v))
      && optional(game.banner, (v) => typeof v === 'string' && HTTPS_URL.test(v))
      && optional(game.igdbId, (v) => Number.isInteger(v) && v > 0)
      && optional(game.timeToBeat, (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0.1 && v <= 10000)
      && optional(game.note, (v) => typeof v === 'string' && v.length <= 300)
      && optional(game.url, (v) => typeof v === 'string' && HTTPS_URL.test(v));
  });
}

// Serialize incremental refreshes so concurrent HTTP changes cannot overwrite each other.
let refreshQueue = Promise.resolve();

export function refreshManualLibrary(deps) {
  const refresh = refreshQueue.then(async () => {
    await deps.waitForRunning?.();
    let lib = deps.readLibrary();
    if (!lib) {
      await deps.runSync();
      lib = deps.readLibrary();
    }
    if (!lib) return null;

    const res = syncManual(deps.config.dataDir);
    await deps.enrichFromIgdb(res.games, deps.config.igdb, deps.config.dataDir, deps.readNotes()).catch((e) => deps.log('igdb', e.message));

    // Re-read after enrichment: another sync may have replaced library.json meanwhile.
    lib = deps.readLibrary();
    if (!lib) {
      await deps.runSync();
      lib = deps.readLibrary();
    }
    if (!lib) return null;

    try {
      deps.recordSnapshot(res.games, { partial: true });
    } catch (e) {
      deps.log('history', e.message);
    }

    lib.games = (lib.games || []).filter((game) => !game.manual).concat(res.games);
    lib.platforms = {
      ...lib.platforms,
      manual: { enabled: true, ok: true, profile: res.profile, syncedAt: new Date().toISOString() },
    };
    lib.stats = deps.computeStats(lib.games);
    deps.writeAtomic(deps.libraryFile(), lib);
    return lib;
  });
  refreshQueue = refresh.catch(() => {});
  return refresh;
}
