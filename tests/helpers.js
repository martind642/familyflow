const fs = require('fs');
const path = require('path');
const vm = require('vm');

function loadTZ() {
  const context = {
    console,
    crypto,
    TextEncoder,
    TextDecoder,
    URL,
    URLSearchParams,
    btoa,
    atob,
    AbortController,
    Intl,
    performance,
    encodeURIComponent,
    decodeURIComponent,
    unescape,
    escape
  };
  context.globalThis = context;
  context.window = context;
  context.self = context;
  vm.createContext(context);
  for (const file of ['logic.js', 'sync.js', 'help.js']) {
    const code = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    vm.runInContext(code, context, { filename: file });
  }
  return context.TZ;
}

function jsonResponse(status, obj, headers) {
  const bag = {};
  Object.keys(headers || {}).forEach(function (k) { bag[k.toLowerCase()] = headers[k]; });
  const text = typeof obj === 'string' ? obj : JSON.stringify(obj);
  return {
    ok: status >= 200 && status < 300,
    status: status,
    headers: { get: function (k) { return bag[String(k).toLowerCase()] || null; } },
    json: async function () { return typeof obj === 'string' ? JSON.parse(obj) : obj; },
    text: async function () { return text; }
  };
}

function mockFetch(routes) {
  const calls = [];
  async function fetchImpl(url, opts) {
    const options = opts || {};
    const entry = {
      url: String(url),
      method: options.method || 'GET',
      headers: options.headers || {},
      body: options.body && typeof options.body === 'string' ? options.body : (options.body && options.body.toString ? options.body.toString() : options.body)
    };
    calls.push(entry);
    for (const route of routes) {
      if (route.match(entry)) return route.respond(entry);
    }
    throw new Error('Keine Route für ' + entry.method + ' ' + entry.url);
  }
  return { fetch: fetchImpl, calls: calls };
}

module.exports = { loadTZ, jsonResponse, mockFetch };
