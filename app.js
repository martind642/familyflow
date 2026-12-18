/* FamilyFlow – Oberfläche. Kein Tracker, keine externe Schrift. */
(function () {
  const L = TZ.logic;
  const S = TZ.sync;
  const COLORS = ['#34C759', '#007AFF', '#FF9F0A', '#FF375F', '#AF52DE', '#64D2FF'];
  const SUGGEST = [
    { name: 'Tisch decken', amount: 0.5, typ: 'täglich', maxProTag: 1 },
    { name: 'Geschirrspüler ausräumen', amount: 1, typ: 'täglich', maxProTag: 1 },
    { name: 'Müll rausbringen', amount: 0.5, typ: 'wöchentlich', maxProTag: null },
    { name: 'Zimmer aufräumen', amount: 1.5, typ: 'pflicht', maxProTag: 1 }
  ];
  const TABS = [
    ['heute', 'Heute', 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-8z'],
    ['aufgaben', 'Aufgaben', 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'],
    ['sparen', 'Sparen', 'M12 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 0v14M8 12h8'],
    ['verlauf', 'Verlauf', 'M4 19V5M4 19h16M8 16l3-4 3 2 4-6'],
    ['mehr', 'Mehr', 'M5 7h14M5 12h14M5 17h14']
  ];

  const state = {
    gate: 'onboard',
    doc: null,
    childId: '',
    parent: null,
    tab: 'heute',
    panel: '',
    theme: 'auto',
    month: '',
    cmp: 'week',
    modal: null,
    syncing: false,
    lastSync: 0,
    syncError: '',
    syncNote: '',
    pairing: null,
    lock: {},
    onboard: { step: 0, family: '', parents: [], children: [], tasks: [] },
    sync: null,
    favs: []
  };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ico(d) {
    return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  }
  function toast(text) {
    document.querySelectorAll('.toast').forEach(function (n) { n.remove(); });
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 3600);
  }
  function humanError(e) {
    const msg = (e && e.message) || String(e || '');
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg)) {
      return 'Keine Verbindung. Bei WebDAV blockt der Browser den Zugriff oft wegen CORS, oder das Gerät ist offline.';
    }
    return msg || 'Das hat nicht geklappt.';
  }
  function $(id) { return document.getElementById(id); }
  function kids() { return state.doc ? L.active(state.doc.children) : []; }
  function parents() { return state.doc ? L.active(state.doc.parents) : []; }
  function currentChild() { return kids().find(function (c) { return c.id === state.childId; }) || kids()[0] || null; }
  function colorOf(child) { return COLORS[((child && child.color) || 0) % COLORS.length]; }
  function typLabel(typ) { return { 'täglich': 'Täglich', 'wöchentlich': 'Wöchentlich', bonus: 'Bonus', pflicht: 'Pflicht', unbezahlt: 'Familienpflicht' }[typ] || typ; }
  function teenOn(child) { return !!(child && child.teenMode); }
  function potCards(childId) {
    const pots = L.potsOf(state.doc, childId);
    return '<div class="pots" data-testid="pots">' + [['ausgeben', 'Ausgeben'], ['sparen', 'Sparen'], ['spenden', 'Spenden']].map(function (pot) {
      return '<article class="pot pot-' + pot[0] + '"><span>' + pot[1] + '</span><strong>' + esc(L.euro(pots[pot[0]])) + '</strong></article>';
    }).join('') + '</div>';
  }
  function taskSteps(form) {
    return [1, 2, 3, 4].map(function (n) { return formValue(form, 'step' + n); }).filter(Boolean);
  }
  function assignFields(form) {
    const raw = formValue(form, 'child');
    if (raw === 'race') return { childId: '', race: true };
    return { childId: raw, race: false };
  }
  function stepFields(task) {
    const steps = (task && task.steps) || [];
    return [1, 2, 3, 4].map(function (n) {
      return '<label class="field">Schritt ' + n + ', optional<input name="step' + n + '" maxlength="40" value="' + esc(steps[n - 1] || '') + '"></label>';
    }).join('');
  }
  function redirectUri() {
    const u = new URL(location.href);
    u.hash = '';
    u.search = '';
    if (u.pathname.endsWith('index.html')) u.pathname = u.pathname.slice(0, -'index.html'.length);
    if (!u.pathname.endsWith('/')) u.pathname += '/';
    return u.origin + u.pathname;
  }
  function defaultSync() {
    const cfg = window.FAMILYFLOW_CONFIG || {};
    return {
      provider: 'local',
      gdrive: { clientId: cfg.googleClientId || '', fileId: '', webViewLink: '' },
      onedrive: { clientId: cfg.microsoftClientId || '', itemId: '', driveId: '', path: '/FamilyFlow/familyflow-daten.json', shareUrl: '', webUrl: '' },
      dropbox: { appKey: cfg.dropboxAppKey || '', path: '/familyflow-daten.json', rev: '' },
      webdav: { url: '', username: '', password: '' },
      tokens: {}
    };
  }
  function loadSync() {
    const base = defaultSync();
    try {
      const saved = JSON.parse(localStorage.getItem('familyflow-sync') || 'null');
      if (!saved) return base;
      ['gdrive', 'onedrive', 'dropbox', 'webdav', 'tokens'].forEach(function (k) {
        base[k] = Object.assign(base[k], saved[k] || {});
      });
      if (saved.provider) base.provider = saved.provider;
    } catch (e) { /* leer starten */ }
    return base;
  }
  function saveSync() { localStorage.setItem('familyflow-sync', JSON.stringify(state.sync)); }
  function saveLock() { localStorage.setItem('familyflow-lock', JSON.stringify(state.lock)); }
  function applyTheme() {
    if (state.theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = state.theme;
  }

  let dbp;
  function openDb() {
    if (!dbp) {
      dbp = new Promise(function (resolve, reject) {
        if (!window.indexedDB) { reject(new Error('no idb')); return; }
        const req = indexedDB.open('familyflow-db', 1);
        req.onupgradeneeded = function () {
          if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv');
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    }
    return dbp;
  }
  const storage = {
    async get(key) {
      try {
        const db = await openDb();
        return await new Promise(function (resolve, reject) {
          const rq = db.transaction('kv', 'readonly').objectStore('kv').get(key);
          rq.onsuccess = function () { resolve(rq.result == null ? null : rq.result); };
          rq.onerror = function () { reject(rq.error); };
        });
      } catch (e) {
        try { const raw = localStorage.getItem('familyflow-doc:' + key); return raw ? JSON.parse(raw) : null; } catch (err) { return null; }
      }
    },
    async set(key, value) {
      const plain = JSON.parse(JSON.stringify(value));
      try {
        const db = await openDb();
        await new Promise(function (resolve, reject) {
          const rq = db.transaction('kv', 'readwrite').objectStore('kv').put(plain, key);
          rq.onsuccess = function () { resolve(); };
          rq.onerror = function () { reject(rq.error); };
        });
      } catch (e) {
        localStorage.setItem('familyflow-doc:' + key, JSON.stringify(plain));
      }
    },
    async del(key) {
      try {
        const db = await openDb();
        await new Promise(function (resolve, reject) {
          const rq = db.transaction('kv', 'readwrite').objectStore('kv').delete(key);
          rq.onsuccess = function () { resolve(); };
          rq.onerror = function () { reject(rq.error); };
        });
      } catch (e) { /* fallback unten */ }
      localStorage.removeItem('familyflow-doc:' + key);
    }
  };
  async function saveDoc() { if (state.doc) await storage.set('doc', state.doc); }

  function adapterFor(kind) {
    const s = state.sync;
    const common = {
      fetch: window.fetch.bind(window),
      redirectUri: redirectUri(),
      onTokens: function (tokens) { s.tokens[kind] = tokens; saveSync(); }
    };
    if (kind === 'gdrive') return new S.GoogleDriveAdapter(Object.assign({}, common, { clientId: s.gdrive.clientId, fileId: s.gdrive.fileId, tokens: s.tokens.gdrive }));
    if (kind === 'onedrive') return new S.OneDriveAdapter(Object.assign({}, common, { clientId: s.onedrive.clientId, itemId: s.onedrive.itemId, driveId: s.onedrive.driveId, path: s.onedrive.path, shareUrl: s.onedrive.shareUrl, tokens: s.tokens.onedrive }));
    if (kind === 'dropbox') return new S.DropboxAdapter(Object.assign({}, common, { appKey: s.dropbox.appKey, path: s.dropbox.path, rev: s.dropbox.rev, tokens: s.tokens.dropbox }));
    if (kind === 'webdav') return new S.WebDavAdapter({ url: s.webdav.url, username: s.webdav.username, password: s.webdav.password, fetch: common.fetch });
    return new S.LocalAdapter(storage);
  }
  function clientIdOf(kind) {
    if (kind === 'gdrive') return state.sync.gdrive.clientId;
    if (kind === 'onedrive') return state.sync.onedrive.clientId;
    if (kind === 'dropbox') return state.sync.dropbox.appKey;
    return '';
  }
  function rememberMeta(result) {
    const meta = (result && result.meta) || result || {};
    if (state.sync.provider === 'gdrive') {
      if (meta.fileId) state.sync.gdrive.fileId = meta.fileId;
      if (meta.webViewLink) state.sync.gdrive.webViewLink = meta.webViewLink;
    }
    if (state.sync.provider === 'onedrive') {
      if (meta.itemId) state.sync.onedrive.itemId = meta.itemId;
      if (meta.driveId) state.sync.onedrive.driveId = meta.driveId;
      if (meta.webUrl) state.sync.onedrive.webUrl = meta.webUrl;
    }
    if (state.sync.provider === 'dropbox' && (meta.etag || (result && result.etag))) state.sync.dropbox.rev = meta.etag || result.etag;
    saveSync();
  }
  function syncText() {
    if (state.syncing) return 'Synchronisiere …';
    if (state.syncError) return state.syncError;
    if (state.sync.provider === 'local') return 'Nur auf diesem Gerät';
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Offline – lokale Kopie';
    if (!state.lastSync) return state.syncNote || 'Bereit zum Synchronisieren';
    const sec = Math.max(0, Math.round((Date.now() - state.lastSync) / 1000));
    if (state.syncNote && sec < 8) return state.syncNote;
    if (sec < 20) return 'Synchronisiert gerade eben';
    if (sec < 60) return 'Synchronisiert vor ' + sec + ' Sekunden';
    const min = Math.round(sec / 60);
    if (min < 60) return 'Synchronisiert vor ' + min + (min === 1 ? ' Minute' : ' Minuten');
    return 'Synchronisiert vor ' + Math.round(min / 60) + ' Stunden';
  }
  let syncTimer = 0;
  function scheduleSync() {
    clearTimeout(syncTimer);
    if (!state.doc || state.sync.provider === 'local') return;
    syncTimer = setTimeout(function () { syncNow(); }, 800);
  }
  async function syncNow() {
    if (!state.doc || state.sync.provider === 'local' || state.syncing) {
      if (state.sync.provider === 'local') state.syncNote = '';
      return;
    }
    if (navigator.onLine === false) { state.syncError = ''; render(); return; }
    state.syncing = true;
    state.syncError = '';
    render();
    try {
      const result = await S.syncWithProvider(state.doc, adapterFor(state.sync.provider), new Date());
      state.doc = result.doc;
      rememberMeta(result);
      await saveDoc();
      state.lastSync = Date.now();
      state.syncNote = result.status === 'merged' ? 'Zusammengeführt' : (result.status === 'created' ? 'Datei angelegt' : 'Synchronisiert');
      const child = currentChild();
      if (child) state.childId = child.id;
    } catch (e) {
      state.syncError = humanError(e);
    } finally {
      state.syncing = false;
      render();
    }
  }
  async function commit(next) {
    state.doc = next;
    await saveDoc();
    render();
    scheduleSync();
  }
  async function ensureBasis() {
    if (!state.doc) return;
    const applied = L.applyBaseAllowances(state.doc, new Date());
    if (applied.added) {
      state.doc = applied.doc;
      await saveDoc();
      toast(applied.added === 1 ? 'Basis-Taschengeld gutgeschrieben.' : 'Basis-Taschengeld für ' + applied.added + ' Kinder gutgeschrieben.');
      scheduleSync();
      render();
    }
    const interest = L.applyInterest(state.doc, new Date());
    if (interest.added) {
      state.doc = interest.doc;
      await saveDoc();
      toast(interest.added === 1 ? 'Eltern-Zins gutgeschrieben.' : 'Eltern-Zins für ' + interest.added + ' Kinder gutgeschrieben.');
      scheduleSync();
      render();
    }
  }

  function helpBlock(key) {
    const block = TZ.help[key];
    if (!block) return '';
    return '<details class="help"><summary>Klick für Klick: ' + esc(block.title) + '</summary><ol>' +
      block.steps.map(function (step) { return '<li>' + esc(step) + '</li>'; }).join('') + '</ol>' +
      (block.trouble ? '<h3>Wenn etwas hakt</h3><ul>' + block.trouble.map(function (step) { return '<li>' + esc(step) + '</li>'; }).join('') + '</ul>' : '') +
      '</details>';
  }
  function chooseGate() {
    if (state.doc && parents().length) state.gate = 'app';
    else if (state.pairing) state.gate = 'pair';
    else state.gate = 'onboard';
  }
  function render() {
    const active = document.activeElement;
    if (active && active.dataset && active.dataset.bind && document.body.contains(active)) {
      const status = document.querySelector('[data-testid="sync-status"]');
      if (status) status.textContent = syncText();
      return;
    }
    const root = $('app');
    if (!root) return;
    root.innerHTML = state.gate === 'app' ? viewApp() : (state.gate === 'pair' ? viewPair() : viewOnboard());
    const child = currentChild();
    if (child) document.documentElement.style.setProperty('--kid', colorOf(child));
    bindSettlePreview();
  }
  function loadFavs() {
    try { state.favs = JSON.parse(localStorage.getItem('familyflow-favs') || '[]'); } catch (e) { state.favs = []; }
    if (!Array.isArray(state.favs)) state.favs = [];
  }
  function saveFavs() { localStorage.setItem('familyflow-favs', JSON.stringify(state.favs)); }
  function isFav(id) { return state.favs.indexOf(id) >= 0; }
  function settlePreviewFrom(form) {
    if (!form || !state.doc) return 'Wähle ein Kind, dann siehst du die Vorschau.';
    const childId = (form.querySelector('[name="child"]') || {}).value;
    const typ = (form.querySelector('[name="typ"]') || {}).value;
    const amount = (form.querySelector('[name="amount"]') || {}).value;
    const until = (form.querySelector('[name="until"]') || {}).value;
    if (!childId) return 'Wähle ein Kind, dann siehst du die Vorschau.';
    const bal = L.balanceOf(state.doc, childId);
    let max = bal;
    if (until) max = Math.min(bal, L.openUntil(state.doc, childId, until));
    max = L.round2(max);
    let pay = max;
    if (amount != null && String(amount).trim() !== '') pay = L.round2(L.num(amount));
    const kind = typ === 'einkauf' ? 'Einkauf' : 'Auszahlung';
    if (max <= 0) return kind + ': bis zu diesem Stand ist nichts offen. Aktuelles Guthaben ' + L.euro(bal) + '.';
    if (!(pay > 0)) return kind + ': höchstens ' + L.euro(max) + ' möglich. Leer lassen zahlt alles aus.';
    if (pay > max + 0.001) return kind + ': höchstens ' + L.euro(max) + ' möglich.';
    const rest = L.round2(bal - pay);
    return kind + ' von ' + L.euro(pay) + '. Danach bleiben ' + L.euro(rest) + (until ? ' · nur Beträge bis ' + until.split('-').reverse().join('.') : '') + '.';
  }
  function bindSettlePreview() {
    const form = document.querySelector('form[data-form="settle"]');
    const box = document.getElementById('settle-preview');
    if (!form || !box) return;
    const update = function () { box.textContent = settlePreviewFrom(form); };
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    update();
  }

  function viewOnboard() {
    const ob = state.onboard;
    const step = ob.step;
    let body = '';
    if (step === 0) {
      body = '<h1>FamilyFlow</h1><p class="muted">Familien-Taschengeld &amp; Aufgaben</p><p>Kinder melden Aufgaben. Eltern geben frei. Alles liegt auf diesem Gerät – und, wenn ihr wollt, in eurer eigenen Cloud. Kein Abo, keine Werbung, kein Konto bei uns.</p>' +
        '<div class="stack"><button type="button" class="btn block" data-testid="start" data-action="onboard-next">Los geht\'s</button>' +
        '<button type="button" class="btn ghost block" data-testid="demo" data-action="demo">Demo ansehen</button></div>' + helpBlock('profiles');
    } else if (step === 1) {
      body = '<h1>Wie heißt eure Familie?</h1><label class="field">Familienname<input id="family-name" maxlength="60" value="' + esc(ob.family) + '" autocomplete="organization"></label>' +
        '<button type="button" class="btn block" data-testid="next" data-action="save-family">Weiter</button>';
    } else if (step === 2) {
      body = '<h1>Wer darf freigeben?</h1><p class="muted">Jede erwachsene Person bekommt einen eigenen Namen und eine eigene PIN. Eine falsch eingegebene Kinder-PIN sperrt nur dieses Kind.</p>' +
        personList(ob.parents) +
        '<form data-form="add-parent"><label class="field">Name<input id="parent-name" name="name" maxlength="40" required autocomplete="nickname"></label>' +
        '<label class="field">PIN, 4 bis 8 Ziffern<input id="parent-pin" name="pin" inputmode="numeric" minlength="4" maxlength="8" required autocomplete="new-password"></label>' +
        '<label class="field">PIN wiederholen<input id="parent-pin2" name="pin2" inputmode="numeric" minlength="4" maxlength="8" required autocomplete="new-password"></label>' +
        '<button class="btn block" type="submit" data-testid="add-parent">Elternprofil hinzufügen</button></form>' +
        '<button type="button" class="btn block" data-testid="next" data-action="onboard-next" style="margin-top:10px">Weiter</button>';
    } else if (step === 3) {
      body = '<h1>Wer sammelt Taschengeld?</h1><p class="muted">Die Kinder-PIN ist freiwillig. Mit PIN kann niemand unter diesem Namen melden. Ohne PIN geht das Melden direkt.</p>' +
        personList(ob.children) +
        '<form data-form="add-child"><label class="field">Name<input id="child-name" name="name" maxlength="40" required></label>' +
        '<label class="field">Kinder-PIN, 4 Ziffern, optional<input name="pin" inputmode="numeric" maxlength="4" autocomplete="off"></label>' +
        '<details><summary>Basis-Taschengeld (optional)</summary><label class="field">Betrag in €<input name="basis" inputmode="decimal" placeholder="z. B. 2,00"></label>' +
        '<label class="field">Rhythmus<select name="rhythm"><option value="woche">pro Woche</option><option value="monat">pro Monat</option></select></label>' +
        '<label class="field"><span>Aktiv</span><select name="active"><option value="nein">Nein</option><option value="ja">Ja</option></select></label></details>' +
        '<button class="btn block" type="submit" data-testid="add-child">Kind hinzufügen</button></form>' +
        '<button type="button" class="btn block" data-testid="next" data-action="onboard-next" style="margin-top:10px">Weiter</button>';
    } else {
      body = '<h1>Erste Aufgaben</h1><p class="muted">Tippe auf einen Vorschlag oder schreib selbst eine. Das kannst du später ändern.</p><div class="stack">' +
        SUGGEST.map(function (task, i) {
          const on = ob.tasks.some(function (t) { return t.name === task.name; });
          return '<button type="button" class="btn ghost" data-testid="suggest-' + i + '" data-action="suggest" data-i="' + i + '">' + (on ? '✓ ' : '') + esc(task.name) + ' · ' + esc(L.euro(task.amount)) + '</button>';
        }).join('') + '</div>' +
        '<form data-form="add-task" style="margin-top:12px"><label class="field">Aufgabe<input name="name" maxlength="80"></label>' +
        '<label class="field">Betrag<input name="amount" inputmode="decimal"></label>' +
        '<label class="field">Typ<select name="typ"><option value="täglich">täglich</option><option value="wöchentlich">wöchentlich</option><option value="pflicht">pflicht</option><option value="bonus">bonus</option></select></label>' +
        '<label class="field">Tageslimit, leer = keins<input name="max" inputmode="numeric"></label>' +
        '<button class="btn ghost block" type="submit">Aufgabe hinzufügen</button></form>' +
        '<button type="button" class="btn block" data-testid="finish" data-action="finish" style="margin-top:10px">Fertig</button>';
    }
    return '<main class="app" id="inhalt" style="display:block;max-width:640px"><div class="brand"><span class="mark" aria-hidden="true">€</span><div>FamilyFlow<small class="muted" style="display:block;font-weight:600">Familien-Taschengeld &amp; Aufgaben</small></div></div>' +
      '<div class="steps" aria-hidden="true">' + [0, 1, 2, 3, 4].map(function (i) { return '<i class="' + (i <= step ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
      '<section class="card">' + body +
      (step > 0 ? '<button type="button" class="btn ghost block" data-action="onboard-back" style="margin-top:8px">Zurück</button>' : '') +
      '</section></main>';
  }
  function personList(list) {
    if (!list.length) return '';
    return '<ul>' + list.map(function (p) { return '<li><strong>' + esc(p.name) + '</strong>' + (p.pin ? ' · PIN gesetzt' : '') + '</li>'; }).join('') + '</ul>';
  }
  function viewPair() {
    const p = state.pairing || {};
    return '<main class="app" id="inhalt" style="display:block;max-width:720px"><section class="card stack"><h1>Familiengerät koppeln</h1>' +
      '<p>Dieser Link verbindet das Gerät mit <strong>' + esc(providerName(p.provider)) + '</strong>. Es ist keine PIN und kein Passwort darin.</p>' +
      '<p class="muted">Melde dich gleich an. Wenn in der Cloud schon eine Familie liegt, übernimmt dieses Gerät sie. Sonst richtest du die Familie hier ein, und die Datei wird neu angelegt.</p>' +
      '<button type="button" class="btn" data-action="oauth" data-provider="' + esc(p.provider) + '">Verbinden</button>' +
      '<button type="button" class="btn ghost" data-action="skip-pair">Stattdessen neue Familie auf diesem Gerät</button>' +
      helpBlock(helpKey(p.provider)) + '</section></main>';
  }
  function providerName(id) {
    return { gdrive: 'Google Drive', onedrive: 'OneDrive', dropbox: 'Dropbox', webdav: 'WebDAV', local: 'diesem Gerät' }[id] || id;
  }
  function helpKey(id) {
    return { gdrive: 'google', onedrive: 'microsoft', dropbox: 'dropbox', webdav: 'webdav' }[id] || 'devices';
  }

  function viewApp() {
    const child = currentChild();
    const bal = child ? L.balanceOf(state.doc, child.id) : 0;
    const best = child ? L.personalBests(state.doc, child.id, new Date()) : { streak: 0 };
    const cast = child ? L.forecast(state.doc, child.id, new Date()) : { projected: 0 };
    const open = L.active(state.doc.submissions).filter(function (s) { return s.status === 'offen'; }).length;
    const nav = TABS.map(function (tab) {
      const on = state.tab === tab[0];
      return '<button type="button" class="tab" data-action="tab" data-tab="' + tab[0] + '" data-testid="tab-' + tab[0] + '" role="tab" aria-selected="' + on + '">' +
        ico(tab[2]) + esc(tab[1]) + (tab[0] === 'mehr' && open ? '<span class="count">' + open + '</span>' : '') + '</button>';
    }).join('');
    const teen = teenOn(child);
    return '<div class="app' + (teen ? ' teen' : '') + '"><div class="side"><header class="top"><div class="brand"><span class="mark" aria-hidden="true">€</span><div>FamilyFlow<small class="muted" style="display:block;font-weight:600">' + esc(state.doc.family.name || 'Familien-Taschengeld & Aufgaben') + '</small></div></div>' +
      (state.parent ? '<button type="button" class="btn ghost small" data-action="logout">Abmelden</button>' : '') + '</header>' +
      '<div class="sync"><span data-testid="sync-status">' + esc(syncText()) + '</span><button type="button" data-testid="sync-now" data-action="sync" aria-label="Jetzt synchronisieren">' + ico('M21 12a9 9 0 1 1-2.2-5.8M21 4v6h-6') + '</button></div>' +
      '<div class="kids" role="group" aria-label="Kind">' + kids().map(function (c) {
        const face = teenOn(c) ? (c.name || '?').slice(0, 1) : (c.emoji || c.name || '?').slice(0, 1);
        return '<button type="button" class="kid" style="--c:' + colorOf(c) + '" data-action="pick-child" data-id="' + esc(c.id) + '" aria-pressed="' + (child && child.id === c.id) + '"><span class="avatar" aria-hidden="true">' + esc(face) + '</span>' + esc(c.name) + '</button>';
      }).join('') + '</div>' +
      '<section class="card balance"><span class="muted">' + (child ? (teen ? 'Kontostand' : 'Guthaben von ' + esc(child.name)) : 'Noch kein Kind') + '</span><strong data-testid="balance">' + esc(L.euro(bal)) + '</strong><div class="hero-meta">' +
        (child ? '<span class="pill streak">Serie ' + best.streak + (best.streak === 1 ? ' Tag' : ' Tage') + (best.jokerLeft ? ' · 1 Joker' : ' · Joker genutzt') + '</span><span class="pill">Monatsprognose ' + esc(L.euro(cast.projected)) + '</span>' : '') +
      '</div></section>' +
      '<nav class="tabs" role="tablist">' + nav + '</nav></div><main id="inhalt">' + viewMain() + '</main></div>' + viewModal();
  }
  function viewMain() {
    if (state.tab === 'heute') return viewHeute();
    if (state.tab === 'aufgaben') return viewAufgaben();
    if (state.tab === 'sparen') return viewSparen();
    if (state.tab === 'verlauf') return viewVerlauf();
    return viewMehr();
  }
  function viewHeute() {
    const child = currentChild();
    if (!child) return '<section class="card"><h1>Aufgaben des Tages</h1><p>Lege zuerst ein Kind an.</p></section>';
    const rows = L.todayChecklist(state.doc, child.id, new Date()).slice().sort(function (a, b) {
      return Number(isFav(b.task.id)) - Number(isFav(a.task.id));
    });
    const ch = L.challengeFor(state.doc, new Date());
    const cast = L.forecast(state.doc, child.id, new Date());
    const challengeHtml = ch && !teenOn(child) ? '<article class="card banner"><span class="tag">Tages-Challenge</span><h2>' + esc(ch.taskName) + '</h2><p>Heute gibt es ' + esc(L.euro(ch.bonus)) + ' extra (' + esc(String(ch.percent).replace('.', ',')) + ' %), sobald die Aufgabe freigegeben ist.</p></article>' : '';
    return '<h1>' + (teenOn(child) ? 'Heute' : 'Aufgaben des Tages') + '</h1>' + potCards(child.id) + (state.doc.demo ? '<p class="banner">Demo-Familie mit Kind 1 und Kind 2. Nichts davon verlässt dieses Gerät, solange du keine Cloud verbindest.</p>' : '') +
      challengeHtml + '<div class="checklist" data-testid="checklist">' + (rows.length ? rows.map(taskRow).join('') : '<p class="card">Heute sind keine Aufgaben da. Frag eine erwachsene Person nach neuen.</p>') + '</div>' +
      '<article class="card" style="margin-top:12px"><span class="tag">Monatsprognose</span><p>Wenn es so weitergeht, ungefähr <b>' + esc(L.euro(cast.projected)) + '</b> bis Monatsende. Bisher ' + esc(L.euro(cast.earned)) + '.</p></article>' + recentMini(child.id);
  }
  function taskRow(row) {
    const task = row.task;
    const label = row.done && row.pending ? 'Wartet auf Freigabe' : (row.done ? (task.race ? 'Heute schon übernommen' : 'Erledigt') : (row.pending ? 'Wartet noch, du kannst weitere melden' : typLabel(task.typ)));
    const fav = isFav(task.id);
    const teen = teenOn(currentChild());
    const bits = [L.euro(task.amount), label];
    if (task.race) bits.push('Wer zuerst kommt');
    if (task.steps && task.steps.length) bits.push(task.steps.length + ' Schritte');
    if (task.maxProTag) bits.push('max. ' + task.maxProTag + '/Tag');
    const star = teen ? '' : '<button type="button" class="star' + (fav ? ' on' : '') + '" data-action="fav" data-id="' + esc(task.id) + '" aria-pressed="' + fav + '" aria-label="Favorit">' + (fav ? '★' : '☆') + '</button>';
    return '<div class="check' + (row.done ? ' done' : '') + '">' + star +
      '<button type="button" class="check-main" data-testid="task-row" data-action="open-task" data-id="' + esc(task.id) + '"><span class="dot" aria-hidden="true">' + (row.done ? '✓' : '') + '</span><span><b>' + esc(task.name) + (row.challenge && !teen ? ' · Challenge' : '') + '</b><span class="muted">' + esc(bits.join(' · ')) + '</span></span></button></div>';
  }
  function recentMini(childId) {
    const items = L.active(state.doc.submissions).filter(function (s) { return s.childId === childId; }).slice().sort(function (a, b) { return Date.parse(b.createdAt) - Date.parse(a.createdAt); }).slice(0, 5);
    if (!items.length) return '';
    return '<h2 style="margin-top:18px">Zuletzt</h2><div class="stack">' + items.map(function (s) {
      const label = s.status === 'offen' ? 'Wartet' : (s.status === 'bestaetigt' ? 'Gutgeschrieben' : 'Abgelehnt');
      return '<div class="card row"><span>' + esc(s.taskName) + '<small class="muted" style="display:block">' + esc(L.formatWhen(s.createdAt)) + '</small></span><b>' + esc(label) + '</b></div>';
    }).join('') + '</div>';
  }
  function viewAufgaben() {
    const child = currentChild();
    const tasks = (state.doc ? L.active(state.doc.tasks) : []).filter(function (t) { return t.active !== false; });
    return '<h1>Alle Aufgaben</h1><div class="stack">' + tasks.map(function (task) {
      const mine = !task.childId || (child && task.childId === child.id);
      return '<article class="card"><div class="row"><div><b>' + esc(task.name) + '</b><div class="muted">' + esc(typLabel(task.typ)) + ' · ' + esc(L.euro(task.amount)) + (task.race ? ' · wer zuerst kommt' : (task.childId ? ' · nur ' + esc(L.childName(state.doc, task.childId)) : ' · alle')) + (task.steps && task.steps.length ? ' · ' + task.steps.length + ' Schritte' : '') + (task.maxProTag ? ' · max. ' + task.maxProTag + '/Tag' : '') + '</div>' +
        (task.steps && task.steps.length ? '<ol class="substeps">' + task.steps.map(function (step) { return '<li>' + esc(step) + '</li>'; }).join('') + '</ol>' : '') + '</div>' +
        (state.parent ? '<button type="button" class="btn ghost small" data-action="edit-task" data-id="' + esc(task.id) + '">Bearbeiten</button>' : (mine && child ? '<button type="button" class="btn small" data-action="open-task" data-id="' + esc(task.id) + '">Melden</button>' : '')) +
        '</div></article>';
    }).join('') + '</div>' + (state.parent ? '<p class="muted" style="margin-top:12px">Archivierte Aufgaben findest du im Elternbereich.</p>' : '<p class="muted" style="margin-top:12px">Neue Aufgaben legen die Eltern an.</p>');
  }
  function viewSparen() {
    const child = currentChild();
    if (!child) return '<p>Noch kein Kind.</p>';
    const goals = L.allocateGoals(state.doc, child.id);
    const free = L.freeForTeam(state.doc, child.id);
    const teams = L.active(state.doc.teamGoals).filter(function (g) { return g.status !== 'archiviert'; });
    const preview = L.interestPreview(state.doc, child.id, 12);
    const rules = L.childRules(child);
    return '<h1>' + (teenOn(child) ? 'Budget' : 'Sparziele') + '</h1>' + potCards(child.id) +
      '<article class="card" data-testid="interest-preview"><span class="tag">Sparen</span><p>Eltern-Zins: ' + (rules.interestRate ? esc(String(rules.interestRate).replace('.', ',')) + ' % im Monat' : 'aus') + '. ' + esc(preview.text) + '.</p></article>' +
      (state.parent ? '<form data-form="transfer" class="card" style="margin-top:12px"><h2>Zwischen Töpfen umbuchen</h2><label class="field">Von<select name="from"><option value="ausgeben">Ausgeben</option><option value="sparen">Sparen</option><option value="spenden">Spenden</option></select></label><label class="field">Nach<select name="to"><option value="sparen">Sparen</option><option value="ausgeben">Ausgeben</option><option value="spenden">Spenden</option></select></label><label class="field">Betrag<input name="amount" inputmode="decimal" required></label><button class="btn block" type="submit">Umbuchen</button></form>' : '') +
      '<p class="muted">Das Guthaben wird der Reihe nach auf die Ziele verteilt. Mit „Zurücklegen“ bestimmst du einen festen Betrag. Es zählt nicht derselbe Euro für jedes Ziel.</p>' +
      '<div class="stack">' + (goals.length ? goals.map(function (g) {
        const pace = L.goalPace(state.doc, child.id, g, new Date());
        return '<article class="card row"><div class="ring" style="--p:' + g.percent + '" role="img" aria-label="' + g.percent + ' Prozent"><span>' + g.percent + '%</span></div><div style="flex:1"><b>' + esc(g.name) + '</b><div class="muted">' + esc(L.euro(g.allocated)) + ' von ' + esc(L.euro(g.target)) + (g.status === 'erreicht' ? ' · erreicht' : '') + '</div><div class="pace" data-testid="goal-pace">' + esc(pace.text) + '</div>' +
          (g.note ? '<div>' + esc(g.note) + '</div>' : '') + (g.url ? '<div><a href="' + esc(g.url) + '" rel="noopener noreferrer">Wunsch ansehen</a></div>' : '') +
          (state.parent ? '<div class="row" style="margin-top:8px"><button type="button" class="btn ghost small" data-action="goal-status" data-id="' + esc(g.id) + '" data-status="erreicht">Erreicht</button><button type="button" class="btn ghost small" data-action="edit-goal" data-id="' + esc(g.id) + '">Bearbeiten</button><button type="button" class="btn ghost small" data-action="ask-delete" data-collection="goals" data-id="' + esc(g.id) + '">Löschen</button></div>' : '') +
          '</div></article>';
      }).join('') : '<p class="card">Noch kein eigenes Ziel.</p>') + '</div>' +
      '<form data-form="add-goal" class="card" style="margin-top:12px"><h2>Neues Sparziel</h2><label class="field">Wofür?<input name="name" maxlength="60" required></label><label class="field">Zielbetrag<input name="target" inputmode="decimal" required></label><label class="field">Notiz<input name="note" maxlength="200"></label><label class="field">Link, optional<input name="url" inputmode="url" placeholder="https://"></label><label class="field">Priorität, 1 = zuerst<input name="priority" inputmode="numeric" value="1"></label><label class="field">Zurücklegen, optional<input name="reserved" inputmode="decimal"></label><button class="btn block" type="submit">Sparziel sichern</button></form>' +
      '<h2 style="margin-top:18px">Familien-Teamziele</h2><p class="muted">Frei für einen Beitrag: ' + esc(L.euro(Math.max(0, free))) + '.</p><div class="stack">' +
      (teams.length ? teams.map(function (g) {
        const prog = L.teamProgress(state.doc, g);
        return '<article class="card"><b>' + esc(g.name) + '</b><div class="muted">' + esc(L.euro(prog.contributed)) + ' von ' + esc(L.euro(g.target)) + ' · ' + prog.percent + '%</div>' +
          (g.note ? '<div>' + esc(g.note) + '</div>' : '') +
          '<div class="row" style="margin-top:8px"><button type="button" class="btn small" data-action="contribute" data-id="' + esc(g.id) + '">Beisteuern</button>' +
          (state.parent ? '<button type="button" class="btn ghost small" data-action="ask-delete" data-collection="teamGoals" data-id="' + esc(g.id) + '">Löschen</button>' : '') + '</div></article>';
      }).join('') : '<p class="card">Noch kein gemeinsames Ziel.</p>') + '</div>' +
      (state.parent ? '<form data-form="add-team" class="card" style="margin-top:12px"><h2>Neues Teamziel</h2><label class="field">Name<input name="name" required maxlength="60"></label><label class="field">Zielbetrag<input name="target" inputmode="decimal" required></label><label class="field">Notiz<input name="note"></label><button class="btn block" type="submit">Teamziel anlegen</button></form>' : '');
  }
  function viewVerlauf() {
    const child = currentChild();
    if (!child) return '<p>Noch kein Kind.</p>';
    const months = L.listMonths(state.doc, child.id);
    if (!state.month || months.indexOf(state.month) < 0) state.month = months[0];
    const st = L.statement(state.doc, child.id, state.month);
    const bars = lastMonths(child.id);
    const max = Math.max.apply(null, bars.map(function (b) { return Math.abs(b.sum); }).concat([1]));
    return '<h1>Monatsübersicht</h1><label class="field">Monat<select data-action-change="month">' + months.map(function (m) {
      return '<option value="' + esc(m) + '"' + (m === state.month ? ' selected' : '') + '>' + esc(L.formatMonth(m)) + '</option>';
    }).join('') + '</select></label><div class="card" style="margin-bottom:12px"><div class="bars">' + bars.map(function (b) {
      return '<div class="bar"><b>' + (b.sum ? Math.round(b.sum) : '') + '</b><i style="height:' + Math.round(Math.abs(b.sum) / max * 100) + 'px"></i>' + esc(b.label) + '</div>';
    }).join('') + '</div></div><article class="card" id="auszug"><h2>' + esc(L.formatMonth(state.month)) + '</h2><p>Anfang: ' + esc(L.euro(st.opening)) + ' · Ende: <strong>' + esc(L.euro(st.closing)) + '</strong></p>' +
      (st.rows.length ? st.rows.map(function (r) {
        const settlement = r.collection === 'settlements' ? L.active(state.doc.settlements).find(function (s) { return s.id === r.id; }) : null;
        const text = settlement ? L.visiblePurchaseNote(state.doc, settlement, state.parent ? 'parent' : 'child') : r.text;
        const sub = L.active(state.doc.submissions).find(function (s) { return s.id === r.id; });
        return '<div class="row" style="padding:8px 0;border-top:1px solid var(--line)"><span>' + esc(text) + (sub && sub.lob ? '<small class="muted" style="display:block">Lob: ' + esc(sub.lob) + '</small>' : '') + '<small class="muted" style="display:block">' + esc(L.formatWhen(r.t)) + ' · ' + esc(L.kindLabel(r.kind)) + (r.by ? ' · ' + esc(r.by) : '') + '</small></span><b>' + esc(L.euro(r.amount)) + '</b></div>';
      }).join('') : '<p class="muted">In diesem Monat ist noch nichts passiert.</p>') + '</article>' +
      '<div class="row no-print" style="margin-top:12px"><button type="button" class="btn ghost" data-action="csv-month">CSV für diesen Monat</button><button type="button" class="btn ghost" data-action="print">Drucken</button></div>';
  }
  function lastMonths(childId) {
    const p = L.berlinParts(new Date());
    const out = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(+p.year, +p.month - 1 - i, 15));
      const ym = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
      const st = L.statement(state.doc, childId, ym);
      const sum = st.rows.reduce(function (s, r) { return s + r.amount; }, 0);
      out.push({ ym: ym, label: L.formatMonth(ym).slice(0, 3), sum: L.round2(sum) });
    }
    return out;
  }
  function viewMehr() {
    if (state.panel === 'parent') return viewParent();
    if (state.panel === 'cloud') return viewCloud();
    if (state.panel === 'privacy') return viewPrivacy();
    if (state.panel === 'erfolge') return viewErfolge();
    if (state.panel === 'look') return viewLook();
    const open = L.active(state.doc.submissions).filter(function (s) { return s.status === 'offen'; }).length;
    return '<h1>Mehr</h1><div class="group"><button type="button" class="btn ghost list-btn" data-action="panel" data-panel="erfolge">Erfolge</button>' +
      '<button type="button" class="btn ghost list-btn" data-testid="open-parent" data-action="panel" data-panel="parent">Eltern' + (open ? ' · ' + open + ' offen' : '') + '</button>' +
      '<button type="button" class="btn ghost list-btn" data-testid="open-cloud" data-action="panel" data-panel="cloud">Cloud-Sync</button>' +
      '<button type="button" class="btn ghost list-btn" data-testid="open-privacy" data-action="panel" data-panel="privacy">Datenschutz & DSGVO</button>' +
      '<button type="button" class="btn ghost list-btn" data-action="panel" data-panel="look">Darstellung</button></div>';
  }
  function back() { return '<button type="button" class="btn ghost small" data-action="panel" data-panel="">Zurück</button>'; }
  function viewLook() {
    return '<h1>Darstellung</h1>' + back() + '<div class="seg" style="margin-top:12px" role="group" aria-label="Darstellung"><button type="button" data-action="theme" data-theme="auto" aria-pressed="' + (state.theme === 'auto') + '">System</button><button type="button" data-action="theme" data-theme="light" aria-pressed="' + (state.theme === 'light') + '">Hell</button><button type="button" data-testid="theme-dark" data-action="theme" data-theme="dark" aria-pressed="' + (state.theme === 'dark') + '">Dunkel</button></div><p class="muted" style="margin-top:12px">Die Schrift kommt vom Gerät. Es wird keine Schrift aus dem Internet geladen.</p>';
  }
  function viewErfolge() {
    const child = currentChild();
    if (!child) return '<p>Noch kein Kind.</p>';
    const best = L.personalBests(state.doc, child.id, new Date());
    const comp = L.contest(state.doc, new Date());
    return '<h1>Erfolge von ' + esc(child.name) + '</h1>' + back() +
      '<p class="muted">Das sind eigene Bestleistungen, kein Vergleich mit Geschwistern' + (state.doc.settings.contest ? '' : '. Der Geschwister-Wettbewerb ist aus.') + '</p>' +
      '<div class="stack">' + (best.badges.length ? best.badges.map(function (b) {
        return '<article class="card badge"><div><b>' + esc(b.title) + '</b><div class="muted">' + esc(b.text) + '</div></div></article>';
      }).join('') : '<p class="card">Die erste freigegebene Aufgabe setzt den ersten Meilenstein.</p>') +
      '<article class="card">Serie: <b>' + best.streak + '</b> ' + (best.streak === 1 ? 'Tag' : 'Tage') + ' · Aufgaben insgesamt: <b>' + best.total + '</b></article></div>' +
      (comp ? '<h2>Wettbewerb</h2><div class="seg" role="group" aria-label="Zeitraum"><button type="button" data-action="cmp" data-cmp="week" aria-pressed="' + (state.cmp === 'week') + '">Woche</button><button type="button" data-action="cmp" data-cmp="month" aria-pressed="' + (state.cmp === 'month') + '">Monat</button></div><div class="stack" style="margin-top:8px">' +
        ((comp[state.cmp] && comp[state.cmp].leaders) || []).slice(0, 6).map(function (row) { return '<div class="card">' + esc(row.text) + '</div>'; }).join('') + '</div>' : '');
  }
  function viewParent() {
    if (!state.parent) {
      return '<h1>Eltern</h1>' + back() + '<p>Wähle dein Profil und gib deine PIN ein. Fünf Fehlversuche sperren nur dieses Profil für fünf Minuten.</p><div class="stack">' +
        parents().map(function (p) {
          return '<button type="button" class="btn ghost list-btn" data-testid="parent-pick" data-action="unlock" data-id="' + esc(p.id) + '">' + esc(p.name) + (p.pinHash ? '' : ' · ohne PIN') + '</button>';
        }).join('') + '</div>';
    }
    const pending = L.active(state.doc.submissions).filter(function (s) { return s.status === 'offen'; });
    return '<h1>Hallo ' + esc(state.parent.name) + '</h1>' + back() +
      '<h2 style="margin-top:16px">Freigeben</h2>' + (pending.length > 1 ? '<button type="button" class="btn" data-action="approve-all">Alle ' + pending.length + ' freigeben</button>' : '') +
      '<div class="stack" style="margin-top:8px">' + (pending.length ? pending.map(function (s) {
        return '<article class="card"><b>' + esc(s.taskName) + '</b> · ' + esc(L.euro(s.amount)) + '<div class="muted">' + esc(L.childName(state.doc, s.childId)) + ' · ' + esc(L.formatWhen(s.createdAt)) + '</div><label class="field">Lob, optional<input data-lob="' + esc(s.id) + '" maxlength="80" placeholder="Kurz und konkret"></label><div class="row" style="margin-top:8px"><button type="button" class="btn ghost" data-action="reject" data-id="' + esc(s.id) + '">Ablehnen</button><button type="button" class="btn" data-testid="approve" data-action="approve" data-id="' + esc(s.id) + '">Gutschreiben</button></div></article>';
      }).join('') : '<p class="card">Nichts wartet.</p>') + '</div>' +
      '<form data-form="book" class="card" style="margin-top:12px"><h2>Direkt buchen</h2>' + childSelect('child') + '<label class="field">Betrag, minus = Abzug<input name="amount" inputmode="decimal" required></label><label class="field">Grund<input name="description" required maxlength="120"></label><button class="btn block" type="submit">Buchen</button></form>' +
      '<form data-form="settle" class="card" style="margin-top:12px"><h2>Einkauf oder Auszahlung</h2>' + childSelect('child') + '<label class="field">Art<select name="typ"><option value="einkauf">Einkauf</option><option value="auszahlung">Auszahlung</option></select></label><label class="field">Betrag, leer = alles<input name="amount" inputmode="decimal"></label><label class="field">Nur bis Datum<input name="until" type="date"></label><label class="field">Notiz<input name="note" maxlength="120"></label><label class="field">Private Notiz, nur im Vertrauensmodus sichtbar für das Kind<input name="priv" maxlength="80"></label><p class="preview" id="settle-preview" data-testid="settle-preview">Vorschau erscheint hier.</p><button class="btn block" type="submit">Abbuchen</button></form>' +
      '<h2>Letzte Einträge</h2><div class="stack">' + ledgerRows().map(function (row) {
        return '<article class="card"><div class="row"><span>' + esc(row.text) + '<small class="muted" style="display:block">' + esc(L.childName(state.doc, row.childId)) + ' · ' + esc(L.formatWhen(row.t)) + ' · ' + esc(L.kindLabel(row.kind)) + (row.by ? ' · ' + esc(row.by) : '') + '</small></span><b>' + esc(L.euro(row.amount)) + '</b></div><div class="row" style="margin-top:8px">' +
          (row.kind === 'aufgabe' && row.status === 'bestaetigt' ? '<button type="button" class="btn ghost small" data-action="reopen" data-id="' + esc(row.id) + '">Rückgängig</button>' : '') +
          '<button type="button" class="btn ghost small" data-action="edit-money" data-id="' + esc(row.id) + '" data-collection="' + esc(row.collection) + '">Bearbeiten</button>' +
          '<button type="button" class="btn ghost small" data-action="ask-delete" data-id="' + esc(row.id) + '" data-collection="' + esc(row.collection) + '">Löschen</button></div></article>';
      }).join('') + '</div>' +
      '<form data-form="new-task" class="card" style="margin-top:12px"><h2>Aufgabe</h2><label class="field">Name<input name="name" required></label><label class="field">Betrag, 0 = Familienpflicht<input name="amount" inputmode="decimal"></label><label class="field">Typ<select name="typ"><option>täglich</option><option>wöchentlich</option><option>pflicht</option><option>unbezahlt</option><option>bonus</option></select></label>' + childSelect('child', true) + '<label class="field">Tageslimit<input name="max" inputmode="numeric" placeholder="leer = kein Limit"></label>' + stepFields(null) + '<button class="btn block" type="submit">Aufgabe anlegen</button></form>' +
      archivedTasks() + childAdmin() + parentAdmin() + settingsAdmin() + purgeAdmin();
  }
  function childSelect(name, allowAll, selected) {
    const current = arguments.length > 2 ? selected : state.childId;
    const opts = (allowAll ? '<option value=""' + (!current ? ' selected' : '') + '>Alle Kinder</option><option value="race"' + (current === 'race' ? ' selected' : '') + '>Alle – wer zuerst kommt</option>' : '') + kids().map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (c.id === current ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    return '<label class="field">Kind<select name="' + name + '">' + opts + '</select></label>';
  }
  function ledgerRows() {
    const rows = [];
    L.active(state.doc.submissions).forEach(function (s) {
      rows.push({ id: s.id, collection: 'submissions', childId: s.childId, t: s.createdAt, text: s.taskName, amount: s.status === 'bestaetigt' ? L.num(s.amount) : 0, kind: 'aufgabe', status: s.status, by: s.bearbeitetVon });
    });
    L.active(state.doc.bookings).forEach(function (b) {
      rows.push({ id: b.id, collection: 'bookings', childId: b.childId, t: b.createdAt, text: b.description, amount: L.num(b.amount), kind: b.typ, by: b.bearbeitetVon });
    });
    L.active(state.doc.settlements).forEach(function (s) {
      rows.push({ id: s.id, collection: 'settlements', childId: s.childId, t: s.createdAt, text: (s.note || '') + (s.priv ? ' · Privat' : ''), amount: -L.num(s.amount), kind: s.typ, by: s.bearbeitetVon });
    });
    return rows.sort(function (a, b) { return Date.parse(b.t) - Date.parse(a.t); }).slice(0, 16);
  }
  function archivedTasks() {
    const hidden = L.active(state.doc.tasks).filter(function (t) { return t.active === false; });
    if (!hidden.length) return '';
    return '<h2>Archiv</h2><div class="stack">' + hidden.map(function (t) {
      return '<div class="card row"><span>' + esc(t.name) + '</span><button type="button" class="btn ghost small" data-action="restore-task" data-id="' + esc(t.id) + '">Wieder zeigen</button></div>';
    }).join('') + '</div>';
  }
  function childAdmin() {
    return '<div class="stack" style="margin-top:12px">' + kids().map(function (c) {
      return '<form data-form="save-child" class="card"><h2>' + esc(c.name) + '</h2><input type="hidden" name="id" value="' + esc(c.id) + '"><label class="field">Name<input name="name" value="' + esc(c.name) + '"></label>' +
        '<label class="field">Neue Kinder-PIN, leer lassen = unverändert, „aus“ = PIN entfernen<input name="pin" maxlength="4" autocomplete="off"></label>' +
        '<label class="field">Basis-Betrag<input name="basis" inputmode="decimal" value="' + esc(c.basisAmount || '') + '"></label>' +
        '<label class="field">Rhythmus<select name="rhythm"><option value="woche"' + (c.basisRhythm !== 'monat' ? ' selected' : '') + '>pro Woche</option><option value="monat"' + (c.basisRhythm === 'monat' ? ' selected' : '') + '>pro Monat</option></select></label>' +
        '<label class="field">Basis aktiv<select name="active"><option value="nein">Nein</option><option value="ja"' + (c.basisActive ? ' selected' : '') + '>Ja</option></select></label>' +
        '<label class="field">Ausgeben %<input name="splitSpend" inputmode="decimal" value="' + esc(L.readSplit(c).ausgeben) + '"></label>' +
        '<label class="field">Sparen %<input name="splitSave" inputmode="decimal" value="' + esc(L.readSplit(c).sparen) + '"></label>' +
        '<label class="field">Spenden %<input name="splitGive" inputmode="decimal" value="' + esc(L.readSplit(c).spenden) + '"></label>' +
        '<label class="field">Eltern-Zins auf Sparen, % im Monat (0 = aus)<input name="interest" inputmode="decimal" value="' + esc(L.childRules(c).interestRate) + '"></label>' +
        '<label class="switch">Teen-Modus<input type="checkbox" name="teen"' + (c.teenMode ? ' checked' : '') + '></label>' +
        '<label class="switch">Vertrauensmodus, private Einkaufsnotizen<input type="checkbox" name="trust"' + (c.trustMode ? ' checked' : '') + '></label>' +
        '<button class="btn block" type="submit">Kind speichern</button></form>';
    }).join('') + '</div>';
  }
  function parentAdmin() {
    return '<form data-form="add-parent-live" class="card" style="margin-top:12px"><h2>Weiteres Elternprofil</h2><label class="field">Name<input name="name" required></label><label class="field">PIN<input name="pin" inputmode="numeric" minlength="4" maxlength="8" required></label><button class="btn block" type="submit">Hinzufügen</button></form>' +
      '<form data-form="change-pin" class="card" style="margin-top:12px"><h2>Meine PIN ändern</h2><label class="field">Bisherige PIN<input name="old" inputmode="numeric" required></label><label class="field">Neue PIN<input name="pin" inputmode="numeric" minlength="4" maxlength="8" required></label><button class="btn block" type="submit">PIN ändern</button></form>';
  }
  function settingsAdmin() {
    const s = state.doc.settings;
    return '<form data-form="settings" class="card" style="margin-top:12px"><h2>Fairness</h2><label class="field">Geschwister-Wettbewerb<select name="contest"><option value="aus"' + (!s.contest ? ' selected' : '') + '>Aus</option><option value="an"' + (s.contest ? ' selected' : '') + '>An</option></select></label>' +
      '<label class="field">Challenge-Bonus in Prozent<input name="percent" inputmode="decimal" value="' + esc(s.challengePercent) + '"></label><button class="btn block" type="submit">Speichern</button><p class="muted">Aus ist die Voreinstellung. Persönliche Meilensteine bleiben immer sichtbar.</p></form>';
  }
  function purgeAdmin() {
    return '<form data-form="purge" class="card" style="margin-top:12px"><h2>Alte Einträge bereinigen</h2><label class="field">Einträge vor diesem Tag<input name="day" type="date" required></label><p class="muted">Anonymisieren lässt die Beträge stehen und entfernt freie Texte. Löschen nimmt die Zeilen aus dem Saldo.</p><div class="row"><button class="btn ghost" type="submit" name="mode" value="anonym">Texte anonymisieren</button><button class="btn danger" type="submit" name="mode" value="delete">Einträge löschen</button></div></form>';
  }
  function viewCloud() {
    const s = state.sync;
    const uri = redirectUri();
    return '<h1>Cloud-Sync</h1>' + back() +
      '<p>Die App spricht erst mit Google, Microsoft oder Dropbox, wenn du auf Verbinden tippst. WebDAV ebenso. Es gibt keinen Server von uns.</p>' +
      '<p>Weiterleitungs-URI auf diesem Gerät, zum Kopieren in die Anbieter-Konsole:</p><p class="card"><code data-testid="redirect-uri">' + esc(uri) + '</code></p>' +
      '<div class="providers">' + ['local', 'gdrive', 'onedrive', 'dropbox', 'webdav'].map(function (id) {
        return '<button type="button" class="btn ghost" data-provider="' + id + '" data-action="pick-provider" aria-pressed="' + (s.provider === id) + '">' + esc(providerName(id)) + '</button>';
      }).join('') + '</div>' + cloudForm() + '<div data-testid="cloud-help">' + helpBlock('google') + helpBlock('microsoft') + helpBlock('dropbox') + helpBlock('webdav') + helpBlock('devices') + helpBlock('profiles') + helpBlock('privacy') + '</div>' + pairingBox();
  }
  function cloudForm() {
    const s = state.sync;
    if (s.provider === 'local') return '<p class="muted">Alles bleibt in diesem Browser. Unten im Datenschutz kannst du eine JSON-Sicherung speichern und auf einem anderen Gerät wiederherstellen.</p>';
    if (s.provider === 'gdrive') {
      return '<label class="field">Google Client-ID<input data-bind="gdrive.clientId" value="' + esc(s.gdrive.clientId) + '" autocomplete="off" spellcheck="false"></label>' +
        '<label class="field">Datei-ID, nach dem Anlegen oder aus dem Kopplungslink<input data-bind="gdrive.fileId" value="' + esc(s.gdrive.fileId) + '" autocomplete="off"></label>' +
        oauthButtons('gdrive', 'Mit Google verbinden') + (s.gdrive.webViewLink ? '<p><a href="' + esc(s.gdrive.webViewLink) + '" rel="noopener noreferrer">In Google Drive öffnen und teilen</a></p>' : '<p class="muted">Am zuverlässigsten ist dasselbe Google-Konto auf allen Geräten. Der Umfang drive.file sieht nur Dateien, die diese App angelegt hat.</p>');
    }
    if (s.provider === 'onedrive') {
      return '<label class="field">Anwendungs-ID (Client)<input data-bind="onedrive.clientId" value="' + esc(s.onedrive.clientId) + '" autocomplete="off" spellcheck="false"></label>' +
        '<label class="field">Pfad<input data-bind="onedrive.path" value="' + esc(s.onedrive.path) + '"></label>' +
        '<label class="field">Freigabelink, optional<input data-bind="onedrive.shareUrl" value="' + esc(s.onedrive.shareUrl) + '"></label>' +
        oauthButtons('onedrive', 'Mit Microsoft verbinden') +
        '<button type="button" class="btn ghost" data-action="share-link">Freigabelink erzeugen</button>';
    }
    if (s.provider === 'dropbox') {
      return '<label class="field">Dropbox App-Key<input data-bind="dropbox.appKey" value="' + esc(s.dropbox.appKey) + '" autocomplete="off" spellcheck="false"></label>' +
        '<label class="field">Pfad<input data-bind="dropbox.path" value="' + esc(s.dropbox.path) + '"></label>' +
        oauthButtons('dropbox', 'Mit Dropbox verbinden');
    }
    return '<label class="field">Datei-URL<input data-bind="webdav.url" value="' + esc(s.webdav.url) + '" inputmode="url" placeholder="https://cloud.example.de/remote.php/dav/files/name/FamilyFlow/familyflow-daten.json"></label>' +
      '<label class="field">Benutzername<input data-bind="webdav.username" value="' + esc(s.webdav.username) + '" autocomplete="username"></label>' +
      '<label class="field">Passwort oder App-Passwort<input data-bind="webdav.password" value="' + esc(s.webdav.password) + '" type="password" autocomplete="current-password"></label>' +
      '<div class="row"><button type="button" class="btn ghost" data-action="test-webdav">Verbindung prüfen</button><button type="button" class="btn" data-action="use-webdav">Speichern und synchronisieren</button></div>' +
      '<p class="muted">Das Passwort bleibt nur auf diesem Gerät. Es steht nicht im QR-Code.</p>';
  }
  function oauthButtons(kind, label) {
    return '<div class="row"><button type="button" class="btn" data-action="oauth" data-provider="' + kind + '">' + esc(label) + '</button><button type="button" class="btn ghost" data-action="create-remote">Neue Familiendatei anlegen</button></div>';
  }
  function pairingBox() {
    if (state.sync.provider === 'local') return '';
    const link = pairingUrl();
    let qr = '';
    try {
      if (typeof qrcode === 'function') {
        const code = qrcode(0, 'M');
        code.addData(link);
        code.make();
        qr = '<div class="qr" data-testid="qr">' + code.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: 'QR-Code zum Koppeln' }) + '</div>';
      }
    } catch (e) { qr = ''; }
    return '<section class="card" style="margin-top:12px"><h2>Gerät koppeln</h2><p class="muted">Der Link enthält Anbieter, Client-ID und Datei oder Pfad. Keine PIN, kein Passwort, kein Token.</p>' + qr +
      '<label class="field">Link<input id="pair-link" readonly value="' + esc(link) + '"></label><button type="button" class="btn ghost" data-action="copy-pair">Link kopieren</button></section>';
  }
  function pairingUrl() {
    const s = state.sync;
    const info = { provider: s.provider };
    if (s.provider === 'gdrive') { info.clientId = s.gdrive.clientId; info.fileId = s.gdrive.fileId; }
    if (s.provider === 'onedrive') { info.clientId = s.onedrive.clientId; info.fileId = s.onedrive.itemId; info.path = s.onedrive.path; info.share = s.onedrive.shareUrl; }
    if (s.provider === 'dropbox') { info.clientId = s.dropbox.appKey; info.path = s.dropbox.path; }
    if (s.provider === 'webdav') info.webdavUrl = s.webdav.url;
    return redirectUri() + '#' + S.buildPairing(info);
  }
  function viewPrivacy() {
    return '<h1>Datenschutz & DSGVO</h1>' + back() +
      '<div class="card stack" data-testid="privacy"><p>Diese App gehört zu eurer Familie, nicht zu einem Dienstleister.</p>' +
      '<p><strong>Auf dem Gerät.</strong> Familie, Aufgaben, Buchungen und die PIN-Prüfwerte liegen in der lokalen Datenbank dieses Browsers (IndexedDB, ersatzweise der lokale Speicher). Die Anmeldung bei einer Cloud und ein WebDAV-Passwort liegen ebenfalls nur hier.</p>' +
      '<p><strong>In eurer Cloud, nur wenn ihr verbindet.</strong> Dann gibt es genau eine Datei <code>familyflow-daten.json</code> in eurem Google Drive, OneDrive, eurer Dropbox oder auf eurem WebDAV-Server. Die alte Google-Tabelle bleibt unberührt. Es wird keine neue Tabelle und kein Skript angelegt.</p>' +
      '<p><strong>Was nicht passiert.</strong> Keine Reichweitenmessung, keine Werbenetze, keine externen Schriftarten, keine Skripte von einem CDN. Google, Microsoft und Dropbox werden erst gefragt, wenn jemand hier auf Verbinden tippt.</p>' +
      '<p><strong>PINs.</strong> Gespeichert wird ein Prüfwert, nicht die PIN im Klartext. Eine 4-stellige PIN hält Geschwister auf dem gemeinsamen Gerät auseinander. Sie ist kein Bank-Passwort. Wer die Cloud-Datei lesen darf, sieht die Familiendaten.</p>' +
      '<p><strong>Eure Rechte.</strong> Export, Bereinigen und Löschen auf diesem Gerät sind die nächsten Knöpfe. Die Cloud-Datei löscht ihr beim Anbieter selbst, wenn ihr sie nicht mehr wollt.</p></div>' +
      '<div class="stack" style="margin-top:12px"><button type="button" class="btn" data-testid="export-json" data-action="export-json">JSON exportieren</button>' +
      '<button type="button" class="btn ghost" data-testid="export-csv" data-action="export-csv">CSV exportieren</button>' +
      '<button type="button" class="btn ghost" data-action="pick-import">Backup wiederherstellen</button>' +
      '<button type="button" class="btn ghost" data-action="pick-csv">Aufgaben aus CSV ergänzen</button>' +
      '<button type="button" class="btn danger" data-action="ask-wipe">Lokale Daten löschen</button></div>' +
      '<input id="import-json" type="file" accept="application/json,.json" hidden><input id="import-csv" type="file" accept=".csv,text/csv" hidden>' +
      helpBlock('privacy');
  }
  function viewModal() {
    const m = state.modal;
    if (!m) return '';
    if (m.kind === 'pin') {
      const dots = Array.from({ length: Math.max(4, m.pin.length) }, function (_, i) { return '<b class="' + (i < m.pin.length ? 'on' : '') + '"></b>'; }).join('');
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
      return modal(m.title, '<div class="dots" aria-hidden="true">' + dots + '</div><div class="keypad">' + keys.map(function (k) {
        const label = k === 'del' ? 'Löschen' : (k === 'ok' ? 'OK' : k);
        return '<button type="button" data-action="pin-key" data-key="' + k + '" aria-label="' + label + '">' + (k === 'del' ? '⌫' : (k === 'ok' ? 'OK' : k)) + '</button>';
      }).join('') + '</div>');
    }
    if (m.kind === 'confirm-task') {
      const task = L.active(state.doc.tasks).find(function (t) { return t.id === m.taskId; });
      const qty = m.room > 1 ? '<div class="qty"><button type="button" class="btn ghost" data-action="qty" data-dir="-1" aria-label="Weniger">−</button><strong>' + m.count + '</strong><button type="button" class="btn ghost" data-action="qty" data-dir="1" aria-label="Mehr">+</button></div>' : '';
      const steps = task && task.steps && task.steps.length ? '<div class="steps-list">' + task.steps.map(function (step, i) {
        const on = !!(m.stepMask & (1 << i));
        return '<label><input type="checkbox" data-action="step-toggle" data-i="' + i + '"' + (on ? ' checked' : '') + '> ' + esc(step) + '</label>';
      }).join('') + '</div>' : '';
      return modal(task ? task.name : 'Melden', '<p>' + (m.count || 1) + '× für ' + esc(L.euro(task ? task.amount : 0)) + ' melden?</p>' + steps + qty + '<div class="row"><button type="button" class="btn ghost" data-action="close-modal">Abbrechen</button><button type="button" class="btn" data-testid="confirm-submit" data-action="confirm-task">Melden</button></div>');
    }
    if (m.kind === 'confirm') {
      return modal(m.title, '<p>' + esc(m.text) + '</p><div class="row"><button type="button" class="btn ghost" data-action="close-modal">Abbrechen</button><button type="button" class="btn' + (m.danger ? ' danger' : '') + '" data-action="confirm-yes">' + esc(m.ok || 'Ja') + '</button></div>');
    }
    if (m.kind === 'edit-task') {
      const task = state.doc.tasks.find(function (t) { return t.id === m.id; });
      if (!task) return '';
      return modal('Aufgabe bearbeiten', '<form data-form="save-task"><input type="hidden" name="id" value="' + esc(task.id) + '"><label class="field">Name<input name="name" value="' + esc(task.name) + '"></label><label class="field">Betrag<input name="amount" value="' + esc(task.amount) + '"></label><label class="field">Typ<select name="typ">' + ['täglich', 'wöchentlich', 'pflicht', 'unbezahlt', 'bonus'].map(function (t) { return '<option' + (task.typ === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' + childSelect('child', true, task.race ? 'race' : (task.childId || '')) + '<label class="field">Tageslimit<input name="max" value="' + esc(task.maxProTag || '') + '"></label>' + stepFields(task) + '<div class="row"><button class="btn ghost" type="button" data-action="archive-task" data-id="' + esc(task.id) + '">Archivieren</button><button class="btn" type="submit">Speichern</button></div></form>');
    }
    if (m.kind === 'edit-money') {
      return modal('Eintrag ändern', '<form data-form="save-money"><label class="field">Text<input name="text" value="' + esc(m.text || '') + '"></label><label class="field">Betrag<input name="amount" value="' + esc(m.amount) + '"></label>' +
        (m.collection === 'settlements' ? '<label class="field">Art<select name="typ"><option value="einkauf"' + (m.typ === 'einkauf' ? ' selected' : '') + '>Einkauf</option><option value="auszahlung"' + (m.typ !== 'einkauf' ? ' selected' : '') + '>Auszahlung</option></select></label>' : '') +
        '<button class="btn block" type="submit">Speichern</button></form>');
    }
    if (m.kind === 'edit-goal') {
      const g = state.doc.goals.find(function (x) { return x.id === m.id; });
      if (!g) return '';
      return modal('Sparziel', '<form data-form="save-goal"><input type="hidden" name="id" value="' + esc(g.id) + '"><label class="field">Name<input name="name" value="' + esc(g.name) + '"></label><label class="field">Ziel<input name="target" value="' + esc(g.target) + '"></label><label class="field">Priorität<input name="priority" value="' + esc(g.priority || 1) + '"></label><label class="field">Zurücklegen<input name="reserved" value="' + esc(g.reserved || '') + '"></label><label class="field">Notiz<input name="note" value="' + esc(g.note || '') + '"></label><label class="field">Link<input name="url" value="' + esc(g.url || '') + '"></label><button class="btn block" type="submit">Speichern</button></form>');
    }
    if (m.kind === 'amount') {
      return modal(m.title, '<form data-form="amount"><label class="field">Betrag in €<input name="amount" inputmode="decimal" required></label><button class="btn block" type="submit">Übernehmen</button></form>');
    }
    return '';
  }
  function modal(title, body) {
    return '<div class="sheet"><div class="panel" role="dialog" aria-modal="true"><div class="row"><h2>' + esc(title) + '</h2><button type="button" class="iconbtn" data-action="close-modal" aria-label="Schließen">×</button></div>' + body + '</div></div>';
  }

  function readBind() {
    document.querySelectorAll('[data-bind]').forEach(function (el) {
      const path = el.dataset.bind.split('.');
      if (path.length === 2 && state.sync[path[0]]) state.sync[path[0]][path[1]] = el.value.trim();
    });
    saveSync();
  }
  function applyPairing(p) {
    const ok = ['local', 'gdrive', 'onedrive', 'dropbox', 'webdav'];
    if (ok.indexOf(p.provider) < 0) return;
    state.sync.provider = p.provider;
    if (p.provider === 'gdrive') {
      if (p.clientId) state.sync.gdrive.clientId = p.clientId;
      if (p.fileId) state.sync.gdrive.fileId = p.fileId;
    }
    if (p.provider === 'onedrive') {
      if (p.clientId) state.sync.onedrive.clientId = p.clientId;
      if (p.fileId) state.sync.onedrive.itemId = p.fileId;
      if (p.path) state.sync.onedrive.path = p.path;
      if (p.share) state.sync.onedrive.shareUrl = p.share;
    }
    if (p.provider === 'dropbox') {
      if (p.clientId) state.sync.dropbox.appKey = p.clientId;
      if (p.path) state.sync.dropbox.path = p.path;
    }
    if (p.provider === 'webdav' && p.webdavUrl) state.sync.webdav.url = p.webdavUrl;
    saveSync();
  }
  async function finishOnboarding() {
    const ob = state.onboard;
    if (!ob.parents.length || !ob.children.length || !ob.family) { toast('Familie, mindestens ein Elternteil und ein Kind werden gebraucht.'); return; }
    let doc = L.setFamilyName(L.emptyDoc(new Date()), ob.family, new Date());
    for (let i = 0; i < ob.parents.length; i++) doc = await L.addParent(doc, ob.parents[i], new Date());
    for (let i = 0; i < ob.children.length; i++) doc = await L.addChild(doc, ob.children[i], new Date());
    ob.tasks.forEach(function (task) { doc = L.addTask(doc, task, new Date()); });
    state.doc = doc;
    state.childId = L.active(doc.children)[0].id;
    localStorage.setItem('familyflow-child', state.childId);
    await saveDoc();
    state.gate = 'app';
    state.tab = 'heute';
    await ensureBasis();
    render();
    scheduleSync();
  }
  function requireParent() {
    if (state.parent) return true;
    state.tab = 'mehr';
    state.panel = 'parent';
    toast('Bitte zuerst die Eltern-PIN eingeben.');
    render();
    return false;
  }
  async function withChildPin(intent) {
    const child = currentChild();
    if (!child) return;
    if (child.pinHash) {
      state.modal = { kind: 'pin', who: 'child', title: 'PIN von ' + child.name, childId: child.id, pin: '', intent: intent };
      render();
      return;
    }
    if (intent.type === 'need-amount') {
      state.modal = { kind: 'amount', title: 'Beitrag zum Teamziel', intent: intent };
      render();
      return;
    }
    await runIntent(intent);
  }
  async function runIntent(intent) {
    const child = currentChild();
    if (intent.type === 'submit') {
      await commit(L.submitTask(state.doc, { childId: child.id, taskId: intent.taskId, count: intent.count || 1, stepMask: intent.stepMask || 0 }, new Date()));
      toast('Gemeldet. Eine erwachsene Person gibt frei.');
    } else if (intent.type === 'contribute') {
      await commit(L.contributeTeam(state.doc, { goalId: intent.goalId, childId: child.id, amount: intent.amount, bearbeitetVon: child.name }, new Date()));
      toast('Beitrag liegt auf dem Teamziel.');
    }
  }
  function download(name, text, type) {
    const blob = new Blob([text], { type: type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }
  function formValue(form, name) { return String((new FormData(form).get(name)) || '').trim(); }

  const act = {
    'onboard-next': function () {
      const ob = state.onboard;
      if (ob.step === 2 && !ob.parents.length) { toast('Bitte mindestens ein Elternprofil hinzufügen.'); return; }
      if (ob.step === 3 && !ob.children.length) { toast('Bitte mindestens ein Kind hinzufügen.'); return; }
      ob.step = Math.min(4, ob.step + 1);
      render();
    },
    'onboard-back': function () { state.onboard.step = Math.max(0, state.onboard.step - 1); render(); },
    'save-family': function () {
      const name = ($('family-name').value || '').trim();
      if (!name) { toast('Bitte einen Namen eintragen.'); return; }
      state.onboard.family = name;
      state.onboard.step = 2;
      render();
    },
    suggest: function (el) {
      const task = SUGGEST[+el.dataset.i];
      if (!task) return;
      const list = state.onboard.tasks;
      const at = list.findIndex(function (t) { return t.name === task.name; });
      if (at >= 0) list.splice(at, 1); else list.push(Object.assign({}, task));
      render();
    },
    finish: function () { finishOnboarding().catch(function (e) { toast(humanError(e)); }); },
    demo: function () {
      state.doc = L.demoDoc(new Date());
      state.childId = state.doc.children[0].id;
      state.gate = 'app';
      saveDoc().then(render);
    },
    'skip-pair': function () { state.gate = 'onboard'; render(); },
    tab: function (el) {
      const next = el.dataset.tab;
      if (next === 'mehr' && state.tab === 'mehr') state.panel = '';
      state.tab = next;
      if (next !== 'mehr') state.panel = '';
      render();
    },
    panel: function (el) { state.panel = el.dataset.panel || ''; state.tab = 'mehr'; render(); },
    'pick-child': function (el) { state.childId = el.dataset.id; localStorage.setItem('familyflow-child', state.childId); render(); },
    sync: function () { syncNow(); },
    'open-task': function (el) {
      const child = currentChild();
      if (!child) return;
      const row = L.todayChecklist(state.doc, child.id, new Date()).find(function (r) { return r.task.id === el.dataset.id; });
      const task = L.active(state.doc.tasks).find(function (t) { return t.id === el.dataset.id; });
      if (!task) return;
      if (row && row.done) { toast(row.pending ? 'Das wartet schon auf Freigabe.' : 'Für diesen Zeitraum schon erledigt.'); return; }
      const room = row ? row.room : 1;
      state.modal = { kind: 'confirm-task', taskId: task.id, count: 1, room: room, stepMask: 0 };
      render();
    },
    fav: function (el) {
      const id = el.dataset.id;
      const i = state.favs.indexOf(id);
      if (i >= 0) state.favs.splice(i, 1);
      else state.favs.push(id);
      saveFavs();
      render();
    },
    qty: function (el) {
      if (!state.modal) return;
      const dir = +el.dataset.dir;
      state.modal.count = Math.max(1, Math.min(state.modal.room || 20, state.modal.count + dir));
      render();
    },
    'step-toggle': function (el) {
      if (!state.modal) return;
      const bit = 1 << (+el.dataset.i);
      state.modal.stepMask = el.checked ? (state.modal.stepMask | bit) : (state.modal.stepMask & ~bit);
    },
    'confirm-task': function () {
      const m = state.modal;
      state.modal = null;
      withChildPin({ type: 'submit', taskId: m.taskId, count: m.count, stepMask: m.stepMask || 0 }).catch(function (e) { toast(humanError(e)); });
    },
    'close-modal': function () { state.modal = null; render(); },
    'pin-key': function (el) {
      const m = state.modal;
      if (!m || m.kind !== 'pin') return;
      const key = el.dataset.key;
      if (key === 'del') m.pin = m.pin.slice(0, -1);
      else if (key === 'ok') { submitPin().catch(function (e) { toast(humanError(e)); }); return; }
      else if (m.pin.length < 8) m.pin += key;
      render();
    },
    unlock: function (el) {
      const parent = parents().find(function (p) { return p.id === el.dataset.id; });
      if (!parent) return;
      if (!parent.pinHash && state.doc.demo) { state.parent = { id: parent.id, name: parent.name }; toast('Demo-Elternbereich ohne PIN.'); render(); return; }
      state.modal = { kind: 'pin', who: 'parent', title: 'PIN von ' + parent.name, parentId: parent.id, pin: '' };
      render();
    },
    logout: function () { state.parent = null; toast('Abgemeldet'); render(); },
    approve: function (el) {
      if (!requireParent()) return;
      const lobEl = document.querySelector('[data-lob="' + el.dataset.id + '"]');
      commit(L.setSubmissionStatus(state.doc, { id: el.dataset.id, status: 'bestaetigt', parentName: state.parent.name, lob: lobEl ? lobEl.value : '' }, new Date())).then(function () { toast('Gutgeschrieben'); });
    },
    reject: function (el) {
      if (!requireParent()) return;
      commit(L.setSubmissionStatus(state.doc, { id: el.dataset.id, status: 'abgelehnt', parentName: state.parent.name }, new Date())).then(function () { toast('Abgelehnt'); });
    },
    'approve-all': function () {
      if (!requireParent()) return;
      const ids = L.active(state.doc.submissions).filter(function (s) { return s.status === 'offen'; }).map(function (s) { return s.id; });
      commit(L.approveAll(state.doc, { ids: ids, parentName: state.parent.name }, new Date())).then(function () { toast('Alles gutgeschrieben'); });
    },
    reopen: function (el) {
      if (!requireParent()) return;
      commit(L.reopenSubmission(state.doc, { id: el.dataset.id, parentName: state.parent.name }, new Date())).then(function () { toast('Zurückgenommen'); });
    },
    'ask-delete': function (el) {
      state.modal = { kind: 'confirm', title: 'Wirklich löschen?', text: 'Der Eintrag bleibt als Löschvermerk erhalten, damit andere Geräte ihn auch entfernen. Beträge fallen aus dem Saldo, wenn es eine Buchung war.', danger: true, ok: 'Löschen', yes: { type: 'delete', id: el.dataset.id, collection: el.dataset.collection } };
      render();
    },
    'confirm-yes': function () {
      const yes = state.modal && state.modal.yes;
      state.modal = null;
      if (!yes) return;
      if (yes.type === 'delete') {
        const fn = yes.collection === 'submissions' ? function (doc) { return L.deleteSubmission(doc, { id: yes.id, parentName: state.parent && state.parent.name }, new Date()); } : function (doc) { return L.tombstone(doc, yes.collection, yes.id, new Date()); };
        commit(fn(state.doc)).then(function () { toast('Gelöscht'); }).catch(function (e) { toast(humanError(e)); });
      } else if (yes.type === 'wipe') wipeLocal();
      else if (yes.type === 'purge') {
        const next = yes.mode === 'delete' ? L.purgeBefore(state.doc, yes.day, new Date()) : L.anonymizeBefore(state.doc, yes.day, new Date());
        commit(next).then(function () { toast(yes.mode === 'delete' ? 'Alte Einträge gelöscht' : 'Texte anonymisiert'); });
      }
    },
    'ask-wipe': function () {
      state.modal = { kind: 'confirm', title: 'Lokale Daten löschen?', text: 'Familie, Anmeldung und ein gespeichertes WebDAV-Passwort werden nur auf diesem Gerät gelöscht. Eine Datei in der Cloud bleibt liegen.', danger: true, ok: 'Auf diesem Gerät löschen', yes: { type: 'wipe' } };
      render();
    },
    'edit-task': function (el) { state.modal = { kind: 'edit-task', id: el.dataset.id }; render(); },
    'archive-task': function (el) {
      state.modal = null;
      commit(L.updateTask(state.doc, el.dataset.id, { active: false }, new Date())).then(function () { toast('Archiviert'); });
    },
    'restore-task': function (el) { commit(L.updateTask(state.doc, el.dataset.id, { active: true }, new Date())); },
    'edit-money': function (el) {
      const col = el.dataset.collection;
      const row = (state.doc[col] || []).find(function (x) { return x.id === el.dataset.id; });
      if (!row) return;
      state.modal = { kind: 'edit-money', id: row.id, collection: col, text: row.taskName || row.description || row.note || '', amount: col === 'settlements' ? row.amount : row.amount, typ: row.typ || '' };
      render();
    },
    'edit-goal': function (el) { state.modal = { kind: 'edit-goal', id: el.dataset.id }; render(); },
    'goal-status': function (el) {
      if (!requireParent()) return;
      commit(L.updateGoal(state.doc, el.dataset.id, { status: el.dataset.status }, new Date())).catch(function (e) { toast(humanError(e)); });
    },
    contribute: function (el) { withChildPin({ type: 'need-amount', goalId: el.dataset.id }).catch(function (e) { toast(humanError(e)); }); },
    theme: function (el) { state.theme = el.dataset.theme; localStorage.setItem('familyflow-theme', state.theme); applyTheme(); render(); },
    cmp: function (el) { state.cmp = el.dataset.cmp; render(); },
    'pick-provider': function (el) { readBind(); state.sync.provider = el.dataset.provider; saveSync(); render(); },
    oauth: function (el) { startOAuth(el.dataset.provider).catch(function (e) { toast(humanError(e)); }); },
    'create-remote': function () { createRemote().catch(function (e) { toast(humanError(e)); }); },
    'test-webdav': function () { testWebdav().catch(function (e) { toast(humanError(e)); }); },
    'use-webdav': function () { readBind(); state.sync.provider = 'webdav'; saveSync(); syncNow(); },
    'share-link': function () { shareLink().catch(function (e) { toast(humanError(e)); }); },
    'copy-pair': function () {
      const input = $('pair-link');
      const text = input ? input.value : pairingUrl();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast('Link kopiert'); }, function () { toast('Bitte den Link markieren'); });
      else toast('Bitte den Link markieren');
    },
    'export-json': function () { download('familyflow-daten.json', L.exportJson(state.doc), 'application/json'); },
    'export-csv': function () { download('familyflow-bewegungen.csv', L.exportFullCsv(state.doc), 'text/csv;charset=utf-8'); },
    'csv-month': function () {
      const child = currentChild();
      if (!child) return;
      download('kontoauszug-' + state.month + '.csv', L.exportStatementCsv(state.doc, child.id, state.month), 'text/csv;charset=utf-8');
    },
    print: function () { window.print(); },
    'pick-import': function () { const input = $('import-json'); if (input) input.click(); },
    'pick-csv': function () { const input = $('import-csv'); if (input) input.click(); }
  };

  async function submitPin() {
    const m = state.modal;
    if (m.who === 'parent') {
      const parent = parents().find(function (p) { return p.id === m.parentId; });
      const res = await L.assertProfilePin(parent, m.pin, state.lock, 'parent:' + parent.id, Date.now(), { allowEmpty: !parent.pinHash && !!state.doc.demo });
      state.lock = res.map; saveLock();
      if (!res.ok) { m.pin = ''; toast(res.error); render(); return; }
      state.parent = { id: parent.id, name: parent.name };
      state.modal = null;
      toast('Elternbereich offen');
      render();
      return;
    }
    const child = kids().find(function (c) { return c.id === m.childId; });
    const res = await L.assertProfilePin(child, m.pin, state.lock, 'child:' + child.id, Date.now(), { allowEmpty: !child.pinHash });
    state.lock = res.map; saveLock();
    if (!res.ok) { m.pin = ''; toast(res.error); render(); return; }
    const intent = m.intent;
    state.modal = null;
    if (intent.type === 'need-amount') {
      state.modal = { kind: 'amount', title: 'Beitrag zum Teamziel', intent: intent };
      render();
      return;
    }
    await runIntent(intent);
  }
  async function startOAuth(kind) {
    readBind();
    if (kind === 'webdav') return;
    if (!clientIdOf(kind)) { toast('Bitte zuerst die Client-ID oder den App-Key eintragen.'); return; }
    const pkce = await S.createPkce();
    const token = S.randomState();
    sessionStorage.setItem('familyflow-pkce', JSON.stringify({ provider: kind, verifier: pkce.verifier, state: token, redirectUri: redirectUri() }));
    state.sync.provider = kind;
    saveSync();
    location.href = adapterFor(kind).authUrl({ challenge: pkce.challenge, state: token, redirectUri: redirectUri() });
  }
  async function createRemote() {
    if (!state.doc || !parents().length) { toast('Richte zuerst die Familie ein. Die Datei wird dann neu angelegt.'); return; }
    readBind();
    const kind = state.sync.provider;
    if (kind === 'local') { toast('Wähle zuerst einen Cloud-Anbieter.'); return; }
    const adapter = adapterFor(kind);
    const result = kind === 'gdrive' ? await adapter.createFile(state.doc) : await adapter.push(state.doc, null);
    rememberMeta({ meta: result, etag: result.etag });
    state.lastSync = Date.now();
    state.syncNote = 'Datei angelegt';
    state.syncError = '';
    toast('Neue Datei familyflow-daten.json ist angelegt.');
    render();
  }
  async function testWebdav() {
    readBind();
    const remote = await adapterFor('webdav').pull();
    toast(remote.doc ? 'Die Datei ist erreichbar.' : 'Verbindung steht. Die Datei fehlt noch und wird beim Synchronisieren angelegt.');
  }
  async function shareLink() {
    const adapter = adapterFor('onedrive');
    const url = await adapter.createShareLink();
    state.sync.onedrive.shareUrl = url;
    saveSync();
    toast('Freigabelink liegt im Feld. Teile ihn nur mit der Familie.');
    render();
  }
  async function wipeLocal() {
    await storage.del('doc');
    localStorage.removeItem('familyflow-sync');
    localStorage.removeItem('familyflow-lock');
    localStorage.removeItem('familyflow-child');
    localStorage.removeItem('familyflow-favs');
    localStorage.removeItem('familyflow-theme');
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map(function (key) { return caches.delete(key); }));
    }
    location.reload();
  }
  async function handleOAuthReturn() {
    const back = S.parseOAuthRedirect(location.href);
    if (!back.code && !back.error) return;
    const pending = JSON.parse(sessionStorage.getItem('familyflow-pkce') || 'null');
    history.replaceState(null, '', location.pathname);
    sessionStorage.removeItem('familyflow-pkce');
    if (!pending) return;
    if (back.error) { state.syncError = 'Die Anmeldung wurde abgebrochen.'; return; }
    if (back.state !== pending.state) { state.syncError = 'Die Anmeldung passt nicht zu dieser Sitzung. Bitte erneut verbinden.'; return; }
    state.sync.provider = pending.provider;
    const adapter = adapterFor(pending.provider);
    await adapter.exchange(back.code, pending.verifier, pending.redirectUri);
    saveSync();
    if (!state.doc || L.richness(state.doc) === 0) {
      const remote = await adapter.pull();
      rememberMeta(remote);
      if (remote.doc && L.richness(remote.doc) > 0) {
        state.doc = L.restoreDoc(remote.doc);
        state.childId = (L.active(state.doc.children)[0] || {}).id || '';
        await saveDoc();
        state.lastSync = Date.now();
        state.syncNote = 'Familiendatei übernommen';
      }
    } else state.pendingSync = true;
  }

  document.addEventListener('click', function (e) {
    const el = e.target.closest('[data-action]');
    if (!el || !act[el.dataset.action]) return;
    if (el.closest('.sheet') && e.target === el.closest('.sheet')) return;
    try {
      const result = act[el.dataset.action](el, e);
      if (result && result.catch) result.catch(function (err) { toast(humanError(err)); });
    } catch (err) { toast(humanError(err)); }
  });
  document.addEventListener('click', function (e) {
    if (e.target.classList && e.target.classList.contains('sheet')) { state.modal = null; render(); }
  });
  document.addEventListener('submit', function (e) {
    const form = e.target;
    if (!form.dataset || !form.dataset.form) return;
    e.preventDefault();
    handleForm(form, e.submitter).catch(function (err) { toast(humanError(err)); });
  });
  document.addEventListener('input', function (e) {
    if (e.target.dataset && e.target.dataset.bind) readBind();
  });
  document.addEventListener('change', function (e) {
    if (e.target.dataset && e.target.dataset.action === 'step-toggle') act['step-toggle'](e.target);
    if (e.target.dataset && e.target.dataset.actionChange === 'month') { state.month = e.target.value; render(); }
    if (e.target.id === 'import-json' && e.target.files[0]) importJson(e.target.files[0]);
    if (e.target.id === 'import-csv' && e.target.files[0]) importCsv(e.target.files[0]);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.modal) { state.modal = null; render(); }
  });

  async function handleForm(form, submitter) {
    const kind = form.dataset.form;
    if (kind === 'add-parent') {
      const pin = formValue(form, 'pin');
      if (pin !== formValue(form, 'pin2')) { toast('Die beiden PINs sind nicht gleich.'); return; }
      if (!L.validParentPin(pin)) { toast('Die PIN braucht 4 bis 8 Ziffern.'); return; }
      state.onboard.parents.push({ name: formValue(form, 'name'), pin: pin });
      render();
      return;
    }
    if (kind === 'add-child') {
      const pin = formValue(form, 'pin');
      if (pin && !/^\d{4}$/.test(pin)) { toast('Die Kinder-PIN braucht genau 4 Ziffern oder bleibt leer.'); return; }
      state.onboard.children.push({ name: formValue(form, 'name'), pin: pin, basisAmount: formValue(form, 'basis'), basisRhythm: formValue(form, 'rhythm'), basisActive: formValue(form, 'active') === 'ja' });
      render();
      return;
    }
    if (kind === 'add-task') {
      if (!formValue(form, 'name') || !(L.num(formValue(form, 'amount')) > 0)) { toast('Name und Betrag werden gebraucht.'); return; }
      state.onboard.tasks.push({ name: formValue(form, 'name'), amount: formValue(form, 'amount'), typ: formValue(form, 'typ'), maxProTag: formValue(form, 'max') || null });
      render();
      return;
    }
    if (kind === 'add-goal') {
      const child = currentChild();
      await commit(L.addGoal(state.doc, { childId: child.id, name: formValue(form, 'name'), target: formValue(form, 'target'), note: formValue(form, 'note'), url: formValue(form, 'url'), priority: formValue(form, 'priority'), reserved: formValue(form, 'reserved') }, new Date()));
      toast('Sparziel gesichert');
      return;
    }
    if (kind === 'add-team') {
      if (!requireParent()) return;
      await commit(L.addTeamGoal(state.doc, { name: formValue(form, 'name'), target: formValue(form, 'target'), note: formValue(form, 'note') }, new Date()));
      return;
    }
    if (kind === 'book') {
      if (!requireParent()) return;
      await commit(L.addBooking(state.doc, { childId: formValue(form, 'child'), amount: formValue(form, 'amount'), description: formValue(form, 'description'), bearbeitetVon: state.parent.name }, new Date()));
      toast('Gebucht');
      return;
    }
    if (kind === 'settle') {
      if (!requireParent()) return;
      await commit(L.addSettlement(state.doc, { childId: formValue(form, 'child'), typ: formValue(form, 'typ'), amount: formValue(form, 'amount'), note: formValue(form, 'note'), priv: formValue(form, 'priv'), untilDate: formValue(form, 'until'), bearbeitetVon: state.parent.name }, new Date()));
      toast(formValue(form, 'typ') === 'einkauf' ? 'Einkauf erfasst' : 'Auszahlung erfasst');
      return;
    }
    if (kind === 'new-task') {
      if (!requireParent()) return;
      const assign = assignFields(form);
      const typ = formValue(form, 'typ');
      const amount = formValue(form, 'amount');
      await commit(L.addTask(state.doc, { name: formValue(form, 'name'), amount: amount, typ: typ, unpaid: typ === 'unbezahlt' || amount === '0' || amount === '0,00', childId: assign.childId, race: assign.race, maxProTag: formValue(form, 'max') || null, steps: taskSteps(form) }, new Date()));
      toast('Aufgabe angelegt');
      return;
    }
    if (kind === 'save-task') {
      state.modal = null;
      const assign = assignFields(form);
      const typ = formValue(form, 'typ');
      await commit(L.updateTask(state.doc, formValue(form, 'id'), { name: formValue(form, 'name'), amount: formValue(form, 'amount'), typ: typ, unpaid: typ === 'unbezahlt', childId: assign.race ? 'race' : assign.childId, race: assign.race, maxProTag: formValue(form, 'max'), steps: taskSteps(form) }, new Date()));
      return;
    }
    if (kind === 'save-child') {
      const pinRaw = formValue(form, 'pin');
      const fields = {
        name: formValue(form, 'name'), basisAmount: formValue(form, 'basis'), basisRhythm: formValue(form, 'rhythm'), basisActive: formValue(form, 'active') === 'ja',
        splitSpend: formValue(form, 'splitSpend'), splitSave: formValue(form, 'splitSave'), splitGive: formValue(form, 'splitGive'),
        interestRate: formValue(form, 'interest'),
        teenMode: !!(form.elements.teen && form.elements.teen.checked),
        trustMode: !!(form.elements.trust && form.elements.trust.checked)
      };
      if (pinRaw === 'aus') fields.pin = '';
      else if (pinRaw) fields.pin = pinRaw;
      await commit(await L.updateChild(state.doc, formValue(form, 'id'), fields, new Date()));
      toast('Kind gespeichert');
      return;
    }
    if (kind === 'transfer') {
      if (!requireParent()) return;
      const child = currentChild();
      await commit(L.transferPots(state.doc, { childId: child.id, from: formValue(form, 'from'), to: formValue(form, 'to'), amount: formValue(form, 'amount'), bearbeitetVon: state.parent.name }, new Date()));
      toast('Umgebucht');
      return;
    }
    if (kind === 'add-parent-live') {
      await commit(await L.addParent(state.doc, { name: formValue(form, 'name'), pin: formValue(form, 'pin') }, new Date()));
      toast('Elternprofil angelegt');
      return;
    }
    if (kind === 'change-pin') {
      await commit(await L.setParentPin(state.doc, state.parent.id, formValue(form, 'old'), formValue(form, 'pin'), new Date()));
      toast('PIN geändert');
      return;
    }
    if (kind === 'settings') {
      await commit(L.updateSettings(state.doc, { contest: formValue(form, 'contest') === 'an', challengePercent: formValue(form, 'percent') }, new Date()));
      toast('Gespeichert');
      return;
    }
    if (kind === 'purge') {
      const mode = (submitter && submitter.value === 'delete') ? 'delete' : 'anonym';
      state.modal = { kind: 'confirm', title: mode === 'delete' ? 'Einträge löschen?' : 'Texte anonymisieren?', text: mode === 'delete' ? 'Beträge vor diesem Tag fallen aus dem Saldo.' : 'Beschreibungen vor diesem Tag werden ersetzt. Die Beträge bleiben.', danger: mode === 'delete', ok: 'Ausführen', yes: { type: 'purge', mode: mode, day: formValue(form, 'day') } };
      render();
      return;
    }
    if (kind === 'save-money') {
      const m = state.modal;
      state.modal = null;
      if (m.collection === 'submissions') await commit(L.updateSubmission(state.doc, m.id, { taskName: formValue(form, 'text'), amount: formValue(form, 'amount'), bearbeitetVon: state.parent.name }, new Date()));
      else if (m.collection === 'bookings') await commit(L.updateBooking(state.doc, m.id, { description: formValue(form, 'text'), amount: formValue(form, 'amount'), bearbeitetVon: state.parent.name }, new Date()));
      else await commit(L.updateSettlement(state.doc, m.id, { note: formValue(form, 'text'), amount: formValue(form, 'amount'), typ: formValue(form, 'typ'), bearbeitetVon: state.parent.name }, new Date()));
      return;
    }
    if (kind === 'save-goal') {
      state.modal = null;
      await commit(L.updateGoal(state.doc, formValue(form, 'id'), { name: formValue(form, 'name'), target: formValue(form, 'target'), priority: formValue(form, 'priority'), reserved: formValue(form, 'reserved'), note: formValue(form, 'note'), url: formValue(form, 'url') }, new Date()));
      return;
    }
    if (kind === 'amount') {
      const intent = state.modal && state.modal.intent;
      state.modal = null;
      if (intent) await runIntent({ type: 'contribute', goalId: intent.goalId, amount: formValue(form, 'amount') });
    }
  }
  async function importJson(file) {
    const doc = L.restoreDoc(await file.text());
    await commit(doc);
    toast('Backup wiederhergestellt');
  }
  async function importCsv(file) {
    const res = L.importTasksCsv(state.doc, await file.text(), new Date());
    await commit(res.doc);
    toast(res.count + ' Aufgaben ergänzt');
  }

  async function boot() {
    state.theme = localStorage.getItem('familyflow-theme') || 'auto';
    applyTheme();
    loadFavs();
    state.sync = loadSync();
    try { state.lock = JSON.parse(localStorage.getItem('familyflow-lock') || '{}'); } catch (e) { state.lock = {}; }
    state.childId = localStorage.getItem('familyflow-child') || '';
    state.month = L.monthKey(new Date());
    const pairing = S.parsePairing(location.hash);
    if (pairing) {
      state.pairing = pairing;
      applyPairing(pairing);
      history.replaceState(null, '', location.pathname + location.search);
    }
    state.doc = await storage.get('doc');
    if (state.doc) {
      try { state.doc = L.restoreDoc(state.doc); } catch (e) { state.doc = null; }
    }
    try { await handleOAuthReturn(); } catch (e) { state.syncError = humanError(e); }
    if (state.doc && parents().length) {
      if (!kids().some(function (c) { return c.id === state.childId; })) state.childId = (kids()[0] || {}).id || '';
      await ensureBasis();
    }
    chooseGate();
    render();
    if (state.pendingSync) syncNow();
    document.addEventListener('visibilitychange', function () { if (!document.hidden && state.gate === 'app') syncNow(); });
    window.addEventListener('online', function () { toast('Wieder online'); syncNow(); });
    window.addEventListener('offline', function () { render(); });
    setInterval(function () {
      if (document.hidden || state.gate !== 'app') return;
      ensureBasis();
      syncNow();
    }, 45000);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }
  boot().catch(function (e) {
    const root = $('app');
    if (root) root.textContent = 'Die App konnte nicht starten: ' + humanError(e);
  });
})();
