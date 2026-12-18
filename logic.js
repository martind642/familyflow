/* FamilyFlow – Fachlogik (schemaVersion 2).
   Reine Funktionen, ohne Netzwerk. PINs werden nur als PBKDF2-Prüfwert gespeichert. */
(function (root) {
  const TZ = root.TZ = root.TZ || {};
  const PIN_ITERATIONS = 20000;
  const LOCK_MAX = 5;
  const LOCK_MS = 5 * 60 * 1000;
  const LEDGER = { buchung: 1, abzug: 1, challenge: 1, basis: 1, zins: 1 };
  const POTS = { ausgeben: 1, sparen: 1, spenden: 1 };

  function uid() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') return root.crypto.randomUUID();
    const b = new Uint8Array(16);
    root.crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  function nowIso(date) {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    return d.toISOString();
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function num(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    let s = String(v == null ? '' : v).replace(/[€\s]/g, '');
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : 0;
  }

  function euro(n) {
    return round2(n).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  }

  function clone(doc) {
    return JSON.parse(JSON.stringify(doc));
  }

  function berlinParts(date) {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Berlin',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: 'h23'
    });
    const o = {};
    fmt.formatToParts(date instanceof Date ? date : new Date(date)).forEach(function (p) { o[p.type] = p.value; });
    return o;
  }

  function dayKey(date) {
    const p = berlinParts(date);
    return p.year + '-' + p.month + '-' + p.day;
  }

  function monthKey(date) {
    const p = berlinParts(date);
    return p.year + '-' + p.month;
  }

  function isoWeekKey(date) {
    const p = berlinParts(date);
    const d = new Date(Date.UTC(+p.year, +p.month - 1, +p.day));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return d.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
  }

  function formatWhen(iso) {
    const p = berlinParts(iso);
    return p.day + '.' + p.month + '.' + p.year + ', ' + p.hour + ':' + p.minute;
  }

  function formatMonth(ym) {
    const parts = String(ym || '').split('-');
    if (parts.length < 2) return String(ym || '');
    const d = new Date(Date.UTC(+parts[0], +parts[1] - 1, 15));
    return new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  }

  function emptyDoc(date) {
    const t = nowIso(date || new Date());
    return {
      schemaVersion: 2,
      id: uid(),
      updatedAt: t,
      demo: false,
      family: { id: uid(), name: '', createdAt: t, updatedAt: t },
      parents: [],
      children: [],
      tasks: [],
      submissions: [],
      goals: [],
      teamGoals: [],
      bookings: [],
      settlements: [],
      settings: { contest: false, challengePercent: 10, updatedAt: t }
    };
  }

  function active(list) {
    return (list || []).filter(function (x) { return x && !x.deleted; });
  }

  function withDoc(doc, date, fn) {
    const next = clone(doc);
    const t = nowIso(date || new Date());
    fn(next, t);
    next.updatedAt = t;
    return next;
  }

  function bytesToB64(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }

  function b64ToBytes(b64) {
    const s = atob(b64);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  function safeEqual(a, b) {
    a = String(a == null ? '' : a);
    b = String(b == null ? '' : b);
    let d = a.length ^ b.length;
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
    return d === 0;
  }

  async function hashPin(pin, saltBytes, iterations) {
    const iters = iterations || PIN_ITERATIONS;
    const salt = saltBytes || root.crypto.getRandomValues(new Uint8Array(16));
    const key = await root.crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
    const bits = await root.crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: iters, hash: 'SHA-256' }, key, 256);
    return { hash: bytesToB64(bits), salt: bytesToB64(salt), iterations: iters };
  }

  async function verifyPinHash(pin, record) {
    if (!record || !record.pinHash || !record.pinSalt) return false;
    const got = await hashPin(pin, b64ToBytes(record.pinSalt), record.pinIterations || PIN_ITERATIONS);
    return safeEqual(got.hash, record.pinHash);
  }

  function validParentPin(pin) { return /^\d{4,8}$/.test(String(pin || '')); }

  function lockStatus(map, profileId, now) {
    const cur = (map && map[profileId]) || { fails: 0, lockedUntil: 0 };
    const t = now || Date.now();
    if (cur.lockedUntil && cur.lockedUntil > t) {
      return { locked: true, fails: cur.fails, waitSec: Math.ceil((cur.lockedUntil - t) / 1000) };
    }
    return { locked: false, fails: cur.lockedUntil ? 0 : (cur.fails || 0), waitSec: 0 };
  }

  function noteFailure(map, profileId, now) {
    const t = now || Date.now();
    const prev = lockStatus(map, profileId, t);
    const base = Object.assign({}, map || {});
    if (prev.locked) return { map: base, locked: true, fails: prev.fails, waitSec: prev.waitSec };
    const fails = (prev.fails || 0) + 1;
    const lockedUntil = fails >= LOCK_MAX ? t + LOCK_MS : 0;
    base[profileId] = { fails: fails, lockedUntil: lockedUntil };
    return { map: base, locked: !!lockedUntil, fails: fails, waitSec: lockedUntil ? Math.round(LOCK_MS / 1000) : 0 };
  }

  function noteSuccess(map, profileId) {
    const base = Object.assign({}, map || {});
    delete base[profileId];
    return base;
  }

  async function assertProfilePin(record, pin, lockMap, profileId, now, opts) {
    const allowEmpty = !!(opts && opts.allowEmpty);
    const st = lockStatus(lockMap, profileId, now);
    if (st.locked) {
      return { ok: false, map: lockMap || {}, error: 'Zu viele Versuche. Bitte ' + st.waitSec + ' Sekunden warten.', locked: true };
    }
    if (!record || !record.pinHash) {
      if (allowEmpty) return { ok: true, map: noteSuccess(lockMap, profileId), record: record };
      return { ok: false, map: lockMap || {}, error: 'Für dieses Profil ist noch keine PIN gesetzt.' };
    }
    const match = await verifyPinHash(pin, record);
    if (!match) {
      const n = noteFailure(lockMap, profileId, now);
      return {
        ok: false,
        map: n.map,
        locked: n.locked,
        error: n.locked ? 'Zu viele Versuche. Dieses Profil ist 5 Minuten gesperrt. Andere Profile bleiben erreichbar.' : 'Die PIN passt nicht.'
      };
    }
    return { ok: true, map: noteSuccess(lockMap, profileId), record: record };
  }

  function setFamilyName(doc, name, date) {
    const n = String(name || '').trim().slice(0, 60);
    if (!n) throw new Error('Bitte einen Familiennamen eintragen.');
    return withDoc(doc, date, function (d, t) {
      d.family.name = n;
      d.family.updatedAt = t;
    });
  }

  async function addParent(doc, fields, date) {
    const n = String(fields.name || '').trim().slice(0, 40);
    if (!n) throw new Error('Bitte einen Namen eintragen.');
    if (!validParentPin(fields.pin)) throw new Error('Die Eltern-PIN braucht 4 bis 8 Ziffern.');
    const hp = await hashPin(fields.pin);
    return withDoc(doc, date, function (d, t) {
      d.parents.push({
        id: uid(), name: n, pinHash: hp.hash, pinSalt: hp.salt, pinIterations: hp.iterations,
        createdAt: t, updatedAt: t, deleted: false
      });
    });
  }

  async function setParentPin(doc, parentId, oldPin, newPin, date) {
    const current = (doc.parents || []).find(function (x) { return x.id === parentId && !x.deleted; });
    if (!current) throw new Error('Elternprofil nicht gefunden.');
    if (current.pinHash && !(await verifyPinHash(oldPin, current))) throw new Error('Die bisherige PIN passt nicht.');
    if (!validParentPin(newPin)) throw new Error('Die neue PIN braucht 4 bis 8 Ziffern.');
    const hp = await hashPin(newPin);
    return withDoc(doc, date, function (d, t) {
      const row = d.parents.find(function (x) { return x.id === parentId; });
      row.pinHash = hp.hash;
      row.pinSalt = hp.salt;
      row.pinIterations = hp.iterations;
      row.updatedAt = t;
    });
  }

  function renameParent(doc, parentId, name, date) {
    const n = String(name || '').trim().slice(0, 40);
    if (!n) throw new Error('Bitte einen Namen eintragen.');
    return withDoc(doc, date, function (d, t) {
      const row = d.parents.find(function (x) { return x.id === parentId && !x.deleted; });
      if (!row) throw new Error('Elternprofil nicht gefunden.');
      row.name = n;
      row.updatedAt = t;
    });
  }

  function removeParent(doc, parentId, date) {
    return withDoc(doc, date, function (d, t) {
      if (d.parents.filter(function (x) { return !x.deleted; }).length < 2) throw new Error('Mindestens ein Elternprofil muss bleiben.');
      const row = d.parents.find(function (x) { return x.id === parentId && !x.deleted; });
      if (!row) throw new Error('Elternprofil nicht gefunden.');
      row.deleted = true;
      row.updatedAt = t;
    });
  }

  async function pinFields(pin, exact4) {
    const value = String(pin || '').trim();
    if (!value) return { pinHash: '', pinSalt: '', pinIterations: 0 };
    if (exact4 && !/^\d{4}$/.test(value)) throw new Error('Die Kinder-PIN braucht genau 4 Ziffern — oder lass sie leer.');
    if (!exact4 && !validParentPin(value)) throw new Error('Die PIN braucht 4 bis 8 Ziffern.');
    const hp = await hashPin(value);
    return { pinHash: hp.hash, pinSalt: hp.salt, pinIterations: hp.iterations };
  }

  async function addChild(doc, fields, date) {
    const n = String(fields.name || '').trim().slice(0, 40);
    if (!n) throw new Error('Bitte einen Namen eintragen.');
    const hp = await pinFields(fields.pin, true);
    return withDoc(doc, date, function (d, t) {
      d.children.push({
        id: uid(),
        name: n,
        color: d.children.filter(function (c) { return !c.deleted; }).length % 6,
        emoji: String(fields.emoji || '').slice(0, 4),
        pinHash: hp.pinHash,
        pinSalt: hp.pinSalt,
        pinIterations: hp.pinIterations,
        basisAmount: round2(num(fields.basisAmount)),
        basisRhythm: fields.basisRhythm === 'monat' ? 'monat' : 'woche',
        basisActive: !!fields.basisActive && num(fields.basisAmount) > 0,
        createdAt: t,
        updatedAt: t,
        deleted: false
      });
    });
  }

  async function updateChild(doc, childId, fields, date) {
    let hp = null;
    if (fields.pin != null) hp = await pinFields(fields.pin, true);
    return withDoc(doc, date, function (d, t) {
      const row = d.children.find(function (x) { return x.id === childId && !x.deleted; });
      if (!row) throw new Error('Kind nicht gefunden.');
      if (fields.name != null) {
        const n = String(fields.name).trim().slice(0, 40);
        if (!n) throw new Error('Bitte einen Namen eintragen.');
        row.name = n;
      }
      if (fields.emoji != null) row.emoji = String(fields.emoji).slice(0, 4);
      if (fields.basisAmount != null) row.basisAmount = round2(num(fields.basisAmount));
      if (fields.basisRhythm != null) row.basisRhythm = fields.basisRhythm === 'monat' ? 'monat' : 'woche';
      if (fields.basisActive != null) row.basisActive = !!fields.basisActive && num(row.basisAmount) > 0;
      if (fields.splitSpend != null || fields.splitSave != null || fields.splitGive != null) {
        const current = readSplit(row);
        const split = {
          ausgeben: fields.splitSpend != null ? num(fields.splitSpend) : current.ausgeben,
          sparen: fields.splitSave != null ? num(fields.splitSave) : current.sparen,
          spenden: fields.splitGive != null ? num(fields.splitGive) : current.spenden
        };
        assertSplit(split);
        row.splitSpend = round2(split.ausgeben);
        row.splitSave = round2(split.sparen);
        row.splitGive = round2(split.spenden);
      }
      if (fields.interestRate != null) {
        const rate = round2(num(fields.interestRate));
        if (rate < 0 || rate > 10) throw new Error('Der Eltern-Zins liegt zwischen 0 und 10 Prozent im Monat.');
        row.interestRate = rate;
      }
      if (fields.teenMode != null) row.teenMode = !!fields.teenMode;
      if (fields.trustMode != null) row.trustMode = !!fields.trustMode;
      if (hp) {
        row.pinHash = hp.pinHash;
        row.pinSalt = hp.pinSalt;
        row.pinIterations = hp.pinIterations;
      }
      row.updatedAt = t;
    });
  }

  function normalizeTyp(typ) {
    const t = String(typ || '').trim().toLowerCase();
    if (t === 'fest' || t === 'taeglich' || t === 'täglich' || t === 'tag') return 'täglich';
    if (t === 'woechentlich' || t === 'wöchentlich' || t === 'woche') return 'wöchentlich';
    if (t === 'bonus' || t === 'extra') return 'bonus';
    if (t === 'pflicht') return 'pflicht';
    if (t === 'unbezahlt' || t === 'pflicht-unbezahlt' || t === 'familienpflicht') return 'unbezahlt';
    return 'täglich';
  }

  function cleanSteps(raw) {
    const list = Array.isArray(raw) ? raw : String(raw || '').split(/\n|;/);
    const out = [];
    list.forEach(function (item) {
      const text = String(item || '').trim().slice(0, 40);
      if (!text || /data:|base64/i.test(text)) return;
      if (out.length < 4) out.push(text);
    });
    return out;
  }

  function isRaceTask(task) {
    return !!(task && task.race && !task.childId);
  }

  function addTask(doc, fields, date) {
    const name = String(fields.name || '').trim().slice(0, 80);
    let amount = round2(num(fields.amount));
    let typ = normalizeTyp(fields.typ);
    const unpaid = typ === 'unbezahlt' || fields.unpaid === true || fields.unpaid === 'ja';
    if (unpaid) {
      typ = 'unbezahlt';
      amount = 0;
    }
    if (!name || (!unpaid && !(amount > 0))) throw new Error('Name und Betrag über 0 € werden gebraucht.');
    let maxProTag = null;
    if (fields.maxProTag != null && String(fields.maxProTag).trim() !== '') {
      maxProTag = Math.max(1, parseInt(fields.maxProTag, 10) || 1);
    }
    const childId = fields.childId === 'race' ? '' : (fields.childId || '');
    const race = !childId && (fields.race === true || fields.race === 'ja' || fields.childId === 'race');
    const steps = cleanSteps(fields.steps);
    return withDoc(doc, date, function (d, t) {
      const row = {
        id: uid(), name: name, amount: amount, typ: typ,
        childId: childId, maxProTag: maxProTag, active: fields.active === false ? false : true,
        createdAt: t, updatedAt: t, deleted: false
      };
      if (race) row.race = true;
      if (steps.length) row.steps = steps;
      d.tasks.push(row);
    });
  }

  function updateTask(doc, taskId, fields, date) {
    return withDoc(doc, date, function (d, t) {
      const row = d.tasks.find(function (x) { return x.id === taskId && !x.deleted; });
      if (!row) throw new Error('Aufgabe nicht gefunden.');
      if (fields.name != null) {
        const name = String(fields.name).trim().slice(0, 80);
        if (!name) throw new Error('Bitte einen Namen eintragen.');
        row.name = name;
      }
      if (fields.typ != null) row.typ = normalizeTyp(fields.typ);
      if (fields.unpaid === true || fields.unpaid === 'ja') row.typ = 'unbezahlt';
      if (fields.amount != null || row.typ === 'unbezahlt') {
        const amount = fields.amount != null ? round2(num(fields.amount)) : row.amount;
        if (row.typ === 'unbezahlt') row.amount = 0;
        else if (!(amount > 0)) throw new Error('Der Betrag muss über 0 € liegen.');
        else row.amount = amount;
      }
      if (fields.childId != null) {
        row.childId = fields.childId === 'race' ? '' : (fields.childId || '');
      }
      if (fields.race != null || fields.childId === 'race') {
        const race = (fields.race === true || fields.race === 'ja' || fields.childId === 'race') && !row.childId;
        if (race) row.race = true;
        else delete row.race;
      } else if (row.childId) delete row.race;
      if (fields.steps != null) {
        const steps = cleanSteps(fields.steps);
        if (steps.length) row.steps = steps;
        else delete row.steps;
      }
      if (fields.maxProTag !== undefined) {
        row.maxProTag = fields.maxProTag == null || String(fields.maxProTag).trim() === '' ? null : Math.max(1, parseInt(fields.maxProTag, 10) || 1);
      }
      if (fields.active != null) row.active = !!fields.active;
      row.updatedAt = t;
    });
  }

  function tombstone(doc, collection, id, date) {
    return withDoc(doc, date, function (d, t) {
      const row = (d[collection] || []).find(function (x) { return x.id === id && !x.deleted; });
      if (!row) throw new Error('Eintrag nicht gefunden.');
      row.deleted = true;
      row.updatedAt = t;
    });
  }

  function tasksForChild(doc, childId) {
    return active(doc.tasks).filter(function (task) {
      if (task.active === false) return false;
      return !task.childId || task.childId === childId;
    });
  }

  function countWhere(doc, childId, taskId, pred, task) {
    const race = isRaceTask(task);
    return active(doc.submissions).filter(function (s) {
      if (s.taskId !== taskId) return false;
      if (!race && s.childId !== childId) return false;
      if (s.status !== 'offen' && s.status !== 'bestaetigt') return false;
      return pred(s);
    }).length;
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function challengeFor(doc, date) {
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const tasks = active(doc.tasks).filter(function (t) { return t.active !== false && t.id; })
      .slice().sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
    if (!tasks.length) return null;
    const key = dayKey(when);
    const task = tasks[hashStr(key) % tasks.length];
    const percent = Math.max(0, num(doc.settings && doc.settings.challengePercent));
    const bonus = task.amount > 0 && percent > 0 ? Math.max(0.01, round2(task.amount * percent / 100)) : 0;
    return { date: key, taskId: task.id, taskName: task.name, price: task.amount, percent: percent, bonus: bonus };
  }

  function roomFor(doc, task, childId, when) {
    const day = dayKey(when);
    const week = isoWeekKey(when);
    const todayCount = countWhere(doc, childId, task.id, function (s) { return dayKey(s.createdAt) === day; }, task);
    const weekCount = countWhere(doc, childId, task.id, function (s) { return isoWeekKey(s.createdAt) === week; }, task);
    let room = 20;
    if (task.maxProTag != null) room = Math.min(room, Math.max(0, task.maxProTag - todayCount));
    if (isRaceTask(task)) {
      const cap = task.maxProTag != null ? task.maxProTag : 1;
      room = Math.min(room, Math.max(0, cap - todayCount));
    }
    if (task.typ === 'wöchentlich') room = Math.min(room, Math.max(0, 1 - weekCount));
    const pending = active(doc.submissions).some(function (s) {
      if (s.taskId !== task.id || s.status !== 'offen') return false;
      if (!isRaceTask(task) && s.childId !== childId) return false;
      return task.typ === 'wöchentlich' ? isoWeekKey(s.createdAt) === week : dayKey(s.createdAt) === day;
    });
    return { todayCount: todayCount, weekCount: weekCount, room: room, done: room <= 0, pending: pending };
  }

  function todayChecklist(doc, childId, date) {
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const ch = challengeFor(doc, when);
    return tasksForChild(doc, childId).map(function (task) {
      const room = roomFor(doc, task, childId, when);
      return Object.assign({ task: task, challenge: !!(ch && ch.taskId === task.id) }, room);
    }).sort(function (a, b) {
      const rank = function (t) { return t.typ === 'pflicht' || t.typ === 'unbezahlt' ? 0 : t.typ === 'täglich' ? 1 : t.typ === 'wöchentlich' ? 2 : 3; };
      return rank(a.task) - rank(b.task) || Number(a.done) - Number(b.done) || a.task.name.localeCompare(b.task.name, 'de');
    });
  }

  function submitTask(doc, input, date) {
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const child = active(doc.children).find(function (c) { return c.id === input.childId; });
    if (!child) throw new Error('Kind nicht gefunden.');
    const task = tasksForChild(doc, input.childId).find(function (t) { return t.id === input.taskId; });
    if (!task) throw new Error('Diese Aufgabe gibt es nicht oder sie ist einem anderen Kind zugeordnet.');
    const n = Math.min(20, Math.max(1, parseInt(input.count || 1, 10) || 1));
    const room = roomFor(doc, task, input.childId, when);
    if (n > room.room) {
      if (isRaceTask(task)) throw new Error('Das hat heute schon jemand übernommen.');
      if (task.typ === 'wöchentlich' && room.weekCount >= 1) throw new Error('Diese Wochenaufgabe ist schon gemeldet.');
      if (task.maxProTag != null) {
        throw new Error(task.maxProTag === 1 ? 'Das geht heute nur einmal.' : 'Heute sind höchstens ' + task.maxProTag + ' Meldungen erlaubt.');
      }
      throw new Error('Mehr geht gerade nicht.');
    }
    const ch = challengeFor(doc, when);
    const bonus = ch && ch.taskId === task.id ? ch.bonus : 0;
    const mask = Math.max(0, Math.min(15, parseInt(input.stepMask, 10) || 0));
    return withDoc(doc, when, function (d, t) {
      for (let i = 0; i < n; i++) {
        const row = {
          id: uid(), childId: input.childId, taskId: task.id, taskName: task.name, amount: task.amount,
          status: 'offen', challengeBonus: i === 0 ? bonus : 0, bearbeitetVon: '', approvedAt: '',
          createdAt: t, updatedAt: t, deleted: false
        };
        if (mask) row.stepMask = mask;
        d.submissions.push(row);
      }
    });
  }

  function challengeRef(childId, day) { return 'CHALLENGE|' + childId + '|' + day; }

  function addChallengeBooking(d, row, t) {
    if (!(num(row.challengeBonus) > 0)) return;
    const ref = challengeRef(row.childId, dayKey(row.createdAt));
    if (active(d.bookings).some(function (b) { return b.ref === ref; })) return;
    d.bookings.push({
      id: uid(), childId: row.childId, amount: round2(num(row.challengeBonus)),
      description: 'Tages-Challenge: ' + (row.taskName || 'Aufgabe'), typ: 'challenge', ref: ref,
      sourceTaskId: row.taskId, goalId: '', bearbeitetVon: 'Automatisch',
      createdAt: t, updatedAt: t, deleted: false
    });
  }

  function dropChallengeIfOrphan(d, row, t) {
    const day = dayKey(row.createdAt);
    const ref = challengeRef(row.childId, day);
    const still = d.submissions.some(function (s) {
      return !s.deleted && s.id !== row.id && s.status === 'bestaetigt' && s.childId === row.childId && s.taskId === row.taskId && dayKey(s.createdAt) === day;
    });
    if (still) return;
    d.bookings.forEach(function (b) {
      if (!b.deleted && b.ref === ref && (!b.sourceTaskId || b.sourceTaskId === row.taskId)) {
        b.deleted = true;
        b.updatedAt = t;
      }
    });
  }

  function setSubmissionStatus(doc, input, date) {
    if (input.status !== 'bestaetigt' && input.status !== 'abgelehnt') throw new Error('Unbekannter Status.');
    return withDoc(doc, date, function (d, t) {
      const row = d.submissions.find(function (x) { return x.id === input.id && !x.deleted; });
      if (!row) throw new Error('Meldung nicht gefunden.');
      if (row.status !== 'offen') throw new Error('Diese Meldung ist nicht mehr offen.');
      row.status = input.status;
      row.bearbeitetVon = input.parentName || '';
      row.approvedAt = t;
      row.updatedAt = t;
      if (input.status === 'bestaetigt') {
        const lob = String(input.lob || input.praise || '').trim().slice(0, 80);
        if (lob) row.lob = lob;
        else delete row.lob;
        addChallengeBooking(d, row, t);
      }
    });
  }

  function approveAll(doc, input, date) {
    let next = doc;
    (input.ids || []).forEach(function (id) {
      const row = (next.submissions || []).find(function (x) { return x.id === id && !x.deleted; });
      if (row && row.status === 'offen') next = setSubmissionStatus(next, { id: id, status: 'bestaetigt', parentName: input.parentName }, date);
    });
    return next;
  }

  function reopenSubmission(doc, input, date) {
    return withDoc(doc, date, function (d, t) {
      const row = d.submissions.find(function (x) { return x.id === input.id && !x.deleted; });
      if (!row) throw new Error('Meldung nicht gefunden.');
      if (row.status !== 'bestaetigt') throw new Error('Nur bestätigte Meldungen lassen sich zurücknehmen.');
      row.status = 'offen';
      row.bearbeitetVon = input.parentName || '';
      row.approvedAt = '';
      row.updatedAt = t;
      dropChallengeIfOrphan(d, row, t);
    });
  }

  function updateSubmission(doc, id, fields, date) {
    return withDoc(doc, date, function (d, t) {
      const row = d.submissions.find(function (x) { return x.id === id && !x.deleted; });
      if (!row) throw new Error('Meldung nicht gefunden.');
      if (fields.amount != null) {
        const amount = round2(num(fields.amount));
        if (amount < 0) throw new Error('Der Betrag darf nicht negativ sein.');
        row.amount = amount;
      }
      if (fields.taskName != null) {
        const name = String(fields.taskName).trim().slice(0, 80);
        if (!name) throw new Error('Bitte einen Namen eintragen.');
        row.taskName = name;
      }
      if (fields.bearbeitetVon) row.bearbeitetVon = fields.bearbeitetVon;
      row.updatedAt = t;
    });
  }

  function deleteSubmission(doc, input, date) {
    return withDoc(doc, date, function (d, t) {
      const row = d.submissions.find(function (x) { return x.id === input.id && !x.deleted; });
      if (!row) throw new Error('Meldung nicht gefunden.');
      const was = row.status;
      row.deleted = true;
      row.updatedAt = t;
      if (input.parentName) row.bearbeitetVon = input.parentName;
      if (was === 'bestaetigt') dropChallengeIfOrphan(d, row, t);
    });
  }

  function isLedgerBooking(b) {
    return !!(b && !b.deleted && LEDGER[b.typ || 'buchung']);
  }

  function addBooking(doc, fields, date) {
    const amount = round2(num(fields.amount));
    if (!amount) throw new Error('Bitte einen Betrag ungleich 0 eingeben.');
    if (!active(doc.children).some(function (c) { return c.id === fields.childId; })) throw new Error('Kind nicht gefunden.');
    let typ = fields.typ || (amount < 0 ? 'abzug' : 'buchung');
    if (!LEDGER[typ]) typ = amount < 0 ? 'abzug' : 'buchung';
    return withDoc(doc, date, function (d, t) {
      d.bookings.push({
        id: uid(), childId: fields.childId, amount: amount,
        description: String(fields.description || 'Buchung').trim().slice(0, 120),
        typ: typ, ref: fields.ref || '', sourceTaskId: '', goalId: '',
        bearbeitetVon: fields.bearbeitetVon || '', createdAt: t, updatedAt: t, deleted: false
      });
    });
  }

  function updateBooking(doc, id, fields, date) {
    return withDoc(doc, date, function (d, t) {
      const row = d.bookings.find(function (x) { return x.id === id && !x.deleted; });
      if (!row) throw new Error('Buchung nicht gefunden.');
      if (fields.amount != null) {
        const amount = round2(num(fields.amount));
        if (!amount) throw new Error('Bitte einen Betrag ungleich 0 eingeben.');
        row.amount = amount;
        if (row.typ === 'buchung' || row.typ === 'abzug') row.typ = amount < 0 ? 'abzug' : 'buchung';
      }
      if (fields.description != null) row.description = String(fields.description).trim().slice(0, 120);
      if (fields.bearbeitetVon) row.bearbeitetVon = fields.bearbeitetVon;
      row.updatedAt = t;
    });
  }

  function balanceOf(doc, childId) {
    let sum = 0;
    active(doc.submissions).forEach(function (s) {
      if (s.childId === childId && s.status === 'bestaetigt') sum += num(s.amount);
    });
    active(doc.bookings).forEach(function (b) {
      if (b.childId === childId && isLedgerBooking(b)) sum += num(b.amount);
    });
    active(doc.settlements).forEach(function (s) {
      if (s.childId === childId) sum -= num(s.amount);
    });
    return round2(sum);
  }

  function balances(doc) {
    const out = {};
    active(doc.children).forEach(function (c) { out[c.id] = balanceOf(doc, c.id); });
    return out;
  }

  function teamReserved(doc, childId) {
    return round2(active(doc.bookings).filter(function (b) {
      return b.childId === childId && b.typ === 'teambeitrag';
    }).reduce(function (s, b) { return s + num(b.amount); }, 0));
  }

  function lockedReserves(doc, childId) {
    return round2(active(doc.goals).filter(function (g) {
      return g.childId === childId && g.status !== 'archiviert' && num(g.reserved) > 0;
    }).reduce(function (s, g) { return s + Math.min(num(g.reserved), num(g.target)); }, 0));
  }

  function spendable(doc, childId) {
    return round2(balanceOf(doc, childId) - teamReserved(doc, childId));
  }

  function freeForTeam(doc, childId) {
    return round2(balanceOf(doc, childId) - teamReserved(doc, childId) - lockedReserves(doc, childId));
  }

  function allocateGoals(doc, childId) {
    const pool = Math.max(0, spendable(doc, childId));
    const goals = active(doc.goals).filter(function (g) { return g.childId === childId && g.status !== 'archiviert'; })
      .slice()
      .sort(function (a, b) {
        return (num(a.priority) || 100) - (num(b.priority) || 100) || String(a.name).localeCompare(String(b.name), 'de');
      });
    let left = pool;
    return goals.map(function (g) {
      const target = num(g.target);
      const manual = num(g.reserved);
      let allocated = manual > 0 ? Math.min(manual, target, left) : Math.min(target, left);
      allocated = round2(Math.max(0, allocated));
      left = round2(left - allocated);
      const percent = target > 0 ? Math.max(0, Math.min(100, Math.round(allocated / target * 100))) : 0;
      return Object.assign({}, g, { allocated: allocated, percent: percent });
    });
  }

  function safeUrl(u) {
    const s = String(u || '').trim();
    if (!s) return '';
    try {
      const x = new URL(s);
      if (x.protocol === 'https:' || x.protocol === 'http:') return x.href;
    } catch (e) { /* kein Link */ }
    return '';
  }

  function assertReserveRoom(doc, childId) {
    if (lockedReserves(doc, childId) > Math.max(0, spendable(doc, childId)) + 0.001) {
      throw new Error('Zurückgelegtes Geld ist höher als das freie Guthaben.');
    }
  }

  function addGoal(doc, fields, date) {
    const name = String(fields.name || '').trim().slice(0, 60);
    const target = round2(num(fields.target));
    if (!fields.childId || !name || !(target > 0)) throw new Error('Name und Zielbetrag werden gebraucht.');
    if (!active(doc.children).some(function (c) { return c.id === fields.childId; })) throw new Error('Kind nicht gefunden.');
    const next = withDoc(doc, date, function (d, t) {
      const prio = parseInt(fields.priority, 10);
      d.goals.push({
        id: uid(), childId: fields.childId, name: name, target: target, status: 'aktiv',
        note: String(fields.note || '').trim().slice(0, 200), url: safeUrl(fields.url),
        priority: prio > 0 ? prio : (active(d.goals).filter(function (g) { return g.childId === fields.childId; }).length + 1),
        reserved: round2(Math.min(target, Math.max(0, num(fields.reserved)))),
        createdAt: t, updatedAt: t, deleted: false
      });
    });
    assertReserveRoom(next, fields.childId);
    return next;
  }

  function updateGoal(doc, id, fields, date) {
    const next = withDoc(doc, date, function (d, t) {
      const row = d.goals.find(function (x) { return x.id === id && !x.deleted; });
      if (!row) throw new Error('Sparziel nicht gefunden.');
      if (fields.name != null) {
        const name = String(fields.name).trim().slice(0, 60);
        if (!name) throw new Error('Bitte einen Namen eintragen.');
        row.name = name;
      }
      if (fields.target != null) {
        const target = round2(num(fields.target));
        if (!(target > 0)) throw new Error('Der Zielbetrag muss über 0 € liegen.');
        row.target = target;
      }
      if (fields.status != null) {
        if (['aktiv', 'erreicht', 'archiviert'].indexOf(fields.status) < 0) throw new Error('Unbekannter Status.');
        row.status = fields.status;
      }
      if (fields.note != null) row.note = String(fields.note).trim().slice(0, 200);
      if (fields.url != null) row.url = safeUrl(fields.url);
      if (fields.priority != null) row.priority = Math.max(1, parseInt(fields.priority, 10) || 1);
      if (fields.reserved != null) row.reserved = round2(Math.min(num(row.target), Math.max(0, num(fields.reserved))));
      row.updatedAt = t;
    });
    const row = next.goals.find(function (x) { return x.id === id; });
    if (row) assertReserveRoom(next, row.childId);
    return next;
  }

  function addTeamGoal(doc, fields, date) {
    const name = String(fields.name || '').trim().slice(0, 60);
    const target = round2(num(fields.target));
    if (!name || !(target > 0)) throw new Error('Name und Zielbetrag werden gebraucht.');
    return withDoc(doc, date, function (d, t) {
      d.teamGoals.push({
        id: uid(), name: name, target: target, status: 'aktiv',
        note: String(fields.note || '').trim().slice(0, 200), url: safeUrl(fields.url),
        createdAt: t, updatedAt: t, deleted: false
      });
    });
  }

  function updateTeamGoal(doc, id, fields, date) {
    return withDoc(doc, date, function (d, t) {
      const row = d.teamGoals.find(function (x) { return x.id === id && !x.deleted; });
      if (!row) throw new Error('Teamziel nicht gefunden.');
      if (fields.name != null) {
        const name = String(fields.name).trim().slice(0, 60);
        if (!name) throw new Error('Bitte einen Namen eintragen.');
        row.name = name;
      }
      if (fields.target != null) {
        const target = round2(num(fields.target));
        if (!(target > 0)) throw new Error('Der Zielbetrag muss über 0 € liegen.');
        row.target = target;
      }
      if (fields.status != null) {
        if (['aktiv', 'erreicht', 'archiviert'].indexOf(fields.status) < 0) throw new Error('Unbekannter Status.');
        row.status = fields.status;
      }
      if (fields.note != null) row.note = String(fields.note).trim().slice(0, 200);
      if (fields.url != null) row.url = safeUrl(fields.url);
      row.updatedAt = t;
    });
  }

  function teamContributed(doc, goalId) {
    return round2(active(doc.bookings).filter(function (b) {
      return b.typ === 'teambeitrag' && b.goalId === goalId;
    }).reduce(function (s, b) { return s + num(b.amount); }, 0));
  }

  function teamProgress(doc, goal) {
    const contributed = teamContributed(doc, goal.id);
    const percent = goal.target > 0 ? Math.max(0, Math.min(100, Math.round(contributed / goal.target * 100))) : 0;
    const byChild = {};
    active(doc.bookings).filter(function (b) { return b.typ === 'teambeitrag' && b.goalId === goal.id; }).forEach(function (b) {
      byChild[b.childId] = round2((byChild[b.childId] || 0) + num(b.amount));
    });
    return { contributed: contributed, percent: percent, byChild: byChild };
  }

  function contributeTeam(doc, fields, date) {
    const amt = round2(num(fields.amount));
    if (!(amt > 0)) throw new Error('Bitte einen Betrag über 0 € eingeben.');
    const goal = active(doc.teamGoals).find(function (g) { return g.id === fields.goalId && g.status !== 'archiviert'; });
    if (!goal) throw new Error('Teamziel nicht gefunden.');
    if (!active(doc.children).some(function (c) { return c.id === fields.childId; })) throw new Error('Kind nicht gefunden.');
    const max = freeForTeam(doc, fields.childId);
    if (amt > max + 0.001) throw new Error('Dafür ist nicht genug frei verfügbar (' + euro(Math.max(0, max)) + ').');
    return withDoc(doc, date, function (d, t) {
      d.bookings.push({
        id: uid(), childId: fields.childId, amount: amt, description: 'Beitrag zu ' + goal.name,
        typ: 'teambeitrag', ref: '', sourceTaskId: '', goalId: goal.id,
        bearbeitetVon: fields.bearbeitetVon || '', createdAt: t, updatedAt: t, deleted: false
      });
    });
  }

  function openUntil(doc, childId, untilDate) {
    const untilDay = String(untilDate).slice(0, 10);
    let sum = 0;
    active(doc.submissions).forEach(function (s) {
      if (s.childId === childId && s.status === 'bestaetigt' && dayKey(s.createdAt) <= untilDay) sum += num(s.amount);
    });
    active(doc.bookings).forEach(function (b) {
      if (b.childId === childId && isLedgerBooking(b) && dayKey(b.createdAt) <= untilDay) sum += num(b.amount);
    });
    const settled = active(doc.settlements).filter(function (s) { return s.childId === childId; })
      .reduce(function (a, s) { return a + num(s.amount); }, 0);
    return round2(sum - settled);
  }

  function addSettlement(doc, fields, date) {
    if (!active(doc.children).some(function (c) { return c.id === fields.childId; })) throw new Error('Kind nicht gefunden.');
    const typ = fields.typ === 'einkauf' ? 'einkauf' : 'auszahlung';
    const bal = balanceOf(doc, fields.childId);
    let max = bal;
    if (fields.untilDate) max = Math.min(bal, openUntil(doc, fields.childId, fields.untilDate));
    max = round2(max);
    if (max <= 0) throw new Error(fields.untilDate ? 'Bis zu diesem Datum ist nichts offen.' : 'Kein Guthaben für diese Buchung.');
    let pay = max;
    if (fields.amount != null && String(fields.amount).trim() !== '') {
      pay = round2(num(fields.amount));
      if (!(pay > 0)) throw new Error('Bitte einen Betrag über 0 € eingeben.');
      if (pay > max + 0.001) throw new Error('Höchstens ' + euro(max) + ' möglich.');
    }
    return withDoc(doc, date, function (d, t) {
      const child = active(d.children).find(function (c) { return c.id === fields.childId; });
      const row = {
        id: uid(), childId: fields.childId, amount: pay,
        note: String(fields.note || (typ === 'einkauf' ? 'Einkauf' : 'Auszahlung')).trim().slice(0, 120),
        typ: typ, untilDate: fields.untilDate || '', bearbeitetVon: fields.bearbeitetVon || '',
        createdAt: t, updatedAt: t, deleted: false
      };
      const priv = String(fields.priv || '').trim().slice(0, 80);
      if (child && child.trustMode && priv) row.priv = priv;
      d.settlements.push(row);
    });
  }

  function updateSettlement(doc, id, fields, date) {
    return withDoc(doc, date, function (d, t) {
      const row = d.settlements.find(function (x) { return x.id === id && !x.deleted; });
      if (!row) throw new Error('Eintrag nicht gefunden.');
      if (fields.amount != null) {
        const amount = round2(num(fields.amount));
        if (!(amount > 0)) throw new Error('Der Betrag muss über 0 € liegen.');
        row.amount = amount;
      }
      if (fields.note != null) row.note = String(fields.note).trim().slice(0, 120);
      if (fields.typ != null) row.typ = fields.typ === 'einkauf' ? 'einkauf' : 'auszahlung';
      if (fields.bearbeitetVon) row.bearbeitetVon = fields.bearbeitetVon;
      row.updatedAt = t;
    });
  }

  function applyBaseAllowances(doc, date) {
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const week = isoWeekKey(when);
    const month = monthKey(when);
    let added = 0;
    const next = clone(doc);
    const t = nowIso(when);
    active(next.children).forEach(function (child) {
      if (!child.basisActive || !(num(child.basisAmount) > 0)) return;
      const rhythm = child.basisRhythm === 'monat' ? 'monat' : 'woche';
      const period = rhythm === 'monat' ? month : week;
      const ref = 'BASIS|' + child.id + '|' + period;
      if (active(next.bookings).some(function (b) { return b.ref === ref; })) return;
      next.bookings.push({
        id: uid(), childId: child.id, amount: round2(num(child.basisAmount)),
        description: rhythm === 'monat' ? 'Basis-Taschengeld (Monat)' : 'Basis-Taschengeld (Woche)',
        typ: 'basis', ref: ref, sourceTaskId: '', goalId: '', bearbeitetVon: 'Automatisch',
        createdAt: t, updatedAt: t, deleted: false
      });
      added++;
    });
    if (!added) return { doc: doc, added: 0 };
    next.updatedAt = t;
    return { doc: next, added: added };
  }

  function dedupeRefs(doc, date) {
    const next = clone(doc);
    const seen = new Map();
    let changed = false;
    const t = nowIso(date || new Date());
    next.bookings.forEach(function (b) {
      if (!b.ref || b.deleted) return;
      const prev = seen.get(b.ref);
      if (!prev) { seen.set(b.ref, b); return; }
      const prevTime = Date.parse(prev.createdAt) || 0;
      const curTime = Date.parse(b.createdAt) || 0;
      const drop = curTime < prevTime ? prev : b;
      const keep = drop === prev ? b : prev;
      drop.deleted = true;
      drop.updatedAt = t;
      changed = true;
      seen.set(b.ref, keep);
    });
    if (!changed) return doc;
    next.updatedAt = t;
    return next;
  }

  function updateSettings(doc, patch, date) {
    return withDoc(doc, date, function (d, t) {
      if (patch.contest != null) d.settings.contest = !!patch.contest;
      if (patch.challengePercent != null) {
        const p = num(patch.challengePercent);
        if (p < 0 || p > 100) throw new Error('Der Bonus liegt zwischen 0 und 100 Prozent.');
        d.settings.challengePercent = round2(p);
      }
      d.settings.updatedAt = t;
    });
  }

  function anonymizeBefore(doc, beforeDay, date) {
    const day = String(beforeDay).slice(0, 10);
    return withDoc(doc, date, function (d, t) {
      d.submissions.forEach(function (s) {
        if (s.deleted || dayKey(s.createdAt) >= day) return;
        s.taskName = 'Aufgabe';
        if (s.bearbeitetVon) s.bearbeitetVon = 'Eltern';
        delete s.lob;
        s.updatedAt = t;
      });
      d.bookings.forEach(function (b) {
        if (b.deleted || dayKey(b.createdAt) >= day) return;
        if (b.typ === 'basis') b.description = 'Basis-Taschengeld';
        else if (b.typ === 'challenge') b.description = 'Tages-Challenge';
        else if (b.typ === 'teambeitrag') b.description = 'Teambeitrag';
        else if (b.typ === 'zins') b.description = 'Eltern-Zins';
        else if (b.typ === 'transfer') b.description = 'Umbuchung';
        else b.description = 'Buchung';
        if (b.bearbeitetVon && b.bearbeitetVon !== 'Automatisch') b.bearbeitetVon = 'Eltern';
        b.updatedAt = t;
      });
      d.settlements.forEach(function (s) {
        if (s.deleted || dayKey(s.createdAt) >= day) return;
        s.note = s.typ === 'einkauf' ? 'Einkauf' : 'Auszahlung';
        delete s.priv;
        if (s.bearbeitetVon) s.bearbeitetVon = 'Eltern';
        s.updatedAt = t;
      });
    });
  }

  function purgeBefore(doc, beforeDay, date) {
    const day = String(beforeDay).slice(0, 10);
    return withDoc(doc, date, function (d, t) {
      ['submissions', 'bookings', 'settlements'].forEach(function (col) {
        d[col].forEach(function (row) {
          if (row.deleted || dayKey(row.createdAt) >= day) return;
          row.deleted = true;
          row.updatedAt = t;
        });
      });
    });
  }

  function statement(doc, childId, ym) {
    const lines = [];
    active(doc.submissions).forEach(function (s) {
      if (s.childId !== childId || s.status !== 'bestaetigt') return;
      lines.push({ t: s.createdAt, kind: 'aufgabe', text: s.taskName || 'Aufgabe', amount: num(s.amount), by: s.bearbeitetVon || '', id: s.id, collection: 'submissions' });
    });
    active(doc.bookings).forEach(function (b) {
      if (b.childId !== childId || !isLedgerBooking(b)) return;
      lines.push({ t: b.createdAt, kind: b.typ, text: b.description || 'Buchung', amount: num(b.amount), by: b.bearbeitetVon || '', id: b.id, collection: 'bookings' });
    });
    active(doc.settlements).forEach(function (s) {
      if (s.childId !== childId) return;
      lines.push({ t: s.createdAt, kind: s.typ, text: s.note || (s.typ === 'einkauf' ? 'Einkauf' : 'Auszahlung'), amount: -num(s.amount), by: s.bearbeitetVon || '', id: s.id, collection: 'settlements' });
    });
    lines.sort(function (a, b) { return Date.parse(a.t) - Date.parse(b.t); });
    const all = [];
    let run = 0;
    lines.forEach(function (line) {
      run = round2(run + line.amount);
      all.push(Object.assign({}, line, { saldo: run, month: monthKey(line.t) }));
    });
    const inMonth = ym ? all.filter(function (l) { return l.month === ym; }) : all;
    const opening = inMonth.length
      ? round2(inMonth[0].saldo - inMonth[0].amount)
      : round2(all.filter(function (l) { return ym && l.month < ym; }).reduce(function (s, l) { return s + l.amount; }, 0));
    let saldo = opening;
    const rows = inMonth.map(function (l) {
      saldo = round2(saldo + l.amount);
      return Object.assign({}, l, { saldo: saldo });
    });
    return { month: ym || '', opening: round2(opening), closing: rows.length ? rows[rows.length - 1].saldo : round2(opening), rows: rows };
  }

  function listMonths(doc, childId) {
    const set = new Set();
    set.add(monthKey(new Date()));
    active(doc.submissions).forEach(function (s) { if (s.childId === childId) set.add(monthKey(s.createdAt)); });
    active(doc.bookings).forEach(function (b) { if (b.childId === childId && isLedgerBooking(b)) set.add(monthKey(b.createdAt)); });
    active(doc.settlements).forEach(function (s) { if (s.childId === childId) set.add(monthKey(s.createdAt)); });
    return Array.from(set).sort().reverse();
  }

  function csvEscape(v) {
    const s = String(v == null ? '' : v);
    if (/[;"\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function kindLabel(kind) {
    return {
      aufgabe: 'Aufgabe', buchung: 'Buchung', abzug: 'Abzug', challenge: 'Challenge',
      basis: 'Basis-Taschengeld', einkauf: 'Einkauf', auszahlung: 'Auszahlung', teambeitrag: 'Teambeitrag',
      zins: 'Eltern-Zins', transfer: 'Umbuchung'
    }[kind] || kind;
  }

  function childName(doc, id) {
    const c = (doc.children || []).find(function (x) { return x.id === id; });
    return c ? c.name : '';
  }

  function exportStatementCsv(doc, childId, ym) {
    const st = statement(doc, childId, ym);
    const name = childName(doc, childId);
    const lines = [['Datum', 'Kind', 'Art', 'Beschreibung', 'Betrag', 'Saldo', 'Bearbeitet von'].join(';')];
    lines.push(['', name, 'Anfangssaldo', '', '', st.opening.toFixed(2).replace('.', ','), ''].map(csvEscape).join(';'));
    st.rows.forEach(function (r) {
      lines.push([formatWhen(r.t), name, kindLabel(r.kind), r.text, r.amount.toFixed(2).replace('.', ','), r.saldo.toFixed(2).replace('.', ','), r.by].map(csvEscape).join(';'));
    });
    return lines.join('\n');
  }

  function exportFullCsv(doc) {
    const lines = [['Datum', 'Kind', 'Art', 'Beschreibung', 'Betrag', 'Bearbeitet von', 'Status'].join(';')];
    active(doc.submissions).forEach(function (s) {
      lines.push([formatWhen(s.createdAt), childName(doc, s.childId), 'Aufgabe', s.taskName, num(s.amount).toFixed(2).replace('.', ','), s.bearbeitetVon || '', s.status].map(csvEscape).join(';'));
    });
    active(doc.bookings).filter(isLedgerBooking).forEach(function (b) {
      lines.push([formatWhen(b.createdAt), childName(doc, b.childId), kindLabel(b.typ), b.description, num(b.amount).toFixed(2).replace('.', ','), b.bearbeitetVon || '', ''].map(csvEscape).join(';'));
    });
    active(doc.settlements).forEach(function (s) {
      lines.push([formatWhen(s.createdAt), childName(doc, s.childId), kindLabel(s.typ), s.note, (-num(s.amount)).toFixed(2).replace('.', ','), s.bearbeitetVon || '', ''].map(csvEscape).join(';'));
    });
    return lines.join('\n');
  }

  function exportJson(doc) {
    const copy = clone(doc);
    return JSON.stringify(copy, null, 2);
  }

  function personalBests(doc, childId, date) {
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const jobs = active(doc.submissions).filter(function (s) { return s.childId === childId && s.status === 'bestaetigt'; });
    const days = new Set(jobs.map(function (s) { return dayKey(s.createdAt); }));
    const streakInfo = streakWithJoker(days, when);
    const streak = streakInfo.streak;
    const month = monthKey(when);
    const taskCounts = {};
    const dayEarnings = {};
    jobs.forEach(function (s) {
      if (monthKey(s.createdAt) !== month) return;
      const dp = dayKey(s.createdAt);
      taskCounts[s.taskName] = (taskCounts[s.taskName] || 0) + 1;
      dayEarnings[dp] = round2((dayEarnings[dp] || 0) + num(s.amount));
    });
    let bestDay = { amount: 0, date: '' };
    Object.keys(dayEarnings).forEach(function (k) {
      if (dayEarnings[k] > bestDay.amount) bestDay = { amount: dayEarnings[k], date: k };
    });
    const total = jobs.length;
    const badges = [];
    function award(ok, id, title, text) { if (ok) badges.push({ id: id, title: title, text: text }); }
    award(total >= 1, 'first', 'Erste Aufgabe', 'Der Anfang ist gemacht.');
    award(total >= 10, 'ten', 'Zehn Aufgaben', 'Schon zehn bestätigte Aufgaben.');
    award(total >= 25, 'twentyfive', '25 Aufgaben', 'Das ist eine richtige Serie.');
    award(streak >= 3, 'streak3', '3 Tage in Folge', 'Dranbleiben zählt.');
    award(streak >= 7, 'streak7', 'Eine Woche in Folge', 'Sieben Tage hintereinander.');
    award(bestDay.amount > 0, 'bestday', 'Bester Tag im Monat', bestDay.date.split('-').reverse().join('.'));
    const variety = Object.keys(taskCounts).length;
    award(variety >= 3, 'variety', 'Vielseitig', variety + ' verschiedene Aufgaben in diesem Monat.');
    const earned = jobs.reduce(function (s, j) { return s + num(j.amount); }, 0);
    award(earned >= 10, 'earned10', '10 Euro geschafft', 'Über alle bestätigten Aufgaben gerechnet.');
    return {
      streak: streak, jokerLeft: streakInfo.jokerLeft, bestDay: bestDay, total: total, badges: badges,
      topTasks: Object.keys(taskCounts).map(function (name) { return { name: name, count: taskCounts[name] }; })
        .sort(function (a, b) { return b.count - a.count; }).slice(0, 5)
    };
  }

  function contest(doc, date) {
    if (!doc.settings || !doc.settings.contest) return null;
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const week = isoWeekKey(when);
    const month = monthKey(when);
    const children = active(doc.children);
    const jobs = active(doc.submissions).filter(function (s) { return s.status === 'bestaetigt'; });
    function period(pred) {
      const totals = {};
      children.forEach(function (c) { totals[c.id] = 0; });
      const perTask = {};
      jobs.filter(pred).forEach(function (s) {
        if (totals[s.childId] == null) return;
        totals[s.childId]++;
        const name = s.taskName || 'Aufgabe';
        perTask[name] = perTask[name] || {};
        perTask[name][s.childId] = (perTask[name][s.childId] || 0) + 1;
      });
      const nameOf = function (id) {
        const c = children.find(function (x) { return x.id === id; });
        return c ? c.name : 'Kind';
      };
      const leaders = Object.keys(perTask).map(function (task) {
        const counts = perTask[task];
        const max = Math.max.apply(null, Object.keys(counts).map(function (k) { return counts[k]; }));
        const who = Object.keys(counts).filter(function (k) { return counts[k] === max; });
        return {
          task: task, count: max, childIds: who,
          text: who.length > 1 ? 'Gleichstand bei ' + task : nameOf(who[0]) + ' führt bei ' + task + ' mit ' + max + '×'
        };
      }).sort(function (a, b) { return b.count - a.count || a.task.localeCompare(b.task, 'de'); });
      return { totals: totals, leaders: leaders };
    }
    return {
      week: period(function (s) { return isoWeekKey(s.createdAt) === week; }),
      month: period(function (s) { return monthKey(s.createdAt) === month; })
    };
  }

  function monthEarnings(doc, childId, date) {
    const month = monthKey(date || new Date());
    let total = 0;
    active(doc.submissions).forEach(function (s) {
      if (s.childId === childId && s.status === 'bestaetigt' && monthKey(s.createdAt) === month) total += num(s.amount);
    });
    active(doc.bookings).forEach(function (b) {
      if (b.childId === childId && isLedgerBooking(b) && monthKey(b.createdAt) === month) total += num(b.amount);
    });
    return round2(total);
  }

  function forecast(doc, childId, date) {
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const earned = monthEarnings(doc, childId, when);
    const p = berlinParts(when);
    const dim = new Date(Date.UTC(+p.year, +p.month, 0)).getUTCDate();
    const day = Math.max(1, +p.day);
    return { earned: earned, projected: round2(earned / day * dim), day: day, days: dim };
  }

  function parseCsv(text) {
    const src = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!src) return [];
    const first = src.split(/\r?\n/)[0];
    const sep = first.indexOf(';') >= 0 ? ';' : ',';
    const rows = [];
    let row = [];
    let cur = '';
    let q = false;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (q) {
        if (c === '"') {
          if (src[i + 1] === '"') { cur += '"'; i++; }
          else q = false;
        } else cur += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c !== '\r') cur += c;
    }
    row.push(cur);
    if (row.length > 1 || row[0] !== '') rows.push(row);
    return rows;
  }

  function importTasksCsv(doc, csv, date) {
    const rows = parseCsv(csv);
    if (!rows.length) throw new Error('Die CSV-Datei ist leer.');
    const header = rows[0].map(function (h) { return String(h || '').trim().toLowerCase(); });
    function idx() {
      for (let i = 0; i < arguments.length; i++) {
        const at = header.indexOf(arguments[i]);
        if (at >= 0) return at;
      }
      return -1;
    }
    const iName = idx('aufgabe', 'name', 'task');
    const iAmt = idx('betrag', 'betrag_eur', 'amount', 'euro');
    const iTyp = idx('typ', 'type');
    const iMax = idx('maxprotag', 'max_pro_tag', 'limit');
    if (iName < 0 || iAmt < 0) throw new Error('Die CSV braucht die Spalten Aufgabe und Betrag.');
    let next = doc;
    let count = 0;
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || !String(row[iName] || '').trim()) continue;
      next = addTask(next, {
        name: row[iName],
        amount: row[iAmt],
        typ: iTyp >= 0 ? row[iTyp] : 'täglich',
        maxProTag: iMax >= 0 && String(row[iMax] || '').trim() ? row[iMax] : null
      }, date);
      count++;
    }
    if (!count) throw new Error('Keine Aufgaben in der CSV gefunden.');
    return { doc: next, count: count };
  }

  function restoreDoc(raw) {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!data || typeof data !== 'object') throw new Error('Die Datei ist kein gültiges Backup.');
    if (data.schemaVersion !== 2) throw new Error('Dieses Backup hat ein unbekanntes Format (erwartet wird schemaVersion 2).');
    const base = emptyDoc();
    const doc = Object.assign(base, data);
    doc.schemaVersion = 2;
    ['parents', 'children', 'tasks', 'submissions', 'goals', 'teamGoals', 'bookings', 'settlements'].forEach(function (k) {
      if (!Array.isArray(doc[k])) doc[k] = [];
    });
    doc.settings = Object.assign({ contest: false, challengePercent: 10, updatedAt: doc.updatedAt }, data.settings || {});
    if (doc.settings.contest == null) doc.settings.contest = false;
    return doc;
  }

  function demoDoc(date) {
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const doc = emptyDoc(when);
    const t = doc.updatedAt;
    doc.demo = true;
    doc.family.name = 'Demo-Familie';
    const c1 = uid();
    const c2 = uid();
    doc.parents.push({ id: uid(), name: 'Elternteil', pinHash: '', pinSalt: '', pinIterations: 0, createdAt: t, updatedAt: t, deleted: false });
    doc.children.push({ id: c1, name: 'Kind 1', color: 0, emoji: '', pinHash: '', pinSalt: '', pinIterations: 0, basisAmount: 2, basisRhythm: 'woche', basisActive: false, createdAt: t, updatedAt: t, deleted: false });
    doc.children.push({ id: c2, name: 'Kind 2', color: 1, emoji: '', pinHash: '', pinSalt: '', pinIterations: 0, basisAmount: 0, basisRhythm: 'woche', basisActive: false, createdAt: t, updatedAt: t, deleted: false });
    doc.tasks.push({ id: uid(), name: 'Tisch decken', amount: 0.5, typ: 'täglich', childId: '', maxProTag: 1, active: true, createdAt: t, updatedAt: t, deleted: false });
    doc.tasks.push({ id: uid(), name: 'Müll rausbringen', amount: 0.5, typ: 'wöchentlich', childId: '', maxProTag: null, active: true, createdAt: t, updatedAt: t, deleted: false });
    doc.tasks.push({ id: uid(), name: 'Zimmer aufräumen', amount: 1, typ: 'pflicht', childId: '', maxProTag: 1, active: true, createdAt: t, updatedAt: t, deleted: false });
    return doc;
  }

  function richness(doc) {
    if (!doc) return 0;
    return ['parents', 'children', 'tasks', 'submissions', 'goals', 'teamGoals', 'bookings', 'settlements']
      .reduce(function (n, k) { return n + active(doc[k]).length; }, 0);
  }

  function findChild(doc, childId) {
    return (doc.children || []).find(function (c) { return c.id === childId && !c.deleted; }) || null;
  }

  function readSplit(child) {
    if (!child || (child.splitSpend == null && child.splitSave == null && child.splitGive == null)) {
      return { ausgeben: 100, sparen: 0, spenden: 0 };
    }
    return {
      ausgeben: round2(child.splitSpend != null ? num(child.splitSpend) : 0),
      sparen: round2(child.splitSave != null ? num(child.splitSave) : 0),
      spenden: round2(child.splitGive != null ? num(child.splitGive) : 0)
    };
  }

  function assertSplit(split) {
    ['ausgeben', 'sparen', 'spenden'].forEach(function (key) {
      if (split[key] < -0.001 || split[key] > 100.001) throw new Error('Jede Topf-Quote liegt zwischen 0 und 100 Prozent.');
    });
    if (Math.abs(split.ausgeben + split.sparen + split.spenden - 100) > 0.05) {
      throw new Error('Ausgeben, Sparen und Spenden müssen zusammen 100 Prozent ergeben.');
    }
  }

  function interestRateOf(child) {
    const rate = round2(num(child && child.interestRate));
    if (rate < 0) return 0;
    return rate > 10 ? 10 : rate;
  }

  function childRules(child) {
    return {
      split: readSplit(child),
      interestRate: interestRateOf(child),
      teenMode: !!(child && child.teenMode),
      trustMode: !!(child && child.trustMode)
    };
  }

  function potsOf(doc, childId) {
    const child = findChild(doc, childId) || {};
    const split = readSplit(child);
    const events = [];
    active(doc.submissions).forEach(function (s) {
      if (s.childId !== childId || s.status !== 'bestaetigt') return;
      const amount = num(s.amount);
      if (!amount) return;
      events.push({ t: s.approvedAt || s.createdAt, kind: 'in', amount: amount });
    });
    active(doc.bookings).forEach(function (b) {
      if (b.childId !== childId) return;
      if (b.typ === 'transfer') {
        events.push({ t: b.createdAt, kind: 'move', amount: num(b.amount), from: b.potFrom, to: b.potTo });
        return;
      }
      if (b.typ === 'zins') {
        events.push({ t: b.createdAt, kind: 'zins', amount: num(b.amount) });
        return;
      }
      if (!isLedgerBooking(b)) return;
      const amount = num(b.amount);
      if (amount >= 0) events.push({ t: b.createdAt, kind: 'in', amount: amount });
      else events.push({ t: b.createdAt, kind: 'out', amount: -amount });
    });
    active(doc.settlements).forEach(function (s) {
      if (s.childId === childId) events.push({ t: s.createdAt, kind: 'out', amount: num(s.amount) });
    });
    events.sort(function (a, b) { return (Date.parse(a.t) || 0) - (Date.parse(b.t) || 0); });
    let spend = 0;
    let save = 0;
    let give = 0;
    function addIn(amount) {
      const savePart = round2(amount * split.sparen / 100);
      const givePart = round2(amount * split.spenden / 100);
      const spendPart = round2(amount - savePart - givePart);
      spend = round2(spend + spendPart);
      save = round2(save + savePart);
      give = round2(give + givePart);
    }
    function take(amount) {
      let left = round2(amount);
      const fromSpend = Math.min(Math.max(spend, 0), left);
      spend = round2(spend - fromSpend);
      left = round2(left - fromSpend);
      const fromSave = Math.min(Math.max(save, 0), left);
      save = round2(save - fromSave);
      left = round2(left - fromSave);
      give = round2(give - left);
    }
    function move(from, to, amount) {
      const bag = { ausgeben: spend, sparen: save, spenden: give };
      const amt = round2(Math.min(Math.max(0, amount), Math.max(0, bag[from] || 0)));
      if (from === 'ausgeben') spend = round2(spend - amt);
      if (from === 'sparen') save = round2(save - amt);
      if (from === 'spenden') give = round2(give - amt);
      if (to === 'ausgeben') spend = round2(spend + amt);
      if (to === 'sparen') save = round2(save + amt);
      if (to === 'spenden') give = round2(give + amt);
    }
    events.forEach(function (ev) {
      if (ev.kind === 'in') addIn(ev.amount);
      else if (ev.kind === 'zins') save = round2(save + ev.amount);
      else if (ev.kind === 'out') take(ev.amount);
      else if (ev.kind === 'move') move(ev.from, ev.to, ev.amount);
    });
    return { ausgeben: spend, sparen: save, spenden: give, sum: round2(spend + save + give) };
  }

  function transferPots(doc, fields, date) {
    const amount = round2(num(fields.amount));
    if (!(amount > 0)) throw new Error('Bitte einen Betrag über 0 € eingeben.');
    const from = String(fields.from || '');
    const to = String(fields.to || '');
    if (!POTS[from] || !POTS[to] || from === to) throw new Error('Bitte zwei verschiedene Töpfe wählen.');
    if (!findChild(doc, fields.childId)) throw new Error('Kind nicht gefunden.');
    const pots = potsOf(doc, fields.childId);
    if (pots[from] + 0.001 < amount) throw new Error('In diesem Topf ist nicht genug Geld.');
    const names = { ausgeben: 'Ausgeben', sparen: 'Sparen', spenden: 'Spenden' };
    return withDoc(doc, date, function (d, t) {
      d.bookings.push({
        id: uid(), childId: fields.childId, amount: amount,
        description: 'Umbuchung ' + names[from] + ' → ' + names[to],
        typ: 'transfer', potFrom: from, potTo: to, ref: '', sourceTaskId: '', goalId: '',
        bearbeitetVon: fields.bearbeitetVon || '', createdAt: t, updatedAt: t, deleted: false
      });
    });
  }

  function interestPreview(doc, childId, months) {
    const child = findChild(doc, childId);
    const pots = potsOf(doc, childId);
    const rate = interestRateOf(child);
    const span = months == null ? 12 : Math.max(0, parseInt(months, 10) || 0);
    const future = rate > 0 ? round2(pots.sparen * Math.pow(1 + rate / 100, span)) : round2(pots.sparen);
    return {
      now: pots.sparen,
      rate: rate,
      months: span,
      future: future,
      text: 'In ' + span + ' Monaten: ' + euro(future)
    };
  }

  function applyInterest(doc, date) {
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const month = monthKey(when);
    let added = 0;
    const next = clone(doc);
    const t = nowIso(when);
    active(next.children).forEach(function (child) {
      const rate = interestRateOf(child);
      if (!(rate > 0)) return;
      const ref = 'ZINS|' + child.id + '|' + month;
      if (active(next.bookings).some(function (b) { return b.ref === ref; })) return;
      const base = potsOf(next, child.id).sparen;
      const amount = round2(base * rate / 100);
      if (!(amount >= 0.01)) return;
      next.bookings.push({
        id: uid(), childId: child.id, amount: amount,
        description: 'Eltern-Zins ' + month, typ: 'zins', ref: ref,
        sourceTaskId: '', goalId: '', bearbeitetVon: 'Automatisch',
        createdAt: t, updatedAt: t, deleted: false
      });
      added++;
    });
    if (!added) return { doc: doc, added: 0 };
    next.updatedAt = t;
    return { doc: next, added: added };
  }

  function goalPace(doc, childId, goal, date) {
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const allocated = goal && goal.allocated != null ? num(goal.allocated) : 0;
    const target = num(goal && goal.target);
    const need = round2(Math.max(0, target - allocated));
    const child = findChild(doc, childId);
    let weekly = 0;
    if (child && child.basisActive && num(child.basisAmount) > 0) {
      weekly = child.basisRhythm === 'monat' ? num(child.basisAmount) * 12 / 52 : num(child.basisAmount);
    }
    const weeks = need <= 0 ? 0 : (weekly > 0 ? Math.ceil(need / weekly - 1e-9) : null);
    const paid = tasksForChild(doc, childId).filter(function (task) { return num(task.amount) > 0; });
    const avg = paid.length ? paid.reduce(function (sum, task) { return sum + num(task.amount); }, 0) / paid.length : 0;
    const chores = need <= 0 ? 0 : (avg > 0 ? Math.ceil(need / avg - 1e-9) : null);
    const parts = [];
    if (weeks != null) parts.push(weeks + (weeks === 1 ? ' Woche' : ' Wochen'));
    if (chores != null) parts.push(chores + (chores === 1 ? ' Aufgabe' : ' Aufgaben'));
    const text = need <= 0 ? 'Erreicht' : ('Noch ' + euro(need) + (parts.length ? ' · ca. ' + parts.join(' / ') : ''));
    return { need: need, weeks: weeks, chores: chores, weekly: round2(weekly), average: round2(avg), text: text, date: dayKey(when) };
  }

  function visiblePurchaseNote(doc, settlement, role) {
    if (!settlement) return '';
    const child = findChild(doc, settlement.childId);
    if (role !== 'parent' && child && child.trustMode && settlement.priv) return settlement.priv;
    return settlement.note || (settlement.typ === 'einkauf' ? 'Einkauf' : 'Auszahlung');
  }

  function streakWithJoker(days, date) {
    const when = date instanceof Date ? date : new Date(date || Date.now());
    const p = berlinParts(when);
    const start = new Date(Date.UTC(+p.year, +p.month - 1, +p.day, 12));
    function keyAt(i) { return dayKey(new Date(start.getTime() - i * 86400000)); }
    function weekAt(i) { return isoWeekKey(new Date(start.getTime() - i * 86400000)); }
    const todayKey = keyAt(0);
    let i = days.has(todayKey) ? 0 : 1;
    let streak = 0;
    const used = {};
    while (i < 120) {
      const key = keyAt(i);
      if (days.has(key)) {
        streak++;
        i++;
        continue;
      }
      const week = weekAt(i);
      const prev = i + 1 < 120 ? keyAt(i + 1) : '';
      if (!used[week] && prev && days.has(prev)) {
        used[week] = true;
        i++;
        continue;
      }
      break;
    }
    const thisWeek = isoWeekKey(when);
    return { streak: streak, jokerLeft: used[thisWeek] ? 0 : 1 };
  }

  TZ.logic = {
    SCHEMA: 2, PIN_ITERATIONS: PIN_ITERATIONS, LOCK_MAX: LOCK_MAX, LOCK_MS: LOCK_MS,
    uid: uid, nowIso: nowIso, round2: round2, num: num, euro: euro, clone: clone,
    dayKey: dayKey, monthKey: monthKey, isoWeekKey: isoWeekKey, berlinParts: berlinParts,
    formatWhen: formatWhen, formatMonth: formatMonth, emptyDoc: emptyDoc, active: active,
    hashPin: hashPin, verifyPinHash: verifyPinHash, safeEqual: safeEqual, validParentPin: validParentPin,
    lockStatus: lockStatus, noteFailure: noteFailure, noteSuccess: noteSuccess, assertProfilePin: assertProfilePin,
    setFamilyName: setFamilyName, addParent: addParent, setParentPin: setParentPin, renameParent: renameParent, removeParent: removeParent,
    addChild: addChild, updateChild: updateChild, addTask: addTask, updateTask: updateTask, normalizeTyp: normalizeTyp,
    tasksForChild: tasksForChild, tombstone: tombstone, todayChecklist: todayChecklist, roomFor: roomFor,
    submitTask: submitTask, setSubmissionStatus: setSubmissionStatus, approveAll: approveAll,
    reopenSubmission: reopenSubmission, updateSubmission: updateSubmission, deleteSubmission: deleteSubmission,
    addBooking: addBooking, updateBooking: updateBooking, isLedgerBooking: isLedgerBooking,
    balanceOf: balanceOf, balances: balances, teamReserved: teamReserved, spendable: spendable, freeForTeam: freeForTeam,
    allocateGoals: allocateGoals, addGoal: addGoal, updateGoal: updateGoal, addTeamGoal: addTeamGoal, updateTeamGoal: updateTeamGoal,
    contributeTeam: contributeTeam, teamContributed: teamContributed, teamProgress: teamProgress,
    addSettlement: addSettlement, updateSettlement: updateSettlement, openUntil: openUntil,
    applyBaseAllowances: applyBaseAllowances, applyInterest: applyInterest, dedupeRefs: dedupeRefs, updateSettings: updateSettings,
    potsOf: potsOf, transferPots: transferPots, interestPreview: interestPreview, goalPace: goalPace,
    childRules: childRules, readSplit: readSplit, visiblePurchaseNote: visiblePurchaseNote, cleanSteps: cleanSteps,
    isRaceTask: isRaceTask, streakWithJoker: streakWithJoker,
    anonymizeBefore: anonymizeBefore, purgeBefore: purgeBefore, statement: statement, listMonths: listMonths,
    exportStatementCsv: exportStatementCsv, exportFullCsv: exportFullCsv, exportJson: exportJson,
    personalBests: personalBests, contest: contest, challengeFor: challengeFor, monthEarnings: monthEarnings, forecast: forecast,
    importTasksCsv: importTasksCsv, restoreDoc: restoreDoc, demoDoc: demoDoc, safeUrl: safeUrl, kindLabel: kindLabel,
    richness: richness, childName: childName
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
