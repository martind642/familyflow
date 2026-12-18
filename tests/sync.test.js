const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTZ, jsonResponse, mockFetch } = require('./helpers');

const TZ = loadTZ();
const S = TZ.sync;
const L = TZ.logic;
const DAY = new Date('2026-06-15T10:00:00.000Z');

function docWith(name) {
  const doc = L.emptyDoc(DAY);
  doc.family.name = name;
  doc.family.updatedAt = doc.updatedAt;
  return doc;
}

test('Zusammenführen behält beide Aufgaben und lässt die neuere Löschung gewinnen', function () {
  const local = docWith('Familie');
  const remote = L.clone(local);
  local.tasks.push({ id: 't1', name: 'Tisch', amount: 1, typ: 'täglich', childId: '', maxProTag: null, active: true, createdAt: local.updatedAt, updatedAt: '2026-06-15T10:00:00.000Z', deleted: false });
  remote.tasks.push({ id: 't2', name: 'Müll', amount: 1, typ: 'wöchentlich', childId: '', maxProTag: null, active: true, createdAt: remote.updatedAt, updatedAt: '2026-06-15T11:00:00.000Z', deleted: false });
  remote.tasks.push({ id: 't1', name: 'Tisch', amount: 1, typ: 'täglich', childId: '', maxProTag: null, active: true, createdAt: local.updatedAt, updatedAt: '2026-06-15T12:00:00.000Z', deleted: true });
  const merged = S.mergeDocs(local, remote);
  const ids = L.active(merged.tasks).map(function (t) { return t.id; }).join(',');
  assert.equal(ids, 't2');
  const tomb = merged.tasks.find(function (t) { return t.id === 't1'; });
  assert.equal(tomb.deleted, true);
  const olderDelete = S.mergeDocs(
    Object.assign(L.clone(local), { tasks: [{ id: 't3', name: 'Neu', updatedAt: '2026-06-16T00:00:00.000Z', deleted: false }] }),
    { tasks: [{ id: 't3', name: 'Neu', updatedAt: '2026-06-15T00:00:00.000Z', deleted: true }] }
  );
  assert.equal(olderDelete.tasks[0].deleted, false);
});

test('leeres Gerät übernimmt die Cloud-Datei', async function () {
  const remoteDoc = docWith('Cloud');
  remoteDoc.children.push({ id: 'k1', name: 'Kind 1', deleted: false, updatedAt: remoteDoc.updatedAt });
  const provider = {
    kind: 'fake',
    async pull() { return { doc: remoteDoc, etag: '1' }; },
    async push() { throw new Error('leeres Gerät soll nicht hochladen'); }
  };
  const blank = await S.syncWithProvider(L.emptyDoc(DAY), provider, DAY);
  assert.equal(blank.status, 'pulled');
  assert.equal(blank.doc.family.name, 'Cloud');
});

test('ein Schreibkonflikt wird neu gelesen und zusammengeführt', async function () {
  const remoteDoc = docWith('Cloud');
  remoteDoc.children.push({ id: 'k1', name: 'Kind 1', deleted: false, updatedAt: remoteDoc.updatedAt });
  let pulls = 0;
  const provider = {
    kind: 'fake',
    async pull() {
      pulls++;
      return { doc: remoteDoc, etag: pulls === 1 ? '1' : '2' };
    },
    async push(doc, etag) {
      if (etag === '1') throw new S.SyncError('Konflikt', 'CONFLICT');
      assert.equal(etag, '2');
      assert.equal(doc.children.length, 2);
      return { etag: '3' };
    }
  };
  const local = docWith('Lokal');
  local.updatedAt = '2026-06-16T00:00:00.000Z';
  local.family.updatedAt = local.updatedAt;
  local.children.push({ id: 'lokal-kind', name: 'Kind 1', deleted: false, updatedAt: local.updatedAt });
  const again = await S.syncWithProvider(local, provider, DAY);
  assert.equal(again.status, 'merged');
  assert.equal(again.etag, '3');
});

test('Google Drive legt die Datei an, liest sie und sendet If-Match', async function () {
  const doc = docWith('Familie');
  const net = mockFetch([
    { match: function (c) { return c.method === 'POST' && c.url.indexOf('oauth2.googleapis.com/token') >= 0; }, respond: function () { return jsonResponse(200, { access_token: 'ya-neu', expires_in: 3600, refresh_token: 'rt' }); } },
    { match: function (c) { return c.method === 'POST' && c.url.indexOf('/drive/v3/files?') >= 0; }, respond: function () { return jsonResponse(200, { id: 'file-1', webViewLink: 'https://drive.google.com/file/d/file-1/view' }); } },
    { match: function (c) { return c.method === 'PATCH' && c.url.indexOf('uploadType=media') >= 0; }, respond: function () { return jsonResponse(200, { etag: '"e1"' }); } },
    { match: function (c) { return c.method === 'GET' && c.url.indexOf('fields=') >= 0; }, respond: function () { return jsonResponse(200, { id: 'file-1', etag: '"e1"' }); } },
    { match: function (c) { return c.method === 'GET' && c.url.indexOf('alt=media') >= 0; }, respond: function () { return jsonResponse(200, doc, { etag: '"e1"' }); } },
    { match: function (c) { return c.method === 'POST' && c.url.indexOf('grant_type=refresh_token') >= 0; }, respond: function () { return jsonResponse(200, { access_token: 'ya-frisch', expires_in: 3600 }); } }
  ]);
  const adapter = new S.GoogleDriveAdapter({ clientId: 'abc.apps.googleusercontent.com', fetch: net.fetch, tokens: null, fileId: '' });
  const url = adapter.authUrl({ challenge: 'chal', state: 'st', redirectUri: 'https://familyflow.example/' });
  assert.match(url, /https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth/);
  assert.match(url, /drive\.file/);
  assert.match(url, /code_challenge=chal/);
  await adapter.exchange('code', 'verifier', 'https://familyflow.example/');
  const created = await adapter.createFile(doc);
  assert.equal(created.fileId, 'file-1');
  const createCall = net.calls.find(function (c) { return c.method === 'POST' && c.url.indexOf('/drive/v3/files') >= 0; });
  assert.match(createCall.body, /familyflow-daten\.json/);
  const upload = net.calls.find(function (c) { return c.method === 'PATCH'; });
  assert.match(upload.url, /uploadType=media/);
  adapter.client.tokens.expires_at = Date.now() - 1000;
  adapter.client.tokens.refresh_token = 'rt';
  const pulled = await adapter.pull();
  assert.equal(pulled.doc.family.name, 'Familie');
  assert.equal(pulled.etag, '"e1"');
  net.routes = null;
  const conflictNet = mockFetch([
    { match: function (c) { return c.method === 'PATCH'; }, respond: function (c) { assert.equal(c.headers['If-Match'], '"e1"'); return jsonResponse(412, {}); } }
  ]);
  adapter.fetch = conflictNet.fetch;
  adapter.client.fetch = conflictNet.fetch;
  adapter.client.tokens.expires_at = Date.now() + 3600 * 1000;
  await assert.rejects(function () { return adapter.push(doc, '"e1"'); }, function (err) { return err.code === 'CONFLICT'; });
});

test('OneDrive legt den Ordner an, schreibt die Datei und löst einen Freigabelink auf', async function () {
  const doc = docWith('Familie');
  let contentGets = 0;
  let contentPuts = 0;
  const net = mockFetch([
    { match: function (c) { return c.method === 'PUT' && c.url.indexOf('/content') >= 0; }, respond: function (c) {
      contentPuts++;
      if (contentPuts === 1) {
        assert.equal(c.headers['If-Match'], '"od"');
        return jsonResponse(404, {});
      }
      return jsonResponse(200, { id: 'item-9', eTag: '"od2"', webUrl: 'https://1drv.ms/u/test', parentReference: { driveId: 'drive-1' } });
    } },
    { match: function (c) { return c.method === 'POST' && c.url.indexOf('/root/children') >= 0; }, respond: function (c) { assert.match(c.body, /FamilyFlow/); return jsonResponse(201, { id: 'folder' }); } },
    { match: function (c) { return c.url.indexOf('/shares/') >= 0; }, respond: function (c) { assert.match(c.url, /\/shares\/u!/); return jsonResponse(200, { id: 'shared-item', parentReference: { driveId: 'drive-9' } }); } },
    { match: function (c) { return c.method === 'GET' && c.url.indexOf('/content') >= 0; }, respond: function () {
      contentGets++;
      if (contentGets === 1) return jsonResponse(404, {});
      return jsonResponse(200, doc, { etag: '"od2"' });
    } }
  ]);
  const adapter = new S.OneDriveAdapter({
    clientId: '11111111-1111-1111-1111-111111111111',
    fetch: net.fetch,
    tokens: { access_token: 'ms', expires_at: Date.now() + 3600000 },
    shareUrl: 'https://1drv.ms/u/s!abc'
  });
  const auth = adapter.authUrl({ challenge: 'chal', state: 'st', redirectUri: 'https://familyflow.example/' });
  assert.match(auth, /login\.microsoftonline\.com\/common\/oauth2\/v2\.0\/authorize/);
  assert.match(auth, /Files\.ReadWrite/);
  assert.match(auth, /code_challenge_method=S256/);
  const pushed = await adapter.push(doc, '"od"');
  assert.equal(pushed.itemId, 'item-9');
  assert.equal(adapter.driveId, 'drive-1');
  adapter.itemId = '';
  adapter.driveId = '';
  const pulled = await adapter.pull();
  assert.equal(pulled.doc.family.name, 'Familie');
  assert.equal(adapter.itemId, 'shared-item');
  assert.equal(adapter.driveId, 'drive-9');
});

test('Dropbox lädt mit rev und legt mit add an', async function () {
  const doc = docWith('Familie');
  const net = mockFetch([
    {
      match: function (c) { return c.url.indexOf('/files/download') >= 0; },
      respond: function (c) {
        assert.match(c.headers['Dropbox-API-Arg'], /familyflow-daten\.json/);
        return jsonResponse(200, doc, { 'dropbox-api-result': JSON.stringify({ rev: 'rev-a' }) });
      }
    },
    {
      match: function (c) { return c.url.indexOf('/files/upload') >= 0; },
      respond: function (c) {
        const arg = JSON.parse(c.headers['Dropbox-API-Arg']);
        if (!arg.mode.update) {
          assert.equal(arg.mode['.tag'], 'add');
          return jsonResponse(409, { error_summary: 'conflict' });
        }
        assert.equal(arg.mode['.tag'], 'update');
        assert.equal(arg.mode.update, 'rev-a');
        return jsonResponse(200, { rev: 'rev-b' });
      }
    }
  ]);
  const adapter = new S.DropboxAdapter({
    appKey: 'dropbox-app-key',
    fetch: net.fetch,
    tokens: { access_token: 'db', expires_at: Date.now() + 3600000 },
    path: '/familyflow-daten.json'
  });
  const auth = adapter.authUrl({ challenge: 'chal', state: 'st', redirectUri: 'https://familyflow.example/' });
  assert.match(auth, /dropbox\.com\/oauth2\/authorize/);
  assert.match(auth, /files\.content\.read/);
  assert.match(auth, /token_access_type=offline/);
  const pulled = await adapter.pull();
  assert.equal(pulled.etag, 'rev-a');
  await assert.rejects(function () { return adapter.push(doc, null); }, function (err) { return err.code === 'CONFLICT'; });
  const saved = await adapter.push(doc, 'rev-a');
  assert.equal(saved.etag, 'rev-b');
});

test('WebDAV sendet Basic und If-Match und legt bei 404 neu an', async function () {
  const doc = docWith('Familie');
  const url = 'https://cloud.example.de/remote.php/dav/files/user/FamilyFlow/familyflow-daten.json';
  const net = mockFetch([
    { match: function (c) { return c.method === 'GET'; }, respond: function (c) {
      assert.match(c.headers.Authorization, /^Basic /);
      return jsonResponse(404, '');
    } },
    { match: function (c) { return c.method === 'PUT'; }, respond: function (c) {
      if (c.headers['If-Match']) {
        assert.equal(c.headers['If-Match'], '"dav-1"');
        return jsonResponse(412, '');
      }
      assert.equal(c.headers['Content-Type'], 'application/json');
      return jsonResponse(201, '', { etag: '"dav-1"' });
    } }
  ]);
  const adapter = new S.WebDavAdapter({ url: url, username: 'familie', password: 'geheim-lokal', fetch: net.fetch });
  const first = await adapter.pull();
  assert.equal(first.doc, null);
  const saved = await adapter.push(doc, null);
  assert.equal(saved.etag, '"dav-1"');
  await assert.rejects(function () { return adapter.push(doc, '"dav-1"'); }, function (err) { return err.code === 'CONFLICT'; });
  const decoded = Buffer.from(net.calls[0].headers.Authorization.replace('Basic ', ''), 'base64').toString();
  assert.equal(decoded, 'familie:geheim-lokal');
});

test('Kopplungslink enthält keine Geheimnisse', function () {
  const hash = S.buildPairing({
    provider: 'webdav',
    clientId: 'public-client',
    fileId: 'datei-1',
    path: '/familyflow-daten.json',
    share: 'https://1drv.ms/u/s!abc',
    webdavUrl: 'https://cloud.example.de/remote.php/dav/files/user/FamilyFlow/familyflow-daten.json',
    password: 'darf-nicht-rein',
    pin: '1357',
    token: 'ya-geheim'
  });
  assert.equal(hash.includes('darf-nicht-rein'), false);
  assert.equal(hash.includes('1357'), false);
  assert.equal(hash.includes('ya-geheim'), false);
  const parsed = S.parsePairing('#' + hash);
  assert.equal(parsed.provider, 'webdav');
  assert.equal(parsed.clientId, 'public-client');
  assert.equal(parsed.fileId, 'datei-1');
  assert.equal(parsed.password, undefined);
  const oauth = S.parseOAuthRedirect('https://familyflow.example/?code=abc&state=st');
  assert.equal(oauth.code, 'abc');
  assert.equal(oauth.state, 'st');
});

test('Hilfe beschreibt jeden Anbieter mit der echten Weiterleitungs-URI', function () {
  const h = TZ.help;
  assert.match(h.google.steps.join('\n'), /console\.cloud\.google\.com/);
  assert.match(h.google.steps.join('\n'), /drive\.file/);
  assert.match(h.google.steps.join('\n'), /localhost:8080\//);
  assert.match(h.google.steps.join('\n'), /FamilyFlow/);
  assert.equal(h.google.steps.join('\n').includes('Taschengeld-Zentrale'), false);
  assert.match(h.microsoft.steps.join('\n'), /Single-Page-Application/);
  assert.match(h.microsoft.steps.join('\n'), /Files\.ReadWrite/);
  assert.match(h.dropbox.steps.join('\n'), /files\.content\.write/);
  assert.match(h.dropbox.steps.join('\n'), /dropbox\.com\/developers\/apps/);
  assert.match(h.webdav.steps.join('\n'), /remote\.php\/dav/);
  assert.match(h.webdav.steps.join('\n'), /Access-Control-Allow-Origin/);
  assert.match(h.webdav.steps.join('\n'), /MagentaCLOUD/);
  assert.match(h.webdav.steps.join('\n'), /STRATO/);
  assert.match(h.devices.steps.join('\n'), /Zum Home-Bildschirm/);
  assert.match(h.privacy.steps.join('\n'), /JSON exportieren/);
  assert.match(h.profiles.steps.join('\n'), /Kinder-PIN/);
});
