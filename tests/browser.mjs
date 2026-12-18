import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const PORT = 8765;
const BASE = 'http://127.0.0.1:' + PORT + '/';
const OUT = '/opt/cursor/artifacts';

function startServer() {
  const child = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return child;
}

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(BASE);
      if (res.ok) return;
    } catch (e) { /* noch nicht da */ }
    await new Promise(function (r) { setTimeout(r, 150); });
  }
  throw new Error('Der lokale Server ist nicht gestartet.');
}

const server = startServer();
const errors = [];
const external = [];
let browser;

try {
  await waitForServer();
  await mkdir(OUT, { recursive: true });
  browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  });
  const page = await browser.newPage();
  page.on('console', function (msg) {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', function (err) { errors.push(String(err)); });
  page.on('request', function (req) {
    try {
      const url = new URL(req.url());
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
      if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') external.push(req.url());
    } catch (e) { /* ignorieren */ }
  });

  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="start"]');
  const title = await page.title();
  if (title !== 'FamilyFlow') throw new Error('Titel ist nicht FamilyFlow: ' + title);
  const startText = await page.$eval('#app', function (el) { return el.innerText; });
  if (!startText.includes('FamilyFlow') || !startText.includes('Familien-Taschengeld')) {
    throw new Error('Startseite ohne FamilyFlow-Marke');
  }
  await page.screenshot({ path: OUT + '/familyflow-mobil-start.png', fullPage: true });

  await page.click('[data-testid="start"]');
  await page.waitForSelector('#family-name');
  await page.type('#family-name', 'Testfamilie');
  await page.click('[data-testid="next"]');
  await page.waitForSelector('#parent-name');
  await page.type('#parent-name', 'Elternteil');
  await page.type('#parent-pin', '1357');
  await page.type('#parent-pin2', '1357');
  await page.click('[data-testid="add-parent"]');
  await page.waitForFunction(function () { return document.body.innerText.includes('Elternteil'); });
  await page.click('[data-testid="next"]');
  await page.waitForSelector('#child-name');
  await page.type('#child-name', 'Kind 1');
  await page.click('[data-testid="add-child"]');
  await page.waitForFunction(function () { return document.body.innerText.includes('Kind 1'); });
  await page.click('[data-testid="next"]');
  await page.waitForSelector('[data-testid="suggest-0"]');
  await page.click('[data-testid="suggest-0"]');
  await page.click('[data-testid="finish"]');
  await page.waitForSelector('[data-testid="checklist"]', { timeout: 10000 });
  const heute = await page.$eval('h1', function (el) { return el.textContent; });
  if (!heute.includes('Aufgaben des Tages')) throw new Error('Die Tagesansicht fehlt: ' + heute);
  await page.screenshot({ path: OUT + '/familyflow-mobil-heute.png', fullPage: true });

  const heuteText = await page.$eval('body', function (el) { return el.innerText; });
  if (!/monatsprognose/i.test(heuteText)) throw new Error('Monatsprognose fehlt');
  if (!heuteText.includes('Ausgeben') || !heuteText.includes('Sparen') || !heuteText.includes('Spenden')) {
    throw new Error('Die drei Töpfe fehlen');
  }
  if (!/Joker/i.test(heuteText)) throw new Error('Streak-Joker fehlt');
  if (!await page.$('[data-action="fav"]')) throw new Error('Favoriten-Stern fehlt');
  await page.click('[data-action="fav"]');
  await page.waitForSelector('.star.on');
  await page.screenshot({ path: OUT + '/familyflow-mobil-hell.png', fullPage: true });

  await page.click('[data-testid="task-row"]');
  await page.waitForSelector('[data-testid="confirm-submit"]');
  await page.click('[data-testid="confirm-submit"]');
  await page.waitForFunction(function () { return document.body.innerText.includes('Wartet'); });

  await page.click('[data-testid="tab-mehr"]');
  await page.click('[data-testid="open-parent"]');
  await page.waitForSelector('[data-testid="parent-pick"]');
  await page.click('[data-testid="parent-pick"]');
  await page.waitForSelector('[data-key="1"]');
  for (const digit of '1357') await page.click('[data-key="' + digit + '"]');
  await page.click('[data-key="ok"]');
  await page.waitForSelector('[data-testid="approve"]');
  await page.screenshot({ path: OUT + '/familyflow-mobil-eltern.png', fullPage: true });
  await page.click('[data-testid="approve"]');
  await page.waitForFunction(function () {
    const node = document.querySelector('[data-testid="balance"]');
    return node && node.textContent.indexOf('0,00') < 0;
  });

  await page.click('[data-testid="tab-mehr"]');
  await page.click('[data-testid="open-privacy"]');
  await page.waitForSelector('[data-testid="privacy"]');
  const privacy = await page.$eval('[data-testid="privacy"]', function (el) { return el.innerText; });
  for (const needle of ['diesem Gerät', 'Google Drive', 'OneDrive', 'Dropbox', 'WebDAV']) {
    if (!privacy.includes(needle)) throw new Error('Datenschutztext ohne „' + needle + '“');
  }
  if (!await page.$('[data-testid="export-json"]') || !await page.$('[data-testid="export-csv"]')) {
    throw new Error('Export-Knöpfe fehlen');
  }
  await page.screenshot({ path: OUT + '/familyflow-mobil-datenschutz.png', fullPage: true });

  await page.click('[data-action="panel"][data-panel=""]');
  await page.click('[data-testid="open-cloud"]');
  await page.waitForSelector('[data-testid="redirect-uri"]');
  const cloud = await page.$eval('#inhalt', function (el) { return el.textContent; });
  for (const needle of ['drive.file', 'Files.ReadWrite', 'files.content.write', 'Access-Control-Allow-Origin', 'http://127.0.0.1:' + PORT + '/']) {
    if (!cloud.includes(needle)) throw new Error('Cloud-Hilfe ohne „' + needle + '“');
  }
  for (const provider of ['gdrive', 'onedrive', 'dropbox', 'webdav', 'local']) {
    if (!await page.$('[data-provider="' + provider + '"]')) throw new Error('Anbieter fehlt: ' + provider);
  }

  await page.click('[data-action="panel"][data-panel=""]');
  await page.click('[data-panel="look"]');
  await page.click('[data-testid="theme-dark"]');
  const theme = await page.evaluate(function () { return document.documentElement.dataset.theme; });
  if (theme !== 'dark') throw new Error('Dunkles Thema ist nicht gesetzt');
  await page.click('[data-testid="tab-sparen"]');
  await page.waitForSelector('[data-testid="interest-preview"]');
  const sparenText = await page.$eval('body', function (el) { return el.innerText; });
  if (!/In 12 Monaten/i.test(sparenText)) throw new Error('Zinsvorschau fehlt');
  await page.click('[data-testid="tab-heute"]');
  await page.screenshot({ path: OUT + '/familyflow-mobil-dunkel.png', fullPage: true });

  const manifestHref = await page.$eval('link[rel="manifest"]', function (el) { return el.href; });
  const manifest = await page.evaluate(async function (href) {
    const res = await fetch(href);
    return { ok: res.ok, body: await res.json() };
  }, manifestHref);
  if (!manifest.ok) throw new Error('Manifest nicht ladbar');
  if (manifest.body.display !== 'standalone') throw new Error('Manifest display ist nicht standalone');
  if (!manifest.body.icons || manifest.body.icons.length < 2) throw new Error('Manifest ohne Icons');
  if (manifest.body.start_url !== './') throw new Error('start_url fehlt');
  if (manifest.body.name !== 'FamilyFlow' || manifest.body.short_name !== 'FamilyFlow') {
    throw new Error('Manifest-Name ist nicht FamilyFlow');
  }

  await page.setViewport({ width: 1280, height: 800, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  await page.screenshot({ path: OUT + '/familyflow-desktop-dunkel.png', fullPage: true });
  await page.click('[data-testid="tab-mehr"]');
  await page.click('[data-panel="look"]');
  await page.click('[data-action="theme"][data-theme="light"]');
  await page.click('[data-testid="tab-heute"]');
  await page.screenshot({ path: OUT + '/familyflow-desktop-heute.png', fullPage: true });
  await page.screenshot({ path: OUT + '/familyflow-desktop-hell.png', fullPage: true });

  await page.evaluate(function () { return navigator.serviceWorker.ready; });
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="checklist"]', { timeout: 8000 });
  const offlineBalance = await page.$eval('[data-testid="balance"]', function (el) { return el.textContent; });
  if (offlineBalance.indexOf('0,00') >= 0) throw new Error('Offline fehlt das Guthaben: ' + offlineBalance);
  await page.setOfflineMode(false);

  if (external.length) throw new Error('Unerwartete externe Aufrufe: ' + external.join(', '));
  if (errors.length) throw new Error('Konsolenfehler:\n' + errors.join('\n'));
  console.log('Browserprüfung in Ordnung');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
