// Data portability: export the collection (JSON, CSV) and back up / restore the data/ folder.
// The export holds no secret. The backup does (API keys, password hash): the site says so.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { config } from './config.js';
import { readNotes, validGameId, withManual } from './notes.js';
import { readCollections, readWishlist, collectionsShapeOk, wishlistShapeOk } from './lists.js';
import { manualShapeOk } from './manual/store.js';

export const BACKUP_FORMAT = 'playroom-backup';
export const BACKUP_VERSION = 1;

// Files kept in a backup. sessions.json is left out on purpose: a restored backup
// must not bring back old sign-ins. igdb-cache.json is rebuilt by the next sync.
export const BACKUP_FILES = ['account.json', 'settings.json', 'notes.json', 'history.json', 'nintendo.json', 'manual.json', 'playnite.json', 'webhooks.json', 'library.json', 'collections.json', 'wishlist.json'];
// Files that hold secrets: written readable by the server user only
const PRIVATE_FILES = new Set(['account.json', 'settings.json', 'webhooks.json']);

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(config.dataDir, file), 'utf8'));
  } catch {
    return undefined;
  }
};

function writeAtomic(file, data) {
  const full = path.join(config.dataDir, file);
  fs.writeFileSync(`${full}.tmp`, JSON.stringify(data, null, 2), { mode: PRIVATE_FILES.has(file) ? 0o600 : 0o644 });
  fs.renameSync(`${full}.tmp`, full);
}

// ---------- Export ----------

/** One flat record per game: what the collection holds, joined with the owner's notes */
export function exportRecords(games, notes = readNotes()) {
  return games.map((game) => {
    const note = notes[game.id] || {};
    const g = withManual(game, notes);
    return {
      id: g.id,
      title: g.title,
      platform: g.platform,
      system: g.system || '',
      hours: g.hours ?? null,
      lastPlayed: g.lastPlayed || '',
      achievementsUnlocked: g.achievements?.unlocked ?? null,
      achievementsTotal: g.achievements?.total ?? null,
      completed: Boolean(g.completed),
      completedAt: g.completedAt || '',
      platinum: Boolean(g.trophies?.hasPlatinum),
      gamerscore: g.gamerscore?.current ?? null,
      timeToBeat: g.timeToBeat ?? null,
      status: note.status || '',
      format: note.format || '',
      tier: note.tier || '',
      rating: note.rating ?? null,
      review: note.review || '',
      hidden: Boolean(note.hidden),
    };
  });
}

/** Full JSON export: games, notes and playtime history. No API key, no account. */
export function buildJsonExport(lib, history, appVersion) {
  const notes = readNotes();
  return {
    format: 'playroom-export',
    version: 1,
    app: { name: 'Playroom', version: appVersion },
    exportedAt: new Date().toISOString(),
    museumName: lib?.museumName ?? config.museumName,
    games: exportRecords(lib?.games ?? [], notes),
    notes,
    collections: readCollections(),
    wishlist: readWishlist(),
    history: history ?? null,
  };
}

/**
 * A spreadsheet opens a cell starting with = + - @ as a formula: a crafted game title
 * could then run something on the owner's computer (CSV injection). Such cells get a leading quote.
 */
function csvCell(v) {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCsvExport(lib) {
  const records = exportRecords(lib?.games ?? []);
  const cols = ['title', 'platform', 'system', 'hours', 'lastPlayed', 'achievementsUnlocked', 'achievementsTotal', 'completed', 'completedAt',
    'platinum', 'gamerscore', 'timeToBeat', 'status', 'format', 'tier', 'rating', 'review', 'hidden', 'id'];
  const lines = [cols.join(',')];
  for (const r of records) lines.push(cols.map((c) => csvCell(r[c])).join(','));
  // BOM: Excel then reads accents correctly
  return `﻿${lines.join('\r\n')}\r\n`;
}

// ---------- Backup ----------

/** Gzipped JSON archive of the data/ folder (without sessions) */
export function buildBackup(appVersion) {
  const files = {};
  for (const f of BACKUP_FILES) {
    const data = readJson(f);
    if (data !== undefined) files[f] = data;
  }
  const archive = { format: BACKUP_FORMAT, version: BACKUP_VERSION, app: { name: 'Playroom', version: appVersion }, createdAt: new Date().toISOString(), files };
  return zlib.gzipSync(JSON.stringify(archive));
}

const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

/**
 * Checks a backup before anything is written. Throws an Error with a stable code
 * ("format", "version", "account", "content") when the archive cannot be restored.
 */
export function validateBackup(archive) {
  if (!isObject(archive) || archive.format !== BACKUP_FORMAT || !isObject(archive.files)) throw Object.assign(new Error('Not a Playroom backup'), { code: 'format' });
  if (archive.version !== BACKUP_VERSION) throw Object.assign(new Error('Unsupported backup version'), { code: 'version' });
  const files = archive.files;
  for (const name of Object.keys(files)) {
    if (!BACKUP_FILES.includes(name)) throw Object.assign(new Error(`Unexpected file ${name}`), { code: 'content' });
  }
  const acc = files['account.json'];
  if (!isObject(acc) || typeof acc.username !== 'string' || !/^scrypt\$/.test(acc.passwordHash || '')) {
    throw Object.assign(new Error('The backup has no valid account'), { code: 'account' });
  }
  const shapes = {
    'settings.json': isObject,
    'notes.json': (v) => isObject(v) && Object.keys(v).every(validGameId),
    'history.json': isObject,
    'nintendo.json': (v) => isObject(v) || Array.isArray(v),
    'manual.json': manualShapeOk,
    'playnite.json': isObject,
    'webhooks.json': isObject,
    'library.json': (v) => isObject(v) && Array.isArray(v.games),
    'collections.json': collectionsShapeOk,
    'wishlist.json': wishlistShapeOk,
  };
  for (const [name, ok] of Object.entries(shapes)) {
    if (name in files && !ok(files[name])) throw Object.assign(new Error(`${name} is damaged`), { code: 'content' });
  }
  return { files: Object.keys(files), username: acc.username, createdAt: typeof archive.createdAt === 'string' ? archive.createdAt : null };
}

/** Writes a validated backup over data/. Files missing from the archive are removed (except the IGDB cache). */
export function restoreBackup(archive) {
  const summary = validateBackup(archive);
  for (const f of BACKUP_FILES) {
    if (f in archive.files) writeAtomic(f, archive.files[f]);
    else fs.rmSync(path.join(config.dataDir, f), { force: true });
  }
  // Every sign-in is closed: the restored account may have another password
  writeAtomic('sessions.json', []);
  return summary;
}
