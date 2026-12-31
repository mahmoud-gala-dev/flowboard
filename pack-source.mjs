#!/usr/bin/env node
// Packs the buildable tree in source/ into flowboard-source.b64 (base64 gzip tar).
// usage: node pack-source.mjs [out.b64]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const out = process.argv[2] || 'flowboard-source.b64';
const root = 'source';
const include = ['package.json', 'vite.board.min.config.js', 'index.board.html', 'src', 'tests', 'e2e'];

function walk(dir, base = '') {
  const rows = [];
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
    const full = path.join(dir, name);
    const rel = path.join(base, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) rows.push(...walk(full, rel));
    else rows.push({ full, rel });
  }
  return rows;
}

const files = [];
for (const item of include) {
  const full = path.join(root, item);
  if (!fs.existsSync(full)) continue;
  if (fs.statSync(full).isDirectory()) files.push(...walk(full, item));
  else files.push({ full, rel: item });
}

const chunks = [];
let offset = 0;
const octal = (n, len) => n.toString(8).padStart(len, '0') + '\0';
for (const f of files) {
  const data = fs.readFileSync(f.full);
  const header = Buffer.alloc(512);
  header.write(f.rel.slice(0, 100), 0, 'utf8');
  header.write(octal(0o644, 7), 100, 'utf8');
  header.write(octal(0, 7), 108, 'utf8');
  header.write(octal(0, 7), 116, 'utf8');
  header.write(octal(data.length, 11), 124, 'utf8');
  header.write(octal(Math.floor(Date.now() / 1000), 11), 136, 'utf8');
  header.write('        ', 148, 'utf8');
  header.write('0', 156, 'utf8');
  header.write('ustar\0', 257, 'utf8');
  header.write('00', 263, 'utf8');
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += header[i];
  header.write(octal(sum, 6), 148, 'utf8');
  header.write(' ', 154, 'utf8');
  chunks.push(header, data);
  const pad = (512 - (data.length % 512)) % 512;
  if (pad) chunks.push(Buffer.alloc(pad));
  offset += 512 + data.length + pad;
}
chunks.push(Buffer.alloc(1024));
const tar = Buffer.concat(chunks);
fs.writeFileSync(out, zlib.gzipSync(tar, { level: 9 }).toString('base64'));
console.log('packed', files.length, 'files ->', out, (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
