/* Automatic local backups in their own IndexedDB, plus optional GitHub Gist sync.
   Pure helpers are exported so node --test can cover them without a browser. */

const DB_NAME = 'flow-suite-backups';
const DB_VERSION = 1;
const STORE = 'snapshots';

export const MAX_SNAPSHOTS = 20;
export const GIST_FILE = 'flowboard-backup.json';
export const TOKEN_KEY = 'flow-gist-token';

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    let out;
    try { out = fn(store); } catch (e) { reject(e); return; }
    tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function docStats(doc) {
  const boards = (doc && doc.boards) || [];
  let lists = 0; let cards = 0;
  boards.forEach(b => (b.lists || []).forEach(l => { lists += 1; cards += (l.cards || []).length; }));
  return { boards: boards.length, lists, cards };
}

/** Cheap content hash — enough to skip identical snapshots. */
export function hashDoc(doc) {
  const s = JSON.stringify(doc || {});
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36) + '-' + s.length;
}

export function snapshotSize(doc) {
  try { return JSON.stringify(doc || {}).length; } catch (e) { return 0; }
}

export function dayKey(iso) {
  return String(iso || '').slice(0, 10);
}

/** Decides whether a snapshot is worth writing. Pure so it can be tested. */
export function shouldSnapshot(latest, doc, kind, nowIso) {
  if (!doc) return false;
  const hash = hashDoc(doc);
  if (!latest) return true;
  if (latest.hash === hash) return false;
  if (kind === 'daily' && latest.kind === 'daily' && dayKey(latest.at) === dayKey(nowIso)) return false;
  return true;
}

async function allSnapshots() {
  const rows = await run('readonly', (store) => store.getAll());
  return (rows || []).sort((a, b) => b.id - a.id);
}

export async function listSnapshots() {
  try {
    const rows = await allSnapshots();
    return rows.map(r => ({ id: r.id, at: r.at, kind: r.kind, stats: r.stats || docStats(r.doc), size: r.size || 0 }));
  } catch (e) {
    return [];
  }
}

export async function latestSnapshot() {
  try {
    const rows = await allSnapshots();
    return rows[0] || null;
  } catch (e) {
    return null;
  }
}

export async function addSnapshot(doc, kind = 'edit', nowIso = new Date().toISOString()) {
  if (!doc) return null;
  try {
    const latest = await latestSnapshot();
    if (!shouldSnapshot(latest, doc, kind, nowIso)) return null;
    const record = { at: nowIso, kind, hash: hashDoc(doc), stats: docStats(doc), size: snapshotSize(doc), doc: JSON.parse(JSON.stringify(doc)) };
    await run('readwrite', (store) => store.add(record));
    await pruneSnapshots();
    return record;
  } catch (e) {
    return null;
  }
}

export async function pruneSnapshots() {
  try {
    const rows = await allSnapshots();
    const extra = rows.slice(MAX_SNAPSHOTS);
    if (!extra.length) return 0;
    await run('readwrite', (store) => { extra.forEach(r => store.delete(r.id)); });
    return extra.length;
  } catch (e) {
    return 0;
  }
}

export async function getSnapshot(id) {
  try {
    return await run('readonly', (store) => store.get(id));
  } catch (e) {
    return null;
  }
}

export async function deleteSnapshot(id) {
  try { await run('readwrite', (store) => store.delete(id)); return true; } catch (e) { return false; }
}

export async function clearSnapshots() {
  try { await run('readwrite', (store) => store.clear()); return true; } catch (e) { return false; }
}

/* ------------------------------------------------------------ gist sync */
export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
}

export function setToken(value) {
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
    return true;
  } catch (e) { return false; }
}

/** Never send the sync token (or anything secret) to GitHub or into an export. */
export function stripSecrets(doc) {
  const copy = JSON.parse(JSON.stringify(doc || {}));
  if (copy.settings && copy.settings.sync) copy.settings.sync = { ...copy.settings.sync, token: undefined };
  return copy;
}

async function gh(path, { method = 'GET', token, body } = {}) {
  const res = await fetch('https://api.github.com' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
  if (!res.ok) {
    const msg = (data && data.message) || ('HTTP ' + res.status);
    throw new Error(msg);
  }
  return data;
}

export async function gistTest(token) {
  if (!token) throw new Error('missing token');
  const user = await gh('/user', { token });
  return { login: user.login, name: user.name || user.login };
}

export async function gistPush({ token, gistId, doc, description }) {
  const content = JSON.stringify(stripSecrets(doc), null, 1);
  const files = { [GIST_FILE]: { content } };
  if (gistId) {
    const data = await gh('/gists/' + gistId, { method: 'PATCH', token, body: { files, description: description || 'Flowboard backup' } });
    return { gistId: data.id, url: data.html_url, raw: rawUrl(data) };
  }
  const data = await gh('/gists', { method: 'POST', token, body: { description: description || 'Flowboard backup', public: false, files } });
  return { gistId: data.id, url: data.html_url, raw: rawUrl(data) };
}

function rawUrl(gist) {
  const f = gist && gist.files && gist.files[GIST_FILE];
  return (f && (f.raw_url || '')) || '';
}

export async function gistPull({ token, gistId }) {
  if (!gistId) throw new Error('missing gist');
  const data = await gh('/gists/' + gistId, { token });
  const file = data && data.files && data.files[GIST_FILE];
  if (!file) throw new Error('file not found in gist');
  let content = file.content;
  if (file.truncated && file.raw_url) {
    const res = await fetch(file.raw_url);
    content = await res.text();
  }
  const doc = JSON.parse(content);
  return { doc, updatedAt: doc.updatedAt || null, url: data.html_url };
}

/** Simple conflict rule: the newest updatedAt wins; caller saves a snapshot first. */
export function pickWinner(localDoc, remoteDoc) {
  const localAt = Date.parse((localDoc && localDoc.updatedAt) || 0) || 0;
  const remoteAt = Date.parse((remoteDoc && remoteDoc.updatedAt) || 0) || 0;
  if (!remoteDoc) return { doc: localDoc, winner: 'local', localAt, remoteAt };
  if (remoteAt > localAt) return { doc: remoteDoc, winner: 'remote', localAt, remoteAt };
  return { doc: localDoc, winner: 'local', localAt, remoteAt };
}
