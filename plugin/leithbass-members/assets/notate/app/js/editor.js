/* Leith Bass Space NOTATE · editing.

   The editor holds the score, the selection, the note input caret and the undo history, and
   every command that changes the score goes through edit(), which keeps one step to undo,
   redraws and keeps a copy in the browser.

   A reference to an item is {bi, ii, v} (v: the voice, 1 or 2).
   Selection: null, {type: 'item', a: ref, b: ref} (a range of notes and rests in one voice, a and
   b in order) or {type: 'bars', a: bi, b: bi}.
   Note input: E.input is true, E.caret is {bi, tick}, in voice E.voice: where the next note goes.
   E.last is the item just written, which accidentals, ties and articulations change.
   Re-input (E.reinput): letters give the next note a new pitch and keep its rhythm and marks. */
(function (root) {
	'use strict';
	var NM = root.NM, RDM = root.RDM;

	var E = {
		score: null, sel: null, input: false, reinput: false, voice: 1, caret: { bi: 0, tick: 0 }, last: null,
		dur: 'q', dots: 0, undo: [], redo: [], clip: null, listeners: [], dirty: false, file: { name: null, handle: null },
		message: ''
	};

	function emit(what) { E.listeners.forEach(function (f) { f(what || 'all'); }); }
	E.on = function (f) { E.listeners.push(f); };
	E.say = function (msg) { E.message = msg; emit('message'); };

	E.load = function (score, file, dirty) {
		E.score = NM.check(score); E.sel = null; E.input = false; E.reinput = false; E.voice = 1; E.caret = { bi: 0, tick: 0 }; E.last = null;
		E.undo = []; E.redo = []; E.dirty = !!dirty; E.file = file || { name: null, handle: null };
		emit('load');
	};

	/* Every change: one step to undo, then a redraw. */
	E.edit = function (fn, label) {
		var before = JSON.stringify(E.score);
		var res;
		try { res = fn(); }
		catch (err) { E.score = JSON.parse(before); E.say('That didn\'t work: ' + err.message); emit('score'); return null; }
		if (res === false) { return null; }
		E.undo.push({ s: before, sel: E.sel, caret: E.caret, label: label || '' });
		if (E.undo.length > 300) { E.undo.shift(); }
		E.redo = []; E.dirty = true; E.score.modified = Date.now();
		emit('score');
		return res;
	};
	E.undoStep = function () {
		var u = E.undo.pop(); if (!u) { E.say('Nothing to undo'); return; }
		E.redo.push({ s: JSON.stringify(E.score), sel: E.sel, caret: E.caret, label: u.label });
		E.score = JSON.parse(u.s); E.sel = u.sel; E.caret = u.caret; E.last = null; E.dirty = true;
		E.say('Undone' + (u.label ? ': ' + u.label : ''));
		emit('score');
	};
	E.redoStep = function () {
		var u = E.redo.pop(); if (!u) { E.say('Nothing to redo'); return; }
		E.undo.push({ s: JSON.stringify(E.score), sel: E.sel, caret: E.caret, label: u.label });
		E.score = JSON.parse(u.s); E.sel = u.sel; E.caret = u.caret; E.last = null; E.dirty = true;
		E.say('Redone' + (u.label ? ': ' + u.label : ''));
		emit('score');
	};

	/* ---------- selection ---------- */

	function item(r) { return NM.getItem(E.score, r); }
	E.item = item;
	function idx(r) { return NM.indexOf(E.score, r.bi, r.ii, r.v); }
	function ref(n) { return NM.fromIndex(E.score, n); }
	function same(a, b) { return a && b && a.bi === b.bi && a.ii === b.ii && (a.v || 1) === (b.v || 1); }
	E.selectItem = function (r, extend) {
		if (!r || !item(r)) { return; }
		r = { bi: r.bi, ii: r.ii, v: r.v || 1 };
		if (extend && E.sel && E.sel.type === 'item' && (E.sel.anchor.v || 1) === r.v) {
			var anchor = E.sel.anchor;
			var a = idx(anchor), b = idx(r);
			E.sel = { type: 'item', a: a <= b ? anchor : r, b: a <= b ? r : anchor, anchor: anchor };
		} else { E.sel = { type: 'item', a: r, b: r, anchor: r }; }
		E.last = null;
		emit('selection');
	};
	E.selectBars = function (a, b, extend) {
		if (extend && E.sel) { var from = E.sel.type === 'bars' ? E.sel.anchor : E.sel.a.bi; a = Math.min(from, b); b = Math.max(from, b); E.sel = { type: 'bars', a: a, b: b, anchor: from }; }
		else { E.sel = { type: 'bars', a: a, b: b == null ? a : b, anchor: a }; }
		E.last = null;
		emit('selection');
	};
	E.selectAll = function () { E.sel = { type: 'bars', a: 0, b: E.score.bars.length - 1, anchor: 0 }; emit('selection'); };
	E.deselect = function () { E.sel = null; E.last = null; emit('selection'); };
	/* The items a command acts on: the note just written (in note input), or the selection. A bar
	   selection takes both voices. */
	E.targets = function () {
		if ((E.input || E.reinput) && E.last && item(E.last)) { return [E.last]; }
		if (!E.sel) { return []; }
		var out = [];
		if (E.sel.type === 'item') { for (var n = idx(E.sel.a); n <= idx(E.sel.b); n++) { var r = ref(n); if (r) { out.push(r); } } }
		else {
			for (var b = E.sel.a; b <= E.sel.b; b++) {
				NM.voicesOf(E.score).forEach(function (v) { (NM.itemsOf(E.score.bars[b], v) || []).forEach(function (it, ii) { out.push({ bi: b, ii: ii, v: v }); }); });
			}
		}
		return out;
	};
	E.noteTargets = function () { return E.targets().filter(function (r) { var it = item(r); return it && it.k === 'n'; }); };
	E.selectedBars = function () {
		if (!E.sel) { return E.input ? [Math.min(E.caret.bi, E.score.bars.length - 1)] : []; }
		var a = E.sel.type === 'bars' ? E.sel.a : E.sel.a.bi, b = E.sel.type === 'bars' ? E.sel.b : E.sel.b.bi, out = [];
		for (var k = a; k <= b; k++) { out.push(k); }
		return out;
	};
	/* After an edit, find an item again by where it starts. */
	function refAt(bi, tick, v) { var at = NM.itemAt(E.score, bi, tick, v); return at ? { bi: bi, ii: at.i, v: v || 1 } : null; }

	E.move = function (dir, extend, byBar) {
		if (E.input) { return moveCaret(dir, byBar); }
		if (!E.sel) { E.selectItem({ bi: 0, ii: 0, v: 1 }); return; }
		if (E.sel.type === 'bars') {
			var nb = Math.max(0, Math.min(E.score.bars.length - 1, (dir > 0 ? E.sel.b : E.sel.a) + dir));
			E.selectBars(nb, nb, extend); return;
		}
		var v = E.sel.a.v || 1;
		var from = extend ? (same(E.sel.anchor, E.sel.a) ? E.sel.b : E.sel.a) : (dir > 0 ? E.sel.b : E.sel.a);
		var list = NM.flat(E.score, v), k = -1;
		list.forEach(function (e, j) { if (e.bi === from.bi && e.ii === from.ii) { k = j; } });
		if (byBar) {
			var tb = from.bi + dir, cand = list.filter(function (e) { return dir > 0 ? e.bi >= tb : e.bi <= tb; });
			var pick = dir > 0 ? cand[0] : cand.filter(function (e) { return e.bi === (cand.length ? cand[cand.length - 1].bi : -1); })[0];
			if (pick) { E.selectItem(pick, extend); }
			return;
		}
		var nk = Math.max(0, Math.min(list.length - 1, k + dir));
		if (list[nk]) { E.selectItem(list[nk], extend); }
	};
	function moveCaret(dir, byBar) {
		var c = E.caret, v = E.voice;
		if (byBar) { E.caret = { bi: Math.max(0, Math.min(E.score.bars.length - 1, c.bi + dir)), tick: 0 }; }
		else if (dir > 0) {
			var L = NM.barLen(E.score, c.bi), at = NM.itemAt(E.score, c.bi, c.tick, v);
			var end = at ? at.end : c.tick + NM.barLen(E.score, c.bi);
			E.caret = end >= L ? { bi: c.bi + 1, tick: 0 } : { bi: c.bi, tick: end };
			if (E.caret.bi >= E.score.bars.length) { E.caret = { bi: E.score.bars.length - 1, tick: NM.barLen(E.score, E.score.bars.length - 1) }; }
		} else {
			if (c.tick > 0) { var at2 = NM.itemAt(E.score, c.bi, c.tick - 1, v); E.caret = { bi: c.bi, tick: at2 ? at2.start : 0 }; }
			else if (c.bi > 0) { var b = E.score.bars[c.bi - 1], st = NM.starts(b, NM.barLen(E.score, c.bi - 1), v); E.caret = { bi: c.bi - 1, tick: st.length ? st[st.length - 1] : 0 }; }
		}
		E.last = null;
		emit('caret');
	}

	/* ---------- note input ---------- */

	E.startInput = function (voice) {
		E.reinput = false;
		E.input = true;
		// a voice chosen beforehand (Ctrl+Alt+1 to 4) wins: write in it from the note chosen (a realisation over a given bass)
		if (!voice && E.voicePick) { voice = E.voicePick; }
		E.voicePick = null;
		if (voice) { E.voice = voice; }
		else if (E.sel && E.sel.type === 'item') { E.voice = E.sel.a.v || 1; }
		var v = E.voice;
		if (E.sel && E.sel.type === 'item' && (E.sel.a.v || 1) === v) {
			var it = item(E.sel.a), t = NM.startOf(E.score, E.sel.a.bi, E.sel.a.ii, v);
			E.caret = it.k === 'r' ? { bi: E.sel.a.bi, tick: t } : afterRef(E.sel.a);
		} else if (E.sel && E.sel.type === 'item') { E.caret = { bi: E.sel.a.bi, tick: NM.startOf(E.score, E.sel.a.bi, E.sel.a.ii, E.sel.a.v) }; }
		else if (E.sel && E.sel.type === 'bars') { E.caret = { bi: E.sel.a, tick: 0 }; }
		else { E.caret = afterLastNote(v); }
		E.sel = null; E.last = null;
		emit('mode');
	};
	E.stopInput = function () {
		var was = E.input || E.reinput;
		E.input = false; E.reinput = false;
		if (E.last && item(E.last)) { E.sel = { type: 'item', a: E.last, b: E.last, anchor: E.last }; }
		E.last = null;
		if (was) { emit('mode'); }
	};
	E.toggleInput = function () { if (E.input) { E.stopInput(); } else { E.startInput(); } };
	/* The voice for note input: 1 or 2 (stems down) on a staff; on a grand staff 1 and 2 on the
	   treble staff, 3 and 4 on the bass. */
	/* A partimento on the grand staff is in four parts: voice 1 the soprano, 2 the alto, 3 the
	   tenor, 4 the bass. Elsewhere the voices go by number. */
	E.PART = { 1: 'soprano', 2: 'alto', 3: 'tenor', 4: 'bass' };
	E.partNames = function () { return E.score.setup.clef === 'grand' && !!E.score.partimento; };
	E.voiceWords = function (v) {
		if (E.partNames()) { return 'the ' + E.PART[v] + ' (voice ' + v + ', ' + (v >= 3 ? 'bass' : 'treble') + ' staff)'; }
		if (E.score.setup.clef === 'grand') { return 'voice ' + v + ' (' + (v >= 3 ? 'bass' : 'treble') + ' staff' + (v === 2 || v === 4 ? ', stems down' : '') + ')'; }
		return v === 2 ? 'the second voice (stems down)' : 'the first voice';
	};
	E.setVoice = function (v) {
		if (NM.voicesOf(E.score).indexOf(v) < 0) { E.say('Voices 3 and 4 are the grand staff\'s bass staff (Instrument, key, time: Clef)'); return; }
		E.voice = v;
		if (!E.input) { E.voicePick = v; E.say((E.partNames() ? 'The ' + E.PART[v] + ' (voice ' + v + ')' : 'Voice ' + v) + ': click the note where it starts and press N'); return; }
		if (E.input) { E.last = null; emit('mode'); E.say('Writing ' + E.voiceWords(v) + (v === 4 && E.score.partimento && E.score.partimento.given !== 'melody' ? ': this is the given bass, and writing here changes it' : '')); }
		else if (E.sel && E.sel.type === 'item') { E.startInput(v); }
		else { emit('mode'); }
	};
	function afterRef(r) {
		var it = item(r), L = NM.barLen(E.score, r.bi);
		var t = NM.startOf(E.score, r.bi, r.ii, r.v) + NM.ticksOf(it, L);
		return t >= L ? { bi: r.bi + 1, tick: 0 } : { bi: r.bi, tick: t };
	}
	function afterLastNote(v) {
		var f = NM.flat(E.score, v), last = null;
		f.forEach(function (e) { if (e.item.k !== 'r') { last = e; } });
		if (!last) { return { bi: 0, tick: 0 }; }
		var a = afterRef(last);
		if (a.bi >= E.score.bars.length) { a = { bi: E.score.bars.length - 1, tick: NM.barLen(E.score, E.score.bars.length - 1) }; }
		return a;
	}
	/* The pitch nearest which a typed letter lands: the note before the caret, in this voice or the
	   other on the same staff; with nothing before on a grand staff, near the middle of the voice's range. */
	function prevPitch(bi, tick, v) {
		// on a grand staff the tenor (3) does not take its bearings from the bass (4) below it
		var grand = E.score.setup.clef === 'grand', partner = grand ? { 1: 2, 2: 1, 3: null, 4: 3 }[v] : { 1: 2, 2: 1, 3: 4, 4: 3 }[v], best = null;
		[v, partner].filter(Boolean).some(function (vv) {
			NM.flat(E.score, vv).forEach(function (e) {
				if (e.item.k !== 'n') { return; }
				var t = NM.startOf(E.score, e.bi, e.ii, vv);
				if (e.bi < bi || (e.bi === bi && t < tick)) { best = e.item.p[0]; }
			});
			return !!best;
		});
		return best || (grand ? { 1: null, 2: 'G4', 3: 'G3', 4: 'D3' }[v] : null);
	}
	function setup() { return E.score.setup; }
	/* How many notes a chord can have: four on a bass, ten on a piano. */
	function chordMax() { return E.score.setup.clef === 'grand' ? 10 : 4; }
	/* A pitch typed or played, checked against the neck: a note too high or low is moved an octave, and said so. */
	function placeable(p) {
		var su = setup(), q = NM.clampRange(p, su.clef, su.strings, su.frets);
		if (q !== p && su.clef === 'grand') { E.say(RDM.pretty(p, true) + ' is beyond the piano\'s keys (A0 to C8): written an octave ' + (RDM.midi(q) < RDM.midi(p) ? 'lower' : 'higher')); }
		else if (q !== p) { E.say(RDM.pretty(p, true) + ' is ' + (RDM.midi(q) < RDM.midi(p) ? 'above the top fret' : 'below the lowest string') + ' (' + su.strings + ' strings, ' + su.frets + ' frets): written an octave ' + (RDM.midi(q) < RDM.midi(p) ? 'lower' : 'higher')); }
		return q;
	}

	/* Write a note, rest or slash at the caret (note input), or start input from the selection. */
	E.write = function (ev, label, extra) {
		if (!E.input) { E.startInput(); }
		var c = E.caret, v = E.voice;
		if (c.bi >= E.score.bars.length) { c = { bi: E.score.bars.length, tick: 0 }; }
		var full = { d: E.dur, dots: E.dots, art: [] };
		for (var k in ev) { full[k] = ev[k]; }
		var res = E.edit(function () { if (extra) { extra(); } return NM.writeAt(E.score, c.bi, c.tick, full, v); }, label || 'Note');
		if (!res) { return; }
		E.caret = { bi: res.bi, tick: res.tick };
		E.last = res.ii >= 0 ? { bi: res.bar, ii: res.ii, v: v } : null;
		emit('caret');
	};
	E.writePitches = function (ps, label) {
		if (E.reinput) { return reinputPitch(ps); }
		E.write({ k: 'n', p: ps.map(placeable) }, label || 'Note');
	};
	E.letter = function (L) {
		if (E.reinput) {
			var tgt = reinputTarget(); if (!tgt) { return; }
			var near = item(tgt).p[0], su0 = setup();
			reinputPitch([NM.pitchForLetter(L, prevPitch(tgt.bi, NM.startOf(E.score, tgt.bi, tgt.ii, tgt.v), tgt.v) || near, NM.keyAt(E.score, tgt.bi), su0.clef, su0.strings, su0.frets)]);
			return;
		}
		if (!E.input) { E.startInput(); }
		var su = setup(), bi = Math.min(E.caret.bi, E.score.bars.length - 1);
		var p = NM.pitchForLetter(L, prevPitch(E.caret.bi, E.caret.tick, E.voice), NM.keyAt(E.score, bi), su.clef, su.strings, su.frets);
		E.write({ k: 'n', p: [p] }, 'Note ' + L);
	};

	/* ---------- re-input pitches (Sibelius's Ctrl+Shift+I) ---------- */

	E.startReinput = function () {
		var t = E.sel && E.sel.type === 'item' ? E.sel.a : E.sel && E.sel.type === 'bars' ? { bi: E.sel.a, ii: 0, v: 1 } : null;
		if (!t) { E.say('Choose the first note to give new pitches to'); return; }
		E.input = false; E.reinput = true; E.voice = t.v || 1;
		E.caret = { bi: t.bi, tick: NM.startOf(E.score, t.bi, t.ii, E.voice) }; E.sel = null; E.last = null;
		emit('mode');
		E.say('Re-input: type or play the pitches; the rhythm and marks stay. Esc to stop.');
	};
	/* The next note at or after the caret (rests are passed over). */
	function reinputTarget() {
		var v = E.voice, list = NM.flat(E.score, v);
		for (var k = 0; k < list.length; k++) {
			var e = list[k]; if (e.item.k !== 'n') { continue; }
			var t = NM.startOf(E.score, e.bi, e.ii, v);
			if (e.bi > E.caret.bi || (e.bi === E.caret.bi && t >= E.caret.tick)) { return { bi: e.bi, ii: e.ii, v: v }; }
		}
		E.say('No more notes to re-input'); return null;
	}
	function reinputPitch(ps) {
		var tgt = reinputTarget(); if (!tgt) { return; }
		ps = ps.map(placeable);
		E.edit(function () {
			var it = item(tgt), old = it.p.join();
			it.p = ps.slice(); delete it.pos;
			// a tie into a note that now has another pitch can't stay
			var prev = NM.previous(E.score, tgt.bi, tgt.ii, tgt.v);
			if (prev && prev.item.tie && prev.item.k === 'n' && prev.item.p.join() !== it.p.join()) { prev.item.tie = false; }
			if (it.tie) { var nx = NM.next(E.score, tgt.bi, tgt.ii, tgt.v); if (nx && nx.item.k === 'n' && nx.item.p.join() === old) { nx.item.p = ps.slice(); delete nx.item.pos; } }
		}, 'Re-input');
		E.last = tgt;
		var after = afterRef(tgt), it2 = item(tgt);
		// carry on past the tied notes that took the same pitch
		var r = tgt;
		while (it2 && it2.tie) { var nx2 = NM.next(E.score, r.bi, r.ii, r.v); if (!nx2) { break; } r = nx2; it2 = nx2.item; after = afterRef(r); }
		E.caret = after;
		emit('caret');
	}

	/* Add a note to the chord just written or selected: a letter (above), or an interval above. */
	E.addToChord = function (L, interval) {
		var t = E.noteTargets(); if (!t.length) { E.say('Choose a note to add to'); return; }
		E.edit(function () {
			t.forEach(function (r) {
				var it = item(r), top = it.p[it.p.length - 1], p, key = NM.keyAt(E.score, r.bi), su = setup();
				if (interval) { p = NM.diatonic(top, interval - 1, key); }
				else {
					p = NM.pitchForLetter(L, top, key, su.clef, su.strings, su.frets);
					while (RDM.midi(p) <= RDM.midi(top)) { p = RDM.transpose(p, 'P8'); }
				}
				if (!NM.inRange(p, su.clef, su.strings, su.frets)) { E.say(RDM.pretty(p, true) + (su.clef === 'grand' ? ' is beyond the piano\'s keys' : ' is beyond the neck') + ': not added'); return; }
				if (it.p.indexOf(p) < 0 && it.p.length < chordMax()) { it.p.push(p); it.p.sort(function (a, b) { return RDM.step(a) - RDM.step(b); }); }
			});
		}, 'Chord');
	};
	/* Add a pitch to a note (a click with Shift on the staff, or a tap with Chord on): the chord
	   at that place in that voice. A rest there becomes the note. */
	E.addPitchAt = function (r, p) {
		var it = item(r); if (!it) { return; }
		var su = setup();
		if (!NM.inRange(p, su.clef, su.strings, su.frets)) { E.say(RDM.pretty(p, true) + (su.clef === 'grand' ? ' is beyond the piano\'s keys' : ' is beyond the neck') + ': not added'); return; }
		if (it.k !== 'n') { var keep = E.caret; E.caret = { bi: r.bi, tick: NM.startOf(E.score, r.bi, r.ii, r.v) }; E.voice = r.v; E.write({ k: 'n', p: [p], d: it.d, dots: it.dots }, 'Note'); if (!E.input) { E.caret = keep; } return; }
		if (it.p.indexOf(p) >= 0) { E.say(RDM.pretty(p, true) + ' is in the chord already'); return; }
		if (it.p.length >= chordMax()) { E.say('A chord has ' + chordMax() + ' notes at most here'); return; }
		E.edit(function () { it.p.push(p); it.p.sort(function (a, b) { return RDM.step(a) - RDM.step(b); }); delete it.pos; }, 'Chord');
		E.last = r; emit('caret');
	};
	/* 0: in note input, a rest of the length chosen, kept as written. Otherwise the notes chosen
	   become rests of their own lengths (kept, so two crotchet rests stay two). */
	E.rest = function () {
		if (E.input) { E.write({ k: 'r', kept: true }, 'Rest'); return; }
		var t = E.targets();
		if (!t.length) { E.say('Choose a note to make a rest, or press N for note input and then 0'); return; }
		if (t.every(function (r) { return item(r) && item(r).k === 'r'; })) { E.say('A rest already: press 1 to 6 for its length, or N to write from here'); return; }
		clearRefs(t, 'Rest', true);
	};
	function clearRefs(t, label, keep) {
		var first = t[0], tick = NM.startOf(E.score, first.bi, first.ii, first.v);
		E.edit(function () {
			// back to front, so earlier places stay put
			t.slice().reverse().forEach(function (r) { if (item(r) && item(r).k !== 'r') { NM.clear(E.score, r.bi, r.ii, r.v, keep); } });
		}, label || 'Delete');
		var r0 = refAt(first.bi, tick, first.v) || refAt(first.bi, tick, 1);
		E.sel = r0 ? { type: 'item', a: r0, b: r0, anchor: r0 } : null; emit('selection');
	}
	E.del = function () {
		if (E.input) {
			// back over the last thing written, as a typist would
			var c = E.caret, v = E.voice, prev;
			if (c.tick > 0) { prev = NM.itemAt(E.score, c.bi, c.tick - 1, v); prev = prev && { bi: c.bi, ii: prev.i, v: v, start: prev.start }; }
			else if (c.bi > 0) { var l = NM.itemsOf(E.score.bars[c.bi - 1], v); if (l) { prev = { bi: c.bi - 1, ii: l.length - 1, v: v, start: NM.starts(E.score.bars[c.bi - 1], NM.barLen(E.score, c.bi - 1), v)[l.length - 1] }; } else { E.caret = { bi: c.bi - 1, tick: 0 }; emit('caret'); return; } }
			if (!prev) { return; }
			var it = item(prev);
			if (it.k !== 'r') { E.edit(function () { NM.clear(E.score, prev.bi, prev.ii, v); }, 'Delete'); }
			var at = NM.itemAt(E.score, prev.bi, prev.start, v);
			E.caret = { bi: prev.bi, tick: at ? at.start : prev.start }; E.last = null; emit('caret');
			return;
		}
		if (!E.sel) { return; }
		if (E.sel.type === 'bars') { E.edit(function () { for (var b = E.sel.a; b <= E.sel.b; b++) { E.score.bars[b].items = NM.emptyItems(); delete E.score.bars[b].v2; delete E.score.bars[b].v3; delete E.score.bars[b].v4; NM.tidyBar(E.score, b); } }, 'Clear bars'); return; }
		clearRefs(E.targets(), 'Delete');
	};

	/* Duration keys: in note input they choose the next note's length; with a selection they change it. */
	E.setDur = function (d) {
		E.dur = d;
		// a new length starts undotted: 3 . 0 then 2 B is a dotted quaver rest and a semiquaver
		if (E.input || E.reinput || !E.sel || E.sel.type !== 'item') { E.dots = 0; }
		// one empty bar chosen: its rest is what gets the length (a rest of that length on beat one)
		if (!E.input && !E.reinput && E.sel && E.sel.type === 'bars' && E.sel.a === E.sel.b) {
			var l = NM.itemsOf(E.score.bars[E.sel.a], 1);
			if (l && l.length === 1 && l[0].full) { var r = { bi: E.sel.a, ii: 0, v: 1 }; E.sel = { type: 'item', a: r, b: r, anchor: r }; }
		}
		if (E.input || E.reinput || !E.sel || E.sel.type !== 'item') { emit('keypad'); return; }
		emit('keypad');
		changeLengths(d, null);
	};
	E.toggleDot = function () {
		if (E.input || E.reinput || !E.sel || E.sel.type !== 'item') { E.dots = E.dots ? 0 : 1; emit('keypad'); return; }
		var it = item(E.sel.a); if (!it || it.full) { return; }
		changeLengths(it.d, it.dots ? 0 : 1);
	};
	function changeLengths(d, dots) {
		var t = E.targets().filter(function (r) { return item(r) && !item(r).tup; });
		if (!t.length) { E.say('A note in a tuplet keeps its length'); return; }
		var keep = t.map(function (r) { return { bi: r.bi, v: r.v, tick: NM.startOf(E.score, r.bi, r.ii, r.v) }; });
		var r0 = null;
		E.edit(function () {
			keep.forEach(function (k, n) {
				var at = NM.itemAt(E.score, k.bi, k.tick, k.v); if (!at || at.start !== k.tick) { return; }
				var it = at.item, dd = dots == null ? (it.full ? 0 : it.dots) : dots;
				var res = NM.setDuration(E.score, k.bi, at.i, d, dd, k.v);
				if (n === 0 && res) { r0 = { bi: res.bar, ii: res.ii, v: k.v }; }
			});
		}, 'Length');
		if (r0) { E.sel = { type: 'item', a: r0, b: r0, anchor: r0 }; emit('selection'); }
	}

	/* Changes to the notes the command acts on: the note just written, or the selection. */
	E.change = function (fn, label, notesOnly) {
		var t = notesOnly === false ? E.targets() : E.noteTargets();
		if (!t.length) { E.say(notesOnly === false ? 'Choose a note or rest first' : 'Choose a note first'); return; }
		E.edit(function () { t.forEach(function (r) { fn(item(r), r); }); }, label);
	};
	E.accidental = function (a) {
		E.change(function (it) { it.p = it.p.map(function (p) { var q = RDM.parse(p); return NM.setAccidental(p, q.a === a ? 0 : a); }); delete it.pos; }, a === 1 ? 'Sharp' : a === -1 ? 'Flat' : 'Natural');
	};
	E.transpose = function (dir, how) {
		var su = setup(), refused = 0;
		E.change(function (it, r) {
			it.p = it.p.map(function (p) {
				var q = how === 'octave' ? NM.octave(p, dir) : how === 'step' ? NM.diatonic(p, dir, NM.keyAt(E.score, r.bi)) : NM.chromatic(p, dir, NM.keyAt(E.score, r.bi));
				if (!NM.inRange(q, su.clef, su.strings, su.frets)) { refused++; return p; }
				return q;
			});
			delete it.pos;
		}, how === 'octave' ? 'Octave' : 'Transpose');
		if (refused) { E.say((refused > 1 ? refused + ' notes' : 'That note') + ' would go ' + (dir > 0 ? 'above the top fret' : 'below the lowest string') + ' of a ' + su.strings + '-string, ' + su.frets + ' fret bass, so ' + (refused > 1 ? 'they stay' : 'it stays') + ' where ' + (refused > 1 ? 'they are' : 'it is')); }
	};
	E.respell = function () {
		E.change(function (it) {
			it.p = it.p.map(function (p) {
				var e = RDM.enharmonics(p).filter(function (q) { return Math.abs(RDM.parse(q).a) <= 1; });
				if (!e.length) { return p; }
				var all = [p].concat(e).sort(function (a, b) { return RDM.parse(a).step - RDM.parse(b).step; });
				return all[(all.indexOf(p) + 1) % all.length];
			});
		}, 'Respell');
	};
	E.toggleTie = function () {
		if (E.input && E.last && item(E.last) && item(E.last).k === 'n') {
			// tie the note just written to a new one of the same pitch, the length chosen now: one step to undo
			var last = E.last, it = item(last);
			E.write({ k: 'n', p: it.p.slice(), pos: it.pos }, 'Tied note', function () { item(last).tie = true; });
			return;
		}
		E.change(function (it) { it.tie = !it.tie; }, 'Tie');
	};
	E.toggleArt = function (a) { E.change(function (it) { it.art = it.art || []; var k = it.art.indexOf(a); if (k >= 0) { it.art.splice(k, 1); } else { it.art.push(a); } }, a, a === 'fermata' ? false : undefined); };
	E.toggleFlag = function (flag, label) { E.change(function (it) { it[flag] = !it[flag]; if (!it[flag]) { delete it[flag]; } }, label || flag); };
	E.slap = function (s) { E.change(function (it) { it.slap = it.slap === s ? null : s; if (!it.slap) { delete it.slap; } }, s === 'T' ? 'Thumb' : 'Pop'); };
	E.ottava = function () { E.change(function (it) { it.ova = !it.ova; if (!it.ova) { delete it.ova; } }, '8va', false); };
	E.finger = function (n) { E.change(function (it) { if (it.finger === String(n) || !n) { delete it.finger; } else { it.finger = String(n); } }, 'Fingering'); };

	/* Across a range: a slur (hammer-on or pull-off on bass) or a wedge. One note: to the next. */
	function range() {
		var t = E.targets();
		if (t.length === 1) { var nx = NM.next(E.score, t[0].bi, t[0].ii, t[0].v); if (nx) { t.push({ bi: nx.bi, ii: nx.ii, v: t[0].v }); } }
		return t;
	}
	E.slur = function () {
		var t = range().filter(function (r) { return item(r).k === 'n'; });
		if (t.length < 2) { E.say('A slur needs two notes'); return; }
		var a = item(t[0]), b = item(t[t.length - 1]);
		E.edit(function () {
			if (a.slurS && b.slurE) { delete a.slurS; delete b.slurE; return; }
			t.forEach(function (r) { delete item(r).slurS; delete item(r).slurE; });
			a.slurS = true; b.slurE = true;
		}, 'Slur');
	};
	E.hairpin = function (kind) {
		var t = range();
		if (t.length < 2) { E.say('A wedge needs two notes or more'); return; }
		var a = item(t[0]), b = item(t[t.length - 1]);
		E.edit(function () {
			if (a.hair === kind) { delete a.hair; delete b.hairEnd; return; }
			a.hair = kind; if (!b.dyn) { b.hairEnd = true; }
		}, kind === 'cresc' ? 'Crescendo' : 'Diminuendo');
	};
	E.tuplet = function (n) {
		var t = E.input && E.last ? E.last : E.sel && E.sel.type === 'item' ? E.sel.a : null;
		if (!t) { E.say('Write or choose the first note of the tuplet'); return; }
		var res = E.edit(function () { var r = NM.makeTuplet(E.score, t.bi, t.ii, n, t.v); if (r.error) { throw new Error(r.error); } return r; }, 'Tuplet');
		if (res && E.input) { E.caret = { bi: res.bi, tick: res.tick }; emit('caret'); }
	};
	/* The string a note is played on (TAB): up or down a string, or back to the automatic choice. */
	E.string = function (dir) {
		var t = E.noteTargets(); if (!t.length) { E.say('Choose a note first'); return; }
		E.edit(function () {
			t.forEach(function (r) {
				var it = item(r), places = NM.placesFor(E.score, it.p[0]);
				if (dir === 0) { delete it.pos; return; }
				var cur = it.pos ? places.filter(function (p) { return p.letter === it.pos.s; })[0] : null;
				if (!cur) { var f = NM.fretsFor(E.score, r.v)[r.bi + ':' + r.ii]; if (f) { cur = places.filter(function (p) { return p.s === f.s; })[0]; } }
				var k = cur ? places.indexOf(cur) : 0, nk = Math.max(0, Math.min(places.length - 1, k + dir));
				if (places[nk]) { it.pos = { s: places[nk].letter, f: places[nk].f }; }
			});
		}, 'String');
	};
	E.setPlace = function (r, letter) {
		var it = item(r); if (!it || it.k !== 'n') { return; }
		E.edit(function () {
			if (!letter) { delete it.pos; return; }
			var p = NM.placesFor(E.score, it.p[0]).filter(function (c) { return c.letter === letter; })[0];
			if (p) { it.pos = { s: p.letter, f: p.f }; }
		}, 'String');
	};

	/* Text on one item: a chord symbol, a dynamic, text under the note, words above, a finger. */
	var TEXT_LABEL = { sym: 'Chord symbol', dyn: 'Dynamic', text: 'Text', above: 'Words above', finger: 'Fingering', fig: 'Figures' };
	E.setText = function (r, field, value) {
		var it = item(r); if (!it) { return; }
		value = String(value || '').trim();
		if (field === 'fig') {
			// figured bass: '6', '6/4', '#', '7'; '6/4, 5/3' shares a held note between them
			if (it.k !== 'n') { E.say('Figures go on a note'); return false; }
			var figs = NM.parseFigs(value, NM.ticksOf(it, NM.barLen(E.score, r.bi)));
			if (figs === null) { E.say('Figures are written 6, 6/4, 7, 6/5, 4/2, ♯, ♭7; a comma between two shares the note'); return false; }
			if (NM.figsText(it.figs) === NM.figsText(figs)) { return true; }
			E.edit(function () { if (figs.length) { it.figs = figs; } else { delete it.figs; } }, 'Figures');
			return true;
		}
		if (field === 'dyn' && value && !/^[pmf]{1,3}$/.test(value)) { E.say('A dynamic is made of p, m and f: pp, mp, mf, f, ff'); return false; }
		if (field === 'finger' && value && !/^[0-4T]$/.test(value)) { E.say('A finger is 1, 2, 3 or 4 (0 for an open string, T for the thumb)'); return false; }
		if ((it[field] || '') === value) { return true; }
		E.edit(function () { if (value) { it[field] = value; } else { delete it[field]; } }, TEXT_LABEL[field] || 'Text');
		return true;
	};

	/* ---------- bars ---------- */

	E.addBars = function (n, at) {
		return E.edit(function () {
			var pos = at == null ? E.score.bars.length : at;
			for (var k = 0; k < (n || 1); k++) { E.score.bars.splice(pos, 0, NM.emptyBar()); NM.tidyBar(E.score, pos); }
			return pos;
		}, (n || 1) > 1 ? 'Add bars' : 'Add bar');
	};
	E.insertBar = function () {
		var bars = E.selectedBars(); var at = bars.length ? bars[0] : E.score.bars.length;
		if (at === 0 && E.score.bars[0].len) { at = 1; }
		E.addBars(1, at); E.selectBars(at);
	};
	E.deleteBars = function () {
		var bars = E.selectedBars(); if (!bars.length) { E.say('Choose the bars to delete'); return; }
		if (bars.length >= E.score.bars.length) { E.edit(function () { E.score.bars = [NM.emptyBar()]; }, 'Delete bars'); E.sel = null; emit('selection'); return; }
		E.edit(function () {
			// a time or key change on a deleted bar carries on to the bar that follows
			var after = bars[bars.length - 1] + 1, carry = {};
			bars.forEach(function (b) { var bar = E.score.bars[b]; if (bar.time) { carry.time = bar.time; } if (bar.key != null) { carry.key = bar.key; } });
			if (E.score.bars[after]) { if (carry.time && !E.score.bars[after].time) { E.score.bars[after].time = carry.time; } if (carry.key != null && E.score.bars[after].key == null) { E.score.bars[after].key = carry.key; } }
			E.score.bars.splice(bars[0], bars.length);
			if (bars[0] === 0 && E.score.bars[0]) { if (E.score.bars[0].time) { E.score.setup.time = E.score.bars[0].time; delete E.score.bars[0].time; } if (E.score.bars[0].key != null) { E.score.setup.key = E.score.bars[0].key; delete E.score.bars[0].key; } delete E.score.bars[0].brk; }
		}, 'Delete bars');
		E.sel = null; if (E.input) { E.caret = { bi: Math.min(bars[0], E.score.bars.length - 1), tick: 0 }; }
		emit('selection');
	};
	E.barProp = function (prop, value, bars) {
		bars = bars || E.selectedBars(); if (!bars.length) { E.say('Choose a bar first'); return; }
		E.edit(function () { bars.forEach(function (b) { var bar = E.score.bars[b]; if (value == null || value === '' || value === false) { delete bar[prop]; } else { bar[prop] = value; } }); }, prop);
	};
	E.toggleMark = function (m) {
		var bars = E.selectedBars(); if (!bars.length) { E.say('Choose a bar first'); return; }
		E.edit(function () { var bar = E.score.bars[bars[0]]; var k = bar.marks.indexOf(m); if (k >= 0) { bar.marks.splice(k, 1); } else { bar.marks.push(m); } }, m);
	};
	/* A line or page starts after the chosen bar (Sibelius puts the break at the end of the selection). */
	E.breakAfter = function (kind) {
		var bars = E.selectedBars(); if (!bars.length) { E.say('Choose the bar to break after'); return; }
		var nb = bars[bars.length - 1] + 1;
		if (nb >= E.score.bars.length) { E.say('That is the last bar'); return; }
		E.edit(function () { var bar = E.score.bars[nb]; if (bar.brk === kind) { delete bar.brk; } else { bar.brk = kind; } }, kind === 'page' ? 'Page break' : 'System break');
	};
	E.clearBreaks = function () { E.edit(function () { E.score.bars.forEach(function (b) { delete b.brk; }); }, 'Clear breaks'); };

	function sayMoved(moved, what) {
		if (moved && moved.length) { E.say(what + '. ' + moved.slice(0, 3).map(function (m) { return 'bar ' + m.from + ' went to bar ' + m.to; }).join(', ') + (moved.length > 3 ? ' and ' + (moved.length - 3) + ' more' : '') + ': repeats and marks keep their place in time, at the nearest barline.'); }
		else { E.say(what); }
	}
	/* A key change at a bar (null takes it away). */
	E.keyChange = function (bi, key) {
		if (bi === 0) { return E.setSetup({ key: key }); }
		E.edit(function () { var bar = E.score.bars[bi]; if (key == null || key === NM.keyAt(E.score, bi - 1)) { delete bar.key; } else { bar.key = key; } }, 'Key change');
	};
	/* A time change at a bar (null takes it away): the music from there on is rebarred. */
	E.timeChange = function (bi, time) {
		if (bi === 0) { return E.setSetup({ time: time }); }
		var moved = null;
		var ok = E.edit(function () { moved = NM.rebar(E.score, bi, { time: time && time !== NM.timeAt(E.score, bi - 1) ? time : '' }); return true; }, 'Time change');
		if (ok) { sayMoved(moved, time ? 'Bars from ' + NM.barNumber(E.score, bi) + ' on are now in ' + time : 'Time change taken away'); }
	};
	/* The first bar as a pickup of this many ticks (0 for none). A pickup's music sits at the end of
	   its bar, so a longer pickup gains rest at the front and a shorter one loses its start; taking
	   the pickup away makes it a full bar, or takes the bar out if it holds nothing. */
	E.setPickup = function (ticks) {
		var full = NM.nominalLen(E.score, 0), s = E.score;
		if (ticks >= full) { ticks = 0; }
		var ok = E.edit(function () {
			var b0 = s.bars[0], old = b0.len || 0;
			if (!old && !ticks) { return false; }
			if (!old) { s.bars.unshift(NM.emptyBar()); s.bars[0].len = ticks; NM.tidyBar(s, 0); if (s.bars[1].brk) { delete s.bars[1].brk; } return true; }
			var empty = b0.items.every(function (it) { return it.k === 'r'; }) && !b0.v2 && !b0.v3 && !b0.v4;
			if (!ticks && empty) { s.bars.shift(); delete s.bars[0].brk; return true; }
			var want = ticks || full;
			NM.voicesOf(s).forEach(function (v) {
				var list = NM.itemsOf(b0, v); if (!list) { return; }
				if (want > old) { list.unshift({ k: 'r', _span: want - old }); }
				else {
					var cut = old - want, out = [], t = 0;
					list.forEach(function (it) {
						var len = NM.ticksOf(it, old), e = t + len;
						if (e <= cut) { t = e; return; }
						if (t < cut) { var keep = e - cut; if (it.k === 'r' || it.tup) { out.push({ k: 'r', _span: keep }); } else { NM.noteValues(keep).forEach(function (nv) { var c = NM.clone(it); c.d = nv.d; c.dots = nv.dots; out.push(c); }); } }
						else { out.push(it); }
						t = e;
					});
					NM.setItems(b0, v, out);
				}
			});
			if (ticks) { b0.len = ticks; } else { delete b0.len; }
			NM.voicesOf(s).forEach(function (v) { NM.tidyBar(s, 0, v); });
			return true;
		}, 'Pickup');
		if (ok) { E.say(ticks ? 'The first bar is a pickup of ' + (ticks % 480 ? (ticks / 240) + ' quavers' : (ticks / 480) + (ticks === 480 ? ' beat' : ' beats')) : 'No pickup'); }
	};

	/* ---------- copy, paste, repeat ---------- */

	E.copy = function () {
		var t = E.targets().filter(function (r) { return E.sel && E.sel.type === 'bars' ? r.v === 1 : true; }); if (!t.length) { return; }
		E.clip = t.map(function (r) { var it = NM.clone(item(r)); if (it.full) { it._bar = true; } return it; });
		E.say('Copied ' + t.length + (t.length > 1 ? ' items' : ' item'));
	};
	E.cut = function () { E.copy(); E.del(); };
	function pasteAt(bi, tick, v) {
		var c = { bi: bi, tick: tick };
		E.edit(function () {
			var groups = {};
			E.clip.forEach(function (it) {
				var ev = NM.clone(it);
				while (E.score.bars.length <= c.bi) { E.score.bars.push(NM.emptyBar()); }
				var L = NM.barLen(E.score, c.bi);
				if (c.tick >= L) { c = { bi: c.bi + 1, tick: 0 }; while (E.score.bars.length <= c.bi) { E.score.bars.push(NM.emptyBar()); } L = NM.barLen(E.score, c.bi); }
				if (ev._bar) { // a whole bar's rest: rest to the end of the bar
					NM.place(E.score, c.bi, c.tick, [{ k: 'r', _span: L - c.tick }], v); c = { bi: c.bi + 1, tick: 0 }; return;
				}
				if (ev.tup) {
					// a tuplet is pasted whole, with a fresh name
					var id = ev.tup.id; groups[id] = groups[id] || 't' + Math.random().toString(36).slice(2, 8);
					ev.tup = { id: groups[id], n: ev.tup.n, s: ev.tup.s };
					var len = NM.ticksOf(ev, L);
					if (c.tick + len > L) { return; }
					NM.place(E.score, c.bi, c.tick, [ev], v);
					c = { bi: c.bi, tick: c.tick + len };
					return;
				}
				var r = NM.writeAt(E.score, c.bi, c.tick, ev, v);
				c = { bi: r.bi, tick: r.tick };
			});
			return true;
		}, 'Paste');
		return c;
	}
	E.paste = function () {
		if (!E.clip) { E.say('Nothing copied yet'); return; }
		var v = E.input ? E.voice : E.sel && E.sel.type === 'item' ? E.sel.a.v || 1 : 1;
		var at = E.input ? E.caret : E.sel ? (E.sel.type === 'bars' ? { bi: E.sel.a, tick: 0 } : { bi: E.sel.a.bi, tick: NM.startOf(E.score, E.sel.a.bi, E.sel.a.ii, v) }) : null;
		if (!at) { E.say('Choose where to paste'); return; }
		var c = pasteAt(at.bi, at.tick, v);
		if (E.input) { E.caret = c; emit('caret'); }
	};
	/* R: the selection again, straight after itself. */
	E.repeat = function () {
		if (!E.sel) { E.say('Choose what to repeat'); return; }
		E.copy();
		var v = E.sel.type === 'item' ? E.sel.a.v || 1 : 1;
		var end = E.sel.type === 'bars' ? { bi: E.sel.b + 1, tick: 0 } : afterRef(E.sel.b);
		var startBar = end.bi, startTick = end.tick;
		var c = pasteAt(end.bi, end.tick, v);
		if (E.sel.type === 'bars') { var len = E.sel.b - E.sel.a + 1; E.selectBars(startBar, startBar + len - 1); }
		else {
			var a = refAt(startBar, startTick, v), b = c.tick > 0 ? refAt(c.bi, c.tick - 1, v) : refAt(c.bi - 1, NM.barLen(E.score, c.bi - 1) - 1, v);
			if (a && b) { E.sel = { type: 'item', a: a, b: b, anchor: a }; emit('selection'); }
		}
	};

	/* ---------- transposing ---------- */

	/* By an interval, up or down: the selected bars (the key stays), or the whole score (the key moves too). */
	E.transposeBy = function (iv, down, whole) {
		var bars = !whole && E.sel ? [E.selectedBars()[0], E.selectedBars()[E.selectedBars().length - 1]] : null;
		var off = null;
		var ok = E.edit(function () { off = NM.transposeScore(E.score, iv, down, bars); return true; }, 'Transpose');
		if (!ok) { return; }
		E.say((bars ? 'Bars ' + NM.barNumber(E.score, bars[0]) + ' to ' + NM.barNumber(E.score, bars[1]) : 'The score') + ' moved ' + (down ? 'down' : 'up') + ' a ' + ivName(iv) +
			(off.length ? '. ' + off.length + (off.length > 1 ? ' notes are' : ' note is') + ' now off the neck (bar ' + NM.barNumber(E.score, off[0].bi) + ' first): move them an octave' : ''));
	};
	function ivName(iv) { return { P1: 'unison', m2: 'semitone', M2: 'tone', m3: 'minor third', M3: 'major third', P4: 'fourth', A4: 'tritone', d5: 'tritone', P5: 'fifth', m6: 'minor sixth', M6: 'major sixth', m7: 'minor seventh', M7: 'major seventh', P8: 'octave' }[iv] || iv; }

	/* ---------- the score's setup ---------- */

	E.setMeta = function (meta) { E.edit(function () { Object.assign(E.score.meta, meta); }, 'Score info'); };
	E.setView = function (view, label) { E.edit(function () { Object.assign(E.score.view, view); }, label || 'Layout'); };
	/* Key and instrument change in place; a new time signature rebars the music, as Sibelius does
	   when told to: every note and rest written again, in order, tied over the new barlines, and
	   repeats and marks kept at their moment in the music. */
	E.setSetup = function (su) {
		var s = E.score, newTime = su.time && su.time !== s.setup.time, moved = null;
		var ok = E.edit(function () {
			var t = su.time; var rest = NM.clone(su); delete rest.time;
			var was = s.setup.clef;
			Object.assign(s.setup, rest);
			if (s.setup.clef !== 'bass') { s.view.tab = false; }
			if (was !== 'grand' && s.setup.clef === 'grand' && was === 'bass') { moved = moveVoices(s, [[1, 3], [2, 4]]); }
			else if (was === 'grand' && s.setup.clef !== 'grand') { moved = moveVoices(s, [[3, 1], [4, 2]]); }
			if (newTime) { moved = NM.rebar(s, 0, { time: t }); }
			return true;
		}, 'Setup');
		if (ok && newTime) { sayMoved(moved, 'Rebarred in ' + su.time); }
		else if (ok && moved) { E.say(moved); }
		if (ok && NM.voicesOf(s).indexOf(E.voice) < 0) { E.voice = 1; }
		return ok;
	};
	/* Bass clef to the grand staff: the bass line goes to the bass staff (voices 1 and 2 become 3 and
	   4). Back from the grand staff: the bass staff becomes the one staff, if the treble staff is
	   empty; otherwise the treble staff stays and the bass staff is kept, not drawn, until the grand
	   staff comes back. */
	function moveVoices(s, pairs) {
		var toGrand = pairs[0][0] === 1;
		var dest = pairs.map(function (p) { return p[1]; });
		var busy = s.bars.some(function (b) { return dest.some(function (v) { var l = NM.itemsOf(b, v); return l && l.some(function (it) { return it.k !== 'r'; }); }); });
		if (busy) { return toGrand ? null : 'The treble staff is now the staff; the bass staff\'s notes are kept for the grand staff, not drawn'; }
		s.bars.forEach(function (b, bi) {
			pairs.forEach(function (p) {
				var from = NM.itemsOf(b, p[0]);
				if (p[1] === 1) { b.items = from || NM.emptyItems(); } else if (from) { b['v' + p[1]] = from; } else { delete b['v' + p[1]]; }
				if (p[0] === 1) { b.items = NM.emptyItems(); } else { delete b['v' + p[0]]; }
			});
			NM.voicesOf(s).forEach(function (v) { NM.tidyBar(s, bi, v); });
		});
		return toGrand ? 'The bass line is on the bass staff; voices 1 and 2 are the treble staff' : 'The bass staff is now the staff';
	}

	root.NE = E;
})(typeof window !== 'undefined' ? window : this);
