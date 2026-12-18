const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTZ } = require('./helpers');

const TZ = loadTZ();
const L = TZ.logic;
const DAY = new Date('2026-06-15T10:00:00.000Z');
const WED = new Date('2026-06-17T10:00:00.000Z');

async function family() {
  let doc = L.emptyDoc(DAY);
  doc = L.setFamilyName(doc, 'Unsere Familie', DAY);
  doc = await L.addParent(doc, { name: 'Elternteil 1', pin: '1357' }, DAY);
  doc = await L.addChild(doc, { name: 'Kind 1', pin: '1111' }, DAY);
  doc = await L.addChild(doc, { name: 'Kind 2' }, DAY);
  return doc;
}

function shift(base, days) {
  return new Date(base.getTime() + days * 86400000);
}

test('Töpfe starten bei 100/0/0, teilen 60/30/10 und Umbuchen ändert den Saldo nicht', async function () {
  let doc = await family();
  const child = L.active(doc.children)[1];
  doc = L.addBooking(doc, { childId: child.id, amount: 10, description: 'Start', bearbeitetVon: 'Elternteil 1' }, DAY);
  const start = L.potsOf(doc, child.id);
  assert.equal(start.ausgeben, 10);
  assert.equal(start.sparen, 0);
  assert.equal(start.spenden, 0);
  assert.equal(start.sum, L.balanceOf(doc, child.id));

  doc = await L.updateChild(doc, child.id, { splitSpend: 60, splitSave: 30, splitGive: 10 }, DAY);
  doc = L.addBooking(doc, { childId: child.id, amount: 10, description: 'Weiter', bearbeitetVon: 'Elternteil 1' }, DAY);
  const split = L.potsOf(doc, child.id);
  assert.equal(split.ausgeben, 12);
  assert.equal(split.sparen, 6);
  assert.equal(split.spenden, 2);
  assert.equal(L.balanceOf(doc, child.id), 20);

  const before = L.balanceOf(doc, child.id);
  doc = L.transferPots(doc, { childId: child.id, from: 'ausgeben', to: 'sparen', amount: 4, bearbeitetVon: 'Elternteil 1' }, DAY);
  assert.equal(L.balanceOf(doc, child.id), before);
  const moved = L.potsOf(doc, child.id);
  assert.equal(moved.ausgeben, 8);
  assert.equal(moved.sparen, 10);
  assert.equal(moved.spenden, 2);
  assert.equal(L.active(doc.bookings).some(function (b) { return b.typ === 'transfer'; }), true);
  assert.equal(L.isLedgerBooking(L.active(doc.bookings).find(function (b) { return b.typ === 'transfer'; })), false);
});

test('Eltern-Zins bucht einmal im Monat auf Sparen und zeigt die 12-Monats-Vorschau', async function () {
  let doc = await family();
  const child = L.active(doc.children)[1];
  doc = await L.updateChild(doc, child.id, { splitSpend: 0, splitSave: 100, splitGive: 0, interestRate: 10 }, DAY);
  doc = L.addBooking(doc, { childId: child.id, amount: 10, description: 'Start', bearbeitetVon: 'Elternteil 1' }, DAY);
  const preview = L.interestPreview(doc, child.id, 12);
  assert.equal(preview.now, 10);
  assert.equal(preview.future, L.round2(10 * Math.pow(1.1, 12)));
  assert.match(preview.text, /In 12 Monaten/);

  const first = L.applyInterest(doc, DAY);
  const second = L.applyInterest(first.doc, new Date(DAY.getTime() + 3600000));
  assert.equal(first.added, 1);
  assert.equal(second.added, 0);
  const zins = L.active(first.doc.bookings).find(function (b) { return b.typ === 'zins'; });
  assert.equal(zins.amount, 1);
  assert.equal(zins.ref, 'ZINS|' + child.id + '|' + L.monthKey(DAY));
  assert.equal(L.kindLabel('zins'), 'Eltern-Zins');
  assert.equal(L.balanceOf(first.doc, child.id), 11);
  assert.equal(L.potsOf(first.doc, child.id).sparen, 11);

  const other = L.clone(first.doc);
  other.bookings.push(Object.assign({}, zins, { id: L.uid(), createdAt: new Date(DAY.getTime() + 5000).toISOString() }));
  const merged = L.dedupeRefs(TZ.sync.mergeDocs(first.doc, other), DAY);
  assert.equal(L.active(merged.bookings).filter(function (b) { return String(b.ref).indexOf('ZINS|') === 0; }).length, 1);
});

test('Sparziel-Vorschau nennt Restbetrag, Wochen und Aufgaben', async function () {
  let doc = await family();
  const child = L.active(doc.children)[0];
  doc = await L.updateChild(doc, child.id, { basisAmount: 5, basisRhythm: 'woche', basisActive: true }, DAY);
  doc = L.addTask(doc, { name: 'Tisch', amount: 2, typ: 'täglich' }, DAY);
  doc = L.addBooking(doc, { childId: child.id, amount: 4, description: 'Start', bearbeitetVon: 'Elternteil 1' }, DAY);
  doc = L.addGoal(doc, { childId: child.id, name: 'Buch', target: 14, priority: 1 }, DAY);
  const goal = L.allocateGoals(doc, child.id)[0];
  const pace = L.goalPace(doc, child.id, goal, DAY);
  assert.equal(pace.need, 10);
  assert.equal(pace.weeks, 2);
  assert.equal(pace.chores, 5);
  assert.match(pace.text, /Noch/);
  assert.match(pace.text, /2 Wochen/);
  assert.match(pace.text, /5 Aufgaben/);
});

test('unbezahlte Pflicht zählt zur Serie, Rennen ist danach für alle erledigt, Schritte bleiben kurz', async function () {
  let doc = await family();
  const kids = L.active(doc.children);
  doc = L.addTask(doc, { name: 'Zähne putzen', amount: 0, typ: 'unbezahlt', steps: ['Bürste', 'Zwei Minuten', 'data:image/png;base64,xx', 'Spülen', 'Extra'] }, DAY);
  const duty = L.active(doc.tasks)[0];
  assert.equal(duty.amount, 0);
  assert.equal(duty.typ, 'unbezahlt');
  assert.equal(duty.steps.join('|'), 'Bürste|Zwei Minuten|Spülen|Extra');
  assert.equal(JSON.stringify(duty).includes('base64'), false);

  doc = L.submitTask(doc, { childId: kids[1].id, taskId: duty.id, stepMask: 3 }, DAY);
  doc = L.setSubmissionStatus(doc, { id: L.active(doc.submissions)[0].id, status: 'bestaetigt', parentName: 'Elternteil 1', lob: 'Sauber gemacht' }, DAY);
  assert.equal(L.balanceOf(doc, kids[1].id), 0);
  assert.equal(L.personalBests(doc, kids[1].id, DAY).streak, 1);
  assert.equal(L.active(doc.submissions)[0].lob, 'Sauber gemacht');
  assert.equal(L.active(doc.submissions)[0].stepMask, 3);

  doc = L.addTask(doc, { name: 'Spülmaschine', amount: 1, race: true, childId: '' }, DAY);
  const race = L.active(doc.tasks).find(function (t) { return t.name === 'Spülmaschine'; });
  assert.equal(race.race, true);
  doc = L.submitTask(doc, { childId: kids[0].id, taskId: race.id }, DAY);
  const other = L.todayChecklist(doc, kids[1].id, DAY).find(function (row) { return row.task.id === race.id; });
  assert.equal(other.done, true);
  assert.throws(function () { L.submitTask(doc, { childId: kids[1].id, taskId: race.id }, DAY); }, /übernommen/);
});

test('Teen- und Vertrauensmodus halten private Notizen beim Kind', async function () {
  let doc = await family();
  const child = L.active(doc.children)[0];
  doc = await L.updateChild(doc, child.id, { teenMode: true, trustMode: true }, DAY);
  const rules = L.childRules(L.active(doc.children)[0]);
  assert.equal(rules.teenMode, true);
  assert.equal(rules.trustMode, true);
  doc = L.addBooking(doc, { childId: child.id, amount: 5, description: 'Start', bearbeitetVon: 'Elternteil 1' }, DAY);
  doc = L.addSettlement(doc, { childId: child.id, typ: 'einkauf', amount: 2, note: 'Einkauf', priv: 'Kopfhörer', bearbeitetVon: 'Elternteil 1' }, DAY);
  const shop = L.active(doc.settlements)[0];
  assert.equal(shop.priv, 'Kopfhörer');
  assert.equal(L.visiblePurchaseNote(doc, shop, 'parent'), 'Einkauf');
  assert.equal(L.visiblePurchaseNote(doc, shop, 'child'), 'Kopfhörer');
  assert.equal(L.exportFullCsv(doc).includes('Kopfhörer'), false);
  doc = await L.updateChild(doc, child.id, { trustMode: false }, DAY);
  doc = L.addSettlement(doc, { childId: child.id, typ: 'einkauf', amount: 1, note: 'Heft', priv: 'Geheim', bearbeitetVon: 'Elternteil 1' }, DAY);
  const open = L.active(doc.settlements).find(function (s) { return s.note === 'Heft'; });
  assert.equal(open.priv, undefined);
});

test('ein Streak-Joker pro Woche überbrückt einen Fehltag', async function () {
  let doc = await family();
  const child = L.active(doc.children)[1];
  doc = L.addTask(doc, { name: 'Tisch', amount: 1, typ: 'bonus', maxProTag: 1 }, DAY);
  const task = L.active(doc.tasks)[0];

  doc = L.submitTask(doc, { childId: child.id, taskId: task.id }, shift(WED, -2));
  doc = L.setSubmissionStatus(doc, { id: L.active(doc.submissions)[0].id, status: 'bestaetigt', parentName: 'Elternteil 1' }, shift(WED, -2));
  doc = L.submitTask(doc, { childId: child.id, taskId: task.id }, WED);
  const today = L.active(doc.submissions).find(function (s) { return s.status === 'offen'; });
  doc = L.setSubmissionStatus(doc, { id: today.id, status: 'bestaetigt', parentName: 'Elternteil 1' }, WED);

  const bridged = L.personalBests(doc, child.id, WED);
  assert.equal(bridged.streak, 2);
  assert.equal(bridged.jokerLeft, 0);

  let broken = await family();
  const other = L.active(broken.children)[1];
  broken = L.addTask(broken, { name: 'Tisch', amount: 1, typ: 'bonus', maxProTag: 1 }, DAY);
  const again = L.active(broken.tasks)[0];
  broken = L.submitTask(broken, { childId: other.id, taskId: again.id }, shift(WED, -3));
  broken = L.setSubmissionStatus(broken, { id: L.active(broken.submissions)[0].id, status: 'bestaetigt', parentName: 'Elternteil 1' }, shift(WED, -3));
  broken = L.submitTask(broken, { childId: other.id, taskId: again.id }, WED);
  const last = L.active(broken.submissions).find(function (s) { return s.status === 'offen'; });
  broken = L.setSubmissionStatus(broken, { id: last.id, status: 'bestaetigt', parentName: 'Elternteil 1' }, WED);
  assert.equal(L.personalBests(broken, other.id, WED).streak, 1);
});

test('schemaVersion bleibt 2 und neue Felder überstehen restoreDoc', async function () {
  let doc = await family();
  const child = L.active(doc.children)[0];
  doc = await L.updateChild(doc, child.id, { splitSpend: 70, splitSave: 20, splitGive: 10, interestRate: 2, teenMode: true }, DAY);
  const back = L.restoreDoc(L.exportJson(doc));
  assert.equal(back.schemaVersion, 2);
  assert.equal(L.readSplit(back.children[0]).sparen, 20);
  assert.equal(back.children[0].teenMode, true);
  assert.equal(JSON.stringify(back).includes('base64'), false);
});
