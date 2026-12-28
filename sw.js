/**
 * Eigo Quest — Service Worker（GitHub Pages / PWA オフライン対応）
 *
 * 同一オリジンのアプリ資産は「ネットワーク優先＋オフライン時はキャッシュ」戦略で配信します。
 * これにより、GitHub Pages 上で教科書データを更新した際に最新の内容が自動で反映されつつ、
 * オフライン環境でもインストール済みPWAとして問題なく動作します。
 */
const CACHE_NAME = 'eigo-quest-v37';

// コア資産のみプリキャッシュ（./images/bosses/*.webp は初回起動を重くしないため fetch ランタイムキャッシュでオンデマンド保存）
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './css/screens.css',
  './css/quiz.css',
  './css/effects.css',
  './css/modals.css',
  './css/battle-record.css',
  './css/theme-dark.css',
  './manifest.webmanifest',
  './data/chapters.js',
  './data/questions-bundle.js',
  './data/dungeons.js',
  './data/monsters.js',
  './js/theme-init.js',
  './js/storage-schema.js',
  './js/storage.js',
  './js/battle-stats.js',
  './js/firebase-config.js',
  './js/cloud-sync.js',
  './js/ranking.js',
  './js/question-bank.js',
  './js/grading.js',
  './js/audio.js',
  './js/battle-record-ui.js',
  './js/cloud-sync-ui.js',
  './js/quiz-session.js',
  './js/effects-ui.js',
  './js/screens-ui.js',
  './js/quiz-ui.js',
  './js/app.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return Response.error();
        })
      )
  );
});
