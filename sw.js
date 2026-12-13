const CACHE = 'mizan-v9';
const SHELL = ['./', './index.html', './src/styles.css', './src/app.js', './src/gaps.js', './src/templates.js',
  './src/lib/text.js', './src/glossary.js', './src/diff.js', './src/checklists.js', './src/lib/supabase.js', './src/lib/calc.js', './src/lib/forensics.js', './src/docscheck.js', './src/config.js', './src/extras.js', './src/rulesets.js', './src/ruleset-ui.js', './src/learn-data.js', './src/learn-ui.js', './src/report-template.js', './src/install.js', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // لا نخزّن طلبات Supabase
  e.respondWith(fetch(e.request).then((r) => {
    const copy = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request)));
});
