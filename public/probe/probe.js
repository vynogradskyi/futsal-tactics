// Futsal device probe: SP-0 / AC-CAP-1, SP-2 (touch drag), SP-3 (image encode), GIF timing micro-benchmark.
// One file, no dependencies, no build, no network requests. Results go into a plain-text report.
'use strict';

const $ = (id) => document.getElementById(id);
const ORDER = ['Errors', 'Environment', 'Viewport', 'Input', 'Workers', 'Images', 'ImageBitmap',
  'Sharing', 'Storage', 'Memory', 'Touch drag', 'GIF bench'];
const REP = new Map();
let renderTimer = 0;

function put(sec, key, val) {
  REP.set(sec + '\t' + key, String(val));
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 60);
}
function render() {
  const lines = ['FUTSAL DEVICE PROBE v1   ' + new Date().toISOString(), 'page: ' + location.protocol + '//' + (location.host || '(file)')];
  for (const sec of ORDER) {
    const rows = [...REP].filter(([k]) => k.startsWith(sec + '\t'));
    if (!rows.length) continue;
    lines.push('', '== ' + sec + ' ==');
    for (const [k, v] of rows) lines.push(k.split('\t')[1] + ': ' + v);
  }
  const ta = $('report');
  ta.value = lines.join('\n');
  ta.textContent = ta.value;
}
const yn = (b) => (b ? 'yes' : 'NO');
const kb = (n) => (n / 1024).toFixed(1) + ' KB';
const errStr = (e) => (e && e.name ? e.name + (e.message ? ': ' + e.message : '') : String(e));

window.addEventListener('error', (e) => put('Errors', 'error ' + REP.size, (e.message || 'error') + ' @' + (e.lineno || '?')));
window.addEventListener('unhandledrejection', (e) => put('Errors', 'rejection ' + REP.size, errStr(e.reason)));

// ---------------------------------------------------------------- environment
function env() {
  const E = 'Environment', ua = navigator.userAgent;
  put(E, 'userAgent', ua);
  const mobile = ua.match(/\((iPhone|iPad|iPod)[^)]*?OS (\d+)[_.](\d+)/);
  const safari = (ua.match(/Version\/([\d.]+)/) || [])[1];
  const mac = /Macintosh/.test(ua), tp = navigator.maxTouchPoints || 0;
  let dev = 'unknown';
  if (mobile) dev = mobile[1] + ' (mobile UA), "OS" in UA = ' + mobile[2] + '.' + mobile[3];
  else if (mac && tp > 1) dev = 'iPad with iPadOS desktop-class (Mac) UA: Mac UA + maxTouchPoints ' + tp;
  else if (mac) dev = 'Mac (no touch points)';
  put(E, 'device guess from UA', dev);
  put(E, 'Safari version token (Version/x)', safari || 'none (Chrome/Firefox-on-iOS/in-app webview/non-Safari)');
  const tokens = ['CriOS', 'FxiOS', 'EdgiOS', 'Telegram', 'Chrome/', 'Firefox/'].filter((t) => ua.includes(t));
  put(E, 'other UA tokens', tokens.join(', ') || 'none');
  put(E, 'has "Safari/" token', yn(/Safari\//.test(ua)) + ' (a mobile UA without it suggests an in-app webview)');
  put(E, 'caveats', 'UA is a hint. iPadOS 13+ sends a Mac UA by default. Version/x is the Safari version (same major as iPadOS/iOS, to my knowledge). ' +
    'The "OS x_y" in a mobile UA may be frozen by newer Safari and not equal the real iOS. Read the true iPadOS version and Model Name in Settings > General > About.');
  put(E, 'navigator.platform / vendor', navigator.platform + ' / ' + navigator.vendor);
  put(E, 'userAgentData (Chromium only)', navigator.userAgentData ? JSON.stringify(navigator.userAgentData.brands) : 'absent (expected in Safari)');
  put(E, 'standalone (Home Screen app)', navigator.standalone === undefined ? 'n/a' : navigator.standalone);
  put(E, 'isSecureContext', yn(isSecureContext) + ' (plain http on the LAN: no service worker, share, clipboard)');
  put(E, 'serviceWorker in navigator', yn('serviceWorker' in navigator) + ' (registration itself not tested here)');
  put(E, 'language / hardwareConcurrency / deviceMemory', navigator.language + ' / ' + navigator.hardwareConcurrency + ' / ' + (navigator.deviceMemory || 'n/a'));
}

function measureViewport() {
  const V = 'Viewport', vv = window.visualViewport;
  put(V, 'innerWidth x innerHeight', innerWidth + ' x ' + innerHeight);
  put(V, 'visualViewport w x h, scale, offset', vv ? vv.width.toFixed(1) + ' x ' + vv.height.toFixed(1) + ', scale ' + vv.scale + ', offset ' + vv.offsetLeft + ',' + vv.offsetTop : 'ABSENT');
  put(V, 'devicePixelRatio', devicePixelRatio);
  put(V, 'screen w x h / avail', screen.width + ' x ' + screen.height + ' / ' + screen.availWidth + ' x ' + screen.availHeight);
  put(V, 'orientation', (screen.orientation ? screen.orientation.type + ' ' + screen.orientation.angle : 'screen.orientation absent') +
    '; media: ' + (matchMedia('(orientation: portrait)').matches ? 'portrait' : 'landscape'));
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(d);
  const cs = getComputedStyle(d);
  put(V, 'safe-area insets T R B L (env)', [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].join(' '));
  d.remove();
}

function input() {
  const I = 'Input';
  put(I, 'PointerEvent', yn('PointerEvent' in window));
  put(I, 'maxTouchPoints', navigator.maxTouchPoints);
  put(I, 'ontouchstart in window', yn('ontouchstart' in window));
  put(I, 'media pointer / any-pointer / hover', ['(pointer: coarse)', '(pointer: fine)', '(any-pointer: fine)', '(any-pointer: coarse)', '(hover: none)', '(hover: hover)']
    .map((q) => q + '=' + matchMedia(q).matches).join(' '));
  put(I, 'getCoalescedEvents', yn(window.PointerEvent && 'getCoalescedEvents' in PointerEvent.prototype));
  put(I, 'CSS touch-action: none / overscroll-behavior', yn(CSS.supports('touch-action', 'none')) + ' / ' + yn(CSS.supports('overscroll-behavior', 'none')));
  put(I, 'pointerType seen in touch test', 'none yet (use the touch area)');
}

// ---------------------------------------------------------------- workers
function runWorker(src, type, ms) {
  return new Promise((resolve) => {
    let w, url;
    const done = (v) => { clearTimeout(t); try { w && w.terminate(); } catch (e) { /* ignore */ } url && URL.revokeObjectURL(url); resolve(v); };
    const t = setTimeout(() => done({ error: 'timeout ' + ms + ' ms (no message from worker)' }), ms);
    try {
      url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      w = new Worker(url, { type });
      w.onmessage = (e) => done(e.data);
      w.onerror = (e) => done({ error: 'worker error: ' + (e.message || '(no message; script failed to start)') });
    } catch (e) { done({ error: errStr(e) }); }
  });
}

const CLASSIC_SRC = [
  'const o = {};',
  'o["typeof OffscreenCanvas"] = typeof OffscreenCanvas;',
  'o["typeof FontFace"] = typeof FontFace; o["typeof self.fonts"] = typeof self.fonts;',
  'o["typeof createImageBitmap"] = typeof createImageBitmap;',
  '(async () => {',
  '  try {',
  '    const c = new OffscreenCanvas(64, 32), x = c.getContext("2d");',
  '    o["2d context"] = !!x;',
  '    if (x) {',
  '      x.fillStyle = "#fc0"; x.fillRect(0, 0, 64, 32); x.font = "14px sans-serif"; x.fillText("A\\u044f", 4, 20);',
  '      o["fillText + measureText width"] = x.measureText("A\\u044f").width.toFixed(1);',
  '      for (const t of ["image/png", "image/webp"]) {',
  '        try { const b = await c.convertToBlob({ type: t }); o["convertToBlob " + t] = "got " + b.type + ", " + b.size + " bytes"; }',
  '        catch (e) { o["convertToBlob " + t] = "ERROR " + e.name; }',
  '      }',
  '    }',
  '  } catch (e) { o["OffscreenCanvas use"] = "ERROR " + e.name + ": " + e.message; }',
  '  try {',
  '    const f = new FontFace("ProbeF", "local(\\"Helvetica\\")"); o["FontFace construct"] = "ok";',
  '    try { await f.load(); self.fonts.add(f); o["FontFace local(Helvetica) load+add"] = "ok"; }',
  '    catch (e) { o["FontFace local(Helvetica) load+add"] = "ERROR " + e.name + " (inconclusive: the probe bundles no font file)"; }',
  '  } catch (e) { o["FontFace construct"] = "ERROR " + e.name; }',
  '  postMessage(o);',
  '})();',
].join('\n');

async function workers() {
  const W = 'Workers';
  put(W, 'typeof Worker (main)', typeof Worker);
  const a = await runWorker(CLASSIC_SRC, 'classic', 5000);
  for (const k in a) put(W, 'classic worker: ' + k, a[k]);
  const m = await runWorker('export {}; postMessage({ ok: "module worker started" });', 'module', 5000);
  let recognised = false;
  try { const w = new Worker(URL.createObjectURL(new Blob([''])), { get type() { recognised = true; return 'classic'; } }); w.terminate(); } catch (e) { /* ignore */ }
  put(W, 'module Worker option recognised (feature detect)', yn(recognised));
  put(W, 'module worker actually started (blob: URL)', (m.ok || m.error) + (location.protocol === 'file:' ? '  (file:// has an opaque origin: a failure here is NOT conclusive, retest over http://)' : ''));
  put(W, 'note', 'Workers are started from blob: URLs so the page works from file://. The real app serves worker files from its own origin; behaviour can differ.');
}

let ticker = null;
const visLog = [];
document.addEventListener('visibilitychange', () => {
  visLog.push(document.visibilityState + '@' + new Date().toISOString().slice(11, 19));
  put('Workers', 'visibility changes', visLog.join(' '));
});
function tickStart() {
  if (ticker) ticker.terminate();
  const src = 'let last = performance.now(), max = 0, n = 0, t0 = last;' +
    'setInterval(() => { const now = performance.now(); max = Math.max(max, now - last); last = now; n++; }, 100);' +
    'onmessage = () => postMessage({ n, max: Math.round(max), elapsed: Math.round(performance.now() - t0) });';
  const url = URL.createObjectURL(new Blob([src]));
  ticker = new Worker(url);
  URL.revokeObjectURL(url);
  put('Workers', 'ticker', 'started ' + new Date().toISOString().slice(11, 19) + '; leave the page for 20 s and come back');
}
function tickRead() {
  if (!ticker) return put('Workers', 'ticker', 'not started');
  ticker.onmessage = (e) => {
    const { n, max, elapsed } = e.data;
    put('Workers', 'ticker result', n + ' ticks in ' + elapsed + ' ms (expected about ' + Math.round(elapsed / 100) + '), longest gap ' + max + ' ms. ' +
      (max > 1000 ? 'WORKER WAS SUSPENDED while the page was hidden.' : 'Worker kept running.'));
  };
  ticker.postMessage(1);
}

// ---------------------------------------------------------------- images (SP-3)
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function photoLike() {
  const c = mkCanvas(128, 128), x = c.getContext('2d');
  let s = 12345;
  const r = () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
  const g = x.createLinearGradient(0, 0, 128, 128);
  g.addColorStop(0, '#335a8c'); g.addColorStop(0.5, '#c9a27a'); g.addColorStop(1, '#2d3b2a');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 120; i++) {
    x.fillStyle = 'hsla(' + ((r() * 360) | 0) + ',' + ((30 + r() * 40) | 0) + '%,' + ((25 + r() * 50) | 0) + '%,' + (0.15 + r() * 0.3) + ')';
    x.beginPath(); x.arc(r() * 128, r() * 128, 4 + r() * 28, 0, 7); x.fill();
  }
  const d = x.getImageData(0, 0, 128, 128);
  for (let i = 0; i < d.data.length; i += 4) { const n = (r() - 0.5) * 16; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
  x.putImageData(d, 0, 0);
  return c;
}
function stickerLike() {
  const c = mkCanvas(128, 128), x = c.getContext('2d');
  x.fillStyle = '#e53935'; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? 14 : 34; x.lineTo(64 + rr * Math.cos(a), 64 + rr * Math.sin(a)); }
  x.fill();
  return c;
}
const toBlob = (c, type, q) => new Promise((res) => c.toBlob(res, type, q));

async function images() {
  const I = 'Images';
  for (const [name, c] of [['photo-like (synthetic, opaque)', photoLike()], ['sticker-like (flat, transparent corners)', stickerLike()]]) {
    for (const [type, q] of [['image/webp', 0.8], ['image/jpeg', 0.8], ['image/png']]) {
      try {
        const b = await toBlob(c, type, q);
        if (!b) { put(I, name + ' ' + type, 'toBlob returned null'); continue; }
        const b64 = 4 * Math.ceil(b.size / 3) + ('data:' + b.type + ';base64,').length;
        const fb = b.type !== type ? '  <-- FELL BACK, requested ' + type : '';
        put(I, name + ' ' + type, 'got ' + b.type + ', ' + kb(b.size) + ' (' + b.size + ' B), base64 data URL ' + b64 + ' chars of 60000 limit' + fb);
      } catch (e) { put(I, name + ' ' + type, 'ERROR ' + errStr(e)); }
    }
  }
  put(I, 'toDataURL("image/webp") prefix', stickerLike().toDataURL('image/webp').slice(0, 24));
  put(I, 'note', 'JPEG has no alpha: transparent sticker areas become black. Synthetic images; real photo sizes will differ. The size table is about the encoder, not about visual quality.');
  const webp = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
  await new Promise((res) => {
    const im = new Image();
    im.onload = () => { put(I, 'decode tiny 1x1 WebP (<img>)', 'ok ' + im.naturalWidth + 'x' + im.naturalHeight); res(); };
    im.onerror = () => { put(I, 'decode tiny 1x1 WebP (<img>)', 'FAILED (or the embedded sample is wrong)'); res(); };
    im.src = webp;
  });
}

async function bitmaps() {
  const B = 'ImageBitmap', c = photoLike();
  put(B, 'typeof createImageBitmap', typeof createImageBitmap);
  if (typeof createImageBitmap !== 'function') return;
  const png = await toBlob(c, 'image/png');
  const cases = [
    ['canvas, no options', c, undefined],
    ['canvas, resize 64x64 high', c, { resizeWidth: 64, resizeHeight: 64, resizeQuality: 'high' }],
    ['PNG blob, resize 64x64 high', png, { resizeWidth: 64, resizeHeight: 64, resizeQuality: 'high' }],
    ['PNG blob, imageOrientation from-image', png, { imageOrientation: 'from-image' }],
    ['PNG blob, premultiplyAlpha none', png, { premultiplyAlpha: 'none' }],
    ['PNG blob, colorSpaceConversion none', png, { colorSpaceConversion: 'none' }],
  ];
  for (const [label, src, opt] of cases) {
    try {
      const bm = opt ? await createImageBitmap(src, opt) : await createImageBitmap(src);
      const want = opt && opt.resizeWidth ? (bm.width === 64 && bm.height === 64 ? ' (resize honoured)' : '  <-- resize IGNORED') : '';
      put(B, label, 'ok ' + bm.width + 'x' + bm.height + want);
      bm.close && bm.close();
    } catch (e) { put(B, label, 'ERROR ' + errStr(e)); }
  }
}

// ---------------------------------------------------------------- sharing
function sharing() {
  const S = 'Sharing';
  put(S, 'navigator.share', yn(navigator.share));
  put(S, 'navigator.canShare', yn(navigator.canShare));
  for (const [n, t] of [['probe.gif', 'image/gif'], ['probe.png', 'image/png']]) {
    try { put(S, 'canShare({files:[' + t + ']})', navigator.canShare ? yn(navigator.canShare({ files: [new File(['x'], n, { type: t })] })) : 'n/a'); }
    catch (e) { put(S, 'canShare({files:[' + t + ']})', 'ERROR ' + errStr(e)); }
  }
  put(S, 'navigator.clipboard.writeText', yn(navigator.clipboard && navigator.clipboard.writeText));
  put(S, 'a[download] supported (attribute)', yn('download' in document.createElement('a')));
}

// ---------------------------------------------------------------- storage
async function storageAuto() {
  const S = 'Storage';
  if (!navigator.storage) return put(S, 'navigator.storage', 'ABSENT');
  try { const e = await navigator.storage.estimate(); put(S, 'estimate() before', 'usage ' + kb(e.usage || 0) + ', quota ' + (e.quota ? (e.quota / 1048576).toFixed(0) + ' MB' : 'n/a')); }
  catch (e) { put(S, 'estimate()', 'ERROR ' + errStr(e)); }
  try { put(S, 'persisted() before', navigator.storage.persisted ? await navigator.storage.persisted() : 'n/a'); } catch (e) { put(S, 'persisted()', errStr(e)); }
  put(S, 'localStorage / indexedDB present', yn(window.localStorage) + ' / ' + yn(window.indexedDB));
}

async function storageTests() {
  const S = 'Storage';
  try {
    put(S, 'persist() result', navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : 'persist() absent');
    put(S, 'persisted() after', navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : 'n/a');
  } catch (e) { put(S, 'persist()', 'ERROR ' + errStr(e)); }
  // localStorage: 100 KB chunks, cap 10 MB, cleaned up afterwards.
  const chunk = 'x'.repeat(100 * 1024);
  let n = 0, why = 'reached the 10 MB cap without error';
  try { for (; n < 100; n++) localStorage.setItem('probe.fill.' + n, chunk); } catch (e) { why = errStr(e); }
  for (let i = 0; i <= n; i++) localStorage.removeItem('probe.fill.' + i);
  put(S, 'localStorage fill test', n * 100 + ' KB of characters accepted; stopped: ' + why);
  // IndexedDB: 1 MB chunks, cap 32 MB, database deleted afterwards.
  let db, written = 0, idbWhy = 'reached the 32 MB cap without error';
  try {
    db = await new Promise((res, rej) => {
      const rq = indexedDB.open('probe-quota', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('c');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
      rq.onblocked = () => rej(new Error('blocked'));
    });
    for (; written < 32; written++) {
      await new Promise((res, rej) => {
        const tx = db.transaction('c', 'readwrite');
        tx.objectStore('c').put(new Uint8Array(1048576), 'k' + written);
        tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error || new Error('aborted'));
      });
    }
  } catch (e) { idbWhy = errStr(e); }
  if (db) db.close();
  try { indexedDB.deleteDatabase('probe-quota'); } catch (e) { /* ignore */ }
  put(S, 'IndexedDB fill test', written + ' MB accepted; stopped: ' + idbWhy);
  try { const e = await navigator.storage.estimate(); put(S, 'estimate() after', 'usage ' + kb(e.usage || 0) + ', quota ' + (e.quota ? (e.quota / 1048576).toFixed(0) + ' MB' : 'n/a')); } catch (e) { /* ignore */ }
  put(S, 'note', 'Eviction after 7 days without a visit cannot be tested here. Quota numbers in Safari are estimates.');
}

// ---------------------------------------------------------------- canvas memory ceiling
async function memProbe() {
  const M = 'Memory', keep = [];
  const step = (s) => localStorage.setItem('probe.step', s);
  const alloc = (n) => {
    const c = mkCanvas(n, n), x = c.getContext('2d');
    if (!x) throw new Error('getContext returned null');
    x.fillStyle = '#f00'; x.fillRect(n - 2, n - 2, 2, 2);
    if (x.getImageData(n - 1, n - 1, 1, 1).data[0] !== 255) throw new Error('pixel readback wrong (backing store not allocated)');
    return c;
  };
  put(M, 'probe', 'running (a crash or reload during this run shows up in the next report as PREVIOUS RUN DID NOT FINISH)');
  let single = 0;
  for (const n of [1024, 2048, 4096]) {
    step('single ' + n + 'x' + n);
    try { const c = alloc(n); c.width = c.height = 0; single = n; } catch (e) { put(M, 'single canvas ' + n + 'x' + n, 'FAILED ' + errStr(e)); break; }
    await new Promise((r) => setTimeout(r, 50));
  }
  put(M, 'largest single square canvas OK (cap 4096)', single || 'none');
  let held = 0;
  for (let i = 1; i <= 8; i++) {
    step('cumulative ' + i + ' x 2048x2048 (' + i * 16 + ' MB)');
    try { keep.push(alloc(2048)); held = i; } catch (e) { put(M, 'cumulative 2048x2048 stopped at ' + i, errStr(e)); break; }
    await new Promise((r) => setTimeout(r, 50));
  }
  put(M, 'simultaneous 2048x2048 canvases OK (cap 8 = 128 MB RGBA)', held);
  for (const c of keep) c.width = c.height = 0;
  localStorage.removeItem('probe.step');
  put(M, 'probe', 'finished. Not measured: real device RAM, GIF export memory, behaviour of getImageData on large frames.');
}

// ---------------------------------------------------------------- GIF micro-benchmark
// Self-contained functions below are also copied into a Worker with Function.toString(): keep them free of outside references.
// <lzw>
function lzwEncode(px, minCode) {
  const clear = 1 << minCode, eoi = clear + 1, HS = 8192;
  const hk = new Int32Array(HS).fill(-1), hc = new Int32Array(HS);
  const out = new Uint8Array(px.length * 2 + 1024);
  let o = 0, acc = 0, nb = 0, size = minCode + 1, next = eoi + 1;
  const emit = (c) => { acc |= c << nb; nb += size; while (nb >= 8) { out[o++] = acc & 255; acc >>>= 8; nb -= 8; } };
  emit(clear);
  let cur = px[0];
  for (let i = 1; i < px.length; i++) {
    const k = px[i], key = (cur << 8) | k;
    let h = Math.imul(key, 2654435761) >>> 19;
    while (hk[h] !== -1 && hk[h] !== key) h = (h + 1) & (HS - 1);
    if (hk[h] === key) { cur = hc[h]; continue; }
    emit(cur);
    if (next < 4096) {
      if (next === (1 << size) && size < 12) size++;
      hk[h] = key; hc[h] = next++;
    } else {
      emit(clear); hk.fill(-1); size = minCode + 1; next = eoi + 1;
    }
    cur = k;
  }
  emit(cur);
  if (next < 4096 && next === (1 << size) && size < 12) size++;
  emit(eoi);
  if (nb > 0) out[o++] = acc & 255;
  return out.subarray(0, o);
}
// </lzw>
function gifHead(w, h) {
  const b = [71, 73, 70, 56, 57, 97, w & 255, w >> 8, h & 255, h >> 8, 0xf7, 0, 0];
  for (let i = 0; i < 256; i++) { b.push(Math.round(((i >> 5) & 7) * 255 / 7), Math.round(((i >> 2) & 7) * 255 / 7), Math.round((i & 3) * 255 / 3)); }
  b.push(0x21, 0xff, 11, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1, 0, 0, 0);
  return new Uint8Array(b);
}
function gifFrame(idx, w, h, delayCs) {
  const z = lzwEncode(idx, 8), nBlocks = Math.ceil(z.length / 255);
  const out = new Uint8Array(8 + 10 + 1 + z.length + nBlocks + 1);
  out.set([0x21, 0xf9, 4, 0, delayCs & 255, delayCs >> 8, 0, 0, 0x2c, 0, 0, 0, 0, w & 255, w >> 8, h & 255, h >> 8, 0, 8]);
  let o = 19;
  for (let p = 0; p < z.length; p += 255) { const n = Math.min(255, z.length - p); out[o++] = n; out.set(z.subarray(p, p + n), o); o += n; }
  return out;
}
function toIndices(d, out) { // fixed RGB332 palette, no dithering: crude on purpose, only for timing
  for (let p = 0, q = 0; p < out.length; p++, q += 4) out[p] = (d[q] & 0xe0) | ((d[q + 1] >> 3) & 0x1c) | (d[q + 2] >> 6);
}
function benchDraw(ctx, i, n) {
  const t = i / n;
  ctx.fillStyle = '#2f7d3a'; ctx.fillRect(0, 0, 640, 320);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(10, 10, 620, 300);
  ctx.beginPath(); ctx.moveTo(320, 10); ctx.lineTo(320, 310); ctx.stroke();
  ctx.beginPath(); ctx.arc(320, 160, 40, 0, 6.2832); ctx.stroke();
  for (let p = 0; p < 11; p++) {
    const a = t * 6.2832 + p, x = 60 + (p % 6) * 100 + 40 * Math.sin(a), y = 50 + ((p * 37) % 5) * 55 + 25 * Math.cos(a);
    ctx.fillStyle = p < 5 ? '#1e63d6' : p < 10 ? '#d63a1e' : '#ffd400';
    ctx.beginPath(); ctx.arc(x, y, p === 10 ? 8 : 15, 0, 6.2832); ctx.fill();
  }
  ctx.fillStyle = '#16202a'; ctx.fillRect(0, 320, 640, 58);
  ctx.fillStyle = '#fff'; ctx.font = '20px sans-serif'; ctx.fillText('Step ' + ((i % 30) + 1) + '  \u0410\u0442\u0430\u043a\u0430 \u0447\u0435\u0440\u0435\u0437 \u0444\u043b\u0430\u043d\u0433', 12, 355);
}
function benchFrame(ctx, i, n, idx, st, parts) {
  const t0 = performance.now();
  benchDraw(ctx, i, n); const t1 = performance.now();
  const d = ctx.getImageData(0, 0, 640, 378).data; const t2 = performance.now();
  toIndices(d, idx); const t3 = performance.now();
  const f = gifFrame(idx, 640, 378, 10); const t4 = performance.now();
  st.draw += t1 - t0; st.read += t2 - t1; st.map += t3 - t2; st.lzw += t4 - t3; st.bytes += f.length; st.worst = Math.max(st.worst, t4 - t0);
  parts.push(f);
}
function newStats() { return { draw: 0, read: 0, map: 0, lzw: 0, bytes: 0, worst: 0 }; }

let lastGif = null;
async function gifBench(useWorker) {
  const G = 'GIF bench', mode = useWorker ? 'worker' : 'main', n = +$('gifN').value;
  put(G, mode + ' run', 'running ' + n + ' frames of 640x378 ...');
  let last = performance.now(), maxGap = 0, alive = true;
  (function mon() { const now = performance.now(); maxGap = Math.max(maxGap, now - last); last = now; if (alive) requestAnimationFrame(mon); })();
  const wall0 = performance.now();
  let st, parts;
  try {
    if (useWorker) {
      if (typeof OffscreenCanvas === 'undefined') throw new Error('OffscreenCanvas not available in this browser');
      const src = [benchDraw, toIndices, lzwEncode, gifFrame, benchFrame, newStats].map((f) => f.toString()).join('\n') + '\n' +
        'onmessage = (e) => { const n = e.data, c = new OffscreenCanvas(640, 378), ctx = c.getContext("2d", { willReadFrequently: true }),' +
        ' idx = new Uint8Array(640 * 378), st = newStats(), parts = [];' +
        ' for (let i = 0; i < n; i++) benchFrame(ctx, i, n, idx, st, parts);' +
        ' postMessage({ st, parts }); };';
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const w = new Worker(url);
      const res = await new Promise((ok, no) => { w.onmessage = (e) => ok(e.data); w.onerror = (e) => no(new Error(e.message || 'worker failed')); w.postMessage(n); });
      w.terminate(); URL.revokeObjectURL(url);
      st = res.st; parts = res.parts;
    } else {
      const c = mkCanvas(640, 378), ctx = c.getContext('2d', { willReadFrequently: true }), idx = new Uint8Array(640 * 378);
      st = newStats(); parts = [];
      for (let i = 0; i < n; i++) { benchFrame(ctx, i, n, idx, st, parts); await new Promise((r) => setTimeout(r, 0)); }
    }
  } catch (e) { alive = false; return put(G, mode + ' run', 'FAILED ' + errStr(e)); }
  alive = false;
  const wall = performance.now() - wall0, sum = st.draw + st.read + st.map + st.lzw;
  lastGif = new Blob([gifHead(640, 378), ...parts, new Uint8Array([0x3b])], { type: 'image/gif' });
  const f1 = (v) => v.toFixed(0);
  put(G, mode + ' run', n + ' frames, wall ' + f1(wall) + ' ms, CPU sum ' + f1(sum) + ' ms (draw ' + f1(st.draw) + ', getImageData ' + f1(st.read) +
    ', palette map ' + f1(st.map) + ', LZW ' + f1(st.lzw) + ')');
  put(G, mode + ' per frame', (sum / n).toFixed(1) + ' ms average, slowest frame ' + st.worst.toFixed(0) + ' ms');
  put(G, mode + ' main-thread longest rAF gap', f1(maxGap) + ' ms (' + (useWorker ? 'should stay near 16 ms if the Worker really keeps the page free' : 'includes the whole frame work; compare with the 100 ms budget') + ')');
  put(G, mode + ' file size (full frames, NO delta)', kb(lastGif.size) + ' for ' + n + ' frames, ' + kb(st.bytes / n) + ' per frame');
  put(G, mode + ' extrapolation', 'CPU for 330 frames (about 30 steps at 11n+1) = ' + ((sum / n) * 330 / 1000).toFixed(1) + ' s; for 430 frames (39 steps) = ' + ((sum / n) * 430 / 1000).toFixed(1) + ' s');
  put(G, 'what this measures', 'Synthetic flat-colour court with 11 moving circles and a Cyrillic caption; per frame: Canvas2D draw, getImageData, fixed RGB332 palette map, real GIF LZW encode of the FULL frame. ' +
    'It does NOT do inter-frame diff, median-cut palette, photos, or the real scene builder; sizes are therefore pessimistic for flat content, times are the order of magnitude of per-frame cost only. Not the SP-1 verdict.');
  showGif(lastGif, 'bench GIF');
}
function showGif(blob, label) {
  const im = new Image(), url = URL.createObjectURL(blob);
  im.onload = () => put('GIF bench', label + ' decoded by <img>', 'ok ' + im.naturalWidth + 'x' + im.naturalHeight + ' (shown below; long-press it to test "save image")');
  im.onerror = () => put('GIF bench', label + ' decoded by <img>', 'FAILED to decode');
  im.src = url;
  const box = $('thumbs'); box.textContent = ''; box.appendChild(im);
}
function testGif() {
  if (lastGif) return lastGif;
  const idx = new Uint8Array(64 * 64);
  for (let i = 0; i < idx.length; i++) idx[i] = ((i & 63) * 4) & 255;
  return new Blob([gifHead(64, 64), gifFrame(idx, 64, 64, 10), new Uint8Array([0x3b])], { type: 'image/gif' });
}
function download() {
  const blob = testGif(), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'probe.gif';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  put('Sharing', 'a[download] click', 'dispatched with ' + kb(blob.size) + ' GIF at ' + new Date().toISOString().slice(11, 19) + '. Tell the developer whether a file appeared in Downloads/Files and whether it can be saved to Photos.');
  showGif(blob, 'download GIF');
}
async function share() {
  const blob = testGif(), f = new File([blob], 'probe.gif', { type: 'image/gif' });
  if (!navigator.share) return put('Sharing', 'share() with file', 'navigator.share absent');
  try { await navigator.share({ files: [f], title: 'probe' }); put('Sharing', 'share() with file', 'resolved (sheet was used or completed)'); }
  catch (e) { put('Sharing', 'share() with file', 'rejected: ' + errStr(e) + (e.name === 'AbortError' ? ' (you cancelled the sheet: not an error)' : '')); }
}

// ---------------------------------------------------------------- touch drag test (SP-2)
function initTouch() {
  const T = 'Touch drag', svg = $('court'), NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); svg.appendChild(e); return e; };
  const line = { fill: 'none', stroke: '#fff', 'stroke-width': 1.5 };
  mk('rect', { x: 20, y: 20, width: 400, height: 200, ...line });
  mk('line', { x1: 220, y1: 20, x2: 220, y2: 220, ...line });
  mk('circle', { cx: 220, cy: 120, r: 30, ...line });
  const start = [[30, 120], [100, 60], [100, 180], [170, 85], [170, 155], [410, 120], [340, 60], [340, 180], [270, 85], [270, 155], [220, 120]];
  const pcs = start.map(([x, y], i) => mk('circle', { cx: x, cy: y, r: i === 10 ? 7 : 11, fill: i < 5 ? '#2b6fe0' : i < 10 ? '#e04b2b' : '#ffd400', stroke: '#000', 'stroke-width': 1 }));
  const cnt = {}, types = new Set(), log = [];
  let drag = null, ignored = 0, scrolls = 0, gestures = 0, menus = 0, drops = 0, worstFps = 1e9;
  const note = (e, extra) => {
    log.push((performance.now() / 1000).toFixed(2) + ' ' + e.type + ' ' + e.pointerType + ' id' + e.pointerId + ' prim' + (e.isPrimary ? 1 : 0) + ' ' + (e.clientX | 0) + ',' + (e.clientY | 0) + (extra ? ' ' + extra : ''));
    if (log.length > 14) log.shift();
    $('log').textContent = log.join('\n');
  };
  const pt = (e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  const centre = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture']) {
    svg.addEventListener(t, (e) => {
      cnt[t] = (cnt[t] || 0) + 1; types.add(e.pointerType);
      if (t !== 'pointermove' || cnt[t] % 25 === 1) note(e);
      if (t === 'pointerdown') down(e);
      else if (t === 'pointermove') move(e);
      else if (t === 'pointerup') end(e, false);
      else if (t === 'pointercancel') end(e, true);
      summary();
    });
  }
  svg.addEventListener('gesturestart', () => { gestures++; summary(); });
  svg.addEventListener('contextmenu', () => { menus++; summary(); });
  window.addEventListener('scroll', () => { if (drag) scrolls++; });

  function down(e) {
    const el = e.target.closest && e.target.closest('circle');
    if (drag) { ignored++; return; }
    if (!el || !pcs.includes(el)) return;
    const p = pt(e), cx = +el.getAttribute('cx'), cy = +el.getAttribute('cy'), c = centre(el), vv = window.visualViewport;
    const centreOn = $('centerOn').checked;
    drag = { id: e.pointerId, el, gx: centreOn ? 0 : cx - p.x, gy: centreOn ? 0 : cy - p.y, sx: cx, sy: cy, off0: [c[0] - e.clientX, c[1] - e.clientY],
      dts: [], page: [scrollX, scrollY], scale: vv ? vv.scale : 1 };
    scrolls = 0;
    svg.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!drag) return;
    if (e.pointerId !== drag.id) { ignored++; return; }
    const p = pt(e);
    drag.el.setAttribute('cx', clamp(p.x + drag.gx, 0, 440));
    drag.el.setAttribute('cy', clamp(p.y + drag.gy, 0, 240));
  }
  function end(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (cancelled) { d.el.setAttribute('cx', d.sx); d.el.setAttribute('cy', d.sy); }
    else drops++;
    const c = centre(d.el), o1 = [c[0] - e.clientX, c[1] - e.clientY], vv = window.visualViewport;
    const ds = d.dts.filter((x) => x > 0), mean = ds.reduce((a, b) => a + b, 0) / (ds.length || 1), worst = Math.max(0, ...ds);
    if (ds.length > 5) worstFps = Math.min(worstFps, 1000 / worst);
    put(T, 'last drag', (cancelled ? 'CANCELLED (piece returned) ' : 'dropped ') + e.pointerType + ': offset piece-centre minus pointer at down ' + d.off0.map((v) => v.toFixed(1)).join(',') +
      ' px, at up ' + o1.map((v) => v.toFixed(1)).join(',') + ' px, drift ' + (o1[0] - d.off0[0]).toFixed(1) + ',' + (o1[1] - d.off0[1]).toFixed(1) +
      ' px (clamped drops at the court edge drift by design)');
    put(T, 'last drag frames', ds.length + ' rAF frames, mean ' + mean.toFixed(1) + ' ms (' + (1000 / mean).toFixed(0) + ' fps), worst frame ' + worst.toFixed(0) + ' ms; ' +
      (ds.filter((x) => x > 50).length) + ' frames over 50 ms');
    put(T, 'last drag page movement', 'scroll events ' + scrolls + ', scrollX/Y changed ' + yn(scrollX !== d.page[0] || scrollY !== d.page[1]) +
      ', visualViewport scale ' + d.scale + ' -> ' + (vv ? vv.scale : 'n/a') + (vv && vv.scale !== d.scale ? '  <-- PAGE ZOOMED' : ''));
  }
  function summary() {
    put(T, 'event counts', Object.keys(cnt).map((k) => k + '=' + cnt[k]).join(' '));
    put(T, 'pointerTypes seen', [...types].join(', '));
    put(T, 'drops / extra pointers ignored / contextmenu / gesturestart', drops + ' / ' + ignored + ' / ' + menus + ' / ' + gestures);
    put(T, 'worst fps over all drags', worstFps < 1e9 ? worstFps.toFixed(0) + ' (display refresh caps rAF: 60 or 120)' : 'no drag yet');
    put('Input', 'pointerType seen in touch test', [...types].join(', '));
  }
  // rAF loop: fps readout, per-frame times while dragging, optional load on the other pieces
  let frames = 0, t0 = performance.now(), prev = t0;
  (function loop(now) {
    frames++;
    if (drag) drag.dts.push(now - prev);
    prev = now;
    if ($('loadAll').checked) pcs.forEach((el, i) => {
      if (drag && drag.el === el) return;
      el.setAttribute('cx', start[i][0] + 12 * Math.sin(now / 400 + i)); el.setAttribute('cy', start[i][1] + 12 * Math.cos(now / 330 + i));
    });
    if (now - t0 >= 500) { $('fps').textContent = ((frames * 1000) / (now - t0)).toFixed(0) + ' fps (rAF)'; frames = 0; t0 = now; }
    requestAnimationFrame(loop);
  })(performance.now());
  put(T, 'instructions', 'drag pieces with finger, Pencil, mouse; try 2 fingers, edge drag, rotation. Results appear here.');
}

// ---------------------------------------------------------------- wiring
async function safe(name, fn) { try { await fn(); } catch (e) { put('Errors', name, errStr(e)); } }
async function auto() {
  $('status').textContent = 'running ...';
  await safe('env', env); await safe('viewport', measureViewport); await safe('input', input); await safe('sharing', sharing);
  await safe('storage', storageAuto); await safe('workers', workers); await safe('images', images); await safe('bitmaps', bitmaps);
  $('status').textContent = 'automatic checks done';
}
async function copyReport() {
  measureViewport(); render();
  const ta = $('report'), text = ta.value;
  try { await navigator.clipboard.writeText(text); $('status').textContent = 'copied'; return; } catch (e) { /* fall through */ }
  ta.focus(); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
  $('status').textContent = ok ? 'copied (fallback)' : 'text selected: long-press the text and choose Copy';
}

$('copy').onclick = copyReport;
$('again').onclick = auto;
$('btnStorage').onclick = () => safe('storageTests', storageTests);
$('btnMem').onclick = () => safe('memProbe', memProbe);
$('btnGifMain').onclick = () => safe('gifMain', () => gifBench(false));
$('btnGifWorker').onclick = () => safe('gifWorker', () => gifBench(true));
$('btnDl').onclick = () => safe('download', download);
$('btnShare').onclick = () => safe('share', share);
$('btnTickStart').onclick = () => safe('tickStart', tickStart);
$('btnTickRead').onclick = () => safe('tickRead', tickRead);
addEventListener('resize', measureViewport);
addEventListener('orientationchange', () => setTimeout(measureViewport, 300));
if (window.visualViewport) visualViewport.addEventListener('resize', measureViewport);

try {
  const prev = localStorage.getItem('probe.step');
  if (prev) { put('Memory', 'PREVIOUS RUN DID NOT FINISH (tab crashed or reloaded) at', prev); localStorage.removeItem('probe.step'); }
} catch (e) { /* localStorage unavailable */ }
safe('touch', initTouch);
auto();
