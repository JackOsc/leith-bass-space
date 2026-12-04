/* NOTATE works offline once it has been opened from a web address: everything it needs is
   kept here, and a new version is fetched in the background next time. */
var CACHE = 'lbs-notate-0.6.1'; // a new version gets a new cache, and the page offers to reload into it
var FILES = ['./', 'index.html', 'manifest.webmanifest', 'app/css/notate.css', 'app/icons/icon.svg', 'app/icons/icon-180.png', 'app/icons/icon-192.png', 'app/icons/icon-512.png',
	'app/js/fonts.js', 'app/vendor/read/rd-glyphs.js', 'app/vendor/read/rd-music.js', 'app/vendor/read/rd-stave.js',
	'app/js/model.js', 'app/js/partimento.js', 'app/js/partimenti.js', 'app/js/layout.js', 'app/js/editor.js', 'app/js/playback.js', 'app/js/io.js', 'app/js/cloud.js', 'app/js/examples.js', 'app/js/app.js'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); })); });
self.addEventListener('message', function (e) { if (e.data === 'skipWaiting') { self.skipWaiting(); } });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
	if (e.request.method !== 'GET') { return; }
	// the site's own API (Nextcloud, nonces) is never kept: only NOTATE's files are
	var u = new URL(e.request.url);
	if (u.origin !== self.location.origin || /\/wp-json\/|[?&]rest_route=|\/wp-admin\//.test(u.pathname + u.search)) { return; }
	e.respondWith(caches.match(e.request).then(function (hit) {
		var net = fetch(e.request).then(function (r) { if (r && r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); } return r; }).catch(function () { return hit; });
		return hit || net;
	}));
});
