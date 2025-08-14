const CACHE = 'vaibwork-pro-v1';
const ASSETS = [
  './','./index.html','./styles.css','./app.js','./db.js','./pdf.js','./google.js','./whatsapp.js','./manifest.json',
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js'
];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => e.respondWith(caches.match(e.request).then(r=>r || fetch(e.request))));
