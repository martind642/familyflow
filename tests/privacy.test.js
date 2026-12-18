const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

function files() {
  const out = [];
  function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'vendor' || entry.name === 'tests') return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(js|html|css|md|webmanifest|json)$/.test(entry.name) && entry.name !== 'package-lock.json') out.push(full);
    });
  }
  walk(root);
  return out;
}

test('öffentliche Dateien enthalten keine Alt-Geheimnisse, Tracker oder CDN-Schriften', function () {
  const banned = [
    '1982',
    'Maximilian',
    'Constantin',
    'Konstantin',
    'script.google.com',
    'AKfycb',
    'fonts.googleapis',
    'fonts.gstatic',
    'googletagmanager',
    'google-analytics',
    'cdn.jsdelivr',
    'unpkg.com',
    'cdnjs.cloudflare',
    'Taschengeld-Zentrale',
    'taschengeld-zentrale',
    'taschengeld-familie.json',
    'martind642',
    'tz2:'
  ];
  const hits = [];
  files().forEach(function (file) {
    const text = fs.readFileSync(file, 'utf8');
    banned.forEach(function (word) {
      if (text.indexOf(word) >= 0) hits.push(path.relative(root, file) + ' enthält ' + word);
    });
  });
  assert.deepEqual(hits, []);
});

test('config.js hat keine echten Client-IDs', function () {
  const text = fs.readFileSync(path.join(root, 'config.js'), 'utf8');
  assert.match(text, /googleClientId:\s*""/);
  assert.match(text, /microsoftClientId:\s*""/);
  assert.match(text, /dropboxAppKey:\s*""/);
  assert.equal(/[0-9a-f]{8}-[0-9a-f]{4}-/.test(text), false);
  assert.equal(text.includes('apps.googleusercontent.com'), false);
});
