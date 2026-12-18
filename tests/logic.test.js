const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTZ } = require('./helpers');

const TZ = loadTZ();
const L = TZ.logic;
const DAY = new Date('2026-06-15T10:00:00.000Z');

async function family() {
  let doc = L.emptyDoc(DAY);
  doc = L.setFamilyName(doc, 'Unsere Familie', DAY);
  doc = await L.addParent(doc, { name: 'Elternteil 1', pin: '1357' }, DAY);
  doc = await L.addParent(doc, { name: 'Elternteil 2', pin: '2468' }, DAY);
  doc = await L.addChild(doc, { name: 'Kind 1', pin: '1111' }, DAY);
  doc = await L.addChild(doc, { name: 'Kind 2' }, DAY);
  return doc;
}

test('leeres Dokument hat schemaVersion 2, Wettbewerb aus und keine Namen', function () {
  const doc = L.emptyDoc(DAY);
  assert.equal(doc.schemaVersion, 2);
  assert.equal(doc.settings.contest, false);
  assert.equal(doc.parents.length, 0);
  assert.equal(doc.children.length, 0);
  assert.equal(JSON.stringify(doc).includes('1982'), false);
});

test('Eltern-PIN wird gehasht und pro Profil gesperrt', async function () {
  const doc = await family();
  const parent = L.active(doc.parents)[0];
  const child = L.active(doc.children)[0];
  assert.notEqual(parent.pinHash, '1357');
  assert.equal(await L.verifyPinHash('1357', parent), true);
  assert.equal(await L.verifyPinHash('0000', parent), false);
  let map = {};
  const t0 = 1_000_000;
  for (let i = 0; i < 5; i++) {
    const res = await L.assertProfilePin(child, '9999', map, 'child:' + child.id, t0 + i);
    assert.equal(res.ok, false);
    map = res.map;
  }
  const locked = await L.assertProfilePin(child, '1111', map, 'child:' + child.id, t0 + 10);
  assert.equal(locked.locked, true);
  const other = await L.assertProfilePin(parent, '1357', map, 'parent:' + parent.id, t0 + 10);
  assert.equal(other.ok, true);
  assert.equal(other.map['child:' + child.id].fails, 5);
});

test('Kind ohne PIN darf melden, fremdes Kind und Tageslimit nicht', async function () {
  let doc = await family();
  const kids = L.active(doc.children);
  doc = L.addTask(doc, { name: 'Tisch decken', amount: '1,50', typ: 'täglich', maxProTag: 1 }, DAY);
  doc = L.addTask(doc, { name: 'Nur Kind 1', amount: 2, typ: 'bonus', childId: kids[0].id }, DAY);
  const daily = L.active(doc.tasks)[0];
  const bonus = L.active(doc.tasks)[1];
  doc = L.submitTask(doc, { childId: kids[1].id, taskId: daily.id, count: 1 }, DAY);
  assert.throws(function () { L.submitTask(doc, { childId: kids[1].id, taskId: daily.id }, DAY); }, /nur einmal/);
  assert.throws(function () { L.submitTask(doc, { childId: kids[1].id, taskId: bonus.id }, DAY); }, /anderen Kind/);
  const list = L.todayChecklist(doc, kids[1].id, DAY);
  assert.equal(list.find(function (row) { return row.task.id === daily.id; }).done, true);
  assert.equal(list.some(function (row) { return row.task.id === bonus.id; }), false);
});

test('Wochenaufgabe nur einmal pro Woche', async function () {
  let doc = await family();
  const child = L.active(doc.children)[1];
  doc = L.addTask(doc, { name: 'Müll', amount: 1, typ: 'wöchentlich' }, DAY);
  const weekly = L.active(doc.tasks)[0];
  doc = L.submitTask(doc, { childId: child.id, taskId: weekly.id }, DAY);
  assert.throws(function () { L.submitTask(doc, { childId: child.id, taskId: weekly.id }, new Date(DAY.getTime() + 86400000)); }, /Woche/);
});

test('Challenge-Bonus nur einmal, Rückgängig nimmt ihn zurück', async function () {
  let doc = await family();
  const child = L.active(doc.children)[1];
  doc = L.addTask(doc, { name: 'Extra', amount: 1, typ: 'bonus' }, DAY);
  const task = L.active(doc.tasks)[0];
  assert.equal(L.challengeFor(doc, DAY).bonus, 0.1);
  doc = L.submitTask(doc, { childId: child.id, taskId: task.id, count: 2 }, DAY);
  L.active(doc.submissions).forEach(function (row) {
    doc = L.setSubmissionStatus(doc, { id: row.id, status: 'bestaetigt', parentName: 'Elternteil 1' }, DAY);
  });
  assert.equal(L.active(doc.bookings).filter(function (b) { return b.typ === 'challenge'; }).length, 1);
  assert.equal(L.balanceOf(doc, child.id), 2.1);
  const first = L.active(doc.submissions)[0];
  doc = L.reopenSubmission(doc, { id: first.id, parentName: 'Elternteil 2' }, DAY);
  assert.equal(L.active(doc.bookings).some(function (b) { return b.typ === 'challenge'; }), true);
  const second = L.active(doc.submissions).find(function (s) { return s.status === 'bestaetigt'; });
  doc = L.reopenSubmission(doc, { id: second.id, parentName: 'Elternteil 2' }, DAY);
  assert.equal(L.balanceOf(doc, child.id), 0);
  assert.equal(L.active(doc.bookings).length, 0);
});

test('Basis-Taschengeld ist je Zeitraum nur eine Buchung und übersteht eine Zusammenführung', async function () {
  let doc = await family();
  const child = L.active(doc.children)[0];
  doc = await L.updateChild(doc, child.id, { basisAmount: '5,00', basisRhythm: 'woche', basisActive: true }, DAY);
  const first = L.applyBaseAllowances(doc, DAY);
  const second = L.applyBaseAllowances(first.doc, new Date(DAY.getTime() + 3600000));
  assert.equal(first.added, 1);
  assert.equal(second.added, 0);
  assert.equal(second.doc, first.doc);
  const other = L.clone(first.doc);
  other.bookings.push(Object.assign({}, first.doc.bookings[0], { id: L.uid(), createdAt: new Date(DAY.getTime() + 5000).toISOString() }));
  const merged = L.dedupeRefs(TZ.sync.mergeDocs(first.doc, other), DAY);
  const alive = L.active(merged.bookings).filter(function (b) { return String(b.ref).indexOf('BASIS|') === 0; });
  assert.equal(alive.length, 1);
  assert.equal(L.balanceOf(merged, child.id), 5);
});

test('Saldo trennt Aufgabe, Abzug, Einkauf, Auszahlung und Teambeitrag', async function () {
  let doc = await family();
  doc = L.updateSettings(doc, { challengePercent: 0 }, DAY);
  const child = L.active(doc.children)[1];
  doc = L.addTask(doc, { name: 'Zimmer', amount: 2, typ: 'pflicht', maxProTag: 1 }, DAY);
  const task = L.active(doc.tasks)[0];
  doc = L.submitTask(doc, { childId: child.id, taskId: task.id }, DAY);
  const sub = L.active(doc.submissions)[0];
  doc = L.setSubmissionStatus(doc, { id: sub.id, status: 'bestaetigt', parentName: 'Elternteil 1' }, DAY);
  doc = L.addBooking(doc, { childId: child.id, amount: -0.5, description: 'Unordnung', bearbeitetVon: 'Elternteil 1' }, DAY);
  doc = L.addTeamGoal(doc, { name: 'Ausflug', target: 20 }, DAY);
  const goal = L.active(doc.teamGoals)[0];
  doc = L.contributeTeam(doc, { goalId: goal.id, childId: child.id, amount: 1, bearbeitetVon: 'Kind 2' }, DAY);
  assert.equal(L.balanceOf(doc, child.id), 1.5);
  doc = L.addSettlement(doc, { childId: child.id, typ: 'einkauf', amount: 0.6, note: 'Heft', bearbeitetVon: 'Elternteil 2' }, DAY);
  doc = L.addSettlement(doc, { childId: child.id, typ: 'auszahlung', amount: 0.5, note: 'Bar', bearbeitetVon: 'Elternteil 2' }, DAY);
  assert.equal(L.balanceOf(doc, child.id), 0.4);
  const shop = L.active(doc.settlements).find(function (s) { return s.typ === 'einkauf'; });
  doc = L.tombstone(doc, 'settlements', shop.id, DAY);
  assert.equal(L.balanceOf(doc, child.id), 1);
  const booking = L.active(doc.bookings).find(function (b) { return b.typ === 'abzug'; });
  doc = L.updateBooking(doc, booking.id, { amount: -0.2, description: 'Kleiner Abzug', bearbeitetVon: 'Elternteil 1' }, DAY);
  assert.equal(L.balanceOf(doc, child.id), 1.3);
});

test('Sparziele teilen das Guthaben nach Priorität und Reserve, nicht den vollen Saldo je Ziel', async function () {
  let doc = await family();
  const child = L.active(doc.children)[1];
  doc = L.addBooking(doc, { childId: child.id, amount: 15, description: 'Start', bearbeitetVon: 'Elternteil 1' }, DAY);
  doc = L.addGoal(doc, { childId: child.id, name: 'Buch', target: 10, priority: 1, reserved: 4 }, DAY);
  doc = L.addGoal(doc, { childId: child.id, name: 'Spiel', target: 10, priority: 2 }, DAY);
  const alloc = L.allocateGoals(doc, child.id);
  assert.equal(alloc[0].allocated, 4);
  assert.equal(alloc[1].allocated, 10);
  assert.equal(alloc[0].percent, 40);
  assert.equal(alloc[1].percent, 100);
  const tooMuch = L.updateGoal(doc, alloc[0].id, { reserved: 10 }, DAY);
  assert.throws(function () { L.updateGoal(tooMuch, alloc[1].id, { reserved: 10 }, DAY); }, /freie Guthaben/);
});

test('Wettbewerb ist aus, persönliche Abzeichen bleiben an', async function () {
  let doc = await family();
  const child = L.active(doc.children)[1];
  doc = L.addTask(doc, { name: 'Tisch', amount: 1, typ: 'bonus' }, DAY);
  const task = L.active(doc.tasks)[0];
  doc = L.submitTask(doc, { childId: child.id, taskId: task.id }, DAY);
  doc = L.setSubmissionStatus(doc, { id: L.active(doc.submissions)[0].id, status: 'bestaetigt', parentName: 'Elternteil 1' }, DAY);
  assert.equal(L.contest(doc, DAY), null);
  const best = L.personalBests(doc, child.id, DAY);
  assert.equal(best.total, 1);
  assert.ok(best.badges.some(function (b) { return b.id === 'first'; }));
  doc = L.updateSettings(doc, { contest: true }, DAY);
  assert.ok(L.contest(doc, DAY).week.leaders.length >= 1);
});

test('Kontoauszug, CSV und JSON enthalten Einkauf und keine Klartext-PIN', async function () {
  let doc = await family();
  const child = L.active(doc.children)[1];
  doc = L.addBooking(doc, { childId: child.id, amount: 8, description: 'Start', bearbeitetVon: 'Elternteil 1' }, DAY);
  doc = L.addSettlement(doc, { childId: child.id, typ: 'einkauf', amount: 3, note: 'Heft', bearbeitetVon: 'Elternteil 2' }, DAY);
  const ym = L.monthKey(DAY);
  const st = L.statement(doc, child.id, ym);
  assert.equal(st.opening, 0);
  assert.equal(st.closing, 5);
  assert.equal(st.rows[1].kind, 'einkauf');
  const csv = L.exportStatementCsv(doc, child.id, ym);
  assert.match(csv, /Einkauf/);
  assert.match(csv, /5,00/);
  assert.match(csv, /;/);
  const full = L.exportFullCsv(doc);
  assert.match(full, /Start/);
  const raw = L.exportJson(doc);
  const back = L.restoreDoc(raw);
  assert.equal(back.schemaVersion, 2);
  assert.equal(raw.includes('1357'), false);
  assert.equal(raw.includes(L.active(doc.parents)[0].pinHash), true);
  assert.throws(function () { L.restoreDoc({ schemaVersion: 1 }); }, /schemaVersion 2/);
});

test('Anonymisieren behält Beträge, Löschen nimmt sie aus dem Saldo', async function () {
  let doc = await family();
  const child = L.active(doc.children)[1];
  const earlier = new Date('2026-05-02T10:00:00.000Z');
  doc = L.addBooking(doc, { childId: child.id, amount: 4, description: 'Geburtstag', bearbeitetVon: 'Elternteil 1' }, earlier);
  doc = L.addBooking(doc, { childId: child.id, amount: 1, description: 'Heute', bearbeitetVon: 'Elternteil 1' }, DAY);
  const anon = L.anonymizeBefore(doc, '2026-06-01', DAY);
  const old = L.active(anon.bookings).find(function (b) { return b.amount === 4; });
  assert.equal(old.description, 'Buchung');
  assert.equal(L.balanceOf(anon, child.id), 5);
  const purged = L.purgeBefore(doc, '2026-06-01', DAY);
  assert.equal(L.balanceOf(purged, child.id), 1);
});

test('CSV-Import legt Aufgaben an', function () {
  const doc = L.emptyDoc(DAY);
  const res = L.importTasksCsv(doc, 'Aufgabe;Betrag;Typ;MaxProTag\nTisch decken;0,50;täglich;1\n"Müll; Tonne";1;wöchentlich;\n', DAY);
  assert.equal(res.count, 2);
  assert.equal(L.active(res.doc.tasks)[0].maxProTag, 1);
  assert.equal(L.active(res.doc.tasks)[1].name, 'Müll; Tonne');
  assert.equal(L.active(res.doc.tasks)[1].typ, 'wöchentlich');
});

test('Demo benutzt Platzhalter und keine persönliche PIN', function () {
  const doc = L.demoDoc(DAY);
  assert.equal(L.active(doc.children).map(function (c) { return c.name; }).join('|'), 'Kind 1|Kind 2');
  assert.equal(L.active(doc.parents)[0].pinHash, '');
  assert.equal(JSON.stringify(doc).includes('1982'), false);
});

test('Berliner Datum springt um Mitternacht, ISO-Woche stimmt', function () {
  assert.equal(L.dayKey('2026-12-18T22:30:00.000Z'), '2026-12-18');
  assert.equal(L.dayKey('2026-12-18T23:30:00.000Z'), '2026-12-19');
  assert.equal(L.isoWeekKey('2024-01-01T12:00:00.000Z'), '2024-W01');
});
