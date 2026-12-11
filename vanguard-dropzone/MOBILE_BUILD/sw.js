'use strict';
const CACHE_NAME = 'vanguard-zero-mobile-v2';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './styles/main.css',
  './src/core/math.js',
  './src/core/save.js',
  './src/core/input.js',
  './src/audio/audio.js',
  './src/engine/textures.js',
  './src/engine/geometry.js',
  './src/engine/renderer.js',
  './src/world/terrain.js',
  './src/world/physics.js',
  './src/world/mapBuilder.js',
  './src/weapons/weaponData.js',
  './src/weapons/lootSystem.js',
  './src/entities/characterModel.js',
  './src/entities/combatant.js',
  './src/entities/vehicles.js',
  './src/entities/deployment.js',
  './src/entities/playerController.js',
  './src/ai/botBrain.js',
  './src/modes/safeZone.js',
  './src/modes/matchManager.js',
  './src/ui/uiManager.js',
  './src/game.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
