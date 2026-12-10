"use strict";
// 「りょうはしワード」の Service Worker。ホーム画面から開いたとき、オフラインでも遊べるようにする。
// VERSION の値は tools/build_dist.py が中身のハッシュで置き換える（版が変わると古いキャッシュは消える）。
// words.js・puzzles.js・hints.js・compound.js・jmdict_words.js と LICENSE-JMdict.txt も同じキャッシュに入れる。版は全部の中身から作るので、どれか1つが変わると
// 全部まとめて入れ替わる（古い words.js と新しい puzzles.js・hints.js が混ざらない）。
// このファイルは同じ場所・同じ名前で置き続けること（tools/運用メモ.md を参照）。
var VERSION = "0c217563eae5";
// scope（このサイトの範囲）を名前に入れる。同じオリジンの別の場所に置いた同じアプリの SW のキャッシュを、消してしまわないため。
var PREFIX = "ryouhashi-word-" + self.registration.scope + "-";
var CACHE = PREFIX + VERSION;
var FILES = [
  "./index.html",
  "./words.js",
  "./puzzles.js",
  "./hints.js",
  "./compound.js",
  "./jmdict_words.js",
  "./LICENSE-SudachiDict.txt",
  "./LICENSE-JMdict.txt",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];
// FILES を絶対 URL にしたもの（キャッシュから返してよいかの判定に使う）
var FILE_URLS = FILES.map(function (u) { return new URL(u, self.location).href; });

self.addEventListener("install", function (event) {
  // 1つでも取れなかったら install を失敗させる（中途半端なキャッシュで有効にしない）。
  // cache: "reload" は、ブラウザの古い HTTP キャッシュからではなくサーバーから取るため。
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        return cache.addAll(FILES.map(function (u) { return new Request(u, { cache: "reload" }); }));
      })
      .then(function () { return self.skipWaiting(); })
      .catch(function (err) {
        // 失敗した版の空のキャッシュを残さず、失敗はそのまま伝える（古い版が有効なまま続く）
        return caches.delete(CACHE).then(function () { throw err; });
      })
  );
});

self.addEventListener("activate", function (event) {
  // 自分の名前（PREFIX＝scope 入り）で始まる古い版だけを消す。他の scope や他のアプリのキャッシュには触らない。
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys
          .filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; })
          .map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  // GET 以外と、このサイトの範囲（scope）の外は触らない
  if (req.method !== "GET" || req.url.indexOf(self.registration.scope) !== 0) return;

  if (req.mode === "navigate") {
    // 一覧にあるファイルへの移動（例：ライセンスの文へのリンク）はそのファイルを返し、
    // それ以外のパスは index.html を返す。
    var target = FILE_URLS.indexOf(req.url) === -1 ? FILE_URLS[0] : req.url;
    event.respondWith(
      caches.open(CACHE)
        .then(function (cache) { return cache.match(target); })
        .then(function (hit) { return hit || fetch(req); })
    );
    return;
  }
  if (FILE_URLS.indexOf(req.url) === -1) return; // 一覧にないものはネットに任せる（保存もしない）
  event.respondWith(
    caches.open(CACHE)
      .then(function (cache) { return cache.match(req); })
      .then(function (hit) { return hit || fetch(req); })
  );
});
