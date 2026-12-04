/* NOTATE: Nextcloud, through leithbass.space (version 0.6).

   For Jack alone. When the site serves NOTATE to him it says where its NOTATE folder API is
   (window.NOTATE_HOST.cloud: {api, nonce, refresh, ready}); for anyone else, and opened from a
   file, there is no cloud and nothing here does anything. NOTATE never talks to Nextcloud
   itself: the site does, with its own connection (the plugin's includes/notate-cloud.php).

   NCL.on()              is there a cloud for this page?
   NCL.list()            → {folder, files:[{name, size, modified}]}
   NCL.get(name)         → {name, text, etag, modified}
   NCL.put(name, text, base, force) → {name, etag}; a file changed since base (its etag when
                         opened) fails with err.conflict, a new name already there with err.exists

   An old nonce (a page left open overnight) is renewed once from the site and the request tried
   again. */
(function (root) {
	'use strict';
	var NCL = {};
	function host() { return root.NOTATE_HOST && root.NOTATE_HOST.cloud ? root.NOTATE_HOST.cloud : null; }
	NCL.on = function () { var h = host(); return !!(h && h.api && root.fetch); };
	NCL.ready = function () { var h = host(); return !!(h && h.ready); };

	function renew() {
		var h = host();
		return fetch(h.refresh, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
			if (!r.ok) { throw new Error('Sign in to leithbass.space again, then try once more'); }
			return r.text();
		}).then(function (n) { n = (n || '').trim(); if (!/^[0-9a-f]{6,}$/i.test(n)) { throw new Error('Sign in to leithbass.space again, then try once more'); } h.nonce = n; });
	}
	function call(path, opt, again) {
		var h = host();
		if (!h) { return Promise.reject(new Error('There is no Nextcloud here')); }
		var o = { method: opt.method || 'GET', credentials: 'same-origin', cache: 'no-store', headers: { 'X-WP-Nonce': h.nonce, 'Accept': 'application/json' } };
		if (opt.body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opt.body); }
		return fetch(h.api + path, o).then(function (r) {
			return r.text().then(function (t) {
				var d = null; try { d = JSON.parse(t); } catch (e) { d = null; }
				if ((r.status === 401 || r.status === 403) && !again && d && /nonce|cookie/i.test(d.code || '')) {
					return renew().then(function () { return call(path, opt, true); });
				}
				if (r.ok && d && d.ok) { return d; }
				var err = new Error(d && d.message ? d.message : (r.status === 401 || r.status === 403 ? 'Sign in to leithbass.space as yourself to use Nextcloud' : 'The site didn\'t answer (' + r.status + ')'));
				err.status = r.status; err.conflict = !!(d && d.conflict); err.exists = !!(d && d.exists); err.modified = d && d.modified;
				throw err;
			});
		}, function () { throw new Error('No connection to leithbass.space: it is saved in this browser, so try again when you are online'); });
	}
	NCL.list = function () { return call('', {}); };
	NCL.get = function (name) { return call('/file?name=' + encodeURIComponent(name), {}); };
	NCL.put = function (name, text, base, force) { return call('/file', { method: 'POST', body: { name: name, text: text, base: base || '', force: !!force } }); };

	/* A score's file name in the folder, from its title (the name it has kept, if it has one). */
	NCL.nameFor = function (score, file) {
		if (file && file.cloud && file.name) { return file.name; }
		var n = (file && file.name) || (root.NIO ? NIO.safeName(score.meta.title) : 'Score') + '.lbsn';
		return /\.lbsn$/i.test(n) ? n : n.replace(/\.[a-z]+$/i, '') + '.lbsn';
	};
	NCL.COLLECTION = 'partimento-collection.partimenti.json';

	root.NCL = NCL;
})(typeof window !== 'undefined' ? window : this);
