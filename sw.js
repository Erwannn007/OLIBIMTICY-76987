// Cache hors-ligne. Changer VERSION a chaque mise en ligne pour forcer la mise a jour.
const VERSION = 'olibimticy-v35';
const FILES = [
  './', 'index.html', 'css/style.css', 'manifest.webmanifest', 'assets/figure.glb', 'assets/weapons/fusil.glb', 'assets/weapons/pistolet.glb', 'assets/weapons/katana.glb', 'assets/weapons/zabuza.glb', 'assets/weapons/excalibur.glb', 'assets/weapons/chevalier.glb', 'assets/weapons/sniper.glb',
  'src/main.js', 'src/figure.js', 'src/look.js', 'src/world.js', 'src/input.js', 'src/pixel.js', 'src/creator.js', 'src/studio.js', 'src/anims.js', 'src/weapons.js', 'src/armory.js', 'src/combat.js', 'src/clothes.js',
  'lib/three/three.module.js', 'lib/three/three.core.js', 'lib/three/addons/loaders/GLTFLoader.js',
  'lib/three/addons/utils/SkeletonUtils.js', 'lib/three/addons/utils/BufferGeometryUtils.js',
  'icons/icon-192.png', 'icons/icon-512.png',
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// reseau d'abord (toujours la derniere version en ligne), cache si hors-ligne
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // no-cache : le navigateur redemande toujours au site si le fichier a change (sinon il garde ~10 min d'anciens fichiers)
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
    const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request)));
});
