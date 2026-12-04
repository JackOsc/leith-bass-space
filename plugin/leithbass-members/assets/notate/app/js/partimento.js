/* Leith Bass Space NOTATE · partimento: figured bass and four-part realisation.

   Pure: no DOM, no sound. It runs in the browser as window.NPT and in Node for the tests.
   It follows the practice the module is built around:

     review the given bass or melody; write out the key; spell the chords on each degree;
     write under each note the chords it could belong to (5/3, 6/3, 6/4); set the exercise's
     parameters; realise in four voices; check against the rules of voice leading; play; submit.

   A realisation is read off a grand staff score: soprano and alto in voices 1 and 2 (treble
   staff), tenor and bass in voices 3 and 4 (bass staff), or keyboard style, the three upper
   voices as a chord in voice 1 over the bass. At every moment a note starts in any voice the
   sounding notes make a "slice"; the checker reads the slices in order.

   Pitches are as NOTATE has them ('F#3'); a pitch class is a letter and an alteration ({L, a}).
   Figures are strings as written under a bass: '', '5/3', '6', '6/4', '7', '6/5', '4/3', '4/2',
   '#', '6#', 'b7' and so on. A held bass note can carry several: item.figs [{t, f}], t in ticks
   from the note's start. */
(function (root) {
	'use strict';
	var M = root.RDM || (typeof require === 'function' ? require('../vendor/read/rd-music.js') : null);
	var NM = root.NM || (typeof require === 'function' ? require('./model.js') : null);

	var LETTERS = 'CDEFGAB';
	var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
	/* Comfortable ranges for each voice, and where they may stretch. */
	var RANGE = { S: ['C4', 'G5', 'A5'], A: ['G3', 'C5', 'D5'], T: ['C3', 'F4', 'G4'], B: ['E2', 'C4', 'D4'] };
	var PARAMS = {
		root: { name: 'Root position only', inv: ['5/3'] },
		first: { name: 'First inversion only', inv: ['6/3'] },
		second: { name: 'Second inversion only', inv: ['6/4'] },
		all: { name: 'All available options', inv: ['5/3', '6/3', '6/4'] }
	};

	/* ---------- pitch classes ---------- */

	function pcOf(p) { var q = M.parse(p); return q ? { L: q.L, a: q.a } : null; }
	function pcName(pc) { return pc.L + (pc.a > 0 ? new Array(pc.a + 1).join('#') : pc.a < 0 ? new Array(-pc.a + 1).join('b') : ''); }
	function pcPretty(pc) { return pc.L + (pc.a > 0 ? new Array(pc.a + 1).join('♯') : pc.a < 0 ? new Array(-pc.a + 1).join('♭') : ''); }
	function samePc(x, y) { return x.L === y.L && x.a === y.a; }
	function semis(pc) { return ((([0, 2, 4, 5, 7, 9, 11])[LETTERS.indexOf(pc.L)] + pc.a) % 12 + 12) % 12; }
	function letterUp(pc, n) { return LETTERS.charAt((LETTERS.indexOf(pc.L) + n) % 7); }
	var MIDI = {}, STEP = {};
	function midi(p) { return MIDI[p] != null ? MIDI[p] : (MIDI[p] = M.midi(p)); }
	function stepOf(p) { return STEP[p] != null ? STEP[p] : (STEP[p] = M.step(p)); }

	/* ---------- the key ---------- */

	/* The key: its scale (degrees 1 to 7), and the leading note raised in minor. */
	function keyInfo(fifths, mode) {
		var name = mode === 'minor' ? M.minorOf(fifths) : M.majorOf(fifths);
		var sc = M.scale(name + '4', mode === 'minor' ? 'minor' : 'major'); sc.pop();
		var deg = sc.map(pcOf);
		var lead = mode === 'minor' ? { L: deg[6].L, a: deg[6].a + 1 } : deg[6];
		return { fifths: fifths, mode: mode || 'major', tonic: deg[0], deg: deg, lead: lead, name: M.keyName(fifths, mode) };
	}
	/* The degree (1 to 7) of a pitch class in the key, by its letter; 0 if none. */
	function degreeOf(key, pc) { for (var i = 0; i < 7; i++) { if (key.deg[i].L === pc.L) { return i + 1; } } return 0; }
	function isLead(key, pc) { return samePc(pc, key.lead); }
	/* The key signature's alteration of a letter. */
	function sigAcc(key, L) { var d = key.deg.filter(function (x) { return x.L === L; })[0]; return d ? d.a : 0; }

	/* The chords on each degree, as the practice spells them: in minor, V and vii° take the raised
	   leading note and III keeps the natural seventh. With sevenths, the seventh chords too. */
	function chordsOf(key, sevenths) {
		var out = [];
		for (var d = 0; d < 7; d++) {
			var tones = [0, 2, 4, 6].slice(0, sevenths ? 4 : 3).map(function (k) {
				var x = key.deg[(d + k) % 7];
				if (key.mode === 'minor' && (d === 4 || d === 6) && (d + k) % 7 === 6) { x = key.lead; }
				return { L: x.L, a: x.a };
			});
			out.push(makeChord(tones, d + 1, key));
		}
		return out;
	}
	function makeChord(tones, degree, key) {
		var r = semis(tones[0]), third = (semis(tones[1]) - r + 12) % 12, fifth = (semis(tones[2]) - r + 12) % 12;
		var q = third === 4 ? (fifth === 8 ? 'aug' : 'M') : (fifth === 6 ? 'dim' : 'm');
		var sev = tones[3] ? (semis(tones[3]) - r + 12) % 12 : null;
		var rn = degree ? ROMAN[degree - 1] : '?';
		var roman = q === 'M' || q === 'aug' ? rn : rn.toLowerCase();
		if (q === 'dim') { roman += sev === 10 ? 'ø' : '°'; } if (q === 'aug') { roman += '+'; }
		if (sev != null) { roman += '7'; }
		var sym = pcPretty(tones[0]) + (q === 'm' ? 'm' : q === 'dim' ? (sev === 10 ? 'm7♭5' : sev === 9 ? '°7' : '°') : q === 'aug' ? '+' : '') + (sev != null && q !== 'dim' ? (q === 'M' && sev === 11 ? 'maj7' : '7') : '');
		return { degree: degree, tones: tones, quality: q, seventh: sev != null, roman: roman, symbol: sym, lead: key ? tones.some(function (t) { return isLead(key, t); }) : false };
	}

	/* ---------- figures ---------- */

	var FIG_STACK = { '': [5, 3], '5': [5, 3], '3': [5, 3], '53': [5, 3], '6': [6, 3], '63': [6, 3], '64': [6, 4], '7': [7, 5, 3], '75': [7, 5, 3], '753': [7, 5, 3], '73': [7, 5, 3],
		'65': [6, 5, 3], '653': [6, 5, 3], '43': [6, 4, 3], '643': [6, 4, 3], '42': [6, 4, 2], '642': [6, 4, 2], '2': [6, 4, 2], '9': [9, 5, 3], '98': [9, 5, 3], '54': [5, 4], '4': [5, 4] };
	/* A figure read: the intervals above the bass (top first) and the alterations written with
	   them. A lone sharp, flat or natural is the third's. A + (French: the note is a leading note)
	   is kept as 'L'; a slashed 5 (5̸, the diminished fifth) is read as a 5, which it is in the key. */
	function parseFigure(f) {
		f = String(f == null ? '' : f).replace(/♯/g, '#').replace(/♭/g, 'b').replace(/♮/g, 'n').replace(/\u0338/g, '').replace(/@[\d.]+$/, '').replace(/\s+/g, '');
		var acc = {}, digits = '';
		f.split(/[\/,]/).forEach(function (part) {
			var m = /^([#bn+]?)(\d*)([#bn+]?)$/.exec(part); if (!m) { return; }
			var a = m[1] || m[3], d = m[2];
			if (d) { digits += d; }
			if (a) { acc[d ? +d : 3] = a === 'b' ? -1 : a === 'n' ? 0 : a === '+' ? 'L' : 1; }
		});
		var stack = FIG_STACK[digits] || FIG_STACK[digits.slice(0, 2)] || [5, 3];
		return { stack: stack.slice(), acc: acc, text: f };
	}
	/* What a figure puts over a bass, in the key: the pitch classes above it (by letter, from the
	   key signature, with the figure's alterations). In minor a dominant chord takes its raised
	   leading note even unfigured, as the practice does. */
	function figureTones(bass, f, key) {
		var b = pcOf(bass), fig = parseFigure(f);
		var tones = [b];
		fig.stack.slice().reverse().forEach(function (n) {
			var L = letterUp(b, (n - 1) % 7), a = sigAcc(key, L);
			if (fig.acc[n] === 'L') {
				// a leading note: a semitone under the letter above it (raised if the key leaves it a tone under)
				var up = { L: letterUp({ L: L }, 1), a: sigAcc(key, letterUp({ L: L }, 1)) };
				if ((semis(up) - semis({ L: L, a: a }) + 12) % 12 === 2) { a += 1; }
			} else if (fig.acc[n] != null) {
				// a natural is natural; a sharp sharpens a natural note and restores a flat one; a flat the other way
				a = fig.acc[n] === 0 ? 0 : fig.acc[n] > 0 ? Math.min(sigAcc(key, L) + 1, 1) : Math.max(sigAcc(key, L) - 1, -1);
			}
			tones.push({ L: L, a: a });
		});
		if (key.mode === 'minor') {
			var name = identify(tones, key);
			if (name && (name.degree === 5 || name.degree === 7)) {
				tones = tones.map(function (t) { return t.L === key.lead.L && fig.acc[intervalNum(b, t)] == null ? { L: t.L, a: key.lead.a } : t; });
			}
		}
		return uniquePcs(tones);
	}
	function intervalNum(b, t) { var n = (LETTERS.indexOf(t.L) - LETTERS.indexOf(b.L) + 7) % 7 + 1; return n === 1 ? 8 : n; }
	function uniquePcs(list) { var out = []; list.forEach(function (x) { if (!out.some(function (y) { return samePc(x, y); })) { out.push(x); } }); return out; }

	/* ---------- naming chords ---------- */

	/* The chord a set of pitch classes makes (stacked in thirds), with its root and degree, or null. */
	function identify(pcs, key) {
		pcs = uniquePcs(pcs);
		for (var i = 0; i < pcs.length; i++) {
			var r = pcs[i], want = [r.L, letterUp(r, 2), letterUp(r, 4), letterUp(r, 6)];
			var ok = pcs.every(function (p) { return want.indexOf(p.L) >= 0; });
			var has3 = pcs.some(function (p) { return p.L === want[1]; });
			if (!ok || (!has3 && !pcs.some(function (p) { return p.L === want[2]; }))) { continue; }
			var tones = [r];
			[1, 2, 3].forEach(function (k) {
				var t = pcs.filter(function (p) { return p.L === want[k]; })[0];
				if (t) { tones[k] = t; }
				else if (k < 3) { tones[k] = { L: want[k], a: key ? fillAcc(key, want[k], k, r) : 0, missing: true }; }
			});
			var c = makeChord(tones.filter(Boolean), key ? degreeOf(key, r) : 0, key);
			c.missing = tones.filter(function (t) { return t && t.missing; }).map(function (t, k) { return t.L; });
			c.no3 = !!(tones[1] && tones[1].missing); c.no5 = !!(tones[2] && tones[2].missing);
			return c;
		}
		return null;
	}
	function fillAcc(key, L, k, r) { if (key.mode === 'minor' && L === key.lead.L && (degreeOf(key, r) === 5 || degreeOf(key, r) === 7)) { return key.lead.a; } return sigAcc(key, L); }
	/* The figure a chord makes over its bass: 5/3, 6/3, 6/4, 7, 6/5, 4/3, 4/2. */
	function inversionOf(chord, bassPc) {
		var k = -1; chord.tones.forEach(function (t, j) { if (t.L === bassPc.L) { k = j; } });
		if (chord.seventh) { return ['7', '6/5', '4/3', '4/2'][k] || '?'; }
		return ['5/3', '6/3', '6/4'][k] || '?';
	}
	var INV_MARK = { '5/3': '', '6/3': '⁶', '6/4': '⁶₄', '7': '⁷', '6/5': '⁶₅', '4/3': '⁴₃', '4/2': '⁴₂' };
	function label(chord, inv) { return chord.roman.replace(/7$/, '') + (INV_MARK[inv] != null ? INV_MARK[inv] : ''); }

	/* The chords a bass note could carry, under the exercise's parameters: each degree's triad
	   with this note as root (5/3), third (6/3) or fifth (6/4). */
	function candidates(bass, key, params) {
		var allowed = (PARAMS[params] || PARAMS.all).inv, b = pcOf(bass), out = [];
		chordsOf(key).forEach(function (c) {
			c.tones.forEach(function (t, k) {
				var inv = ['5/3', '6/3', '6/4'][k];
				if (samePc(t, b) && allowed.indexOf(inv) >= 0) { out.push({ chord: c, inv: inv, figure: inv, label: label(c, inv) }); }
			});
		});
		return out;
	}
	/* For a melody note: the chords it could belong to (as root, third or fifth), with the bass
	   each would want under the parameters. */
	function melodyCandidates(note, key, params) {
		var allowed = (PARAMS[params] || PARAMS.all).inv, n = pcOf(note), out = [];
		chordsOf(key).forEach(function (c) {
			if (!c.tones.some(function (t) { return samePc(t, n); })) { return; }
			allowed.forEach(function (inv) { var b = c.tones[['5/3', '6/3', '6/4'].indexOf(inv)]; out.push({ chord: c, inv: inv, bass: b, label: label(c, inv) }); });
		});
		return out;
	}

	/* ---------- reading a realisation ---------- */

	/* The score's slices: at every moment a note starts in any voice, what each voice sounds.
	   Returns { slices: [{t, bi, tick, notes: {v: {p:[...], ref}}, bass, figure}], keyboard }. */
	function slicesOf(score) {
		var VS = NM.voicesOf(score), starts = [], t0 = 0, notesByV = {};
		VS.forEach(function (v) { notesByV[v] = []; });
		score.bars.forEach(function (bar, bi) {
			var L = NM.barLen(score, bi);
			VS.forEach(function (v) {
				var list = NM.itemsOf(bar, v); if (!list) { return; }
				var st = NM.starts(bar, L, v);
				list.forEach(function (it, ii) {
					var t = t0 + st[ii], len = NM.ticksOf(it, L);
					var prev = notesByV[v][notesByV[v].length - 1];
					// a tie carries the note on: one note, not two
					if (prev && prev.tie && it.k === 'n' && prev.p.join() === it.p.join() && prev.end === t) { prev.end = t + len; prev.tie = !!it.tie; prev.figs = prev.figs.concat((it.figs || []).map(function (f) { return { t: f.t + (t - prev.t), f: f.f }; })); return; }
					if (it.k !== 'n') { return; }
					notesByV[v].push({ t: t, end: t + len, p: it.p.slice(), tie: !!it.tie, ref: { bi: bi, ii: ii, v: v }, figs: (it.figs || []).slice(), bi: bi, tick: st[ii] });
					starts.push(t);
				});
			});
			t0 += L;
		});
		// a figure part way through a held note is a moment too
		VS.forEach(function (v) { notesByV[v].forEach(function (n) { n.figs.forEach(function (f) { if (f.t > 0) { starts.push(n.t + f.t); } }); }); });
		starts = starts.filter(function (t, k) { return starts.indexOf(t) === k; }).sort(function (a, b) { return a - b; });
		var barAt = barStarts(score);
		var slices = starts.map(function (t) {
			var s = { t: t, notes: {}, where: barAt(t) };
			VS.forEach(function (v) {
				var n = notesByV[v].filter(function (x) { return x.t <= t && x.end > t; })[0];
				if (n) { s.notes[v] = { p: n.p, ref: n.ref, fresh: n.t === t, note: n }; }
			});
			return s;
		});
		var keyboard = slices.some(function (s) { return s.notes[1] && s.notes[1].p.length > 1; });
		slices.forEach(function (s) { assignParts(s, keyboard, score); });
		return { slices: slices.filter(function (s) { return s.B; }), keyboard: keyboard, notes: notesByV };
	}
	function barStarts(score) {
		var list = [], t0 = 0;
		score.bars.forEach(function (b, bi) { list.push({ bi: bi, t: t0 }); t0 += NM.barLen(score, bi); });
		return function (t) { var b = list[0]; list.forEach(function (x) { if (x.t <= t) { b = x; } }); return { bi: b.bi, tick: t - b.t }; };
	}
	/* Each slice's four parts. SATB: voice 1 soprano, 2 alto, 3 tenor, 4 bass (and on a single
	   staff the lowest note is the bass). Keyboard style: the upper notes top down, over the bass. */
	function assignParts(s, keyboard, score) {
		var grand = score.setup.clef === 'grand';
		var bassV = grand ? (s.notes[4] ? 4 : s.notes[3] && !s.notes[4] && !keyboard ? null : 3) : null;
		var all = [];
		Object.keys(s.notes).forEach(function (v) { s.notes[v].p.forEach(function (p) { all.push({ p: p, v: +v, ref: s.notes[v].ref, fresh: s.notes[v].fresh, note: s.notes[v].note }); }); });
		if (!all.length) { return; }
		all.sort(function (a, b) { return midi(b.p) - midi(a.p); });
		var bass = bassV && s.notes[bassV] ? all.filter(function (x) { return x.v === bassV; }).pop() : all[all.length - 1];
		s.B = bass;
		var upper = all.filter(function (x) { return x !== bass; });
		if (!keyboard && grand && s.notes[1] && s.notes[2] && s.notes[3] && s.notes[4]) {
			s.S = pick(all, 1); s.A = pick(all, 2); s.T = pick(all, 3); s.satb = true;
		} else { s.S = upper[0]; s.A = upper[1]; s.T = upper[2]; s.extra = upper.slice(3); }
		s.count = all.length;
		// the figure in force over the bass at this moment
		var n = bass.note, f = '';
		if (n && n.figs.length) { n.figs.forEach(function (x) { if (n.t + x.t <= s.t) { f = x.f; } }); }
		s.figure = n && n.figs.length ? f : null;
	}
	function pick(all, v) { return all.filter(function (x) { return x.v === v; })[0]; }

	/* ---------- the rules ---------- */

	var PARTS = ['S', 'A', 'T', 'B'], PNAME = { S: 'soprano', A: 'alto', T: 'tenor', B: 'bass' };
	var ORD = { 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 7: 'seventh', 9: 'ninth', 10: 'tenth' };
	var IVL = {}, P58 = {};
	function ivl(lo, hi) {
		var k = lo + '|' + hi; if (IVL[k]) { return IVL[k]; }
		var i = M.interval(lo, hi); i.name = i.name.replace(/(\d+)(st|nd|rd|th)/, function (x, d) { return ORD[d] || x; });
		return (IVL[k] = i);
	}
	function pClass5or8(a, b) { var k = a + '|' + b; if (P58[k] == null) { var i = ivl(a, b); P58[k] = i.simple === 5 && i.quality === 'P' ? 5 : (i.simple === 1 || i.simple === 8) && i.quality === 'P' ? 8 : 0; } return P58[k]; }
	function motion(a, b) { var d = midi(b) - midi(a); return d > 0 ? 1 : d < 0 ? -1 : 0; }
	function slicePitches(s) { var o = {}; PARTS.forEach(function (k) { if (s[k]) { o[k] = s[k].p; } }); return o; }

	/* Everything wrong or weak about a realisation. Each mark: {level: 'fault'|'weak', rule, text,
	   at: {bi, tick}, refs: [{bi, ii, v}]}. With the exercise (score.partimento): its parameters,
	   and the given part kept as given. */
	function check(score, opts) {
		opts = opts || {};
		var key = keyInfo(score.setup.key, score.setup.mode), px = score.partimento || {};
		var params = px.params || 'all';
		var rd = slicesOf(score), S = rd.slices, marks = [];
		if (px.figured && px.given !== 'melody') { S.forEach(function (s) { if (s.figure == null) { s.figure = ''; } }); } // figured: no figure is 5/3
		function mark(level, rule, text, s, parts) {
			var refs = []; (parts || []).forEach(function (k) { if (s[k] && s[k].ref && !refs.some(function (r) { return r.bi === s[k].ref.bi && r.ii === s[k].ref.ii && r.v === s[k].ref.v; })) { refs.push(s[k].ref); } });
			marks.push({ level: level, rule: rule, text: text, at: s.where, t: s.t, refs: refs });
		}
		var info = S.map(function (s) { return sliceChord(s, key); });
		// a passing note: one part moves by step through a note outside the chord the others hold
		S.forEach(function (s, k) {
			var b = S[k - 1], a = S[k + 1]; if (!b || !a || (info[k].chord && info[k].diatonic)) { return; }
			var fresh = PARTS.filter(function (q) { return s[q] && s[q].fresh; });
			if (fresh.length !== 1) { return; }
			var q = fresh[0], others = PARTS.filter(function (x) { return x !== q && s[x]; }).map(function (x) { return pcOf(s[x].p); });
			if (!b[q] || !a[q] || !identify(others, key)) { return; }
			var st = function (x, y) { return Math.abs(stepOf(x) - stepOf(y)); };
			// passing or neighbouring (by step both ways), or an appoggiatura or escape note (left by step)
			if (st(s[q].p, a[q].p) === 1 || (st(b[q].p, s[q].p) === 1 && st(s[q].p, a[q].p) <= 1)) { s.passing = true; info[k] = Object.assign({}, info[k - 1], { passing: true }); }
		});
		S.forEach(function (s, k) {
			var c = info[k], p = slicePitches(s);
			// four voices
			if (s.count < 4) { mark('weak', 'voices', s.count + ' voices sound here, not 4', s, ['B']); }
			if (s.extra && s.extra.length) { mark('weak', 'voices', s.count + ' notes sound here: four parts, one note each', s, ['S']); }
			// the chord (a passing note is judged by its line, not as a chord)
			if (s.passing) { /* nothing */ }
			else if (!c.chord) { mark('fault', 'chord', 'These notes are not a chord in thirds (' + c.pcs.map(pcPretty).join(', ') + ')', s, ['B']); }
			else {
				if (s.figure != null) {
					var want = figureTones(s.B.p, s.figure, key);
					var extra = c.pcs.filter(function (x) { return !want.some(function (y) { return samePc(x, y); }); });
					var missingFig = want.filter(function (x) { return !c.pcs.some(function (y) { return samePc(x, y); }); });
					if (extra.length) { mark('fault', 'figure', 'The figure ' + figText(s.figure) + ' over ' + pcPretty(pcOf(s.B.p)) + ' asks for ' + want.map(pcPretty).join(', ') + '; ' + extra.map(pcPretty).join(', ') + ' is not in it', s, PARTS); }
					else if (missingFig.length && !(missingFig.length === 1 && isFifthOf(missingFig[0], want) && !parseFigure(s.figure).acc[5])) { mark('fault', 'figure', 'The figure ' + figText(s.figure) + ' asks for ' + missingFig.map(pcPretty).join(', ') + ', which is missing', s, PARTS); }
				} else if (px.given !== 'melody' && PARAMS[params] && PARAMS[params].inv.indexOf(c.inv) < 0 && !c.chord.seventh) {
					mark('fault', 'params', label(c.chord, c.inv) + ' is a ' + c.inv + ' chord: the exercise asks for ' + PARAMS[params].name.toLowerCase(), s, ['B']);
				}
				if (!c.chord.degree || (!c.diatonic && s.figure == null)) { mark('weak', 'chromatic', c.chord.symbol + ' is not one of the key\'s chords', s, ['B']); }
				if (c.chord.no3) { mark('fault', 'third', 'The chord has no third (' + c.chord.symbol + ')', s, PARTS); }
				// doubling
				var counts = {}; PARTS.forEach(function (q) { if (p[q]) { var n = pcName(pcOf(p[q])); counts[n] = (counts[n] || 0) + 1; } });
				Object.keys(counts).forEach(function (n) {
					if (counts[n] < 2) { return; }
					var pc = pcOf(n + '4');
					if (isLead(key, pc) && (c.chord.degree === 5 || c.chord.degree === 7)) { mark('fault', 'double-lead', 'The leading note (' + pcPretty(pc) + ') is doubled', s, PARTS.filter(function (q) { return p[q] && samePc(pcOf(p[q]), pc); })); }
					if (c.chord.seventh && c.chord.tones[3] && samePc(c.chord.tones[3], pc)) { mark('fault', 'double-7', 'The seventh (' + pcPretty(pc) + ') is doubled', s, PARTS); }
				});
				if (c.inv === '6/4' && counts[pcName(pcOf(s.B.p))] < 2) { mark('weak', 'double-64', 'In a 6/4 chord the bass is the note to double', s, ['B']); }
				if (c.inv === '5/3' && c.chord.quality === 'dim' && !s.figure) { mark('weak', 'dim-root', c.chord.roman + ' is usually in first inversion (6/3), not root position', s, ['B']); }
				if (c.inv === '6/4' && !s.figure) { // a figured 6/4 is the composer's; one chosen is judged
					var nx = S[k + 1], pv = S[k - 1];
					var cadential = nx && nx.B && pcOf(nx.B.p).L === pcOf(s.B.p).L && info[k + 1].chord && info[k + 1].chord.degree === 5;
					var passing = pv && nx && pv.B && nx.B && Math.abs(stepOf(pv.B.p) - stepOf(s.B.p)) === 1 && Math.abs(stepOf(nx.B.p) - stepOf(s.B.p)) === 1 && motion(pv.B.p, s.B.p) === motion(s.B.p, nx.B.p);
					var pedal = pv && nx && pv.B && nx.B && pv.B.p === s.B.p && nx.B.p === s.B.p;
					if (!cadential && !passing && !pedal) { mark('weak', '64', 'A 6/4 chord is cadential (before the dominant on the same bass), passing or over a pedal: this one is none of them', s, ['B']); }
				}
			}
			// spacing, crossing, range
			if (p.S && p.A && midi(p.S) - midi(p.A) > 12) { mark('fault', 'spacing', 'More than an octave between soprano and alto', s, ['S', 'A']); }
			if (p.A && p.T && midi(p.A) - midi(p.T) > 12) { mark('fault', 'spacing', 'More than an octave between alto and tenor', s, ['A', 'T']); }
			if (p.T && p.B && midi(p.T) - midi(p.B) > 19) { mark('weak', 'spacing', 'More than a twelfth between tenor and bass', s, ['T', 'B']); }
			if (s.satb) {
				[['S', 'A'], ['A', 'T'], ['T', 'B']].forEach(function (pr) { if (midi(p[pr[0]]) < midi(p[pr[1]])) { mark('fault', 'crossing', 'The ' + PNAME[pr[0]] + ' is below the ' + PNAME[pr[1]] + ' (voices crossed)', s, pr); } });
			}
			PARTS.forEach(function (q) {
				if (!p[q] || (q === 'B' && px.given === 'bass') || (q === 'S' && px.given === 'melody')) { return; }
				var r = RANGE[q], m = midi(p[q]);
				if (m < midi(r[0]) || m > midi(r[2])) { mark('weak', 'range', 'The ' + PNAME[q] + '\'s ' + M.pretty(p[q], true) + ' is outside its range (' + M.pretty(r[0], true) + ' to ' + M.pretty(r[1], true) + ')', s, [q]); }
			});
			// from the slice before
			var b = S[k - 1]; if (!b) { return; }
			var q0 = slicePitches(b), cb = info[k - 1];
			PARTS.forEach(function (x, i) {
				PARTS.slice(i + 1).forEach(function (y) {
					if (!q0[x] || !q0[y] || !p[x] || !p[y]) { return; }
					var was = pClass5or8(q0[y], q0[x]), is = pClass5or8(p[y], p[x]);
					var mx = motion(q0[x], p[x]), my = motion(q0[y], p[y]);
					if (was && was === is && (mx || my) && !(q0[x] === p[x] && q0[y] === p[y])) {
						if (mx === my) { mark('fault', 'parallel', 'Parallel ' + (is === 5 ? 'fifths' : 'octaves') + ' between ' + PNAME[x] + ' and ' + PNAME[y], s, [x, y]); }
						else if (mx && my) { mark('fault', 'parallel', (is === 5 ? 'Fifths' : 'Octaves') + ' by contrary motion between ' + PNAME[x] + ' and ' + PNAME[y], s, [x, y]); }
					}
					// hidden fifths and octaves: the outer parts in similar motion into a perfect interval, the soprano leaping
					if (x === 'S' && y === 'B' && is && !was && mx && mx === my && Math.abs(stepOf(p.S) - stepOf(q0.S)) > 1) {
						mark('fault', 'hidden', 'Hidden ' + (is === 5 ? 'fifths' : 'octaves') + ': the outer parts move the same way into a ' + (is === 5 ? 'fifth' : 'octave') + ' with a leap in the soprano', s, ['S', 'B']);
					}
				});
				if (!q0[x] || !p[x]) { return; }
				if ((x === 'B' && px.given === 'bass' && px.givenSeq) || (x === 'S' && px.given === 'melody' && px.givenSeq)) { return; } // the given line is as given
				// melodic lines
				var mi = ivl(q0[x], p[x]);
				if (mi.quality === 'A' || mi.quality === 'AA') { mark('fault', 'melodic', 'The ' + PNAME[x] + ' moves by an ' + mi.name + ' (' + M.pretty(q0[x], true) + ' to ' + M.pretty(p[x], true) + ')', s, [x]); }
				else if (mi.num > 8) { mark('fault', 'leap', 'The ' + PNAME[x] + ' leaps more than an octave', s, [x]); }
				else if (x !== 'B' && mi.simple === 7 && mi.num === 7) { mark('weak', 'leap', 'The ' + PNAME[x] + ' leaps a seventh', s, [x]); }
				else if ((x === 'A' || x === 'T') && mi.num > 5) { mark('weak', 'leap', 'The ' + PNAME[x] + ' leaps a ' + mi.name + ': inner parts move little', s, [x]); }
				// the leading note rises to the tonic in the outer parts
				if (cb.chord && (cb.chord.degree === 5 || cb.chord.degree === 7) && c.chord && c.chord.degree === 1 && isLead(key, pcOf(q0[x])) && !samePc(pcOf(p[x]), key.tonic) && (x === 'S' || x === 'B')) {
					mark('fault', 'lead', 'The leading note in the ' + PNAME[x] + ' should rise to the tonic', s, [x]);
				}
				// a seventh falls by step
				if (cb.chord && cb.chord.seventh && cb.chord.tones[3] && samePc(pcOf(q0[x]), cb.chord.tones[3]) && q0[x] !== p[x]) {
					if (!(motion(q0[x], p[x]) < 0 && Math.abs(stepOf(p[x]) - stepOf(q0[x])) === 1)) { mark('fault', 'seventh', 'The seventh (' + M.pretty(q0[x], true) + ') in the ' + PNAME[x] + ' should fall a step', s, [x]); }
				}
			});
			if (s.satb && b.satb) {
				[['S', 'A'], ['A', 'T'], ['T', 'B']].forEach(function (pr) {
					if (midi(p[pr[1]]) > midi(q0[pr[0]]) || midi(p[pr[0]]) < midi(q0[pr[1]])) { mark('weak', 'overlap', 'The ' + PNAME[pr[0]] + ' and ' + PNAME[pr[1]] + ' overlap (one passes where the other just was)', s, pr); }
				});
			}
		});
		// the given part kept
		if (px.givenSeq && px.givenSeq.length) {
			var part = px.given === 'melody' ? 'S' : 'B', changed = 0, first = null;
			px.givenSeq.forEach(function (g) {
				var s = S.filter(function (x) { return x.t === g.t; })[0];
				var p = s && s[part] && s[part].p;
				if (!p || p !== g.p) { changed++; if (!first && s) { first = s; } }
			});
			if (changed) { var s0 = first || S[0]; if (s0) { mark('fault', 'given', 'The given ' + (px.given === 'melody' ? 'melody' : 'bass') + ' has been changed (' + changed + (changed > 1 ? ' notes' : ' note') + ')', s0, [part]); } }
		}
		// a cadence at the end
		var last = info[info.length - 1], pen = info[info.length - 2];
		if (last && last.chord && !(last.chord.degree === 1 && last.inv === '5/3')) { mark('weak', 'cadence', 'The last chord is usually the tonic in root position', S[S.length - 1], ['B']); }
		if (last && pen && last.chord && pen.chord && last.chord.degree === 1 && !(pen.chord.degree === 5 || pen.chord.degree === 7 || pen.chord.degree === 4)) { mark('weak', 'cadence', 'The chord before the last is usually the dominant', S[S.length - 2], ['B']); }
		marks.sort(function (a, b) { return a.t - b.t || (a.level === 'fault' ? -1 : 1); });
		return { marks: marks, slices: S, info: info, key: key, keyboard: rd.keyboard };
	}
	function figText(f) { return f === '' ? '5/3 (no figure)' : String(f).replace(/#/g, '♯').replace(/b/g, '♭'); }
	function isFifthOf(pc, want) { var b = want[0]; return pc.L === letterUp(b, 4); }
	/* The chord sounding in a slice: its pitch classes, the chord, its figure over the bass. */
	function sliceChord(s, key) {
		var pcs = []; ['S', 'A', 'T', 'B'].forEach(function (k) { if (s[k]) { pcs.push(pcOf(s[k].p)); } }); (s.extra || []).forEach(function (x) { pcs.push(pcOf(x.p)); });
		pcs = uniquePcs(pcs);
		var chord = identify(pcs, key);
		var inv = chord ? inversionOf(chord, pcOf(s.B.p)) : null;
		var diatonic = chord ? chordsOf(key, chord.seventh).some(function (c) { return c.tones.every(function (t, j) { return !chord.tones[j] || samePc(t, chord.tones[j]); }); }) : false;
		return { pcs: pcs, chord: chord, inv: inv, diatonic: diatonic, label: chord ? label(chord, inv) : '?' };
	}

	/* ---------- realising: the best voicing, and better choices ---------- */

	/* Every voicing of a chord over a bass (or under a soprano) within the voices' ranges: no
	   crossing, octaves at most between the upper parts, the third always there. */
	function voicings(tones, fixed, opts) {
		opts = opts || {};
		var out = [], lim = opts.stretch ? 2 : 1;
		function pitches(part) {
			var lo = midi(RANGE[part][0]), hi = midi(RANGE[part][lim]), list = [];
			tones.forEach(function (t) { for (var o = 1; o <= 6; o++) { var p = pcName(t) + o; var m = midi(p); if (m >= lo && m <= hi) { list.push(p); } } });
			return list;
		}
		var Bs = fixed.B ? [fixed.B] : pitches('B'), Ss = fixed.S ? [fixed.S] : pitches('S'), As = pitches('A'), Ts = pitches('T');
		Bs.forEach(function (B) {
			if (opts.bassPc && !samePc(pcOf(B), opts.bassPc)) { return; }
			Ts.forEach(function (T) {
				if (midi(T) < midi(B) || midi(T) - midi(B) > 19) { return; }
				As.forEach(function (A) {
					if (midi(A) < midi(T) || midi(A) - midi(T) > 12) { return; }
					Ss.forEach(function (S) {
						if (midi(S) < midi(A) || midi(S) - midi(A) > 12) { return; }
						var v = { S: S, A: A, T: T, B: B };
						var have = uniquePcs([S, A, T, B].map(pcOf));
						if (!tones.slice(0, 2).every(function (t) { return have.some(function (h) { return samePc(h, t); }); })) { return; }
						if (tones[3] && !have.some(function (h) { return samePc(h, tones[3]); })) { return; }
						// an inverted seventh chord needs all four of its notes
						if (tones[3] && !samePc(pcOf(B), tones[0]) && !tones.every(function (t) { return have.some(function (h) { return samePc(h, t); }); })) { return; }
						out.push(v);
					});
				});
			});
		});
		return out;
	}
	/* What a voicing costs on its own: doubling and range. */
	function voicingCost(v, ch, key, inv) {
		var cost = 0, counts = {};
		PARTS.forEach(function (q) { var n = pcName(pcOf(v[q])); counts[n] = (counts[n] || 0) + 1; });
		if (ch.degree === 5 || ch.degree === 7) { if (counts[pcName(key.lead)] > 1) { cost += 80; } }
		if (ch.seventh && counts[pcName(ch.tones[3])] > 1) { cost += 80; }
		if (inv === '5/3' && counts[pcName(ch.tones[0])] < 2 && !ch.seventh) { cost += 6; }
		if (inv === '6/4' && counts[pcName(ch.tones[2])] < 2) { cost += 15; }
		if (!counts[pcName(ch.tones[2])]) { cost += 4; }
		PARTS.forEach(function (q) { var r = RANGE[q], m = midi(v[q]); if (m > midi(r[1])) { cost += 8; } if (q !== 'B') { cost += Math.abs(m - (midi(r[0]) + midi(r[1])) / 2) * 0.4; } });
		return cost;
	}
	/* What moving from one voicing to the next costs: the rules, then how far the parts move. */
	function moveCost(a, b, ca, cb, key) {
		if (!a) { return 0; }
		var cost = 0;
		PARTS.forEach(function (x, i) {
			PARTS.slice(i + 1).forEach(function (y) {
				var was = pClass5or8(a[y], a[x]), is = pClass5or8(b[y], b[x]);
				var mx = motion(a[x], b[x]), my = motion(a[y], b[y]);
				if (was && was === is && (mx || my) && !(a[x] === b[x] && a[y] === b[y])) { cost += 200; }
				if (x === 'S' && y === 'B' && is && !was && mx && mx === my && Math.abs(stepOf(b.S) - stepOf(a.S)) > 1) { cost += 60; }
			});
			var mi = ivl(a[x], b[x]);
			if (mi.quality === 'A' || mi.quality === 'AA') { cost += 120; }
			if (mi.num > 8) { cost += 100; }
			if (x !== 'B') { var d = Math.abs(midi(b[x]) - midi(a[x])); cost += d * (x === 'S' ? 1 : 1.5) + (d > 4 && x !== 'S' ? 6 : 0); }
			if (ca && (ca.degree === 5 || ca.degree === 7) && cb && cb.degree === 1 && isLead(key, pcOf(a[x])) && !samePc(pcOf(b[x]), key.tonic)) { cost += x === 'S' || x === 'B' ? 90 : 15; }
			if (ca && ca.seventh && samePc(pcOf(a[x]), ca.tones[3]) && !(motion(a[x], b[x]) < 0 && Math.abs(stepOf(b[x]) - stepOf(a[x])) === 1)) { cost += 90; }
		});
		[['S', 'A'], ['A', 'T'], ['T', 'B']].forEach(function (pr) { if (midi(b[pr[1]]) > midi(a[pr[0]]) || midi(b[pr[0]]) < midi(a[pr[1]])) { cost += 20; } });
		return cost;
	}
	/* The chord to put over a bass (or under a melody note) and what it costs as a choice: the
	   figure's chord if figured; otherwise the candidates, with the rule of the octave's choice
	   cheapest (5/3 on 1, 4 and 5; 6/3 on the others) and a 6/4 dearer unless cadential. */
	var OCTAVE_RULE = { 1: '5/3', 2: '6/3', 3: '6/3', 4: '5/3', 5: '5/3', 6: '6/3', 7: '6/3' };
	function choicesFor(slot, key, params, given) {
		if (given === 'melody') {
			return melodyCandidates(slot.p, key, params).map(function (c) { return { chord: c.chord, inv: c.inv, bassPc: c.bass, cost: (OCTAVE_RULE[degreeOf(key, c.bass)] === c.inv ? 0 : 8) + (c.inv === '6/4' ? 20 : 0) + (c.chord.quality === 'dim' && c.inv === '5/3' ? 30 : 0), label: c.label }; });
		}
		if (slot.figure != null) {
			var tones = figureTones(slot.p, slot.figure, key), ch = identify(tones, key);
			if (!ch) { return []; }
			var full = ch.tones.filter(function (t) { return !t.missing; });
			ch.tones = full.length >= 3 ? full : ch.tones;
			return [{ chord: ch, inv: inversionOf(ch, pcOf(slot.p)), cost: 0, label: label(ch, inversionOf(ch, pcOf(slot.p))) }];
		}
		var d = degreeOf(key, pcOf(slot.p));
		return candidates(slot.p, key, params).map(function (c) { return { chord: c.chord, inv: c.inv, cost: (OCTAVE_RULE[d] === c.inv ? 0 : 6) + (c.inv === '6/4' ? 25 : 0) + (c.chord.quality === 'dim' && c.inv === '5/3' ? 30 : 0), label: c.label }; });
	}
	/* A realisation of the given part: the cheapest path through every slot's choices and voicings
	   (a Viterbi search). slots: [{t, p, figure, where}] for the given part. Returns
	   [{slot, chord, inv, label, v: {S, A, T, B}}] or null. */
	function realise(slots, key, params, given, opts) {
		opts = opts || {};
		// a note that no chord takes (a chromatic passing note) passes over the chord before it
		slots = slots.filter(function (slot, k) { return k === 0 || choicesFor(slot, key, params, given).length; });
		var layers = slots.map(function (slot, k) {
			var opts2 = choicesFor(slot, key, params, given), states = [];
			opts2.forEach(function (ch) {
				var fixed = given === 'melody' ? { S: slot.p } : { B: slot.p };
				var vs = voicings(ch.chord.tones, fixed, { bassPc: given === 'melody' ? ch.bassPc : null });
				if (!vs.length) { vs = voicings(ch.chord.tones, fixed, { stretch: true, bassPc: given === 'melody' ? ch.bassPc : null }); }
				vs.forEach(function (v) { states.push({ ch: ch, v: v, own: ch.cost + voicingCost(v, ch.chord, key, ch.inv) }); });
			});
			// the end: the tonic, in root position
			if (k === slots.length - 1) { states.forEach(function (s) { if (!(s.ch.chord.degree === 1 && s.ch.inv === '5/3')) { s.own += 40; } }); }
			if (k === slots.length - 2) { states.forEach(function (s) { if (s.ch.chord.degree !== 5 && s.ch.chord.degree !== 7) { s.own += 12; } }); }
			if (states.length > 60) { states.sort(function (x, y) { return x.own - y.own; }); states = states.slice(0, 60); }
			if (opts.fix && opts.fix[k]) { states = states.filter(function (s) { return PARTS.every(function (q) { return !opts.fix[k][q] || s.v[q] === opts.fix[k][q]; }); }); }
			return states;
		});
		if (layers.some(function (l) { return !l.length; })) { return null; }
		var best = layers[0].map(function (s) { return { cost: s.own, back: -1 }; });
		for (var k = 1; k < layers.length; k++) {
			var prevL = layers[k - 1], cur = layers[k], nb = [];
			cur.forEach(function (s, j) {
				var bc = Infinity, bi = -1;
				prevL.forEach(function (p, i) {
					var c = best[i].cost + moveCost(p.v, s.v, p.ch.chord, s.ch.chord, key);
					if (c < bc) { bc = c; bi = i; }
				});
				nb[j] = { cost: bc + s.own, back: bi };
			});
			best = nb;
			layers[k].best = nb;
		}
		layers[0].best = layers[0].map(function (s) { return { cost: s.own, back: -1 }; });
		var end = 0, last = layers[layers.length - 1].best;
		last.forEach(function (b, j) { if (b.cost < last[end].cost) { end = j; } });
		var path = [], j2 = end;
		for (var k2 = layers.length - 1; k2 >= 0; k2--) { var st = layers[k2][j2]; path.unshift({ slot: slots[k2], chord: st.ch.chord, inv: st.ch.inv, label: st.ch.label, v: st.v }); j2 = layers[k2].best[j2].back; }
		path.cost = last[end].cost; path.slots = slots;
		return path;
	}
	/* The given part's slots: one a note, or one a figure where a held note has several. */
	function slotsOf(score) {
		var px = score.partimento || {}, given = px.given === 'melody' ? 'melody' : 'bass';
		var rd = slicesOf(score), v = given === 'melody' ? 1 : (score.setup.clef === 'grand' ? 4 : 1);
		var notes = rd.notes[v] || [];
		if (!notes.length && given === 'bass' && score.setup.clef === 'grand') { notes = rd.notes[3] || []; }
		var out = [], barAt = barStarts(score);
		notes.forEach(function (n) {
			var p = given === 'melody' ? n.p[n.p.length - 1] : n.p[0];
			if (n.figs.length) { n.figs.forEach(function (f) { out.push({ t: n.t + f.t, p: p, figure: f.f, where: barAt(n.t + f.t), ref: n.ref, len: n.end - n.t }); }); }
			else { out.push({ t: n.t, p: p, figure: px.figured && given === 'bass' ? '' : null, where: barAt(n.t), ref: n.ref, len: n.end - n.t }); }
		});
		return out;
	}

	/* The reviewer: the checker's marks, and where a better choice was there to make, what it
	   was. Better means fewer faults and weaknesses, then smoother parts: each moment's voicing is
	   tried against the best one for the same chord, with the moments either side as written. */
	function review(score) {
		var res = check(score), key = res.key, px = score.partimento || {}, params = px.params || 'all';
		var tips = [], S = res.slices;
		S.forEach(function (s, k) {
			var c = res.info[k]; if (!c.chord || !s.S || !s.A || !s.T) { return; }
			var here = { S: s.S.p, A: s.A.p, T: s.T.p, B: s.B.p };
			var prev = S[k - 1] && S[k - 1].S && S[k - 1].A && S[k - 1].T ? { S: S[k - 1].S.p, A: S[k - 1].A.p, T: S[k - 1].T.p, B: S[k - 1].B.p } : null;
			var next = S[k + 1] && S[k + 1].S && S[k + 1].A && S[k + 1].T ? { S: S[k + 1].S.p, A: S[k + 1].A.p, T: S[k + 1].T.p, B: S[k + 1].B.p } : null;
			var cp = prev && res.info[k - 1].chord, cn = next && res.info[k + 1].chord;
			function total(v, ch, inv) { return voicingCost(v, ch, key, inv) + moveCost(prev, v, cp, ch, key) + (next ? moveCost(v, next, ch, cn, key) : 0); }
			var ch = c.chord, tones = ch.tones.filter(function (t) { return !t.missing; });
			if (tones.length < 3) { tones = ch.tones; }
			var mine = total(here, ch, c.inv);
			var fixed = px.given === 'melody' ? { S: here.S, B: here.B } : { B: here.B };
			var best = null;
			voicings(tones, fixed).forEach(function (v) { var t = total(v, ch, c.inv); if (!best || t < best.t) { best = { v: v, t: t }; } });
			var faultHere = res.marks.some(function (m) { return m.t === s.t && m.level === 'fault'; });
			if (best && best.t < mine - (faultHere ? 20 : 45)) {
				var moved = PARTS.filter(function (q) { return best.v[q] !== here[q]; });
				if (moved.length) { tips.push({ level: 'tip', rule: 'voicing', at: s.where, t: s.t, refs: moved.map(function (q) { return s[q] && s[q].ref; }).filter(Boolean),
					text: 'A better spacing of ' + c.label + ': ' + moved.map(function (q) { return PNAME[q] + ' ' + M.pretty(best.v[q], true); }).join(', ') + (faultHere ? ' (it avoids the fault here)' : ' (smoother parts)') , v: best.v }); }
			}
			// unfigured: was another chord the better choice for this bass note?
			if (s.figure == null && px.given !== 'melody' && s.B.fresh && !tips.some(function (x) { return x.t === s.t; })) {
				var alts = choicesFor({ p: s.B.p, figure: null }, key, params, 'bass');
				var bestAlt = null;
				alts.forEach(function (a) {
					if (a.chord.degree === ch.degree && a.inv === c.inv) { return; }
					voicings(a.chord.tones, { B: here.B }).forEach(function (v) { var t = total(v, a.chord, a.inv) + a.cost; if (!bestAlt || t < bestAlt.t) { bestAlt = { a: a, v: v, t: t }; } });
				});
				var myChoice = alts.filter(function (a) { return a.chord.degree === ch.degree && a.inv === c.inv; })[0];
				if (bestAlt && faultHere && bestAlt.t + 20 < mine + (myChoice ? myChoice.cost : 10)) {
					tips.push({ level: 'tip', rule: 'choice', at: s.where, t: s.t, refs: [s.B.ref], text: bestAlt.a.label + ' here would have avoided the fault (' + PARAMS[params].name.toLowerCase() + ' allow it)', v: bestAlt.v });
				}
			}
		});
		var all = res.marks.concat(tips).sort(function (a, b) { return a.t - b.t || ORDER[a.level] - ORDER[b.level]; });
		var faults = res.marks.filter(function (m) { return m.level === 'fault'; }).length, weak = res.marks.filter(function (m) { return m.level === 'weak'; }).length;
		return { marks: all, faults: faults, weak: weak, tips: tips.length, slices: S, info: res.info, key: key,
			verdict: !S.length ? 'Nothing to check yet' : faults ? faults + (faults > 1 ? ' faults' : ' fault') + ' to put right' : weak ? 'Correct, with ' + weak + (weak > 1 ? ' points' : ' point') + ' of style' : 'Correct' };
	}
	var ORDER = { fault: 0, weak: 1, tip: 2 };

	/* The model realisation written into a copy of the score: SATB in voices 1 to 4 (the given part
	   kept), one chord a slot, each lasting to the next slot. */
	function modelScore(score) {
		var px = score.partimento || {}, key = keyInfo(score.setup.key, score.setup.mode);
		var slots = slotsOf(score); if (!slots.length) { return null; }
		var path = realise(slots, key, px.params || 'all', px.given === 'melody' ? 'melody' : 'bass');
		if (!path) { return null; }
		var s = NM.clone(score);
		if (s.setup.clef !== 'grand') { s.setup.clef = 'grand'; s.view.tab = false; }
		var given = px.given === 'melody' ? 1 : 4;
		var vs = [1, 2, 3, 4].filter(function (v) { return v !== given; });
		var barAt = barStarts(s);
		s.bars.forEach(function (b, bi) { vs.forEach(function (v) { if (v === 1) { b.items = NM.emptyItems(); } else { delete b['v' + v]; } }); NM.voicesOf(s).forEach(function (v) { NM.tidyBar(s, bi, v); }); });
		var part = { 1: 'S', 2: 'A', 3: 'T', 4: 'B' };
		path.forEach(function (st, k) {
			var t = st.slot.t, end = k < path.length - 1 ? path[k + 1].slot.t : st.slot.t + st.slot.len;
			vs.forEach(function (v) { writeSpan(s, barAt, t, end, st.v[part[v]], v); });
		});
		s.meta.subtitle = (s.meta.subtitle ? s.meta.subtitle + ' · ' : '') + 'model realisation';
		delete s.id;
		return { score: NM.check(s), path: path };
	}
	/* A pitch held from t to end (global ticks), tied over barlines. */
	function writeSpan(s, barAt, t, end, p, v) {
		var at = barAt(t), left = end - t, c = { bi: at.bi, tick: at.tick };
		while (left > 0) {
			var room = NM.barLen(s, c.bi) - c.tick, take = Math.min(left, room);
			var vals = NM.noteValues(take);
			vals.forEach(function (nv, j) {
				var lastPiece = left - take <= 0 && j === vals.length - 1;
				var r = NM.writeAt(s, c.bi, c.tick, { k: 'n', p: [p], d: nv.d, dots: nv.dots, art: [], tie: !lastPiece }, v);
				c = { bi: r.bi, tick: r.tick };
			});
			left -= take;
		}
	}

	/* ---------- an exercise ---------- */

	/* A score made into an exercise: which part is given, its notes as given (for the checker),
	   the parameters and where it comes from. */
	function makeExercise(score, o) {
		o = o || {};
		var s = NM.clone(score);
		s.partimento = { given: o.given === 'melody' ? 'melody' : 'bass', params: o.params || 'all', source: o.source || '', id: o.id || ('px' + Date.now().toString(36)) };
		var slots = slotsOf(s);
		s.partimento.givenSeq = slots.filter(function (x, k) { return k === 0 || slots[k - 1].t !== x.t; }).map(function (x) { return { t: x.t, p: x.p }; });
		return s;
	}

	/* Under each note of the given part, the chords it could belong to (the practice's third
	   step), as lines for the engraver: {item number: ['I', 'vi⁶', 'IV⁶₄']}. A figured note shows
	   its figure's chord instead. */
	function optionsUnder(score) {
		var px = score.partimento || {}, key = keyInfo(score.setup.key, score.setup.mode), params = px.params || 'all';
		var given = px.given === 'melody' ? 'melody' : 'bass';
		var v = given === 'melody' ? 1 : score.setup.clef !== 'grand' ? 1 : score.bars.some(function (b) { return b.v4; }) ? 4 : 3;
		var out = {};
		score.bars.forEach(function (bar, bi) {
			(NM.itemsOf(bar, v) || []).forEach(function (it, ii) {
				if (it.k !== 'n' || !it.p.length) { return; }
				var prev = ii > 0 ? NM.itemsOf(bar, v)[ii - 1] : bi > 0 ? (function () { var l = NM.itemsOf(score.bars[bi - 1], v); return l && l[l.length - 1]; })() : null;
				if (prev && prev.tie) { return; }
				var p = given === 'melody' ? it.p[it.p.length - 1] : it.p[0], lines;
				if (given === 'bass' && it.figs && it.figs.length) {
					lines = it.figs.map(function (f) { var ch = identify(figureTones(p, f.f, key), key); return ch ? label(ch, inversionOf(ch, pcOf(p))) : '?'; });
					lines = [lines.join(' ')];
				} else if (given === 'bass') { lines = candidates(p, key, params).map(function (c) { return c.label; }); }
				else { lines = melodyCandidates(p, key, params).filter(function (c) { return c.inv === '5/3' || params !== 'all'; }).map(function (c) { return c.label; }); }
				if (lines.length) { out[NM.indexOf(score, bi, ii, v)] = lines; }
			});
		});
		return out;
	}

	var NPT = {
		RANGE: RANGE, PARAMS: PARAMS, ROMAN: ROMAN,
		pcOf: pcOf, pcName: pcName, pcPretty: pcPretty, keyInfo: keyInfo, degreeOf: degreeOf, chordsOf: chordsOf,
		parseFigure: parseFigure, figureTones: figureTones, identify: identify, inversionOf: inversionOf, label: label,
		candidates: candidates, melodyCandidates: melodyCandidates,
		slicesOf: slicesOf, check: check, review: review, voicings: voicings, realise: realise, slotsOf: slotsOf, modelScore: modelScore, makeExercise: makeExercise, optionsUnder: optionsUnder
	};
	if (typeof module !== 'undefined' && module.exports) { module.exports = NPT; } else { root.NPT = NPT; }
})(typeof window !== 'undefined' ? window : this);
