/* FamilyFlow – SyncProvider.
   Lokal, Google Drive, OneDrive, Dropbox und WebDAV. Kein eigener Server.
   OAuth läuft mit PKCE im Browser. Zugangsdaten bleiben auf dem Gerät. */
(function (root) {
  const TZ = root.TZ = root.TZ || {};
  const L = function () { return TZ.logic; };

  class SyncError extends Error {
    constructor(message, code) {
      super(message);
      this.name = 'SyncError';
      this.code = code || 'SYNC';
    }
  }

  function mergeLists(a, b) {
    const map = new Map();
    function take(item) {
      if (!item || !item.id) return;
      const prev = map.get(item.id);
      if (!prev) { map.set(item.id, item); return; }
      const ta = Date.parse(prev.updatedAt) || 0;
      const tb = Date.parse(item.updatedAt) || 0;
      if (tb > ta || (tb === ta && item.deleted && !prev.deleted)) map.set(item.id, item);
    }
    (a || []).forEach(take);
    (b || []).forEach(take);
    return Array.from(map.values());
  }

  function mergeObject(a, b) {
    const left = a || {};
    const right = b || {};
    const ta = Date.parse(left.updatedAt) || 0;
    const tb = Date.parse(right.updatedAt) || 0;
    return tb >= ta ? Object.assign({}, left, right) : Object.assign({}, right, left);
  }

  function mergeDocs(local, remote) {
    if (!local) return remote ? JSON.parse(JSON.stringify(remote)) : null;
    if (!remote) return JSON.parse(JSON.stringify(local));
    const newer = (Date.parse(local.updatedAt) || 0) >= (Date.parse(remote.updatedAt) || 0) ? local.updatedAt : remote.updatedAt;
    return {
      schemaVersion: 2,
      id: local.id || remote.id,
      updatedAt: newer,
      demo: !!(local.demo && remote.demo),
      family: mergeObject(local.family, remote.family),
      parents: mergeLists(local.parents, remote.parents),
      children: mergeLists(local.children, remote.children),
      tasks: mergeLists(local.tasks, remote.tasks),
      submissions: mergeLists(local.submissions, remote.submissions),
      goals: mergeLists(local.goals, remote.goals),
      teamGoals: mergeLists(local.teamGoals, remote.teamGoals),
      bookings: mergeLists(local.bookings, remote.bookings),
      settlements: mergeLists(local.settlements, remote.settlements),
      settings: mergeObject(local.settings, remote.settings)
    };
  }

  function stable(value) {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === 'object') {
      const out = {};
      Object.keys(value).sort().forEach(function (k) { out[k] = stable(value[k]); });
      return out;
    }
    return value;
  }

  function canonical(doc) {
    const copy = JSON.parse(JSON.stringify(doc || {}));
    delete copy.updatedAt;
    ['parents', 'children', 'tasks', 'submissions', 'goals', 'teamGoals', 'bookings', 'settlements'].forEach(function (k) {
      copy[k] = (copy[k] || []).slice().sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
    });
    return JSON.stringify(stable(copy));
  }

  function sameDoc(a, b) { return canonical(a) === canonical(b); }

  async function syncWithProvider(localDoc, provider, now) {
    if (!provider || provider.kind === 'local') return { doc: localDoc, status: 'local', etag: null };
    const remote = await provider.pull();
    if (!remote || !remote.doc) {
      try {
        const pushed = await provider.push(localDoc, null);
        return { doc: localDoc, status: 'created', etag: pushed && pushed.etag || null, meta: pushed || null };
      } catch (e) {
        if (!e || e.code !== 'CONFLICT') throw e;
        const again = await provider.pull();
        return pushMerged(localDoc, again, provider, now);
      }
    }
    if (L() && L().richness(localDoc) === 0 && L().richness(remote.doc) > 0) {
      return { doc: remote.doc, status: 'pulled', etag: remote.etag || null };
    }
    let merged = mergeDocs(localDoc, remote.doc);
    if (L() && L().dedupeRefs) merged = L().dedupeRefs(merged, now || new Date());
    if (sameDoc(merged, remote.doc)) return { doc: merged, status: 'insync', etag: remote.etag || null };
    merged.updatedAt = L() ? L().nowIso(now || new Date()) : new Date(now || Date.now()).toISOString();
    try {
      const pushed = await provider.push(merged, remote.etag || null);
      return { doc: merged, status: 'pushed', etag: pushed && pushed.etag || null, meta: pushed || null };
    } catch (e) {
      if (!e || e.code !== 'CONFLICT') throw e;
      const again = await provider.pull();
      return pushMerged(merged, again, provider, now);
    }
  }

  async function pushMerged(base, remote, provider, now) {
    let merged = mergeDocs(base, remote && remote.doc);
    if (L() && L().dedupeRefs) merged = L().dedupeRefs(merged, now || new Date());
    merged.updatedAt = L() ? L().nowIso(now || new Date()) : new Date().toISOString();
    const pushed = await provider.push(merged, remote && remote.etag || null);
    return { doc: merged, status: 'merged', etag: pushed && pushed.etag || null, meta: pushed || null };
  }

  function bytesToB64Url(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  async function createPkce() {
    const bytes = root.crypto.getRandomValues(new Uint8Array(32));
    const verifier = bytesToB64Url(bytes);
    const digest = await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return { verifier: verifier, challenge: bytesToB64Url(new Uint8Array(digest)) };
  }

  function randomState() {
    return bytesToB64Url(root.crypto.getRandomValues(new Uint8Array(16)));
  }

  function normalizeTokens(json) {
    const expiresIn = Number(json.expires_in || 3600);
    return {
      access_token: json.access_token || '',
      refresh_token: json.refresh_token || '',
      expires_at: Date.now() + expiresIn * 1000,
      token_type: json.token_type || 'Bearer'
    };
  }

  function parseOAuthRedirect(url) {
    const u = new URL(url, 'https://app.local');
    const hash = new URLSearchParams(String(u.hash || '').replace(/^#/, ''));
    return {
      code: u.searchParams.get('code') || hash.get('code') || '',
      state: u.searchParams.get('state') || hash.get('state') || '',
      error: u.searchParams.get('error') || hash.get('error') || ''
    };
  }

  function headerMap(input) {
    const out = {};
    if (!input) return out;
    if (typeof input.forEach === 'function' && typeof input.get !== 'function') {
      input.forEach(function (v, k) { out[String(k).toLowerCase()] = v; });
      return out;
    }
    Object.keys(input).forEach(function (k) { out[String(k).toLowerCase()] = input[k]; });
    return out;
  }

  async function readJson(res) {
    const text = await res.text();
    if (!text) return {};
    try { return JSON.parse(text); } catch (e) { return { raw: text }; }
  }

  function formBody(obj) {
    const p = new URLSearchParams();
    Object.keys(obj).forEach(function (k) { if (obj[k] != null) p.set(k, obj[k]); });
    return p;
  }

  class TokenClient {
    constructor(opts) {
      this.fetch = opts.fetch;
      this.clientId = opts.clientId;
      this.tokenUrl = opts.tokenUrl;
      this.tokens = opts.tokens || null;
      this.onTokens = opts.onTokens || function () {};
      this.extraRefresh = opts.extraRefresh || {};
    }
    async exchange(code, verifier, redirectUri, extra) {
      const body = Object.assign({
        client_id: this.clientId,
        code: code,
        code_verifier: verifier,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      }, extra || {});
      const res = await this.fetch(this.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody(body)
      });
      const json = await readJson(res);
      if (!res.ok || !json.access_token) throw new SyncError(json.error_description || json.error || 'Die Anmeldung hat nicht geklappt.', 'AUTH');
      this.tokens = normalizeTokens(json);
      await this.onTokens(this.tokens);
      return this.tokens;
    }
    async ensureAccess() {
      if (!this.tokens || !this.tokens.access_token) throw new SyncError('Bitte zuerst verbinden.', 'AUTH');
      if (!(this.tokens.expires_at && this.tokens.expires_at < Date.now() + 60000)) return this.tokens;
      if (!this.tokens.refresh_token) throw new SyncError('Die Anmeldung ist abgelaufen. Bitte erneut verbinden.', 'AUTH');
      const body = Object.assign({
        client_id: this.clientId,
        refresh_token: this.tokens.refresh_token,
        grant_type: 'refresh_token'
      }, this.extraRefresh);
      const res = await this.fetch(this.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody(body)
      });
      const json = await readJson(res);
      if (!res.ok || !json.access_token) throw new SyncError('Die Anmeldung konnte nicht erneuert werden.', 'AUTH');
      const next = normalizeTokens(json);
      next.refresh_token = json.refresh_token || this.tokens.refresh_token;
      this.tokens = next;
      await this.onTokens(this.tokens);
      return this.tokens;
    }
    async headers() {
      const tokens = await this.ensureAccess();
      return { Authorization: 'Bearer ' + tokens.access_token };
    }
  }

  class GoogleDriveAdapter {
    constructor(opts) {
      this.kind = 'gdrive';
      this.fileName = opts.fileName || 'familyflow-daten.json';
      this.fileId = opts.fileId || '';
      this.redirectUri = opts.redirectUri || '';
      this.scope = 'https://www.googleapis.com/auth/drive.file';
      this.client = new TokenClient({
        fetch: opts.fetch,
        clientId: opts.clientId,
        tokenUrl: 'https://oauth2.googleapis.com/token',
        tokens: opts.tokens,
        onTokens: opts.onTokens
      });
      this.fetch = opts.fetch;
      this.clientId = opts.clientId;
    }
    authUrl(pkce) {
      const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      u.searchParams.set('client_id', this.clientId);
      u.searchParams.set('redirect_uri', pkce.redirectUri || this.redirectUri);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('scope', this.scope);
      u.searchParams.set('code_challenge', pkce.challenge);
      u.searchParams.set('code_challenge_method', 'S256');
      u.searchParams.set('access_type', 'offline');
      u.searchParams.set('prompt', 'consent');
      u.searchParams.set('include_granted_scopes', 'true');
      u.searchParams.set('state', pkce.state);
      return u.toString();
    }
    exchange(code, verifier, redirectUri) { return this.client.exchange(code, verifier, redirectUri || this.redirectUri); }
    async createFile(doc) {
      const headers = await this.client.headers();
      const metaRes = await this.fetch('https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink', {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
        body: JSON.stringify({ name: this.fileName, mimeType: 'application/json' })
      });
      const meta = await readJson(metaRes);
      if (!metaRes.ok || !meta.id) throw new SyncError('Die Datei konnte in Google Drive nicht angelegt werden.', 'DRIVE');
      this.fileId = meta.id;
      const pushed = await this.push(doc, null);
      return { fileId: this.fileId, etag: pushed.etag, webViewLink: meta.webViewLink || ('https://drive.google.com/file/d/' + this.fileId + '/view') };
    }
    async pull() {
      if (!this.fileId) return { doc: null, etag: null };
      const headers = await this.client.headers();
      const metaRes = await this.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(this.fileId) + '?fields=id,name,etag,modifiedTime,webViewLink', { headers: headers });
      if (metaRes.status === 404) {
        throw new SyncError('Google Drive findet die Datei mit diesem Konto nicht. Am einfachsten nutzt die Familie dasselbe Google-Konto. Der Umfang drive.file sieht nur Dateien, die diese App selbst angelegt hat.', 'NOT_FOUND');
      }
      const meta = await readJson(metaRes);
      if (!metaRes.ok) throw new SyncError('Google Drive antwortet nicht wie erwartet.', 'DRIVE');
      const mediaRes = await this.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(this.fileId) + '?alt=media', { headers: headers });
      if (mediaRes.status === 404) return { doc: null, etag: meta.etag || null };
      if (!mediaRes.ok) throw new SyncError('Die Datei konnte nicht gelesen werden.', 'DRIVE');
      const text = await mediaRes.text();
      return { doc: text ? JSON.parse(text) : null, etag: meta.etag || mediaRes.headers.get('etag'), webViewLink: meta.webViewLink || '' };
    }
    async push(doc, etag) {
      if (!this.fileId) return this.createFile(doc);
      const headers = await this.client.headers();
      headers['Content-Type'] = 'application/json';
      if (etag) headers['If-Match'] = etag;
      const res = await this.fetch('https://www.googleapis.com/upload/drive/v3/files/' + encodeURIComponent(this.fileId) + '?uploadType=media', {
        method: 'PATCH',
        headers: headers,
        body: JSON.stringify(doc)
      });
      if (res.status === 412) throw new SyncError('Die Datei wurde zwischenzeitlich geändert.', 'CONFLICT');
      const json = await readJson(res);
      if (!res.ok) throw new SyncError('Speichern in Google Drive hat nicht geklappt.', 'DRIVE');
      return { etag: json.etag || (res.headers && res.headers.get && res.headers.get('etag')) || etag || null, fileId: this.fileId };
    }
  }

  function encodeGraphPath(path) {
    const clean = String(path || '').replace(/^\/+/, '');
    return clean.split('/').map(encodeURIComponent).join('/');
  }

  function shareIdFromUrl(url) {
    const bytes = unescape(encodeURIComponent(url));
    return 'u!' + btoa(bytes).replace(/=+$/g, '').replace(/\//g, '_').replace(/\+/g, '-');
  }

  class OneDriveAdapter {
    constructor(opts) {
      this.kind = 'onedrive';
      this.itemId = opts.itemId || '';
      this.driveId = opts.driveId || '';
      this.path = opts.path || '/FamilyFlow/familyflow-daten.json';
      this.shareUrl = opts.shareUrl || '';
      this.redirectUri = opts.redirectUri || '';
      this.scope = 'https://graph.microsoft.com/Files.ReadWrite offline_access';
      this.client = new TokenClient({
        fetch: opts.fetch,
        clientId: opts.clientId,
        tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        tokens: opts.tokens,
        onTokens: opts.onTokens
      });
      this.fetch = opts.fetch;
      this.clientId = opts.clientId;
    }
    authUrl(pkce) {
      const u = new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
      u.searchParams.set('client_id', this.clientId);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('redirect_uri', pkce.redirectUri || this.redirectUri);
      u.searchParams.set('response_mode', 'query');
      u.searchParams.set('scope', this.scope);
      u.searchParams.set('code_challenge', pkce.challenge);
      u.searchParams.set('code_challenge_method', 'S256');
      u.searchParams.set('prompt', 'select_account');
      u.searchParams.set('state', pkce.state);
      return u.toString();
    }
    exchange(code, verifier, redirectUri) {
      return this.client.exchange(code, verifier, redirectUri || this.redirectUri, { scope: this.scope });
    }
    contentUrl() {
      if (this.driveId && this.itemId) return 'https://graph.microsoft.com/v1.0/drives/' + encodeURIComponent(this.driveId) + '/items/' + encodeURIComponent(this.itemId) + '/content';
      if (this.itemId) return 'https://graph.microsoft.com/v1.0/me/drive/items/' + encodeURIComponent(this.itemId) + '/content';
      return 'https://graph.microsoft.com/v1.0/me/drive/root:/' + encodeGraphPath(this.path) + ':/content';
    }
    remember(json) {
      if (!json) return;
      if (json.id && !json.remoteItem) this.itemId = json.id;
      const ref = json.parentReference || (json.remoteItem && json.remoteItem.parentReference);
      if (json.remoteItem && json.remoteItem.id) {
        this.itemId = json.remoteItem.id;
        if (json.remoteItem.parentReference) this.driveId = json.remoteItem.parentReference.driveId || this.driveId;
      } else if (ref && ref.driveId) this.driveId = ref.driveId;
    }
    async resolveShare() {
      if (!this.shareUrl) return false;
      const headers = await this.client.headers();
      const id = shareIdFromUrl(this.shareUrl);
      const res = await this.fetch('https://graph.microsoft.com/v1.0/shares/' + id + '/driveItem', { headers: headers });
      if (!res.ok) return false;
      const json = await readJson(res);
      this.remember(json);
      return true;
    }
    async findShared() {
      const headers = await this.client.headers();
      const res = await this.fetch('https://graph.microsoft.com/v1.0/me/drive/sharedWithMe?$top=50', { headers: headers });
      if (!res.ok) return false;
      const json = await readJson(res);
      const hit = (json.value || []).find(function (it) { return it.name === 'familyflow-daten.json'; });
      if (!hit) return false;
      this.remember(hit);
      return true;
    }
    async ensureFolder() {
      const headers = await this.client.headers();
      headers['Content-Type'] = 'application/json';
      const res = await this.fetch('https://graph.microsoft.com/v1.0/me/drive/root/children', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ name: 'FamilyFlow', folder: {}, '@microsoft.graph.conflictBehavior': 'replace' })
      });
      if (!res.ok && res.status !== 409) throw new SyncError('Der Ordner in OneDrive konnte nicht angelegt werden.', 'DRIVE');
    }
    async pull() {
      const headers = await this.client.headers();
      let res = await this.fetch(this.contentUrl(), { headers: headers });
      if (res.status === 404) {
        const resolved = (await this.resolveShare()) || (await this.findShared());
        if (resolved) res = await this.fetch(this.contentUrl(), { headers: await this.client.headers() });
      }
      if (res.status === 404) return { doc: null, etag: null };
      if (!res.ok) throw new SyncError('OneDrive konnte die Datei nicht lesen.', 'DRIVE');
      const text = await res.text();
      return { doc: text ? JSON.parse(text) : null, etag: res.headers.get('etag'), itemId: this.itemId, driveId: this.driveId };
    }
    async push(doc, etag) {
      const headers = await this.client.headers();
      headers['Content-Type'] = 'application/json';
      if (etag) headers['If-Match'] = etag;
      let res = await this.fetch(this.contentUrl(), { method: 'PUT', headers: headers, body: JSON.stringify(doc) });
      if (res.status === 412) throw new SyncError('Die Datei wurde zwischenzeitlich geändert.', 'CONFLICT');
      if (res.status === 404 && !this.itemId) {
        await this.ensureFolder();
        const again = await this.client.headers();
        again['Content-Type'] = 'application/json';
        res = await this.fetch(this.contentUrl(), { method: 'PUT', headers: again, body: JSON.stringify(doc) });
      }
      if (res.status === 412) throw new SyncError('Die Datei wurde zwischenzeitlich geändert.', 'CONFLICT');
      const json = await readJson(res);
      if (!res.ok) throw new SyncError('Speichern in OneDrive hat nicht geklappt.', 'DRIVE');
      this.remember(json);
      return { etag: json.eTag || (res.headers.get && res.headers.get('etag')) || null, itemId: this.itemId, driveId: this.driveId, webUrl: json.webUrl || '' };
    }
    async createShareLink() {
      if (!this.itemId) throw new SyncError('Lege zuerst die Datei an.', 'DRIVE');
      const headers = await this.client.headers();
      headers['Content-Type'] = 'application/json';
      const res = await this.fetch('https://graph.microsoft.com/v1.0/me/drive/items/' + encodeURIComponent(this.itemId) + '/createLink', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ type: 'edit', scope: 'anonymous' })
      });
      const json = await readJson(res);
      if (!res.ok || !json.link) throw new SyncError('Der Freigabelink konnte nicht erzeugt werden.', 'DRIVE');
      this.shareUrl = json.link.webUrl;
      return this.shareUrl;
    }
  }

  class DropboxAdapter {
    constructor(opts) {
      this.kind = 'dropbox';
      this.path = opts.path || '/familyflow-daten.json';
      this.rev = opts.rev || '';
      this.redirectUri = opts.redirectUri || '';
      this.appKey = opts.appKey || opts.clientId;
      this.client = new TokenClient({
        fetch: opts.fetch,
        clientId: this.appKey,
        tokenUrl: 'https://api.dropboxapi.com/oauth2/token',
        tokens: opts.tokens,
        onTokens: opts.onTokens
      });
      this.fetch = opts.fetch;
    }
    authUrl(pkce) {
      const u = new URL('https://www.dropbox.com/oauth2/authorize');
      u.searchParams.set('client_id', this.appKey);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('redirect_uri', pkce.redirectUri || this.redirectUri);
      u.searchParams.set('code_challenge', pkce.challenge);
      u.searchParams.set('code_challenge_method', 'S256');
      u.searchParams.set('token_access_type', 'offline');
      u.searchParams.set('scope', 'files.content.read files.content.write');
      u.searchParams.set('state', pkce.state);
      return u.toString();
    }
    exchange(code, verifier, redirectUri) { return this.client.exchange(code, verifier, redirectUri || this.redirectUri); }
    async pull() {
      const headers = await this.client.headers();
      headers['Dropbox-API-Arg'] = JSON.stringify({ path: this.path });
      const res = await this.fetch('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: headers });
      if (res.status === 409) {
        const err = await readJson(res);
        const summary = JSON.stringify(err);
        if (summary.indexOf('not_found') >= 0) return { doc: null, etag: null };
        throw new SyncError('Dropbox konnte die Datei nicht lesen.', 'DRIVE');
      }
      if (!res.ok) throw new SyncError('Dropbox konnte die Datei nicht lesen.', 'DRIVE');
      let result = {};
      try { result = JSON.parse(res.headers.get('dropbox-api-result') || res.headers.get('Dropbox-API-Result') || '{}'); } catch (e) { result = {}; }
      if (result.rev) this.rev = result.rev;
      const text = await res.text();
      return { doc: text ? JSON.parse(text) : null, etag: this.rev || null };
    }
    async push(doc, etag) {
      const headers = await this.client.headers();
      const rev = etag || '';
      /* rev vorhanden: update, damit ein gleichzeitiges Schreiben 409 liefert.
         ohne rev: add, damit eine vorhandene Datei nicht still überschrieben wird. */
      const mode = rev ? { '.tag': 'update', update: rev } : { '.tag': 'add' };
      headers['Dropbox-API-Arg'] = JSON.stringify({ path: this.path, mode: mode, autorename: false, mute: true });
      headers['Content-Type'] = 'application/octet-stream';
      const res = await this.fetch('https://content.dropboxapi.com/2/files/upload', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(doc)
      });
      if (res.status === 409) throw new SyncError('Die Dropbox-Datei wurde zwischenzeitlich geändert.', 'CONFLICT');
      const json = await readJson(res);
      if (!res.ok) throw new SyncError('Speichern in Dropbox hat nicht geklappt.', 'DRIVE');
      this.rev = json.rev || this.rev;
      return { etag: this.rev || null };
    }
  }

  function basicAuth(username, password) {
    const raw = unescape(encodeURIComponent(String(username) + ':' + String(password)));
    return 'Basic ' + btoa(raw);
  }

  class WebDavAdapter {
    constructor(opts) {
      this.kind = 'webdav';
      this.url = opts.url;
      this.username = opts.username || '';
      this.password = opts.password || '';
      this.fetch = opts.fetch;
    }
    authHeader() { return { Authorization: basicAuth(this.username, this.password) }; }
    async pull() {
      const res = await this.fetch(this.url, { method: 'GET', headers: this.authHeader() });
      if (res.status === 404) return { doc: null, etag: null };
      if (res.status === 401 || res.status === 403) throw new SyncError('WebDAV hat Benutzername oder Passwort abgelehnt.', 'AUTH');
      if (!res.ok) throw new SyncError('WebDAV konnte die Datei nicht lesen. Stimmt die Adresse, und erlaubt der Server CORS?', 'DRIVE');
      const text = await res.text();
      return { doc: text ? JSON.parse(text) : null, etag: res.headers.get('etag') };
    }
    async push(doc, etag) {
      const headers = this.authHeader();
      headers['Content-Type'] = 'application/json';
      if (etag) headers['If-Match'] = etag;
      const res = await this.fetch(this.url, { method: 'PUT', headers: headers, body: JSON.stringify(doc) });
      if (res.status === 412) throw new SyncError('Die Datei wurde zwischenzeitlich geändert.', 'CONFLICT');
      if (res.status === 401 || res.status === 403) throw new SyncError('WebDAV hat Benutzername oder Passwort abgelehnt.', 'AUTH');
      if (!res.ok) throw new SyncError('WebDAV hat das Speichern abgelehnt. Liegt der Ordner schon an, und erlaubt der Server CORS?', 'DRIVE');
      return { etag: res.headers.get('etag') };
    }
  }

  class LocalAdapter {
    constructor(storage) {
      this.kind = 'local';
      this.storage = storage;
    }
    async load() {
      if (!this.storage) return null;
      return this.storage.get('doc');
    }
    async save(doc) {
      if (this.storage) await this.storage.set('doc', doc);
      return doc;
    }
    async pull() {
      const doc = await this.load();
      return { doc: doc, etag: null };
    }
    async push(doc) {
      await this.save(doc);
      return { etag: null };
    }
  }

  function memoryStorage(initial) {
    const m = new Map();
    Object.keys(initial || {}).forEach(function (k) { m.set(k, JSON.parse(JSON.stringify(initial[k]))); });
    return {
      async get(k) { return m.has(k) ? JSON.parse(JSON.stringify(m.get(k))) : null; },
      async set(k, v) { m.set(k, JSON.parse(JSON.stringify(v))); }
    };
  }

  function buildPairing(info) {
    const p = new URLSearchParams();
    p.set('kopplung', '1');
    p.set('anbieter', info.provider || 'local');
    if (info.clientId) p.set('client', info.clientId);
    if (info.fileId) p.set('datei', info.fileId);
    if (info.path) p.set('pfad', info.path);
    if (info.share) p.set('share', info.share);
    if (info.webdavUrl) p.set('dav', info.webdavUrl);
    return p.toString();
  }

  function parsePairing(hash) {
    const h = String(hash || '').replace(/^#/, '');
    if (!h) return null;
    const p = new URLSearchParams(h);
    if (p.get('kopplung') !== '1') return null;
    return {
      provider: p.get('anbieter') || 'local',
      clientId: p.get('client') || '',
      fileId: p.get('datei') || '',
      path: p.get('pfad') || '',
      share: p.get('share') || '',
      webdavUrl: p.get('dav') || ''
    };
  }

  function createAdapter(kind, opts) {
    const o = opts || {};
    if (kind === 'gdrive') return new GoogleDriveAdapter(o);
    if (kind === 'onedrive') return new OneDriveAdapter(o);
    if (kind === 'dropbox') return new DropboxAdapter(o);
    if (kind === 'webdav') return new WebDavAdapter(o);
    return new LocalAdapter(o.storage || memoryStorage());
  }

  TZ.sync = {
    SyncError: SyncError,
    mergeDocs: mergeDocs,
    sameDoc: sameDoc,
    canonical: canonical,
    syncWithProvider: syncWithProvider,
    createPkce: createPkce,
    randomState: randomState,
    parseOAuthRedirect: parseOAuthRedirect,
    normalizeTokens: normalizeTokens,
    GoogleDriveAdapter: GoogleDriveAdapter,
    OneDriveAdapter: OneDriveAdapter,
    DropboxAdapter: DropboxAdapter,
    WebDavAdapter: WebDavAdapter,
    LocalAdapter: LocalAdapter,
    memoryStorage: memoryStorage,
    buildPairing: buildPairing,
    parsePairing: parsePairing,
    createAdapter: createAdapter,
    shareIdFromUrl: shareIdFromUrl,
    basicAuth: basicAuth,
    headerMap: headerMap
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
