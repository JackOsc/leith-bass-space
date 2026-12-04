/* Leith Bass Space NOTATE · the partimento collection.

   The exercises that come with NOTATE, and the builder that makes a score of one. Your own
   exercises (File, or Partimento: Save as exercise) are kept in the browser beside these.

   An exercise here is compact: the given part as Read's notation string, a figure (or figures,
   with commas) after a note's token and a semicolon:

     { id, title, source, given: 'bass'|'melody', key: fifths, mode, time, params, notes: 'C3/h D3/h;6 | ...' }

   The given bass goes in voice 4 (the bass staff), a given melody in voice 1 (the treble staff). */
(function (root) {
	'use strict';
	var NM = root.NM, NPT = root.NPT;

	var LIST = [
		{ id: 'rto-c-up', title: 'Rule of the octave, rising', source: 'Rule of the octave · C major', given: 'bass', key: 0, mode: 'major', time: '4/4', params: 'all',
			notes: 'C3/h D3/h | E3/h F3/h | G3/h A3/h | B3/h C4/h | C4/w' },
		{ id: 'rto-c-down', title: 'Rule of the octave, falling', source: 'Rule of the octave · C major', given: 'bass', key: 0, mode: 'major', time: '4/4', params: 'all',
			notes: 'C4/h B3/h | A3/h G3/h | F3/h E3/h | D3/h C3/h | C3/w' },
		{ id: 'rto-a-up', title: 'Rule of the octave, rising', source: 'Rule of the octave · A minor', given: 'bass', key: 0, mode: 'minor', time: '4/4', params: 'all',
			notes: 'A2/h B2/h | C3/h D3/h | E3/h F3/h | G#3/h A3/h | A3/w' },
		{ id: 'cad-c', title: 'Cadences with figures', source: 'Figured bass · C major', given: 'bass', key: 0, mode: 'major', time: '4/4', params: 'all',
			notes: 'C3/h E3/h;6 | F3/h G3/h | C3/h F2/h | G2/w;6/4,7 | C3/w' }
	];

	/* A score of an exercise: a grand staff, the given part in its voice, figures on its notes,
	   made an exercise (so the checker knows what was given). */
	function build(ex) {
		var figs = [], toks = String(ex.notes).trim().split(/\s+/).map(function (t) {
			var k = t.indexOf(';');
			if (k > 0 && /^[A-Gr]/.test(t)) { figs.push(t.slice(k + 1)); return t.slice(0, k); }
			if (/^[A-G]/.test(t)) { figs.push(null); }
			return t;
		});
		var s = NM.newScore({ bars: 1, clef: 'grand', key: ex.key || 0, mode: ex.mode || 'major', time: ex.time || '4/4', tab: false });
		var bars = NM.fromNotation(toks.join(' '), s), v = ex.given === 'melody' ? 1 : 4, n = 0;
		s.bars = bars.map(function (b) {
			var out = NM.emptyBar(); out.start = b.start; out.end = b.end; out.volta = b.volta; out.marks = b.marks || [];
			Object.keys(out).forEach(function (k) { if (out[k] == null) { delete out[k]; } });
			b.items.forEach(function (it) { if (it.k === 'n') { var f = figs[n++]; if (f) { it.figs = NM.parseFigs(f, NM.DUR_T[it.d] * (it.dots ? 1.5 : 1)); } } });
			if (v === 1) { out.items = b.items; } else { out.v4 = b.items; }
			return out;
		});
		s.bars.forEach(function (b, bi) { [1, 2, 3, 4].forEach(function (vv) { NM.tidyBar(s, bi, vv); }); });
		s.meta.title = ex.title; s.meta.subtitle = ex.source || ''; s.meta.composer = '';
		s = NPT.makeExercise(s, { given: ex.given, params: ex.params || 'all', source: ex.source, id: ex.id });
		s.partimento.title = ex.title;
		if (ex.figured) { s.partimento.figured = true; }
		if (ex.note) { s.partimento.note = ex.note; }
		return NM.check(s);
	}

	/* Your own exercises, kept in the browser. */
	var MINE = 'lbs-notate.partimenti';
	function mine() { try { return JSON.parse(root.localStorage.getItem(MINE) || '[]'); } catch (e) { return []; } }
	function saveMine(list) { try { root.localStorage.setItem(MINE, JSON.stringify(list)); return true; } catch (e) { return false; } }
	/* A score kept as one of your exercises (replacing one of the same id). */
	function keep(score) {
		var list = mine().filter(function (x) { return x.partimento.id !== score.partimento.id; });
		var s = NM.clone(score); delete s.id;
		list.push(s);
		return saveMine(list);
	}
	function forget(id) { return saveMine(mine().filter(function (x) { return x.partimento.id !== id; })); }

	/* A file of exercises read into your collection: {format: 'lbs-notate-partimenti', exercises:
	   [compact exercises, or scores]}. Returns how many were added. */
	function importText(text) {
		var o = JSON.parse(text);
		if (!o || o.format !== 'lbs-notate-partimenti' || !Array.isArray(o.exercises)) { throw new Error('This is not a file of partimento exercises'); }
		var n = 0, list = mine();
		o.exercises.forEach(function (e) {
			var s = e.format === 'lbs-notate' ? NM.check(e) : build(e);
			if (!s.partimento) { return; }
			if (e.note) { s.partimento.note = e.note; }
			if (e.figured) { s.partimento.figured = true; }
			list = list.filter(function (x) { return x.partimento.id !== s.partimento.id; });
			delete s.id; list.push(s); n++;
		});
		if (!saveMine(list)) { throw new Error('The browser would not keep them: it may be full'); }
		return n;
	}
	/* Your collection as a file, to keep or to open in another browser. */
	function exportText() { return JSON.stringify({ format: 'lbs-notate-partimenti', version: 1, name: 'My partimento collection', exercises: mine() }); }

	root.NPX = { list: LIST, build: build, mine: mine, keep: keep, forget: forget, importText: importText, exportText: exportText };
})(typeof window !== 'undefined' ? window : this);
