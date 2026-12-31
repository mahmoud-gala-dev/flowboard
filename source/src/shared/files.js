/* Card attachments: blobs live in their own IndexedDB store; images are compressed before saving. */
const DB_NAME = 'flow-suite-files';
const DB_VERSION = 1;
const STORE = 'files';

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const IMAGE_COMPRESS_ABOVE = 600 * 1024;

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    let out;
    try { out = fn(store); } catch (e) { reject(e); return; }
    tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
    tx.onerror = () => reject(tx.error);
  });
}

export async function putBlob(key, blob) {
  await withStore('readwrite', (store) => store.put(blob, key));
  return key;
}

export async function getBlob(key) {
  try { return await withStore('readonly', (store) => store.get(key)); } catch (e) { return null; }
}

export async function delBlob(key) {
  try { await withStore('readwrite', (store) => store.delete(key)); return true; } catch (e) { return false; }
}

export async function listKeys() {
  try { return (await withStore('readonly', (store) => store.getAllKeys())) || []; } catch (e) { return []; }
}

export async function storageEstimate() {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return { usage: est.usage || 0, quota: est.quota || 0 };
    }
  } catch (e) {}
  return { usage: 0, quota: 0 };
}

/** Scales a big image down and re-encodes it as JPEG. Falls back to the original on any failure. */
export async function compressImage(file, maxDim = 1600, quality = 0.82) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) return { blob: file, width: bitmap.width, height: bitmap.height, compressed: false };
    if (blob.size >= file.size) return { blob: file, width: bitmap.width, height: bitmap.height, compressed: false };
    return { blob, width: w, height: h, compressed: true };
  } catch (e) {
    return { blob: file, width: null, height: null, compressed: false };
  }
}

function uidLocal() {
  return 'f-' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

/** Stores one file and returns the attachment record kept on the card. */
export async function prepareAttachment(file) {
  if (!file) throw new Error('no file');
  if (file.size > MAX_ATTACHMENT_BYTES) throw new Error('too-large');
  const isImage = /^image\//.test(file.type || '');
  let blob = file;
  let width = null; let height = null; let compressed = false;
  if (isImage && file.size > IMAGE_COMPRESS_ABOVE) {
    const out = await compressImage(file);
    blob = out.blob; width = out.width; height = out.height; compressed = out.compressed;
  }
  const key = uidLocal();
  await putBlob(key, blob);
  return {
    id: uidLocal(), name: file.name || 'file', size: blob.size, type: blob.type || file.type || '',
    key, kind: isImage ? 'image' : 'file', width, height, compressed, addedAt: new Date().toISOString(),
  };
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
  return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

const urlCache = new Map();

export async function attachmentURL(att) {
  if (!att) return null;
  if (att.url) return att.url;
  if (att.inline && att.url) return att.url;
  if (!att.key) return null;
  if (urlCache.has(att.key)) return urlCache.get(att.key);
  const blob = await getBlob(att.key);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(att.key, url);
  return url;
}

export function attachmentSize(att) {
  if (!att) return 0;
  if (att.size) return att.size;
  if (att.inline && att.url) return Math.round(String(att.url).length * 0.75);
  return 0;
}

export function totalAttachmentBytes(doc) {
  let total = 0;
  (doc && doc.boards || []).forEach(b => (b.lists || []).forEach(l => (l.cards || []).forEach(c => {
    (c.attachments || []).forEach(a => { total += attachmentSize(a); });
  })));
  return total;
}

/** Deletes blobs nothing references any more. */
export async function gcFiles(doc) {
  const used = new Set();
  (doc && doc.boards || []).forEach(b => (b.lists || []).forEach(l => (l.cards || []).forEach(c => {
    (c.attachments || []).forEach(a => { if (a.key) used.add(a.key); });
  })));
  const keys = await listKeys();
  let removed = 0;
  for (const k of keys) {
    if (!used.has(k)) { await delBlob(k); removed += 1; }
  }
  return removed;
}
