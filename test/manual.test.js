// Generic manual games: store invariants, sync coexistence, API, portability and exports.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  MAX_MANUAL_GAMES, manualFile, manualShapeOk, readManual, removeManual, syncManual, upsertManual,
} from '../src/manual/store.js';
import { refreshManualLibrary } from '../src/manual/store.js';
import { normTitle } from '../src/util.js';
import { enrichFromIgdb } from '../src/connectors/igdb.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const PASSWORD = 'correct-horse-battery';
const PORT = 22000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}`;
const serverDir = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-manual-api-'));
let proc;
let logs = '';
let session = '';

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-manual-unit-'));

const req = (method, url, body, { auth = true, headers = {} } = {}) => fetch(BASE + url, {
  method,
  headers: {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(auth && session ? { Cookie: session } : {}),
    ...headers,
  },
  body: body !== undefined ? JSON.stringify(body) : undefined,
});

async function waitForLibrary(check = () => true) {
  for (let i = 0; i < 80; i++) {
    const res = await req('GET', '/api/library');
    if (res.ok) {
      const lib = await res.json();
      if (check(lib)) return lib;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for library. Server log:\n${logs}`);
}

before(async () => {
  proc = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: serverDir,
      DEMO: 'false', VISIBILITY: 'public', PRESENCE_INTERVAL_SECONDS: '0', SYNC_INTERVAL_HOURS: '0',
      STEAM_API_KEY: '', IGDB_CLIENT_ID: '', IGDB_CLIENT_SECRET: '',
    },
  });
  proc.stdout.on('data', (data) => { logs += data; });
  proc.stderr.on('data', (data) => { logs += data; });
  for (let i = 0; i < 80 && !logs.includes('Listening on'); i++) {
    if (proc.exitCode !== null) throw new Error(`Server exited during startup:\n${logs}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.match(logs, /Listening on/, `server did not start:\n${logs}`);
  const code = logs.match(/[A-Z2-9]{4}-[A-Z2-9]{4}/)?.[0];
  assert.ok(code, 'setup code should be present in server output');
  const setup = await req('POST', '/api/setup', {
    code, username: 'owner', password: PASSWORD, settings: { visibility: 'public' },
  }, { auth: false });
  assert.equal(setup.status, 200, await setup.clone().text());
  session = setup.headers.get('set-cookie').split(';')[0];
  await waitForLibrary();
});

after(async () => {
  if (proc && proc.exitCode === null) {
    const exited = new Promise((resolve) => proc.once('exit', resolve));
    proc.kill();
    await exited;
  }
  fs.rmSync(serverDir, { recursive: true, force: true });
});

test('store CRUD, strict validation, IDs, duplicate keys and atomic persistence', () => {
  const dir = tempDir();
  try {
    assert.deepEqual(readManual(dir), { version: 1, games: [] });
    const input = {
      title: '  Chrono Trigger  ', platform: 'emulator', system: 'Super Nintendo', emulator: 'bsnes',
      hours: '24.56', lastPlayed: '2026-11-20', completed: true, online: false,
      cover: 'https://images.example/cover.jpg', banner: 'https://images.example/banner.jpg',
      igdbId: '1164', timeToBeat: '23', note: 'All endings', url: 'https://example.com/game',
    };

    const originalRename = fs.renameSync;
    let renameWasAtomic = false;
    fs.renameSync = function (from, to) {
      renameWasAtomic = from.startsWith(`${manualFile(dir)}.${process.pid}.`)
        && from.endsWith('.tmp')
        && to === manualFile(dir)
        && fs.existsSync(from)
        && !fs.existsSync(to);
      return originalRename.call(fs, from, to);
    };
    let created;
    try { created = upsertManual(dir, input); } finally { fs.renameSync = originalRename; }
    assert.ok(renameWasAtomic, 'the completed temporary file should be renamed over the destination');
    assert.match(created.id, /^manual-[a-f0-9]{12}$/);
    assert.equal(created.entry.title, 'Chrono Trigger');
    assert.equal(created.entry.hours, 24.6);
    assert.equal(created.entry.igdbId, 1164);
    assert.equal(created.entry.timeToBeat, 23);
    assert.ok(fs.existsSync(manualFile(dir)));
    assert.equal(fs.existsSync(`${manualFile(dir)}.tmp`), false, 'successful atomic writes leave no legacy temp file');

    const edited = upsertManual(dir, { title: 'Chrono Trigger DX', note: 'Renamed' }, created.id);
    assert.equal(edited.id, created.id, 'editing a title keeps its immutable ID');
    assert.equal(edited.entry.platform, 'emulator', 'omitted fields survive edits');
    assert.equal(edited.entry.createdAt, created.entry.createdAt);
    assert.equal(readManual(dir).games.length, 1);

    const sameNameElsewhere = upsertManual(dir, { title: 'Chrono Trigger DX', platform: 'pc', system: 'PC', store: 'gog' });
    assert.notEqual(sameNameElsewhere.id, created.id, 'the same title may be owned on a different platform');
    assert.throws(() => upsertManual(dir, { title: ' CHRONO TRIGGER DX ', platform: 'emulator', system: 'Super Nintendo' }), { code: 'exists' });
    assert.throws(() => upsertManual(dir, { title: 'Chrono Trigger DX', platform: 'emulator', system: 'Super Nintendo' }, sameNameElsewhere.id), { code: 'exists' });

    const mapped = syncManual(dir).games.find((game) => game.id === created.id);
    assert.equal(mapped.manual, true);
    assert.equal(mapped.platform, 'emulator');
    assert.equal(mapped.emulator, 'bsnes');
    assert.equal(mapped.raw.title, 'Chrono Trigger DX');
    assert.equal(mapped.lastPlayed, '2026-11-20T00:00:00.000Z');

    const blankHours = upsertManual(dir, { title: 'Blank hours', platform: 'pc', hours: '   ', online: null, store: '' });
    assert.equal(blankHours.entry.hours, null);
    assert.equal(blankHours.entry.store, 'other');
    assert.equal(blankHours.entry.online, null);
    assert.equal(syncManual(dir).games.find((game) => game.id === blankHours.id).online, null);

    for (const bad of [
      { title: 'Bad cover', platform: 'pc', cover: 'javascript:alert(1)' },
      { title: 'Bad banner', platform: 'pc', banner: 'javascript:alert(1)' },
      { title: 'Bad link', platform: 'pc', url: 'javascript:alert(1)' },
      { title: 'Bad date', platform: 'pc', lastPlayed: '2026-02-31' },
      { title: 'Bad hours', platform: 'pc', hours: -1 },
      { title: 'Too many hours', platform: 'pc', hours: 100001 },
      { title: 'Bad time to beat', platform: 'pc', timeToBeat: 0 },
      { title: 'Bad IGDB id', platform: 'pc', igdbId: 'abc' },
      { title: 'Bad store', platform: 'pc', store: 'unknown' },
      { title: 'Bad URL control', platform: 'pc', cover: 'https://example.com/cov\u0000er.jpg' },
      { title: 'Bad HTTP URL', platform: 'pc', url: 'http://example.com' },
      { title: 'Bad completed', platform: 'pc', completed: 'yes' },
      { title: 'Bad platform', platform: 'unknown' },
    ]) assert.throws(() => upsertManual(dir, bad), { code: 'invalid' }, JSON.stringify(bad));

    removeManual(dir, created.id);
    assert.equal(readManual(dir).games.some((game) => game.id === created.id), false);
    assert.throws(() => removeManual(dir, created.id), { code: 'notFound' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store rejects a manual duplicate of an already synchronized game', () => {
  const dir = tempDir();
  try {
    const library = { games: [{ id: 'steam-123', title: 'Hollow Knight', platform: 'pc', manual: false, store: 'steam' }] };
    assert.throws(() => upsertManual(dir, { title: 'Hollow Knight', platform: 'pc', system: 'PC', store: 'gog' }, null, library), { code: 'exists' });
    const otherPlatform = upsertManual(dir, { title: 'Hollow Knight', platform: 'nintendo', system: 'Switch' }, null, library);
    assert.match(otherPlatform.id, /^manual-[a-f0-9]{12}$/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store enforces the maximum game count and validates backup shapes', () => {
  const dir = tempDir();
  try {
    const now = new Date().toISOString();
    const games = Array.from({ length: MAX_MANUAL_GAMES }, (_, index) => ({
      id: `manual-${index.toString(16).padStart(12, '0')}`,
      title: `Game ${index}`, platform: 'other', system: 'Other', createdAt: now, updatedAt: now,
    }));
    const archive = { version: 1, games };
    assert.equal(manualShapeOk(archive), true);
    fs.writeFileSync(manualFile(dir), JSON.stringify(archive));
    assert.throws(() => upsertManual(dir, { title: 'One too many', platform: 'other' }), { code: 'invalid' });
    assert.equal(manualShapeOk({ ...archive, games: [...games, games[0]] }), false, 'over-limit backups are refused');
    assert.equal(manualShapeOk({ version: 1, games: [games[0], games[0]] }), false, 'duplicate IDs are refused');
    assert.equal(manualShapeOk({ version: 1, games: [games[0], { ...games[1], title: games[0].title }] }), false, 'duplicate title/platform/system keys are refused');
    assert.equal(manualShapeOk({ version: 1, games: [{ ...games[0], id: 'bad-id' }] }), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('incremental refresh replaces only manual games and preserves hybrid platform sources', async () => {
  const dir = tempDir();
  try {
    const entry = upsertManual(dir, { title: 'Manual PC', platform: 'pc', store: 'gog', hours: 10 });
    let library = {
      games: [
        { id: 'steam-1', platform: 'pc', store: 'steam', title: 'Steam game' },
        { id: 'playnite-1', platform: 'pc', store: 'epic', title: 'Playnite game' },
        { id: 'romm-1', platform: 'romm', title: 'RomM game' },
        { id: 'nintendo-1', platform: 'nintendo', title: 'Nintendo legacy' },
        { id: 'old-manual', platform: 'pc', manual: true, title: 'Old manual entry' },
      ],
      platforms: { steam: { enabled: true }, pc: { enabled: true } },
    };
    const deps = {
      config: { dataDir: dir, igdb: {} },
      readLibrary: () => library,
      writeAtomic: (_file, next) => { library = next; },
      libraryFile: () => path.join(dir, 'library.json'),
      runSync: async () => {}, enrichFromIgdb: async () => {}, recordSnapshot: () => {}, readNotes: () => ({}),
      computeStats: (games) => ({ games: games.length }), log: () => {}, waitForRunning: async () => {},
    };
    await refreshManualLibrary(deps);
    const ids = library.games.map((game) => game.id);
    for (const id of ['steam-1', 'playnite-1', 'romm-1', 'nintendo-1', entry.id]) assert.ok(ids.includes(id), `${id} must be preserved`);
    assert.equal(ids.includes('old-manual'), false, 'stale manual entries are replaced');
    assert.equal(library.games.filter((game) => game.manual).length, 1);
    assert.equal(library.platforms.manual.ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store edge cases preserve nulls, platform cleanup and completedAt', () => {
  const dir = tempDir();
  try {
    const zero = upsertManual(dir, { title: 'Zero hours', platform: 'pc', hours: 0, store: '' });
    assert.equal(zero.entry.hours, 0);
    assert.equal(syncManual(dir).games.find((game) => game.id === zero.id).hours, 0);

    const nullHours = upsertManual(dir, { title: 'Null hours', platform: 'pc', hours: null });
    assert.equal(nullHours.entry.hours, null);

    const pc = upsertManual(dir, { title: 'Platform cleanup', platform: 'pc', store: 'gog', emulator: 'Dolphin' });
    assert.equal(pc.entry.store, 'gog');
    assert.equal(pc.entry.emulator, null);

    const toEmulator = upsertManual(dir, { platform: 'emulator', emulator: 'Dolphin' }, pc.id);
    assert.equal(toEmulator.entry.store, null);
    assert.equal(toEmulator.entry.emulator, 'Dolphin');

    const completed = upsertManual(dir, { title: 'Completed record', platform: 'other', completed: true });
    const data = readManual(dir);
    data.games.find((game) => game.id === completed.id).completedAt = '2026-11-20T18:00:00.000Z';
    fs.writeFileSync(manualFile(dir), JSON.stringify(data));
    const preserved = upsertManual(dir, { title: 'Completed record renamed' }, completed.id);
    assert.equal(preserved.entry.completedAt, '2026-11-20T18:00:00.000Z');
    assert.equal(syncManual(dir).games.find((game) => game.id === completed.id).completedAt, '2026-11-20T00:00:00.000Z'.replace('T00:00:00.000Z', 'T18:00:00.000Z'));

    fs.writeFileSync(manualFile(dir), '{broken json');
    assert.throws(() => readManual(dir), /not valid JSON/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('concurrent manual refresh calls are serialized and re-read the latest library', async () => {
  const dir = tempDir();
  try {
    upsertManual(dir, { title: 'Concurrent manual', platform: 'emulator', system: 'SNES' });
    let library = { games: [{ id: 'steam-1', platform: 'pc', manual: false, title: 'Steam' }], platforms: {} };
    let enrichmentCount = 0;
    let releaseEnrichment;
    const enrichmentGate = new Promise((resolve) => { releaseEnrichment = resolve; });
    const deps = {
      config: { dataDir: dir, igdb: {} },
      readLibrary: () => library,
      writeAtomic: (_file, next) => { library = next; },
      libraryFile: () => path.join(dir, 'library.json'),
      runSync: async () => {},
      enrichFromIgdb: async () => { enrichmentCount++; await enrichmentGate; },
      recordSnapshot: () => {}, readNotes: () => ({}),
      computeStats: (games) => ({ games: games.length }), log: () => {}, waitForRunning: async () => {},
    };

    const first = refreshManualLibrary(deps);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = refreshManualLibrary(deps);
    await new Promise((resolve) => setTimeout(resolve, 5));
    library = { ...library, games: [...library.games, { id: 'new-api-game', platform: 'nintendo', title: 'API game' }] };
    releaseEnrichment();
    await Promise.all([first, second]);

    assert.equal(enrichmentCount, 2);
    assert.ok(library.games.some((game) => game.id === 'steam-1'));
    assert.ok(library.games.some((game) => game.id === 'new-api-game'));
    assert.equal(library.games.filter((game) => game.manual).length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('IGDB enrichment never replaces a manually selected cover', async () => {
  const dir = tempDir();
  try {
    const title = 'Manual cover preservation';
    const cached = {
      v: 2, id: 7001, modes: [1], cover: 'https://images.igdb.com/igdb/image/upload/t_cover_big_2x/coigdb.jpg',
      hero: 'https://images.igdb.com/igdb/image/upload/t_1080p/scigdb.jpg', ttbDetail: null,
    };
    fs.writeFileSync(path.join(dir, 'igdb-cache.json'), JSON.stringify({ [normTitle(title)]: cached }));
    const manual = { id: 'manual-000000000001', title, platform: 'pc', manual: true, cover: 'https://covers.example/chosen.jpg', hero: null };
    const synchronized = { id: 'ps-1', title, platform: 'playstation', cover: 'https://covers.example/old.jpg', hero: null };
    await enrichFromIgdb([manual, synchronized], { clientId: 'test-client', clientSecret: 'test-secret' }, dir, {});
    assert.equal(manual.cover, 'https://covers.example/chosen.jpg');
    assert.equal(manual.hero, cached.hero, 'a missing manual banner can still be enriched');
    assert.equal(synchronized.cover, cached.cover, 'non-manual games continue to receive IGDB artwork');
    assert.equal(synchronized.coverFallback, 'https://covers.example/old.jpg');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('manual API is unavailable in demo mode', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'playroom-manual-demo-'));
  const port = 24000 + Math.floor(Math.random() * 1000);
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dir,
      DEMO: 'true', VISIBILITY: 'public', PRESENCE_INTERVAL_SECONDS: '0', SYNC_INTERVAL_HOURS: '0',
      STEAM_API_KEY: '', IGDB_CLIENT_ID: '', IGDB_CLIENT_SECRET: '',
    },
  });
  let childLogs = '';
  child.stdout.on('data', (data) => { childLogs += data; });
  child.stderr.on('data', (data) => { childLogs += data; });
  try {
    for (let i = 0; i < 80 && !childLogs.includes('Listening on'); i++) {
      if (child.exitCode !== null) throw new Error(`demo server exited:\n${childLogs}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.match(childLogs, /Listening on/);
    const response = await fetch(`http://127.0.0.1:${port}/api/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Demo game', platform: 'pc' }),
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, 'demo');
  } finally {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill();
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('HTTP manual routes cover invalid contracts and duplicate IDs', async () => {
  assert.equal((await req('POST', '/api/manual/bad-id', { title: 'Bad route', platform: 'pc' })).status, 400);
  assert.equal((await req('PUT', '/api/manual', { title: 'Missing id', platform: 'pc' })).status, 400);
  assert.equal((await req('PUT', '/api/manual/manual-000000000001', { title: 'Missing game', platform: 'pc' })).status, 404);
  assert.equal((await req('GET', '/api/manual/manual-000000000001')).status, 404);
  assert.equal((await req('GET', '/api/manual/not-an-id')).status, 404);

  const body = await fetch(BASE + '/api/manual', {
    method: 'POST',
    headers: { Cookie: session, 'Content-Type': 'text/plain' },
    body: '{not json}',
  });
  assert.equal(body.status, 400);

  const first = await req('POST', '/api/manual', { title: 'Duplicate contract', platform: 'other', system: 'Web' });
  assert.equal(first.status, 200, await first.clone().text());
  const duplicate = await req('POST', '/api/manual', { title: ' Duplicate contract ', platform: 'other', system: 'Web' });
  assert.equal(duplicate.status, 400);
  assert.equal((await duplicate.json()).error, 'exists');
  const firstRecord = (await (await req('GET', '/api/manual')).json()).games.find((game) => game.title === 'Duplicate contract');
  if (firstRecord) assert.equal((await req('DELETE', `/api/manual/${firstRecord.id}`)).status, 200);
});

test('HTTP manual CRUD is owner-only, same-origin and reflected in the library', async () => {
  assert.equal((await req('GET', '/api/manual', undefined, { auth: false })).status, 401);
  assert.equal((await req('POST', '/api/manual', { title: 'Anonymous', platform: 'pc' }, { auth: false })).status, 401);
  assert.equal((await req('POST', '/api/manual', { title: 'Cross origin', platform: 'pc' }, {
    headers: { Origin: 'https://evil.example' },
  })).status, 403);

  const created = await req('POST', '/api/manual', {
    title: 'Library manual entry', platform: 'pc', system: 'PC (Windows)', store: 'gog', hours: 4.5,
    lastPlayed: '2026-11-20', cover: 'https://covers.example/manual.jpg', note: 'Saved by the owner',
  });
  assert.equal(created.status, 200, await created.clone().text());
  const { id } = await created.json();
  assert.match(id, /^manual-[a-f0-9]{12}$/);

  const formulaTitle = '=1+1';
  const formulaRes = await req('POST', '/api/manual', { title: formulaTitle, platform: 'other', system: 'Web' });
  assert.equal(formulaRes.status, 200, await formulaRes.clone().text());
  const { id: formulaId } = await formulaRes.json();

  const edit = await req('PUT', `/api/manual/${id}`, { title: 'Edited manual entry', hours: 9, completed: true });
  assert.equal(edit.status, 200, await edit.clone().text());
  assert.equal((await edit.json()).id, id, 'edits keep the generated ID stable');

  const records = (await (await req('GET', '/api/manual')).json()).games;
  assert.equal(records.find((game) => game.id === id).title, 'Edited manual entry');
  const library = await waitForLibrary((lib) => lib.games.some((game) => game.id === id) && lib.games.some((game) => game.id === formulaId));
  const synced = library.games.find((game) => game.id === id);
  assert.equal(synced.manual, true);
  assert.equal(synced.hours, 9);
  assert.equal(synced.completed, true);

  const jsonExport = await (await req('GET', '/api/export')).json();
  assert.ok(jsonExport.games.some((game) => game.id === id && game.title === 'Edited manual entry'));
  assert.ok(jsonExport.games.some((game) => game.id === formulaId && game.title === formulaTitle));
  const csv = await (await req('GET', '/api/export?format=csv')).text();
  assert.match(csv, /\r\n'=1\+1,/u, 'formula-leading titles are prefixed to prevent CSV injection');
  assert.match(csv, new RegExp(id));

  const backupResponse = await req('GET', '/api/backup');
  assert.equal(backupResponse.status, 200);
  const backup = JSON.parse(zlib.gunzipSync(Buffer.from(await backupResponse.arrayBuffer())).toString('utf8'));
  assert.ok(backup.files['manual.json'].games.some((game) => game.id === id));
  assert.ok(backup.files['manual.json'].games.some((game) => game.id === formulaId));

  const corrupt = structuredClone(backup);
  corrupt.files['manual.json'].games[0].id = 'bad-manual-id';
  const rejected = await req('POST', '/api/restore', { password: PASSWORD, backup: corrupt });
  assert.equal(rejected.status, 400);
  assert.equal((await rejected.json()).error, 'backup.content');
  assert.ok((await (await req('GET', '/api/manual')).json()).games.some((game) => game.id === id), 'invalid restore does not change current data');

  assert.equal((await req('DELETE', `/api/manual/${id}`)).status, 200);
  assert.equal((await req('DELETE', `/api/manual/${id}`)).status, 404);
  await waitForLibrary((lib) => !lib.games.some((game) => game.id === id));

  const restored = await req('POST', '/api/restore', { password: PASSWORD, backup });
  assert.equal(restored.status, 200, await restored.clone().text());
  session = '';
  const login = await req('POST', '/api/login', { username: 'owner', password: PASSWORD }, { auth: false });
  assert.equal(login.status, 200, await login.clone().text());
  session = login.headers.get('set-cookie').split(';')[0];
  const restoredManual = await waitForLibrary((lib) => lib.games.some((game) => game.id === id) && lib.games.some((game) => game.id === formulaId));
  assert.ok(restoredManual.games.some((game) => game.id === id));
  assert.deepEqual((await (await req('GET', '/api/manual')).json()).games.map((game) => game.id).sort(), [id, formulaId].sort());
});
