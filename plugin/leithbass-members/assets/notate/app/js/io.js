/* Leith Bass Space NOTATE · files.

   Scores are saved as .lbsn files (JSON, readable and small). A copy of each score is kept in
   the browser after every change, with whether it has changes the file doesn't have, so closing
   the window loses nothing and says so on return. Each window keeps to its own score; a new
   window opens the last score worked on. The file a score came from is remembered (IndexedDB),
   so Ctrl+S after a restart writes back to it. The last dozen scores opened or saved are Recent.

   Out of NOTATE: print or save as PDF (the browser's own print, A4, one score page to a sheet);
   SVG or PNG of a page with its fonts inside; MusicXML for other notation programs; Read's
   notation string (for a Read figure or the Guide); and a groove file for the
   leith-bass-worksheets skill, which engraves the music with LilyPond for a printed worksheet.

   Storage sits behind NIO.store and NIO.db, so a Nextcloud (WebDAV) store can sit beside the
   browser's in version 2 without the editor changing. */
(function (root) {
	'use strict';
	var NM = root.NM || (typeof require === 'function' ? require('./model.js') : null);
	var RDM = root.RDM || (typeof require === 'function' ? require('../vendor/read/rd-music.js') : null);
	var IO = {};
	var COPY = 'lbs-notate.copy.', LAST = 'lbs-notate.last', WIN = 'lbs-notate.window', OLD = 'lbs-notate.current', OLD_RECENT = 'lbs-notate.recent';

	function safeName(s) { return (String(s || 'score').trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ') || 'score').slice(0, 80); }
	IO.safeName = safeName;

	/* ---------- the browser's own store ---------- */

	IO.store = {
		get: function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
		set: function (k, v) { try { root.localStorage.setItem(k, v); return true; } catch (e) { return false; } },
		del: function (k) { try { root.localStorage.removeItem(k); } catch (e) { /* nothing to do */ } },
		keys: function () { var out = []; try { for (var i = 0; i < root.localStorage.length; i++) { out.push(root.localStorage.key(i)); } } catch (e) { /* private window */ } return out; }
	};
	function session(k, v) { try { if (v === undefined) { return root.sessionStorage.getItem(k); } root.sessionStorage.setItem(k, v); } catch (e) { return null; } return null; }

	/* A copy of the score in the browser. Returns false if the browser wouldn't keep it. */
	function cloudOf(file) { return file && file.cloud ? { etag: file.etag || '' } : null; } // a file in Jack's Nextcloud folder (cloud.js)
	IO.autosave = function (score, file, dirty) {
		var ok = IO.store.set(COPY + score.id, JSON.stringify({ score: score, name: file && file.name, cloud: cloudOf(file), dirty: !!dirty, at: Date.now() }));
		if (!ok) {
			// make room: the oldest copies of other scores go first
			var copies = IO.store.keys().filter(function (k) { return k.indexOf(COPY) === 0 && k !== COPY + score.id; })
				.map(function (k) { var o = null; try { o = JSON.parse(IO.store.get(k)); } catch (e) { /* broken */ } return { k: k, at: o ? o.at : 0 }; })
				.sort(function (a, b) { return a.at - b.at; });
			while (!ok && copies.length) { IO.store.del(copies.shift().k); ok = IO.store.set(COPY + score.id, JSON.stringify({ score: score, name: file && file.name, cloud: cloudOf(file), dirty: !!dirty, at: Date.now() })); }
		}
		if (ok) { IO.store.set(LAST, score.id); session(WIN, score.id); }
		return ok;
	};
	/* The score this window had, or the last one worked on: {score, name, dirty}. */
	IO.restore = function () {
		var id = session(WIN) || IO.store.get(LAST), raw = id ? IO.store.get(COPY + id) : null;
		if (!raw) { raw = IO.store.get(OLD); if (raw) { IO.store.del(OLD); } }
		if (!raw) { return null; }
		try { var o = JSON.parse(raw); return o && o.score ? o : null; } catch (e) { return null; }
	};

	/* ---------- IndexedDB: file handles and Recent ---------- */

	var dbp = null;
	IO.db = function () {
		if (dbp) { return dbp; }
		dbp = new Promise(function (resolve, reject) {
			if (!root.indexedDB) { reject(new Error('No IndexedDB')); return; }
			var rq = root.indexedDB.open('lbs-notate', 1);
			rq.onupgradeneeded = function () { var db = rq.result; db.createObjectStore('handles'); db.createObjectStore('recent'); };
			rq.onsuccess = function () { resolve(rq.result); };
			rq.onerror = function () { reject(rq.error); };
		});
		dbp.catch(function () { dbp = null; });
		return dbp;
	};
	function idb(store, mode, fn) {
		return IO.db().then(function (db) {
			return new Promise(function (resolve, reject) {
				var tx = db.transaction(store, mode), st = tx.objectStore(store), out = fn(st);
				tx.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : undefined); };
				tx.onerror = function () { reject(tx.error); };
			});
		});
	}
	IO.keepHandle = function (id, handle) { if (!handle) { return Promise.resolve(); } return idb('handles', 'readwrite', function (st) { return st.put(handle, id); }).catch(function () { /* fine without */ }); };
	IO.handleFor = function (id) { return idb('handles', 'readonly', function (st) { return st.get(id); }).catch(function () { return null; }); };
	IO.recent = function () {
		return idb('recent', 'readonly', function (st) { return st.getAll(); }).then(function (list) {
			list = list || [];
			// Recent used to live in localStorage
			var old = IO.store.get(OLD_RECENT);
			if (old) { try { JSON.parse(old).forEach(function (r) { if (r.score) { NM.check(r.score); list.push({ id: r.score.id, title: r.title, name: r.name, at: r.at, score: r.score }); IO.remember(r.score, r.name); } }); } catch (e) { /* ignore */ } IO.store.del(OLD_RECENT); }
			return list.sort(function (a, b) { return b.at - a.at; }).slice(0, 12);
		}).catch(function () { try { return JSON.parse(IO.store.get(OLD_RECENT) || '[]'); } catch (e) { return []; } });
	};
	IO.remember = function (score, name, file) {
		var entry = { id: score.id, title: score.meta.title, name: name || null, cloud: cloudOf(file), at: Date.now(), score: NM.clone(score) };
		return idb('recent', 'readwrite', function (st) { return st.put(entry, score.id); }).then(function () {
			return idb('recent', 'readonly', function (st) { return st.getAll(); }).then(function (all) {
				all = (all || []).sort(function (a, b) { return b.at - a.at; });
				if (all.length > 12) { return idb('recent', 'readwrite', function (st) { all.slice(12).forEach(function (r) { st.delete(r.id); }); }); }
			});
		}).catch(function () { /* fine without */ });
	};

	/* ---------- files ---------- */

	function download(name, data, type) {
		var blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
		var a = document.createElement('a');
		a.href = URL.createObjectURL(blob); a.download = name;
		document.body.appendChild(a); a.click();
		setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
	}
	IO.download = download;

	function writable(h) {
		if (!h.queryPermission) { return Promise.resolve(true); }
		return h.queryPermission({ mode: 'readwrite' }).then(function (s) { return s === 'granted' ? true : h.requestPermission({ mode: 'readwrite' }).then(function (r) { return r === 'granted'; }); });
	}
	IO.save = function (score, file, saveAs) {
		var text = JSON.stringify(score, null, 1);
		var name = (file && file.name) || safeName(score.meta.title) + '.lbsn';
		if (root.showSaveFilePicker) {
			var get = !saveAs && file && file.handle ? writable(file.handle).then(function (ok) { return ok ? file.handle : root.showSaveFilePicker({ suggestedName: name, types: [{ description: 'NOTATE score', accept: { 'application/json': ['.lbsn'] } }] }); })
				: root.showSaveFilePicker({ suggestedName: name, types: [{ description: 'NOTATE score', accept: { 'application/json': ['.lbsn'] } }] });
			return get.then(function (h) {
				return h.createWritable().then(function (w) { return w.write(text).then(function () { return w.close(); }); }).then(function () {
					IO.remember(score, h.name); IO.keepHandle(score.id, h); return { name: h.name, handle: h };
				});
			});
		}
		download(name, text, 'application/json');
		IO.remember(score, name);
		return Promise.resolve({ name: name, handle: null });
	};
	function readScore(text) { var s = NM.check(JSON.parse(text)); return s; }
	IO.open = function () {
		if (root.showOpenFilePicker) {
			return root.showOpenFilePicker({ types: [{ description: 'NOTATE score', accept: { 'application/json': ['.lbsn', '.json'] } }] }).then(function (hs) {
				return hs[0].getFile().then(function (f) { return f.text().then(function (t) { var s = readScore(t); IO.keepHandle(s.id, hs[0]); return { score: s, file: { name: f.name, handle: hs[0] } }; }); });
			});
		}
		return new Promise(function (resolve, reject) {
			var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.lbsn,.json,application/json';
			inp.onchange = function () {
				var f = inp.files[0]; if (!f) { reject(new Error('No file')); return; }
				f.text().then(function (t) { try { resolve({ score: readScore(t), file: { name: f.name, handle: null } }); } catch (e) { reject(e); } }, reject);
			};
			inp.click();
		});
	};

	/* ---------- the share sheet (iPad, iPhone) ---------- */

	/* Safari on an iPad has no file picker to save with; its share sheet does the job (Save to
	   Files reaches iCloud Drive, the iPad itself and the Nextcloud app's folders). */
	IO.canShareFiles = function () {
		try { return !!(root.navigator && navigator.canShare && root.File && navigator.canShare({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] })); } catch (e) { return false; }
	};
	IO.share = function (files, title) { return navigator.share({ files: files, title: title || '' }); };

	/* ---------- pictures ---------- */

	function fontCSS() {
		return (root.NotateFonts || []).map(function (f) { return '@font-face{font-family:"' + f.family + '";font-weight:' + f.weight + ';src:url(' + f.url + ') format("truetype")}'; }).join('');
	}
	IO.fontCSS = fontCSS;
	/* One page as a self-contained SVG: its fonts inside, millimetre size, no selection marks. */
	IO.pageSVG = function (pageSvgString) {
		var s = pageSvgString.replace(/<g class="nt-overlay">[\s\S]*?<\/g>/g, '');
		return s.replace('<svg xmlns="http://www.w3.org/2000/svg" class="nt-page-svg"', '<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" class="nt-page-svg"')
			.replace(/(<svg[^>]*>)/, '$1<defs><style>' + fontCSS() + '</style></defs>');
	};
	IO.pagePNG = function (pageSvgString, dpi) {
		dpi = dpi || 300;
		var w = Math.round(210 / 25.4 * dpi), h = Math.round(297 / 25.4 * dpi);
		var svg = IO.pageSVG(pageSvgString).replace('width="210mm" height="297mm"', 'width="' + w + '" height="' + h + '"');
		return new Promise(function (resolve, reject) {
			var img = new Image();
			img.onload = function () {
				var c = document.createElement('canvas'); c.width = w; c.height = h;
				var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
				c.toBlob(function (b) { if (b) { resolve(b); } else { reject(new Error('The picture could not be made')); } }, 'image/png');
			};
			img.onerror = function () { reject(new Error('The page could not be drawn as a picture')); };
			img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
		});
	};

	/* ---------- Read's notation string ---------- */

	IO.readFigure = function (score) {
		var nt = NM.toNotation(score), wasGrand = score.setup.clef === 'grand';
		var spec = { notes: nt.src, clef: score.setup.clef, key: score.setup.key, time: score.setup.time };
		if (score.view.tab && score.setup.clef === 'bass') { spec.tab = true; if (score.setup.strings !== 4) { spec.strings = score.setup.strings; } }
		if (score.meta.tempo) { spec.tempo = score.meta.tempo; }
		var left = [];
		if (wasGrand && (nt.voices.treble.two || nt.voices.bass.two)) { left.push('the second voice on each staff (Read\'s grand staff has one voice a staff)'); }
		if (nt.voice2) { left.push('the second voice'); }
		if (nt.changes) { left.push('key and time changes'); }
		if (nt.pickup) { left.push('the pickup (Read draws it as a short first bar)'); }
		if (nt.fingers || nt.above || nt.stringNums) { left.push('fingering, string numbers and words above the staff'); }
		return { src: wasGrand ? JSON.stringify(nt.src) : nt.src, spec: spec, left: left };
	};

	/* ---------- MusicXML, for other notation programs ---------- */

	var XML_TYPE = { w: 'whole', h: 'half', q: 'quarter', '8': 'eighth', '16': '16th', '32': '32nd' };
	var KIND = [[/^(maj7|M7|Δ7?)$/, 'major-seventh'], [/^(m7b5|ø7?)$/, 'half-diminished'], [/^(dim7|o7)$/, 'diminished-seventh'], [/^(dim|o)$/, 'diminished'], [/^(m7|-7|min7)$/, 'minor-seventh'],
		[/^(m|-|min)$/, 'minor'], [/^(aug|\+)$/, 'augmented'], [/^7$/, 'dominant'], [/^9$/, 'dominant-ninth'], [/^6$/, 'major-sixth'], [/^m6$/, 'minor-sixth'], [/^sus4?$/, 'suspended-fourth'], [/^sus2$/, 'suspended-second'], [/^$/, 'major']];
	function x(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
	function harmony(sym) {
		var m = /^([A-G])(b|#)?([^/]*)(?:\/([A-G])(b|#)?)?$/.exec(String(sym).trim());
		if (!m) { return '<direction placement="above"><direction-type><words>' + x(sym) + '</words></direction-type></direction>'; }
		var kind = 'major', text = m[3];
		for (var k = 0; k < KIND.length; k++) { if (KIND[k][0].test(m[3])) { kind = KIND[k][1]; break; } }
		var alt = function (a) { return a ? '<root-alter>' + (a === '#' ? 1 : -1) + '</root-alter>' : ''; };
		return '<harmony><root><root-step>' + m[1] + '</root-step>' + alt(m[2]) + '</root><kind text="' + x(text) + '">' + kind + '</kind>' +
			(m[4] ? '<bass><bass-step>' + m[4] + '</bass-step>' + (m[5] ? '<bass-alter>' + (m[5] === '#' ? 1 : -1) + '</bass-alter>' : '') + '</bass>' : '') + '</harmony>';
	}
	IO.musicXML = function (score) {
		var su = score.setup, frets = { 1: NM.fretsFor(score, 1), 2: NM.fretsFor(score, 2) }, tun = NM.tuning(score);
		var out = [], tsig = null, ksig = null, tied = {};
		out.push('<?xml version="1.0" encoding="UTF-8" standalone="no"?>');
		out.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">');
		out.push('<score-partwise version="3.1">');
		out.push('<work><work-title>' + x(score.meta.title || '') + '</work-title></work>');
		if (score.meta.subtitle) { out.push('<movement-title>' + x(score.meta.subtitle) + '</movement-title>'); }
		out.push('<identification>' + (score.meta.composer ? '<creator type="composer">' + x(score.meta.composer) + '</creator>' : '') + (score.meta.copyist ? '<rights>' + x(score.meta.copyist) + '</rights>' : '') +
			'<encoding><software>Leith Bass Space NOTATE</software><encoding-date>' + new Date().toISOString().slice(0, 10) + '</encoding-date></encoding></identification>');
		var name = su.clef === 'grand' ? 'Piano' : su.clef === 'treble' ? 'Bass (treble clef)' : su.strings + '-string bass';
		var grand = su.clef === 'grand', VS = NM.voicesOf(score), staffNo = function (v) { return v >= 3 ? 2 : 1; };
		out.push('<part-list><score-part id="P1"><part-name>' + x(name) + '</part-name></score-part></part-list>');
		out.push('<part id="P1">');
		score.bars.forEach(function (bar, bi) {
			var L = NM.barLen(score, bi), pickup = bi === 0 && bar.len;
			out.push('<measure number="' + NM.barNumber(score, bi) + '"' + (pickup ? ' implicit="yes"' : '') + '>');
			if (bar.brk) { out.push('<print new-' + (bar.brk === 'page' ? 'page' : 'system') + '="yes"/>'); }
			var t = NM.timeAt(score, bi), k = NM.keyAt(score, bi);
			if (bi === 0 || t !== tsig || k !== ksig) {
				var mt = RDM.parseTime(t) || { n: 4, d: 4 };
				out.push('<attributes>' + (bi === 0 ? '<divisions>480</divisions>' : '') +
					(bi === 0 || k !== ksig ? '<key><fifths>' + k + '</fifths><mode>' + su.mode + '</mode></key>' : '') +
					(bi === 0 || t !== tsig ? '<time' + (mt.sym === 'C' ? ' symbol="common"' : mt.sym === 'C|' ? ' symbol="cut"' : '') + '><beats>' + mt.n + '</beats><beat-type>' + mt.d + '</beat-type></time>' : '') +
					(bi === 0 && grand ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' : '') +
					(bi === 0 && !grand ? (su.clef === 'bass' ? '<clef><sign>F</sign><line>4</line></clef><transpose><diatonic>0</diatonic><chromatic>0</chromatic><octave-change>-1</octave-change></transpose>' : '<clef><sign>G</sign><line>2</line><clef-octave-change>-2</clef-octave-change></clef>') : '') +
					'</attributes>');
				tsig = t; ksig = k;
			}
			if (bar.start === '|:' || bar.volta) {
				out.push('<barline location="left">' + (bar.start === '|:' ? '<bar-style>heavy-light</bar-style><repeat direction="forward"/>' : '') + (bar.volta ? '<ending number="' + bar.volta + '" type="start"/>' : '') + '</barline>');
			}
			if (bar.rehearsal) { out.push('<direction placement="above"><direction-type><rehearsal>' + x(bar.rehearsal) + '</rehearsal></direction-type></direction>'); }
			if (bi === 0 && score.meta.tempo) {
				var beat = NM.beatLen(score, 0) === 720;
				out.push('<direction placement="above"><direction-type>' + (score.meta.style ? '<words font-weight="bold">' + x(score.meta.style) + '</words></direction-type><direction-type>' : '') +
					'<metronome><beat-unit>quarter</beat-unit>' + (beat ? '<beat-unit-dot/>' : '') + '<per-minute>' + score.meta.tempo + '</per-minute></metronome></direction-type><sound tempo="' + Math.round(score.meta.tempo * (beat ? 1.5 : 1)) + '"/></direction>');
			}
			bar.marks.forEach(function (m) {
				if (m === 'segno') { out.push('<direction placement="above"><direction-type><segno/></direction-type></direction>'); }
				else if (m === 'coda') { out.push('<direction placement="above"><direction-type><coda/></direction-type></direction>'); }
			});
			var wrote = false;
			VS.forEach(function (v) {
				var list = NM.itemsOf(bar, v);
				if (v > 1 && !list && !(grand && v === 3)) { return; }
				if (!list) { list = [{ k: 'r', d: 'w', dots: 0, full: true }]; } // the bass staff with nothing in this bar
				if (wrote) { out.push('<backup><duration>' + L + '</duration></backup>'); }
				wrote = true;
				list.forEach(function (it, ii) {
					var dur = NM.ticksOf(it, L);
					if (it.sym && v === 1) { out.push(harmony(it.sym)); }
					if (it.dyn) { out.push('<direction placement="below"><direction-type><dynamics><' + it.dyn + '/></dynamics></direction-type></direction>'); }
					if (it.above) { out.push('<direction placement="above"><direction-type><words font-style="italic">' + x(it.above) + '</words></direction-type></direction>'); }
					if (it.hair) { out.push('<direction placement="below"><direction-type><wedge type="' + (it.hair === 'cresc' ? 'crescendo' : 'diminuendo') + '"/></direction-type></direction>'); }
					if (it.hairEnd) { out.push('<direction placement="below"><direction-type><wedge type="stop"/></direction-type></direction>'); }
					var heads = it.k === 'n' ? it.p : [null];
					heads.forEach(function (p, h) {
						var n = '<note>' + (h > 0 ? '<chord/>' : '');
						if (it.k !== 'n') { n += '<rest' + (it.full ? ' measure="yes"' : '') + '/>'; }
						else { var q = RDM.parse(p); n += '<pitch><step>' + q.L + '</step>' + (q.a ? '<alter>' + q.a + '</alter>' : '') + '<octave>' + q.o + '</octave></pitch>'; }
						n += '<duration>' + dur + '</duration>';
						var key = v + ':' + p;
						if (it.k === 'n' && tied[key]) { n += '<tie type="stop"/>'; }
						if (it.k === 'n' && it.tie) { n += '<tie type="start"/>'; }
						n += '<voice>' + v + '</voice>';
						if (!it.full) { n += '<type>' + XML_TYPE[it.d] + '</type>' + (it.dots ? '<dot/>' : '') + (it.dots === 2 ? '<dot/>' : ''); }
						if (it.tup) { n += '<time-modification><actual-notes>' + it.tup.n + '</actual-notes><normal-notes>' + it.tup.s + '</normal-notes></time-modification>'; }
						var pair = v === 1 ? 2 : v === 3 ? 4 : 0;
						if (it.k === 'n') { n += '<stem>' + (v === 2 || v === 4 ? 'down' : pair && NM.itemsOf(bar, pair) ? 'up' : 'auto').replace('auto', RDM.parse(it.p[0]).step >= RDM.parse(su.clef === 'treble' || (grand && v < 3) ? 'B4' : 'D3').step ? 'down' : 'up') + '</stem>'; }
						if (it.ghost) { n += '<notehead>x</notehead>'; }
						else if (it.harm) { n += '<notehead>diamond</notehead>'; }
						if (grand) { n += '<staff>' + staffNo(v) + '</staff>'; }
						var nots = '';
						if (it.k === 'n' && tied[key]) { nots += '<tied type="stop"/>'; }
						if (it.k === 'n' && it.tie) { nots += '<tied type="start"/>'; }
						if (h === 0) {
							if (it.slurS) { nots += '<slur type="start" number="' + v + '"/>'; }
							if (it.slurE) { nots += '<slur type="stop" number="' + v + '"/>'; }
							if (it.slide) { nots += '<slide type="start" line-type="solid"/>'; }
							var arts = '';
							(it.art || []).forEach(function (a) { if (a === 'accent') { arts += '<accent/>'; } if (a === 'staccato') { arts += '<staccato/>'; } if (a === 'tenuto') { arts += '<tenuto/>'; } });
							if (arts) { nots += '<articulations>' + arts + '</articulations>'; }
							if ((it.art || []).indexOf('fermata') >= 0) { nots += '<fermata type="upright"/>'; }
						}
						if (it.k === 'n' && su.clef === 'bass') {
							var f = h === 0 ? frets[v][bi + ':' + ii] : null;
							if (h > 0) { var c = NM.placesFor(score, p).filter(function (q2) { var f0 = frets[v][bi + ':' + ii]; return !f0 || q2.s !== f0.s; })[0]; if (c) { f = { s: c.s, f: c.f }; } }
							var tech = '';
							if (h === 0 && it.finger) { tech += '<fingering>' + x(it.finger) + '</fingering>'; }
							if (h === 0 && it.harm) { tech += '<harmonic><natural/></harmonic>'; }
							if (h === 0 && it.slap) { tech += it.slap === 'T' ? '<thumb-position/>' : '<snap-pizzicato/>'; }
							if (f) { tech += '<string>' + (tun.length - f.s) + '</string><fret>' + f.f + '</fret>'; }
							if (tech) { nots += '<technical>' + tech + '</technical>'; }
						}
						if (nots) { n += '<notations>' + nots + '</notations>'; }
						if (h === 0 && it.text) { n += '<lyric number="1"><syllabic>single</syllabic><text>' + x(it.text) + '</text></lyric>'; }
						n += '</note>';
						out.push(n);
						if (it.k === 'n') { if (it.tie) { tied[key] = true; } else { delete tied[key]; } }
					});
				});
			});
			bar.marks.forEach(function (m) {
				var words = { fine: 'Fine', dc: 'D.C.', ds: 'D.S.', dsalcoda: 'D.S. al Coda', dcalcoda: 'D.C. al Coda', dcalfine: 'D.C. al Fine', dsalfine: 'D.S. al Fine', tocoda: 'To Coda' }[m];
				if (words) { out.push('<direction placement="above"><direction-type><words font-style="italic">' + words + '</words></direction-type></direction>'); }
			});
			var last = bi === score.bars.length - 1, end = bar.end || (last ? '|]' : null);
			var volEnd = bar.volta && (end === ':|' || end === '||' || end === '|]' || last || (score.bars[bi + 1] && score.bars[bi + 1].volta));
			if (end || volEnd) {
				out.push('<barline location="right">' + (end === '||' ? '<bar-style>light-light</bar-style>' : end === '|]' || end === ':|' ? '<bar-style>light-heavy</bar-style>' : '') +
					(volEnd ? '<ending number="' + bar.volta + '" type="' + (end === ':|' ? 'stop' : 'discontinue') + '"/>' : '') + (end === ':|' ? '<repeat direction="backward"/>' : '') + '</barline>');
			}
			out.push('</measure>');
		});
		out.push('</part>', '</score-partwise>');
		return out.join('\n');
	};

	/* ---------- a groove for the worksheets skill (groove.js, LilyPond) ---------- */

	var GROOVE_DUR = { w: '1', h: '2', q: '4', '8': '8', '16': '16' };
	var OPEN_MIDI = { 4: [28, 33, 38, 43], 5: [23, 28, 33, 38, 43], 6: [23, 28, 33, 38, 43, 48] };
	IO.groove = function (score) {
		var warn = {}, frets = NM.fretsFor(score);
		function w(s) { warn[s] = (warn[s] || 0) + 1; }
		var t = RDM.parseTime(score.setup.time) || { n: 4, d: 4 };
		var tonic = score.setup.mode === 'minor' ? RDM.minorOf(score.setup.key) : RDM.majorOf(score.setup.key);
		var tun = NM.tuning(score).map(function (o) { return RDM.parse(o).L; });
		// a groove keeps one time signature: it stops where the first time change starts
		var nb = score.bars.length;
		for (var cut = 1; cut < score.bars.length; cut++) { if (score.bars[cut].time && score.bars[cut].time !== score.setup.time) { w('Bars from ' + NM.barNumber(score, cut) + ' on, in ' + score.bars[cut].time + ' (a groove keeps one time signature)'); nb = cut; break; } }
		var repeatAll = nb <= 16 && score.bars[0].start === '|:' && score.bars[nb - 1].end === ':|' && score.bars.every(function (b, k) { return (k === 0 || !b.start) && (k === nb - 1 || !b.end || b.end === '|'); });
		var measures = score.bars.slice(0, nb).map(function (bar, bi) {
			var m = { events: [] }, L = NM.barLen(score, bi);
			var whole = repeatAll && ((bi === 0 && bar.start === '|:') || (bi === score.bars.length - 1 && bar.end === ':|'));
			if (!whole && (bar.start || (bar.end && bar.end !== '|]' && bar.end !== '|'))) { w('Repeats and double barlines inside the music (a panel can only repeat as a whole)'); }
			if (bar.volta || (bar.marks && bar.marks.length) || bar.rehearsal) { w('First and second time bars, roadmap and rehearsal marks'); }
			if (bi > 0 && bar.key != null) { w('Key changes (the notes keep their spelling, with accidentals in place of the new signature)'); }
			if (bar.v2) { w('The second voice'); }
			if (bi === 0 && bar.len) { m.incomplete = true; }
			bar.items.forEach(function (it, ii) {
				var ev = {};
				var d = it.full ? null : GROOVE_DUR[it.d];
				if (it.full) {
					if (L === 1920 && !bar.len) { d = '1'; } else { var vals = NM.restValues(score, 0, L, bi).filter(function (v) { return !v.full; }); d = null; vals = vals.length ? vals : NM.noteValues(L); vals.forEach(function (v) { m.events.push({ rest: true, duration: GROOVE_DUR[v.d] + (v.dots ? '.' : '') }); }); return; }
				}
				if (!d) { w('Demisemiquavers'); d = '16'; }
				if (it.dots === 1) { d += '.'; } else if (it.dots === 2) { w('Double dots'); d += '.'; }
				if (it.tup) { if (it.tup.n === 3 && it.d === '8') { d = '8t'; } else { w('Tuplets other than triplet quavers'); } }
				ev.duration = d;
				if (it.k === 'r') { ev.rest = true; if (it.sym) { ev.label = it.sym; } m.events.push(ev); return; }
				if (it.k === 's' || it.k === 't') { w('Rhythm slashes (a chart is its own kind of groove)'); ev.rest = true; m.events.push(ev); return; }
				var f = frets[bi + ':' + ii];
				var spots = [f].concat(it.p.slice(1).map(function (p) {
					var c = NM.placesFor(score, p).filter(function (q) { return !f || q.s !== f.s; }).sort(function (a, b) { return Math.abs(a.f - (f ? f.f : 0)) - Math.abs(b.f - (f ? f.f : 0)); })[0];
					return c ? { s: c.s, f: c.f } : null;
				}));
				if (spots.some(function (s) { return !s; })) { w('Notes that are not on the neck (they are left out)'); ev.rest = true; m.events.push(ev); return; }
				if (it.p.length === 1) { ev.string = tun[spots[0].s]; ev.fret = spots[0].f; ev.spelling = it.p[0]; }
				else { ev.notes = it.p.map(function (p, k) { return { string: tun[spots[k].s], fret: spots[k].f, spelling: p }; }); }
				if (it.tie) { ev.tie = true; }
				if (it.slide) { ev.slide = true; }
				if (it.ghost) { ev.muted = true; }
				if ((it.art || []).indexOf('accent') >= 0) { ev.accent = true; }
				if ((it.art || []).indexOf('staccato') >= 0) { ev.staccato = true; }
				if ((it.art || []).indexOf('tenuto') >= 0 || (it.art || []).indexOf('fermata') >= 0) { w('Tenuto marks and fermatas'); }
				if (it.harm) { w('Harmonics'); }
				if (it.slap) { w('Slap marks'); }
				if (it.dyn || it.hair) { w('Dynamics and wedges'); }
				if (it.text || it.above || it.finger) { w('Text under and over the notes, and fingering'); }
				if (it.ova) { w('8va lines'); }
				if (it.sym) { ev.label = it.sym; }
				if (it.slurS && it.p.length === 1) {
					var nx = NM.next(score, bi, ii);
					if (nx && nx.item.k === 'n' && nx.item.p.length === 1) { ev[RDM.midi(nx.item.p[0]) > RDM.midi(it.p[0]) ? 'hammer' : 'pull'] = true; }
				}
				m.events.push(ev);
			});
			return m;
		});
		var panels = [], per = 16;
		for (var k = 0; k < measures.length; k += per) {
			var chunk = measures.slice(k, k + per);
			var p = { heading: score.meta.title + (measures.length > per ? ' (bars ' + (k + 1) + ' to ' + (k + chunk.length) + ')' : ''), barsPerLine: Math.min(chunk.length, score.view.barsPerSystem || 4), measures: chunk };
			if (repeatAll) { p.repeat = true; } else if (k + per >= measures.length) { p.end = 'final'; }
			panels.push(p);
		}
		var g = { title: score.meta.title, timeSignature: [t.n, t.d], key: { tonic: tonic, mode: score.setup.mode }, show: score.view.tab ? 'both' : 'notation', panels: panels };
		if (score.meta.tempo) { g.tempo = score.meta.style ? { bpm: score.meta.tempo, text: score.meta.style } : score.meta.tempo; }
		if (score.setup.strings !== 4) {
			g.instrument = { name: score.setup.strings + '-string bass', writtenOctaveOffset: 12, strings: tun.map(function (L2, k2) { return { name: L2, openMidi: OPEN_MIDI[score.setup.strings][k2] }; }) };
		}
		if (score.setup.clef !== 'bass') { w((score.setup.clef === 'grand' ? 'The grand staff' : 'Treble clef') + ' (worksheet grooves are bass clef)'); }
		return { json: g, warnings: Object.keys(warn) };
	};

	if (typeof module !== 'undefined' && module.exports) { module.exports = IO; } else { root.NIO = IO; }
})(typeof window !== 'undefined' ? window : this);
