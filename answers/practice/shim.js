// Practice mode: runs the real game server (server.js and its data) inside the page,
// and answers the page's /api/ requests and live updates without any network.
// The build script puts every server module into window.PRACTICE_MODULES before this file.
(() => {
  window.ANSWERS_PRACTICE = true;

  // Some viewers block browser storage; fall back to memory so the page still works.
  for (const name of ['localStorage', 'sessionStorage']) {
    try { window[name].setItem('__t', '1'); window[name].removeItem('__t'); }
    catch {
      const mem = {};
      const store = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
      try { Object.defineProperty(window, name, { value: store, configurable: true }); } catch {}
    }
  }

  // ---------- a tiny CommonJS loader for the server modules ----------
  let handler = null;
  const builtins = {
    http: { createServer: h => { handler = h; return { listen() {} }; } },
    fs: { readFile: (f, cb) => cb(new Error('no files here')), readFileSync: () => { throw new Error('no files here'); }, writeFile() {} },
    path: { join: (...a) => a.join('/'), normalize: x => x, extname: x => (x.match(/\.[^./]*$/) || [''])[0] },
    crypto: {
      randomInt: (a, b) => { if (b === undefined) { b = a; a = 0; } const u = new Uint32Array(1); crypto.getRandomValues(u); return a + (u[0] % (b - a)); },
      randomUUID: () => (crypto.randomUUID ? crypto.randomUUID() : 'p' + Math.random().toString(36).slice(2) + Date.now().toString(36)),
    },
  };
  const cache = {};
  const fakeProcess = { env: { ANSWERS_LINEUP: window.PRACTICE_LINEUP, ANSWERS_WEEK: String(window.PRACTICE_WEEK) } };
  const fakeSetInterval = (fn, ms) => { const id = setInterval(fn, ms); return { unref() {}, id }; };
  function load(name) {
    const key = name.replace(/^\.\//, '').replace(/\.js$/, '');
    if (builtins[key]) return builtins[key];
    if (cache[key]) return cache[key].exports;
    const src = window.PRACTICE_MODULES[key];
    if (!src) throw new Error('Practice mode has no module ' + name);
    const module = { exports: {} };
    cache[key] = module;
    src(module, module.exports, load, fakeProcess, fakeSetInterval);
    return module.exports;
  }
  const engine = load('server');
  window.PracticeEngine = { engine, load };

  // ---------- fake requests ----------
  function fakeReq(method, url, body) {
    const listeners = {};
    return {
      method, url, headers: {},
      on(evt, cb) { (listeners[evt] = listeners[evt] || []).push(cb); if (evt === 'end') setTimeout(() => { (listeners.data || []).forEach(f => f(body || '')); cb(); }, 0); return this; },
      emit(evt) { (listeners[evt] || []).forEach(f => f()); },
      destroy() {},
    };
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const model = /([\w-]+\.bin)$/.exec(url);
    if (model && window.PRACTICE_MODELS && window.PRACTICE_MODELS[model[1]]) {
      const bytes = Uint8Array.from(atob(window.PRACTICE_MODELS[model[1]]), c => c.charCodeAt(0));
      return Promise.resolve(new Response(bytes, { status: 200, headers: { 'Content-Type': 'application/octet-stream' } }));
    }
    if (!url.startsWith('/api/')) return realFetch(input, init);
    return new Promise(resolve => {
      const res = {
        status: 200,
        writeHead(status) { this.status = status; },
        write() {},
        end(body) { resolve(new Response(body || '', { status: this.status, headers: { 'Content-Type': 'application/json' } })); },
      };
      handler(fakeReq(init.method || 'GET', url, init.body), res);
    });
  };

  // Live updates: the server writes "data: {...}\n\n" to a stream; hand each one to onmessage.
  class FakeEventSource {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.onmessage = null;
      this.onerror = null;
      const self = this;
      this._req = fakeReq('GET', url);
      const res = {
        writeHead(status) { self.status = status; self.readyState = status === 200 ? 1 : 2; },
        write(chunk) {
          const m = /^data: (.*)\n\n$/s.exec(chunk);
          if (m && self.onmessage) setTimeout(() => self.onmessage({ data: m[1] }), 0);
        },
        end() { self.readyState = 2; setTimeout(() => self.onerror && self.onerror(new Event('error')), 0); },
      };
      setTimeout(() => handler(this._req, res), 0);
    }
    close() { if (this.readyState !== 2) { this.readyState = 2; this._req.emit('close'); } }
  }
  FakeEventSource.CONNECTING = 0; FakeEventSource.OPEN = 1; FakeEventSource.CLOSED = 2;
  window.EventSource = FakeEventSource;

  // Face Mash photos are built into the page.
  window.addEventListener('DOMContentLoaded', () => {
    if (!window.A) return;
    A.faceSrc = (n, w) => {
      const room = engine.rooms.get(A.state.code);
      const person = room.round.pairs[n][w];
      return window.PRACTICE_FACES[person.wiki].data;
    };
  });
})();
