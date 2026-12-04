/* Leith Bass Space NOTATE · the score.

   Pure: no DOM, no sound. It runs in the browser as window.NM and in Node for the tests.

   A score is plain JSON, saved as a .lbsn file:

     { format: 'lbs-notate', version: 3, id, modified,
       meta:  { title, subtitle, composer, copyist, tempo, style },
       setup: { strings: 4|5|6, frets: 20|21|22|24, clef: 'bass'|'treble'|'grand', key: -7..7, mode: 'major'|'minor', time: '4/4' },
       view:  { tab, names, counts, barNumbers, stringNums, staffSpace, spacing, systemGap, barsPerSystem, justify },
       bars:  [ { items: [...], v2: [...], v3: [...], v4: [...], start, end, volta, rehearsal, marks: [], brk, time, key, len } ] }

   A bar's time and key are a change starting at that bar (bar 0 takes the setup's). The first
   bar's len, when set, makes it a pickup that many ticks long. v2 holds a second voice (stems
   down) for the bars that have one.

   An item is a note, rest or slash:

     { k: 'n' | 'r' | 's' | 't',  p: ['E2'] (written pitch, notes only), d: 'w'|'h'|'q'|'8'|'16'|'32', dots,
       full (a whole bar's rest), kept (a rest written as it is, not regrouped: format 4), tie, art: ['accent','staccato','tenuto','fermata'], ghost, slide, harm,
       slap: 'T'|'P', courtesy, pos: {s:'A', f:3} (the string, fixed by hand), sym (chord symbol), dyn,
       text (under the note), above (words over the staff: rit., sim.), finger ('1' to '4'),
       tup: {id, n, s} (n in the space of s), slurS, slurE, hair: 'cresc'|'dim', hairEnd, ova,
       figs: [{t, f}] (figured bass: f as written, '6/4', '#', '7'; t in ticks from the note's start) }

   Pitches are WRITTEN pitch, as Read has them: the open E string is E2 and sounds E1.

   The clef 'grand' is a piano's grand staff: pitch as written is pitch as heard, any of the 88
   keys (A0 to C8), no strings, no TAB. It has four voices: 1 and 2 on the treble staff, 3 and 4
   on the bass staff (the second of a staff stems down when both are there). Format 3 added it.

   Rests come two ways. The gaps NOTATE leaves (a bar not yet written, what is left when a note is
   shortened or deleted) are filled with rests by the beat, and written again whenever the bar
   changes. A rest the player writes (a rest in note input, a note made a rest, a rest given a
   length) is kept: it stays the value it was written as, a dotted quaver rest on the beat, say,
   or two crotchet rests side by side, until something is written over it. Format 4 added kept.

   Bars are always full, as in Sibelius: writing a note overwrites what was there, a gap is
   filled with rests, and a note too long for what is left of a bar carries on, tied, into the
   next. Time is counted in ticks, 480 to a crotchet.

   Functions that act on items take the voice last (1, the default, or 2). A reference to an
   item is {bi, ii, v}. The engraver numbers the first voice's items from 0 and the second's
   from 100000. */
(function (root) {
	'use strict';
	var M = root.RDM || (typeof require === 'function' ? require('../vendor/read/rd-music.js') : null);

	var VERSION = 4, V2 = 100000;
	var PIANO = ['A0', 'C8'];
	/* The voices a score has: four on a grand staff, two otherwise. */
	function voicesOf(score) { return score && score.setup && score.setup.clef === 'grand' ? [1, 2, 3, 4] : [1, 2]; }
	/* On a grand staff, the staff a voice is on. */
	function staffOf(score, v) { return score.setup.clef !== 'grand' ? score.setup.clef : v >= 3 ? 'bass' : 'treble'; }
	var Q = 480;
	var DUR_T = { w: 1920, h: 960, q: 480, '8': 240, '16': 120, '32': 60 };
	var DURS = ['w', 'h', 'q', '8', '16', '32'];
	var DUR_WORD = { w: 'semibreve', h: 'minim', q: 'crotchet', '8': 'quaver', '16': 'semiquaver', '32': 'demisemiquaver' };
	var TUNINGS = { 4: ['E2', 'A2', 'D3', 'G3'], 5: ['B1', 'E2', 'A2', 'D3', 'G3'], 6: ['B1', 'E2', 'A2', 'D3', 'G3', 'C4'] };
	var TREBLE = ['E2', 'C7'];

	function clone(o) { return JSON.parse(JSON.stringify(o)); }

	/* ---------- time, bar by bar ---------- */

	function timeAt(score, bi) {
		var t = score.setup.time;
		for (var b = 1; b <= Math.min(bi || 0, score.bars.length - 1); b++) { if (score.bars[b].time) { t = score.bars[b].time; } }
		return t;
	}
	function keyAt(score, bi) {
		var k = score.setup.key || 0;
		for (var b = 1; b <= Math.min(bi || 0, score.bars.length - 1); b++) { if (score.bars[b].key != null) { k = score.bars[b].key; } }
		return k;
	}
	function meter(t) { return M.parseTime(t) || { n: 4, d: 4 }; }
	/* A full bar's length in the metre in force at bar bi. */
	function nominalLen(score, bi) { var t = meter(timeAt(score, bi)); return t.n * 1920 / t.d; }
	/* The bar's own length: a full bar, or the pickup's length for a first bar that is one. */
	function barLen(score, bi) {
		bi = bi || 0;
		if (bi === 0 && score.bars[0] && score.bars[0].len) { return score.bars[0].len; }
		return nominalLen(score, bi);
	}
	function compound(score, bi) { var t = meter(timeAt(score, bi)); return t.d === 8 && t.n % 3 === 0 && t.n > 3; }
	function beatLen(score, bi) { var t = meter(timeAt(score, bi)); return compound(score, bi) ? 720 : 1920 / t.d; }
	/* How far into a full bar a bar's first tick falls (a pickup starts late). */
	function barOffset(score, bi) { return nominalLen(score, bi) - barLen(score, bi); }

	/* ---------- durations ---------- */

	function baseTicks(d, dots) {
		var b = DUR_T[d], add = b, t = b;
		for (var i = 0; i < (dots || 0); i++) { add /= 2; t += add; }
		return t;
	}
	function ticksOf(it, L) {
		if (it._span != null) { return it._span; }
		if (it.full) { return L; }
		var t = baseTicks(it.d, it.dots);
		if (it.tup) { t = t * it.tup.s / it.tup.n; }
		return t;
	}
	/* The written values that make up a length of rest, from pos in bar bi: beats stay visible,
	   as engravers write rests. A whole empty bar is one bar's rest. */
	function restValues(score, pos, len, bi) {
		var L = barLen(score, bi), B = beatLen(score, bi), comp = compound(score, bi), off = barOffset(score, bi), out = [];
		if (pos === 0 && len === L && !off) { return [{ d: 'w', dots: 0, full: true, t: L }]; }
		var cands = [];
		DURS.forEach(function (d) { cands.push({ d: d, dots: 0, t: DUR_T[d] }); });
		if (comp) { cands.push({ d: 'q', dots: 1, t: 720 }); cands.push({ d: 'h', dots: 1, t: 1440 }); }
		cands.sort(function (a, b) { return b.t - a.t; });
		var guard = 0;
		while (len > 0 && guard++ < 200) {
			var pick = null, at = pos + off;
			for (var i = 0; i < cands.length; i++) {
				var c = cands[i];
				if (c.t > len) { continue; }
				if (comp && c.dots === 0 && c.t >= B) { continue; }
				var inBeat = at % B;
				if (c.t < B) { if (inBeat % c.t !== 0 || inBeat + c.t > B) { continue; } }
				else if (at % c.t !== 0) { continue; }
				pick = c; break;
			}
			if (!pick) { pick = { d: '32', dots: 0, t: 60 }; if (len < 60) { break; } }
			out.push({ d: pick.d, dots: pick.dots, t: pick.t });
			pos += pick.t; len -= pick.t;
		}
		return out;
	}
	/* The written values for a length of note: as few as will do, longest first. */
	function noteValues(len) {
		var cands = [];
		DURS.forEach(function (d) { for (var dots = 0; dots <= 2; dots++) { cands.push({ d: d, dots: dots, t: baseTicks(d, dots) }); } });
		cands.sort(function (a, b) { return b.t - a.t; });
		var out = [], guard = 0;
		while (len > 0 && guard++ < 100) {
			var pick = null;
			for (var i = 0; i < cands.length; i++) { if (cands[i].t <= len) { pick = cands[i]; break; } }
			if (!pick) { break; }
			out.push({ d: pick.d, dots: pick.dots, t: pick.t });
			len -= pick.t;
		}
		return out;
	}

	/* ---------- a new score ---------- */

	function newId() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
	function newScore(o) {
		o = o || {};
		var s = {
			format: 'lbs-notate', version: VERSION, id: newId(), modified: Date.now(),
			meta: { title: o.title || 'Untitled study', subtitle: o.subtitle || '', composer: o.composer || '', copyist: o.copyist || '', tempo: o.tempo || null, style: o.style || '' },
			setup: { strings: o.strings || 4, frets: o.frets || 24, clef: o.clef || 'bass', key: o.key || 0, mode: o.mode || 'major', time: o.time || '4/4' },
			view: { tab: o.tab !== false && (o.clef || 'bass') === 'bass', names: false, counts: false, barNumbers: true, stringNums: true, staffSpace: 1.8, spacing: 1, systemGap: 9, barsPerSystem: o.barsPerSystem || 0, justify: 0.7 },
			bars: []
		};
		for (var i = 0; i < (o.bars == null ? 8 : o.bars); i++) { s.bars.push(emptyBar()); }
		if (o.pickup && s.bars.length) { s.bars[0].len = o.pickup; tidyBar(s, 0); }
		return s;
	}
	function emptyItems() { return [{ k: 'r', d: 'w', dots: 0, full: true }]; }
	function emptyBar() { return { items: emptyItems(), marks: [] }; }

	/* Every score read in passes through here: defaults filled, older versions brought up to date. */
	function check(score) {
		if (!score || score.format !== 'lbs-notate') { throw new Error('This is not a NOTATE score.'); }
		if (score.version > VERSION) { throw new Error('This score was saved by a newer NOTATE (format ' + score.version + '). Open it there, or update this copy.'); }
		var d = newScore({ bars: 0 });
		['meta', 'setup', 'view'].forEach(function (k) { score[k] = Object.assign({}, d[k], score[k] || {}); });
		score.bars = (score.bars || []).map(function (b) { b.marks = b.marks || []; b.items = b.items && b.items.length ? b.items : emptyItems(); return b; });
		if (!score.bars.length) { score.bars.push(emptyBar()); }
		if (!score.id) { score.id = newId(); }
		if (!score.modified) { score.modified = Date.now(); }
		score.version = VERSION;
		return score;
	}

	/* ---------- where things are ---------- */

	/* Voice 1 is bar.items, always there; voices 2 to 4 are bar.v2 to bar.v4, there only in the
	   bars where they have something. */
	function itemsOf(bar, v) { return !v || v === 1 ? bar.items : bar['v' + v] || null; }
	function setItems(bar, v, list) { if (!v || v === 1) { bar.items = list; } else { bar['v' + v] = list; } }
	/* A bar's items in a voice, made if that voice has none there yet. */
	function voiceItems(score, bi, v) {
		var bar = score.bars[bi];
		if (v > 1 && !bar['v' + v]) { bar['v' + v] = emptyItems(); if (barLen(score, bi) !== nominalLen(score, bi)) { bar['v' + v] = [{ k: 'r', _span: barLen(score, bi) }]; } }
		return itemsOf(bar, v);
	}
	function starts(bar, L, v) { var t = 0; return (itemsOf(bar, v) || []).map(function (it) { var s = t; t += ticksOf(it, L); return s; }); }
	function itemAt(score, bi, tick, v) {
		var bar = score.bars[bi]; if (!bar) { return null; }
		var list = itemsOf(bar, v); if (!list) { return null; }
		var L = barLen(score, bi), st = starts(bar, L, v);
		for (var i = 0; i < list.length; i++) {
			var e = st[i] + ticksOf(list[i], L);
			if (tick >= st[i] && tick < e) { return { i: i, item: list[i], start: st[i], end: e }; }
		}
		return null;
	}
	function startOf(score, bi, ii, v) { return starts(score.bars[bi], barLen(score, bi), v)[ii]; }
	function getItem(score, r) { if (!r || !score.bars[r.bi]) { return null; } var l = itemsOf(score.bars[r.bi], r.v); return l ? l[r.ii] || null : null; }
	/* Every item of a voice in order (voices 2 to 4: only the bars that have them). */
	function flat(score, v) {
		var out = [];
		v = v || 1;
		score.bars.forEach(function (b, bi) { var l = itemsOf(b, v); if (l) { l.forEach(function (it, ii) { out.push({ bi: bi, ii: ii, v: v, item: it }); }); } });
		return out;
	}
	/* How many rests the engraver gets in a bar where a voice is silent: hidden ones for a second
	   voice, one whole-bar rest for the bass staff's first voice (3) on a grand staff. */
	function hiddenCount(score, bi, v) { if (v === 3) { return 1; } var L = barLen(score, bi); return L === 1920 ? 1 : restValues(score, 0, L, bi).length; }
	/* The engraver's number for an item: voice v's items are numbered from (v - 1) * 100000. */
	function indexOf(score, bi, ii, v) {
		var n = 0, b;
		if (v > 1) { for (b = 0; b < bi; b++) { var lv = itemsOf(score.bars[b], v); n += lv ? lv.length : hiddenCount(score, b, v); } return (v - 1) * V2 + n + ii; }
		for (b = 0; b < bi; b++) { n += score.bars[b].items.length; }
		return n + ii;
	}
	function fromIndex(score, n) {
		var b;
		if (n >= V2) {
			var v = Math.floor(n / V2) + 1;
			n -= (v - 1) * V2;
			for (b = 0; b < score.bars.length; b++) {
				var lv = itemsOf(score.bars[b], v), len2 = lv ? lv.length : hiddenCount(score, b, v);
				if (n < len2) { return lv ? { bi: b, ii: n, v: v } : null; }
				n -= len2;
			}
			return null;
		}
		for (b = 0; b < score.bars.length; b++) { var len = score.bars[b].items.length; if (n < len) { return { bi: b, ii: n, v: 1 }; } n -= len; }
		return null;
	}

	/* ---------- tidying ---------- */

	function plainRest(it) {
		return it.k === 'r' && !it.kept && !it.tup && !it.sym && !it.dyn && !it.text && !it.above && !(it.art && it.art.length) && !it.hair && !it.hairEnd;
	}
	/* Runs of plain rests are written again from scratch, so rests always read by the beat; a
	   tuplet left with nothing but rests goes back to being a plain gap; a second voice left
	   with nothing but rest goes. A bar that adds up to too much is cut, one that is short is filled. */
	function tidyBar(score, bi, v) {
		var bar = score.bars[bi], L = barLen(score, bi), list = itemsOf(bar, v);
		if (!list) { return bar; }
		var groups = {};
		list.forEach(function (it) { if (it.tup) { (groups[it.tup.id] = groups[it.tup.id] || []).push(it); } });
		Object.keys(groups).forEach(function (id) {
			if (groups[id].every(function (it) { return it.k === 'r' && !it.sym && !it.dyn && !it.text && !(it.art && it.art.length); })) {
				groups[id].forEach(function (it) { var t = ticksOf(it, L); delete it.tup; it._span = t; });
			}
		});
		var out = [], pos = 0, run = null;
		function flush() {
			if (!run) { return; }
			restValues(score, run.s, run.len, bi).forEach(function (val) { var r = { k: 'r', d: val.d, dots: val.dots }; if (val.full) { r.full = true; } out.push(r); });
			run = null;
		}
		list.forEach(function (it) {
			var t = it.full ? L : ticksOf(it, L);
			if (pos + t > L && !it.tup) {
				var room = L - pos; if (room <= 0) { return; }
				if (it.k === 'r') { it = { k: 'r', _span: room }; t = room; }
				else { var nv = noteValues(room); if (!nv.length) { return; } it = clone(it); it.d = nv[0].d; it.dots = nv[0].dots; delete it.full; t = nv[0].t; }
			}
			if (plainRest(it)) { if (!run) { run = { s: pos, len: 0 }; } run.len += t; }
			else { flush(); delete it._span; if (it.full) { delete it.full; var rv = noteValues(t)[0]; it.d = rv.d; it.dots = rv.dots; } out.push(it); }
			pos += t;
		});
		flush();
		if (pos < L) { restValues(score, pos, L - pos, bi).forEach(function (val) { var r = { k: 'r', d: val.d, dots: val.dots }; if (val.full) { r.full = true; } out.push(r); }); }
		if (!out.length) { out = emptyItems(); }
		if (v > 1) {
			if (out.every(function (it) { return plainRest(it); })) { delete bar['v' + v]; return bar; }
			bar['v' + v] = out;
		} else { bar.items = out; }
		return bar;
	}

	/* ---------- writing ---------- */

	function ensureBar(score, bi) { while (score.bars.length <= bi) { score.bars.push(emptyBar()); } }

	/* Put items covering [tick, tick + their length) into a bar, overwriting what was there.
	   A tuplet touched by the new items is taken out whole (its untouched part becomes rest).
	   A note cut short by the new items keeps its pitch for the part that is left. */
	function place(score, bi, tick, newItems, v) {
		var bar = score.bars[bi], L = barLen(score, bi), list = voiceItems(score, bi, v);
		var span = 0; newItems.forEach(function (it) { span += ticksOf(it, L); });
		var a = tick, b = tick + span;
		var st = starts(bar, L, v);
		var hitGroups = {};
		list.forEach(function (it, i) {
			var s = st[i], e = s + ticksOf(it, L);
			if (it.tup && e > a && s < b) { hitGroups[it.tup.id] = true; }
		});
		var before = [], after = [];
		list.forEach(function (it, i) {
			var s = st[i], t = ticksOf(it, L), e = s + t;
			var inHit = it.tup && hitGroups[it.tup.id];
			if (e <= a) { before.push(inHit ? { k: 'r', _span: t } : it); return; }
			if (s >= b) { after.push(inHit ? { k: 'r', _span: t } : it); return; }
			if (s < a) {
				if (it.k !== 'r' && !inHit) {
					var vals = noteValues(a - s);
					vals.forEach(function (val, j) {
						var c = clone(it); c.d = val.d; c.dots = val.dots; delete c.full;
						c.tie = j < vals.length - 1 ? true : false;
						if (j > 0) { delete c.sym; delete c.dyn; delete c.text; delete c.above; delete c.finger; delete c.slurS; delete c.hair; delete c.figs; }
						before.push(c);
					});
				} else { before.push({ k: 'r', _span: a - s }); }
			}
			if (e > b) { after.push({ k: 'r', _span: e - b }); }
		});
		var all = before.concat(newItems, after);
		setItems(bar, v, all);
		tidyBar(score, bi, v);
	}

	/* The written item for an event: the event's own fields, with a duration. */
	function makeItem(ev, d, dots) {
		var it = clone(ev); it.d = d; it.dots = dots || 0; delete it.full; delete it._span;
		if (!it.art) { it.art = []; }
		return it;
	}
	function refOf(score, bi, it, v) { var l = itemsOf(score.bars[bi], v); var ii = l ? l.indexOf(it) : -1; return ii < 0 ? null : { bi: bi, ii: ii, v: v || 1 }; }

	/* Write one event (a note, rest or slash with d and dots) at a place, Sibelius fashion.
	   Inside a tuplet the event fills the next slot of it, whatever its own length.
	   Returns where the next one goes and the item written (the first, if it was split). */
	function writeAt(score, bi, tick, ev, v) {
		ensureBar(score, bi);
		if (tick >= barLen(score, bi)) { bi++; tick = 0; ensureBar(score, bi); }
		var L = barLen(score, bi);
		var at = itemAt(score, bi, tick, v);
		if (at && at.item.tup && at.start === tick) {
			var slot = makeItem(ev, at.item.d, at.item.dots);
			slot.tup = clone(at.item.tup); delete slot.tie;
			if (ev.tie) { slot.tie = true; }
			itemsOf(score.bars[bi], v)[at.i] = slot;
			tidyBar(score, bi, v);
			var nt = tick + ticksOf(slot, L);
			return { bi: nt >= L ? bi + 1 : bi, tick: nt >= L ? 0 : nt, item: slot, bar: bi, ii: itemsOf(score.bars[bi], v).indexOf(slot), v: v || 1 };
		}
		var len = baseTicks(ev.d, ev.dots);
		var first = null, firstBar = bi, cur = bi, t = tick, left = len, wantTie = !!ev.tie;
		var guard = 0;
		while (left > 0 && guard++ < 64) {
			ensureBar(score, cur);
			var Lc = barLen(score, cur);
			var room = Lc - t, take = Math.min(room, left);
			var vals = take === len && cur === bi ? [{ d: ev.d, dots: ev.dots || 0 }] : (ev.k === 'r' ? restValues(score, t, take, cur) : noteValues(take));
			var items = vals.map(function (val, j) {
				var it = makeItem(ev, val.d, val.dots);
				if (ev.k === 'n') { it.tie = true; }
				if (first || j > 0) { delete it.sym; delete it.dyn; delete it.text; delete it.above; delete it.finger; delete it.slurS; delete it.hair; it.art = it.art.filter(function (a) { return a === 'fermata'; }); }
				return it;
			});
			// a pause belongs on the last piece of a tied note only
			if (ev.k === 'n' && left - take > 0) { items.forEach(function (it) { it.art = it.art.filter(function (a) { return a !== 'fermata'; }); }); }
			if (left - take <= 0 && ev.k === 'n') { items[items.length - 1].tie = wantTie; }
			place(score, cur, t, items, v);
			if (!first) { first = items[0]; firstBar = cur; }
			left -= take; t += take;
			if (left > 0) { cur++; t = 0; }
		}
		var nextBi = cur, nextTick = t;
		if (nextTick >= barLen(score, cur)) { nextBi = cur + 1; nextTick = 0; }
		var r = refOf(score, firstBar, first, v);
		return { bi: nextBi, tick: nextTick, item: first, bar: firstBar, ii: r ? r.ii : -1, v: v || 1 };
	}

	/* A note (or rest) becomes a rest of the same length; a tuplet keeps its slot. */
	/* A note gone: a gap (rests by the beat), or with keep a rest of the note's own value, kept. */
	function clear(score, bi, ii, v, keep) {
		var bar = score.bars[bi], list = itemsOf(bar, v), it = list && list[ii], L = barLen(score, bi);
		if (!it) { return; }
		if (it.tup) { list[ii] = { k: 'r', d: it.d, dots: it.dots, tup: it.tup, art: [] }; }
		else if (keep && !it.full) { list[ii] = { k: 'r', d: it.d, dots: it.dots, kept: true, art: [] }; }
		else { list[ii] = { k: 'r', _span: ticksOf(it, L) }; }
		// a tie into this note has nothing to go to now
		var prev = previous(score, bi, ii, v); if (prev && prev.item.tie && prev.item.k === 'n') { prev.item.tie = false; }
		tidyBar(score, bi, v);
	}
	function previous(score, bi, ii, v) {
		if (ii > 0) { return { bi: bi, ii: ii - 1, v: v || 1, item: itemsOf(score.bars[bi], v)[ii - 1] }; }
		if (bi > 0) { var l = itemsOf(score.bars[bi - 1], v); if (l) { return { bi: bi - 1, ii: l.length - 1, v: v || 1, item: l[l.length - 1] }; } }
		return null;
	}
	function next(score, bi, ii, v) {
		var l = itemsOf(score.bars[bi], v);
		if (l && ii < l.length - 1) { return { bi: bi, ii: ii + 1, v: v || 1, item: l[ii + 1] }; }
		if (bi < score.bars.length - 1) { var n = itemsOf(score.bars[bi + 1], v); if (n) { return { bi: bi + 1, ii: 0, v: v || 1, item: n[0] }; } }
		return null;
	}

	/* A new length for an item already written: longer overwrites what follows, shorter leaves rest. */
	function setDuration(score, bi, ii, d, dots, v) {
		var it = itemsOf(score.bars[bi], v)[ii];
		if (!it || it.tup) { return null; }
		var t = startOf(score, bi, ii, v);
		var ev = clone(it); delete ev.full; ev.d = d; ev.dots = dots || 0;
		if (ev.k === 'r' && it.full) { ev.art = []; }
		if (ev.k === 'r') { ev.kept = true; } // a rest given a length is the player's: it keeps it
		return writeAt(score, bi, t, ev, v);
	}

	/* n notes in the space of s (3 in 2, 5 or 6 in 4), starting with this item, of its value. */
	function makeTuplet(score, bi, ii, n, v) {
		var it = itemsOf(score.bars[bi], v)[ii], L = barLen(score, bi);
		if (!it || it.tup || it.full) { return { error: 'Choose a note or rest of the value the tuplet is made of.' }; }
		var s = n === 3 ? 2 : 4;
		var unit = baseTicks(it.d, 0), span = unit * s, start = startOf(score, bi, ii, v);
		if (start + span > L) { return { error: 'A tuplet has to finish inside its bar.' }; }
		var id = 't' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
		var group = [];
		for (var k = 0; k < n; k++) {
			var g = k === 0 ? clone(it) : { k: 'r', art: [] };
			g.d = it.d; g.dots = 0; g.tup = { id: id, n: n, s: s }; delete g.tie;
			group.push(g);
		}
		place(score, bi, start, group, v);
		return { bi: bi, tick: start + unit * s / n, item: group[0] };
	}

	/* ---------- rebarring: a new time signature, a pickup made longer or shorter ---------- */

	/* Every note and rest from bar `from` on is written again into bars of the lengths now in force
	   (opts.time: a new time signature at bar `from`, '' to take one away; opts.pickup: the first
	   bar's new length in ticks, 0 for none), tied over the new barlines where it
	   has to be. Repeats, endings, rehearsal marks, roadmap marks, breaks and key and time changes
	   keep their place in time: one that started a bar starts the bar that now starts at that
	   moment, or the next; an end barline goes on the bar now ending there, or the one it falls in.
	   Returns the marks that moved, for the person to hear about. */
	var START_MARKS = ['start', 'volta', 'rehearsal', 'brk', 'key', 'time'];
	function rebar(score, from, opts) {
		from = from || 0; opts = opts || {};
		var VS = voicesOf(score);
		if (score.bars.slice(from).some(function (b) { return VS.some(function (v) { return (itemsOf(b, v) || []).some(function (it) { return it.tup; }); }); })) {
			throw new Error('Tuplets can\'t be rebarred yet: take out the tuplets from bar ' + (from + 1) + ' on first');
		}
		var tl = { 1: [], 2: [], 3: [], 4: [] }, marks = [], t0 = 0, moved = [];
		for (var bi = from; bi < score.bars.length; bi++) {
			var bar = score.bars[bi], L = barLen(score, bi), sm = {};
			START_MARKS.forEach(function (k) { if (bar[k] != null && !(bi === from && k === 'time')) { sm[k] = bar[k]; } });
			if (bar.marks.length) { sm.marks = bar.marks.slice(); }
			if (Object.keys(sm).length) { marks.push({ t: t0, start: sm, bar: bi }); }
			if (bar.end) { marks.push({ t: t0 + L, end: bar.end, bar: bi }); }
			VS.forEach(function (v) {
				var list = itemsOf(bar, v), tt = t0; if (!list) { return; }
				list.forEach(function (it) { var len = ticksOf(it, L); var c = clone(it); delete c.full; c._len = len; c._t = tt; tl[v].push(c); tt += len; });
			});
			t0 += L;
		}
		var total = t0, fromTime = from > 0 ? (opts.time !== undefined ? opts.time : score.bars[from].time) : null;
		var timeMarks = marks.filter(function (m) { return m.start && m.start.time; });
		var firstLen = opts.pickup !== undefined ? opts.pickup : score.bars[0] && score.bars[0].len;
		if (from === 0 && opts.time) { score.setup.time = opts.time; }
		score.bars = score.bars.slice(0, from);
		var built = [], t = 0, k = from;
		while (t < total || built.length === 0) {
			var nb = emptyBar(); score.bars.push(nb);
			if (k === from && from > 0 && fromTime) { nb.time = fromTime; }
			if (k === 0 && firstLen) { nb.len = firstLen; }
			timeMarks.forEach(function (m) { if (!m.done && m.t <= t && k !== from) { nb.time = m.start.time; m.done = true; } else if (!m.done && m.t <= t && k === from) { m.done = true; } });
			var Lb = barLen(score, k);
			if (nb.len || Lb !== 1920 || barOffset(score, k)) { tidyBar(score, k); }
			built.push({ bi: k, t: t, L: Lb });
			t += Lb; k++;
			if (built.length > 4000) { break; }
		}
		marks.forEach(function (m) {
			if (m.start) {
				var tgt = built.filter(function (b) { return b.t >= m.t; })[0];
				if (!tgt) { return; }
				var dest = score.bars[tgt.bi];
				Object.keys(m.start).forEach(function (key) {
					if (key === 'time') { return; }
					if (key === 'marks') { m.start.marks.forEach(function (x) { if (dest.marks.indexOf(x) < 0) { dest.marks.push(x); } }); }
					else if (!(tgt.bi === 0 && (key === 'brk' || key === 'key'))) { dest[key] = m.start[key]; }
				});
				if (tgt.t !== m.t) { moved.push({ from: m.bar + 1, to: tgt.bi + 1 }); }
			} else {
				var endAt = built.filter(function (b) { return b.t + b.L >= m.t; })[0] || built[built.length - 1];
				score.bars[endAt.bi].end = m.end;
				if (endAt.t + endAt.L !== m.t) { moved.push({ from: m.bar + 1, to: endAt.bi + 1 }); }
			}
		});
		function locate(tick) { for (var q = built.length - 1; q >= 0; q--) { if (built[q].t <= tick) { return { bi: built[q].bi, tick: tick - built[q].t }; } } return { bi: from, tick: 0 }; }
		VS.forEach(function (v) {
			tl[v].forEach(function (it) {
				var len = it._len, at = locate(it._t);
				delete it._len; delete it._t;
				if (it.k === 'r' && plainRest(it)) { return; }
				var c = at, vals = [], left = len;
				// written in pieces that each fit the bar they fall in
				while (left > 0 && vals.length < 64) {
					var bL = barLen(score, c.bi) - c.tick, take = Math.min(left, bL);
					noteValues(take).forEach(function (nv) { vals.push(nv); });
					left -= take; c = { bi: c.bi + 1, tick: 0 };
				}
				c = at;
				vals.forEach(function (val, j) {
					var ev = clone(it); ev.d = val.d; ev.dots = val.dots;
					ev.tie = ev.k === 'n' && (j < vals.length - 1 || !!it.tie);
					if (j > 0) { delete ev.sym; delete ev.dyn; delete ev.text; delete ev.above; delete ev.finger; delete ev.slurS; delete ev.hair; }
					if (j < vals.length - 1) { delete ev.slurE; delete ev.hairEnd; }
					var r = writeAt(score, c.bi, c.tick, ev, v); c = { bi: r.bi, tick: r.tick };
				});
			});
		});
		var last = score.bars[score.bars.length - 1];
		score.bars.forEach(function (b, b2) { if (b.end === '|]' && b2 !== score.bars.length - 1) { delete b.end; last.end = '|]'; } });
		var seen = {};
		return moved.filter(function (m) { var key = m.from + '>' + m.to; if (seen[key]) { return false; } seen[key] = 1; return true; });
	}

	/* ---------- pitch ---------- */

	var LETTERS = 'CDEFGAB';
	/* A letter typed: the key's own accidental, in the octave nearest the note before. */
	function pitchForLetter(L, prev, key, clef, strings, frets) {
		var acc = M.keyAccidentals(key || 0)[L] || 0;
		var ref = prev ? M.parse(prev).step : M.parse(clef === 'treble' || clef === 'grand' ? 'B4' : 'D3').step;
		var li = LETTERS.indexOf(L), best = null;
		for (var o = 0; o <= 8; o++) {
			var st = o * 7 + li, d = Math.abs(st - ref);
			if (!best || d < best.d || (d === best.d && st > best.st)) { best = { st: st, d: d, o: o }; }
		}
		return clampRange(M.make(L, acc, best.o), clef, strings, frets);
	}
	/* Where the instrument can play: on a bass, from the open lowest string to the highest
	   string's top fret; in treble clef, a sensible written range; on a grand staff, the piano's
	   88 keys. */
	function rangeOf(clef, strings, frets) {
		if (clef === 'treble') { return [M.midi(TREBLE[0]), M.midi(TREBLE[1])]; }
		if (clef === 'grand') { return [M.midi(PIANO[0]), M.midi(PIANO[1])]; }
		var t = TUNINGS[strings] || TUNINGS[4];
		return [M.midi(t[0]), M.midi(t[t.length - 1]) + (frets || 24)];
	}
	function clampRange(p, clef, strings, frets) {
		var r = rangeOf(clef, strings, frets), m = M.midi(p);
		while (m < r[0]) { p = M.transpose(p, 'P8'); m += 12; }
		while (m > r[1]) { p = M.transpose(p, 'P8', true); m -= 12; }
		return p;
	}
	function inRange(p, clef, strings, frets) { var r = rangeOf(clef, strings, frets), m = M.midi(p); return m >= r[0] && m <= r[1]; }
	/* A semitone up or down, spelled as the key would spell it. */
	function chromatic(p, dir, key) {
		var m = M.midi(p) + dir;
		var q = M.parse(p);
		// a natural raised becomes its sharp, lowered its flat, before the key has its say
		if (q.a === 0 && dir > 0 && 'EB'.indexOf(q.L) < 0 && !(M.keyAccidentals(key)[q.L] === 1)) { return q.L + '#' + q.o; }
		if (q.a === 0 && dir < 0 && 'CF'.indexOf(q.L) < 0 && !(M.keyAccidentals(key)[q.L] === -1)) { return q.L + 'b' + q.o; }
		return M.fromMidi(m, { key: key, prefer: dir > 0 ? '#' : 'b' });
	}
	function octave(p, dir) { return M.transpose(p, 'P8', dir < 0); }
	function diatonic(p, steps, key) {
		var q = M.parse(p), st = q.step + steps;
		var o = Math.floor(st / 7), li = ((st % 7) + 7) % 7, L = LETTERS[li];
		return L + ({ 1: '#', '-1': 'b' }[M.keyAccidentals(key)[L] || 0] || '') + o;
	}
	function setAccidental(p, a) {
		var q = M.parse(p);
		return q.L + (a === 1 ? '#' : a === -1 ? 'b' : a === 2 ? '##' : a === -2 ? 'bb' : '') + q.o;
	}
	/* A pitch from a MIDI note number, spelled as the key would. */
	function fromMidi(m, key) { return M.fromMidi(m, { key: key || 0 }); }

	/* ---------- transposing ---------- */

	var IV_FIFTHS = { P1: 0, m2: -5, M2: 2, m3: -3, M3: 4, P4: -1, A4: 6, d5: -6, P5: 1, m6: -4, M6: 3, m7: -2, M7: 5, P8: 0 };
	function keyBy(k, iv, down) {
		var n = k + (IV_FIFTHS[iv] || 0) * (down ? -1 : 1);
		while (n > 6) { n -= 12; }
		while (n < -6) { n += 12; }
		return n;
	}
	function simpleSpell(p) {
		var q = M.parse(p);
		if (Math.abs(q.a) <= 1) { return p; }
		return M.enharmonics(p).filter(function (x) { return Math.abs(M.parse(x).a) <= 1; })[0] || p;
	}
	function chordBy(sym, iv, down) {
		return String(sym).replace(/(^|\/)([A-G])(b|#)?/g, function (all, pre, L, acc) {
			var q = M.parse(simpleSpell(M.transpose(L + (acc || '') + '4', iv, down)));
			return pre + q.L + (q.a === 1 ? '#' : q.a === -1 ? 'b' : '');
		});
	}
	/* Move the music by an interval code, up or down. With bars [a, b] only those bars move and
	   the key stays; with none, the whole score moves, key signature and key changes too. Chord
	   symbols move with the notes. Returns the notes that end up off the neck. */
	function transposeScore(score, iv, down, bars) {
		var off = [], whole = !bars;
		var a = whole ? 0 : bars[0], b = whole ? score.bars.length - 1 : bars[1];
		if (whole) {
			score.setup.key = keyBy(score.setup.key || 0, iv, down);
			score.bars.forEach(function (bar) { if (bar.key != null) { bar.key = keyBy(bar.key, iv, down); } });
		}
		for (var bi = a; bi <= b; bi++) {
			voicesOf(score).forEach(function (v) {
				(itemsOf(score.bars[bi], v) || []).forEach(function (it) {
					if (it.sym) { it.sym = chordBy(it.sym, iv, down); }
					if (it.k !== 'n') { return; }
					it.p = it.p.map(function (p) {
						var q = simpleSpell(M.transpose(p, iv, down));
						if (score.setup.clef === 'bass' ? !placesFor(score, q).length : !inRange(q, score.setup.clef)) { off.push({ bi: bi, p: q }); }
						return q;
					});
					delete it.pos;
				});
			});
		}
		return off;
	}

	/* ---------- the neck ---------- */

	function tuning(score) { return TUNINGS[score.setup.strings] || TUNINGS[4]; }
	function stringLetter(score, si) { return M.parse(tuning(score)[si]).L; }
	/* Strings counted from the highest, as string numbers are (1 is the G of a four string). */
	function stringNumber(score, letter) { var t = tuning(score).map(function (o) { return M.parse(o).L; }); var si = t.indexOf(letter); return si < 0 ? null : t.length - si; }
	/* Every place a note can be played, lowest string first. */
	function placesFor(score, p) {
		var m = M.midi(p), top = score.setup.frets || 24;
		return tuning(score).map(function (open, si) { return { s: si, letter: M.parse(open).L, f: m - M.midi(open) }; })
			.filter(function (c) { return c.f >= 0 && c.f <= top; });
	}

	/* Where each note of the score is played (TAB): Read's own fingering, worked out once for a
	   given line of pitches and remembered, so an edit costs one run of it, not four.
	   - a place fixed by hand (it.pos) is kept;
	   - a note with no place at or below the 17th fret (where automatic choices stop) goes on the
	     highest string it can, so high notes on a 24 fret bass still get their digit;
	   - a hammer-on, pull-off or slide stays on one string: where the fingering puts the second
	     note on another string, it moves to the first note's string if it can.
	   Returns { at: {'bi:ii': {s, string, f}}, fixed: {'bi:ii': {s: letter, f}} } for a voice,
	   where fixed holds the places NOTATE chose itself (high notes and joins). */
	var AUTO_MAX = 17, FINGER_CACHE = {};
	function fingering(score, v) {
		v = v || 1;
		if (score.setup.clef === 'grand') { return { at: {}, fixed: {} }; }
		var f = flat(score, v), notes = [], letters = tuning(score).map(function (o) { return M.parse(o).L; });
		f.forEach(function (e, k) { if (e.item.k === 'n' && e.item.p && e.item.p.length) { notes.push({ e: e, k: k }); } });
		var line = notes.map(function (n) { return n.e.item.p[0]; });
		var hand = notes.map(function (n) { var ps = n.e.item.pos; return ps ? { s: ps.s, f: ps.f } : null; });
		var join = notes.map(function (n, j) { var it = n.e.item, nx = notes[j + 1]; return !!(nx && nx.k === n.k + 1 && (it.slurS || it.slide) && it.p.length === 1 && nx.e.item.p.length === 1); });
		var ids = notes.map(function (n) { return n.e.bi + ':' + n.e.ii; });
		var key = [score.setup.strings, score.setup.frets || 24, score.setup.clef, line.join(','), JSON.stringify(hand), join.join(''), ids.join(',')].join('|');
		var cache = FINGER_CACHE[v];
		if (cache && cache.key === key) { NM.stats.hits++; return cache.val; }
		NM.stats.runs++;
		var chosen = {};
		var fixed = notes.map(function (n, j) {
			if (hand[j]) { var si = letters.indexOf(hand[j].s); return si >= 0 ? { s: si, string: hand[j].s, f: hand[j].f } : null; }
			var pl = placesFor(score, line[j]);
			if (pl.length && pl.every(function (c) { return c.f > AUTO_MAX; })) { var hi = pl[pl.length - 1]; chosen[j] = { s: hi.letter, f: hi.f }; return { s: hi.s, string: hi.letter, f: hi.f }; }
			return null;
		});
		var placed = line.length ? M.fingerLine(line, { strings: score.setup.strings, fixed: fixed, maxFret: AUTO_MAX }) : [];
		if (score.setup.clef === 'bass') {
			var moved = false;
			join.forEach(function (j, k) {
				if (!j || hand[k + 1] || chosen[k + 1]) { return; }
				var a = placed[k], b = placed[k + 1];
				if (!a || !b || a.s === b.s) { return; }
				var c = placesFor(score, line[k + 1]).filter(function (q) { return q.s === a.s; })[0];
				if (c) { chosen[k + 1] = { s: c.letter, f: c.f }; fixed[k + 1] = { s: c.s, string: c.letter, f: c.f }; moved = true; }
			});
			if (moved) { placed = M.fingerLine(line, { strings: score.setup.strings, fixed: fixed, maxFret: AUTO_MAX }); }
		}
		var at = {}, fx = {};
		notes.forEach(function (n, j) { at[ids[j]] = placed[j] || null; if (chosen[j]) { fx[ids[j]] = chosen[j]; } });
		FINGER_CACHE[v] = { key: key, val: { at: at, fixed: fx } };
		return FINGER_CACHE[v].val;
	}
	function fretsFor(score, v) { return fingering(score, v).at; }
	function joinPlaces(score, v) { return fingering(score, v).fixed; }

	/* ---------- to Read's notation string ---------- */

	function safeWord(s) { return String(s).trim().replace(/\s+/g, '_').replace(/[()"]/g, ''); }
	function token(it, joinPos) {
		var head = it.k === 'r' ? 'r' : it.k === 's' ? 'S' : it.k === 't' ? 'T' : it.p.join('+');
		var t = head + '/' + it.d + (it.dots === 2 ? '..' : it.dots === 1 ? '.' : '');
		var art = it.art || [];
		if (art.indexOf('accent') >= 0) { t += '>'; }
		if (art.indexOf('staccato') >= 0) { t += '*'; }
		if (art.indexOf('tenuto') >= 0) { t += '-'; }
		if (art.indexOf('fermata') >= 0) { t += '@'; }
		if (it.k === 'n' && it.courtesy) { t += '!'; }
		if (it.k === 'n' && it.ghost) { t += 'x'; }
		if (it.k === 'n' && it.harm) { t += 'o'; }
		if (it.k === 'n' && it.slide) { t += '%'; }
		if (it.tie && it.k !== 'r') { t += '~'; }
		var pos = it.pos || joinPos;
		if (it.k === 'n' && pos) { t += '=' + pos.s + pos.f; }
		if (it.k === 'n' && it.slap) { t += ':' + it.slap; }
		if (it.text) { t += '^' + safeWord(it.text); }
		if (it.slurS) { t = '(' + t; }
		if (it.slurE) { t += ')'; }
		return t;
	}
	function voiceString(score, v, places, extra) {
		var toks = [], ova = false, inTup = null, map = [], fg = fingering(score, v), join = fg.fixed, n = ((v || 1) - 1) * V2;
		if (places && score.setup.clef === 'bass') {
			join = {};
			Object.keys(fg.at).forEach(function (id) { var p = fg.at[id]; if (p) { join[id] = { s: p.string || stringLetter(score, p.s), f: p.f }; } });
		}
		score.bars.forEach(function (bar, bi) {
			if (v === 1 || v === 3) { if (bar.start === '|:') { toks.push('|:'); } } // the first voice of each staff carries the barlines
			if (v === 1) {
				if (bar.volta) { toks.push('[' + bar.volta + '.'); }
				if (bar.rehearsal) { toks.push('#' + String(bar.rehearsal).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3)); }
				(bar.marks || []).forEach(function (m) { toks.push('@' + m); });
			}
			var list = itemsOf(bar, v);
			if (!list) {
				// a bar where the second voice is silent: hidden rests, the bar's own length
				// (the bass staff's first voice on a grand staff: a whole-bar rest, shown)
				var hl = barLen(score, bi);
				var rs = hl === 1920 || v === 3 ? ['r/w'] : restValues(score, 0, hl, bi).map(function (r) { return 'r/' + r.d + (r.dots ? '.' : ''); });
				toks.push(rs.join(' ')); n += rs.length;
			} else {
				list.forEach(function (it, ii) {
					var tupId = it.tup ? it.tup.id : null;
					if (inTup && inTup !== tupId) { toks.push('}'); inTup = null; }
					if (tupId && inTup !== tupId) { toks.push('{' + it.tup.n); inTup = tupId; }
					if (it.ova && !ova) { toks.push('!8va'); ova = true; }
					if (!it.ova && ova) { toks.push('!loco'); ova = false; }
					if (it.hairEnd) { toks.push('!.'); }
					if (it.sym) { toks.push('"' + safeWord(it.sym) + '"'); }
					if (it.dyn && /^[pmf]+$/.test(it.dyn)) { toks.push('!' + it.dyn); }
					if (it.hair) { toks.push(it.hair === 'cresc' ? '!<' : '!>'); }
					toks.push(token(it, join[bi + ':' + ii]));
					map.push({ bi: bi, ii: ii, v: v });
					if (extra) { extra(it, n, bi, ii); }
					n++;
				});
				if (inTup) { toks.push('}'); inTup = null; }
			}
			var last = bi === score.bars.length - 1;
			var host = v === 1 || v === 3;
			if (!last) { toks.push(host && bar.end ? bar.end : '|'); }
			else if (host && bar.end) { toks.push(bar.end); }
		});
		return { src: toks.join(' '), map: map };
	}
	/* The score as Read's engraver draws it. src is the first voice's notation string; the other
	   fields are NOTATE's additions to the engraver (app/vendor/read/PATCHES.md). map[i] is the
	   bar and item of the engraver's note i. With places: true every note carries its string and
	   fret, so the engraver has no fingering of its own to work out. */
	function toNotation(score, opts) {
		opts = opts || {};
		var fingers = {}, above = {}, nums = {}, figures = {}, any = { f: 0, a: 0, s: 0, g: 0 };
		var showNums = score.view.stringNums !== false && !score.view.tab && score.setup.clef === 'bass';
		function extra(it, n) {
			if (it.finger) { fingers[n] = it.finger; any.f = 1; }
			if (it.above) { above[n] = it.above; any.a = 1; }
			if (showNums && it.k === 'n' && it.pos) { var sn = stringNumber(score, it.pos.s); if (sn) { nums[n] = sn; any.s = 1; } }
			if (it.k === 'n' && it.figs && it.figs.length) { figures[n] = it.figs.map(function (g) { return { t: g.t / Q, lines: figLines(g.f) }; }).filter(function (g) { return g.lines.length; }); any.g = 1; }
		}
		var one = voiceString(score, 1, opts.places, extra);
		var out = { src: one.src, map: one.map };
		if (score.setup.clef === 'grand') {
			// a piano's grand staff: voices 1 and 2 on the treble staff, 3 and 4 on the bass
			var vb = { 2: [], 3: [], 4: [] };
			score.bars.forEach(function (b, bi) { [2, 3, 4].forEach(function (v) { if (b['v' + v]) { vb[v].push(bi); } }); });
			var three = voiceString(score, 3, false, extra);
			var two2 = vb[2].length ? voiceString(score, 2, false, extra) : null, four = vb[4].length ? voiceString(score, 4, false, extra) : null;
			out.src = { treble: one.src, bass: three.src };
			// a staff's first voice says nothing where only its second has notes (a given bass in voice 4, say)
			var restOnly = function (l) { return !l || l.every(function (it) { return it.k === 'r'; }); };
			var silent = function (v1, v2) { return score.bars.map(function (b, bi) { return restOnly(itemsOf(b, v1)) && !restOnly(itemsOf(b, v2)) ? bi : -1; }).filter(function (bi) { return bi >= 0; }); };
			out.voices = { treble: { one: one.src, two: two2 && two2.src, twoBars: vb[2], oneSilent: silent(1, 2) }, bass: { one: three.src, two: four && four.src, twoBars: vb[4], oneSilent: silent(3, 4) } };
		}
		if (any.f) { out.fingers = fingers; }
		if (any.a) { out.above = above; }
		if (any.s) { out.stringNums = nums; }
		if (any.g) { out.figures = figures; }
		var changes = {}, anyC = false;
		score.bars.forEach(function (b, bi) { if (bi > 0 && (b.time || b.key != null)) { changes[bi] = {}; if (b.time) { changes[bi].time = b.time; } if (b.key != null) { changes[bi].key = b.key; } anyC = true; } });
		if (anyC) { out.changes = changes; }
		if (score.bars[0] && score.bars[0].len) { out.pickup = true; }
		var v2bars = [];
		score.bars.forEach(function (b, bi) { if (b.v2) { v2bars.push(bi); } });
		if (v2bars.length && score.setup.clef !== 'grand') {
			var two = voiceString(score, 2, opts.places);
			out.voice2 = two.src; out.voice2Bars = v2bars; out.map2 = two.map;
		}
		return out;
	}

	/* A figure's lines, top first: '6/4' and '64' are two lines, '#6' one, '' none (5/3 unwritten). */
	function figLines(f) {
		f = String(f == null ? '' : f).trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/♮/g, 'n');
		if (!f) { return []; }
		if (f.indexOf('/') >= 0) { return f.split('/').map(function (x) { return x.trim(); }).filter(Boolean); }
		if (/^\d{2,3}$/.test(f)) { return f.split(''); }
		return [f];
	}
	/* Figures typed for one note: '6/4, 5/3' shares the note between them evenly; '6/4@2' puts a
	   figure on a beat (crotchets from the note's start). + marks a leading note (French), 5̸ the
	   diminished fifth. */
	function parseFigs(text, len) {
		var parts = String(text || '').split(',').map(function (x) { return x.trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/♮/g, 'n'); }).filter(function (x, k, all) { return x || all.length > 1; });
		if (!parts.length) { return []; }
		var FIG = /^([#bn+]?\d{0,2}\u0338?[#bn+]?)(\/[#bn+]?\d{1,2}\u0338?[#bn+]?){0,2}(@[\d.]+)?$/;
		if (parts.some(function (x) { return x && !FIG.test(x); })) { return null; }
		return parts.map(function (x, k) {
			var at = /@([\d.]+)$/.exec(x), t = at ? Math.round(parseFloat(at[1]) * Q) : Math.round(k * len / parts.length / 60) * 60;
			return { t: Math.min(t, Math.max(0, len - 60)), f: x.replace(/@[\d.]+$/, '') };
		});
	}
	function figsText(figs) { return (figs || []).map(function (g) { return g.f; }).join(', '); }
	/* Read's notation string read into bars (for pasting in a figure from Read or the Guide). */
	function fromNotation(src, score) {
		var bars = M.parseNotes(src), out = [];
		bars.forEach(function (b) {
			var bar = { items: [], marks: (b.marks || []).slice() };
			if (b.start) { bar.start = b.start; }
			if (b.end && b.end !== '|') { bar.end = b.end; }
			if (b.volta) { bar.volta = b.volta; }
			if (b.rehearsal) { bar.rehearsal = b.rehearsal; }
			var ids = {};
			b.items.forEach(function (it) {
				var x = { k: it.rest ? 'r' : it.slash ? (it.time ? 't' : 's') : 'n', d: it.dur, dots: it.dots || 0, art: (it.art || []).slice() };
				if (x.k === 'n') { x.p = it.pitches.slice(); }
				if (it.tie) { x.tie = true; }
				if (it.courtesy) { x.courtesy = true; }
				if (it.ghost) { x.ghost = true; }
				if (it.slide) { x.slide = true; }
				if (it.harmonic) { x.harm = true; }
				if (it.slap) { x.slap = it.slap; }
				if (it.ottava) { x.ova = true; }
				if (it.pos) { x.pos = { s: it.pos.s, f: it.pos.f }; }
				if (it.text) { x.text = it.text; }
				if (it.sym) { x.sym = it.sym; }
				if (it.dyn) { x.dyn = it.dyn; }
				if (it.hairStart) { x.hair = it.hairStart; }
				if (it.hairEnd) { x.hairEnd = true; }
				if (it.slurStart) { x.slurS = true; }
				if (it.slurEnd) { x.slurE = true; }
				if (it.tup) { ids[it.tup.id] = ids[it.tup.id] || 'i' + it.tup.id + '_' + Math.floor(Math.random() * 1e6); x.tup = { id: ids[it.tup.id], n: it.tup.n, s: it.tup.inSpaceOf }; }
				bar.items.push(x);
			});
			if (bar.items.length === 1 && bar.items[0].k === 'r' && bar.items[0].d === 'w') { bar.items[0].full = true; }
			out.push(bar);
		});
		var s = clone(score); s.bars = out;
		s.bars.forEach(function (b, bi) { delete b.time; delete b.key; delete b.len; tidyBar(s, bi); });
		return s.bars;
	}

	/* ---------- checking ---------- */

	/* Each bar's length against its metre, every pitch, every tie, in both voices. Returns problems. */
	function audit(score) {
		var out = [];
		score.bars.forEach(function (bar, bi) {
			var L = barLen(score, bi);
			voicesOf(score).forEach(function (v) {
				var list = itemsOf(bar, v); if (!list) { return; }
				var t = 0, vw = v > 1 ? ' (' + VOICE_WORD[v] + ')' : '';
				list.forEach(function (it, ii) {
					t += ticksOf(it, L);
					if (it.k === 'n') {
						(it.p || []).forEach(function (p) {
							if (!M.parse(p)) { out.push('Bar ' + (bi + 1) + vw + ': a pitch Read can\'t read (' + p + ')'); }
							else if (score.setup.clef === 'grand' && !inRange(p, 'grand')) { out.push('Bar ' + (bi + 1) + vw + ': ' + M.pretty(p, true) + ' is beyond the piano\'s keys (A0 to C8)'); }
							else if (score.setup.clef === 'bass' && !placesFor(score, p).length) { out.push('Bar ' + (bi + 1) + vw + ': ' + M.pretty(p, true) + ' is not on a ' + score.setup.strings + '-string bass with ' + (score.setup.frets || 24) + ' frets'); }
						});
						if (it.tie) {
							var nx = next(score, bi, ii, v);
							if (!nx || nx.item.k !== 'n' || nx.item.p.join() !== it.p.join()) { out.push('Bar ' + (bi + 1) + vw + ': a tie to a note of another pitch'); }
						}
					}
				});
				if (t !== L) { out.push('Bar ' + (bi + 1) + vw + ' adds up to ' + t / Q + ' beats, not ' + L / Q); }
			});
		});
		return out;
	}

	/* ---------- playing ---------- */

	/* The order bars are played in: each repeat taken once (with first and second time bars), then
	   D.C. or D.S., al Fine or al Coda, taken once and without the repeats the second time. */
	function playOrder(score) {
		var bars = score.bars, n = bars.length, out = [], voltaOf = [], cur = null;
		bars.forEach(function (b, i) {
			if (b.volta) { cur = b.volta; }
			else if (i > 0 && /:\||\|\||\|\]/.test(bars[i - 1].end || '')) { cur = null; }
			voltaOf.push(cur);
		});
		var i = 0, repStart = 0, pass = 1, taken = {}, jumped = false, mode = null, guard = 0;
		function findMark(m) { for (var k = 0; k < n; k++) { if (bars[k].marks.indexOf(m) >= 0) { return k; } } return -1; }
		while (i < n && guard++ < 10000) {
			var b = bars[i];
			if (b.start === '|:' && i !== repStart) { repStart = i; pass = 1; }
			if (voltaOf[i] && !jumped && voltaOf[i] !== pass) { i++; continue; }
			if (voltaOf[i] && jumped && voltaOf[i] !== Math.max.apply(null, voltaOf.filter(Boolean))) { i++; continue; }
			out.push(i);
			if (jumped && mode === 'fine' && b.marks.indexOf('fine') >= 0) { break; }
			if (jumped && mode === 'coda' && b.marks.indexOf('tocoda') >= 0) { var c = findMark('coda'); if (c > i) { i = c; mode = null; continue; } }
			if (b.end === ':|' && !jumped) {
				taken[i] = (taken[i] || 0) + 1;
				var need = voltaOf[i] ? voltaOf[i] : 1;
				if (taken[i] <= need) { pass++; i = repStart; continue; }
			}
			var nav = b.marks.filter(function (m) { return /^(dc|ds)/.test(m); })[0];
			if (nav && !jumped) {
				jumped = true;
				mode = /fine/.test(nav) ? 'fine' : /coda/.test(nav) ? 'coda' : 'end';
				i = /^ds/.test(nav) ? Math.max(0, findMark('segno')) : 0;
				continue;
			}
			i++;
		}
		return out;
	}
	/* What sounds, in play order: {tick, len, midi (sounding: an octave under written), i (the
	   engraver's number)}. Ties join. Both voices. times lists every item as played. */
	function events(score, opts) {
		opts = opts || {};
		var order = opts.repeats === false ? score.bars.map(function (b, i) { return i; }) : playOrder(score);
		var out = [], t0 = 0, barStarts = [], times = [];
		var drop = score.setup.clef === 'grand' ? 0 : 12;
		voicesOf(score).forEach(function (v) {
			var open = {}; t0 = 0;
			order.forEach(function (bi) {
				var bar = score.bars[bi], L = barLen(score, bi), list = itemsOf(bar, v);
				if (v === 1) { barStarts.push({ bi: bi, tick: t0, len: L, beat: beatLen(score, bi), off: barOffset(score, bi) }); }
				if (!list) { open = {}; t0 += L; return; }
				var st = starts(bar, L, v);
				list.forEach(function (it, ii) {
					var tick = t0 + st[ii], len = ticksOf(it, L), i = indexOf(score, bi, ii, v);
					times.push({ tick: tick, len: len, i: i });
					if (it.k === 'n') {
						var mids = it.p.map(function (p) { return M.midi(p) - drop; });
						Object.keys(open).forEach(function (m) { if (mids.indexOf(+m) < 0) { delete open[m]; } });
						mids.forEach(function (m) {
							if (open[m]) { open[m].len += len; }
							else { var e = { tick: tick, len: len, midi: m, i: i, ghost: !!it.ghost, accent: (it.art || []).indexOf('accent') >= 0, stacc: (it.art || []).indexOf('staccato') >= 0 }; out.push(e); if (it.tie) { open[m] = e; } }
							if (!it.tie) { delete open[m]; }
						});
					} else { open = {}; }
				});
				t0 += L;
			});
		});
		out.sort(function (a, b) { return a.tick - b.tick; });
		times.sort(function (a, b) { return a.tick - b.tick || a.i - b.i; });
		return { events: out, total: t0, bars: barStarts, times: times };
	}

	/* ---------- words ---------- */

	var VOICE_WORD = { 2: 'second voice', 3: 'voice 3', 4: 'voice 4' };
	/* The number a bar is shown with: a pickup is bar 0 and the first full bar is bar 1. */
	function barNumber(score, bi) { return bi + (score.bars[0] && score.bars[0].len ? 0 : 1); }
	function describe(score, bi, ii, v) {
		var list = score.bars[bi] && itemsOf(score.bars[bi], v), it = list && list[ii]; if (!it) { return ''; }
		var t = startOf(score, bi, ii, v) + barOffset(score, bi), B = beatLen(score, bi);
		var beat = Math.floor(t / B) + 1, frac = (t % B) / B;
		var where = (bi === 0 && score.bars[0].len ? 'Pickup' : 'Bar ' + barNumber(score, bi)) + ', beat ' + beat + (frac ? ' (' + (frac === 0.5 ? '&' : frac === 0.25 ? 'e' : frac === 0.75 ? 'a' : '+' + Math.round(frac * 100) / 100) + ')' : '');
		var len = it.full ? 'bar' : (it.dots === 2 ? 'double dotted ' : it.dots ? 'dotted ' : '') + DUR_WORD[it.d] + (it.tup ? ' (' + it.tup.n + ' in ' + it.tup.s + ')' : '');
		var what = it.k === 'r' ? len + ' rest' : it.k === 's' || it.k === 't' ? len + ' slash' : it.p.map(function (p) { return M.pretty(p, true); }).join(' + ') + ' ' + len;
		return where + (v > 1 ? ', ' + VOICE_WORD[v] : '') + ': ' + what + (it.tie ? ', tied' : '');
	}

	var NM = {
		VERSION: VERSION, V2: V2, Q: Q, DUR_T: DUR_T, DURS: DURS, DUR_WORD: DUR_WORD, TUNINGS: TUNINGS, IV_FIFTHS: IV_FIFTHS, stats: { runs: 0, hits: 0 },
		clone: clone, baseTicks: baseTicks, barLen: barLen, nominalLen: nominalLen, beatLen: beatLen, barOffset: barOffset, timeAt: timeAt, keyAt: keyAt,
		ticksOf: ticksOf, restValues: restValues, noteValues: noteValues,
		newScore: newScore, newId: newId, emptyBar: emptyBar, emptyItems: emptyItems, check: check, itemsOf: itemsOf, getItem: getItem,
		starts: starts, startOf: startOf, itemAt: itemAt, flat: flat, indexOf: indexOf, fromIndex: fromIndex,
		tidyBar: tidyBar, place: place, writeAt: writeAt, clear: clear, previous: previous, next: next, setDuration: setDuration, makeTuplet: makeTuplet, rebar: rebar,
		pitchForLetter: pitchForLetter, clampRange: clampRange, inRange: inRange, rangeOf: rangeOf, chromatic: chromatic, octave: octave, diatonic: diatonic, setAccidental: setAccidental, fromMidi: fromMidi,
		keyBy: keyBy, chordBy: chordBy, transposeScore: transposeScore,
		tuning: tuning, stringLetter: stringLetter, stringNumber: stringNumber, placesFor: placesFor, fretsFor: fretsFor, joinPlaces: joinPlaces, fingering: fingering,
		barNumber: barNumber, token: token, figLines: figLines, parseFigs: parseFigs, figsText: figsText, voicesOf: voicesOf, staffOf: staffOf, setItems: setItems, PIANO: PIANO, toNotation: toNotation, fromNotation: fromNotation, audit: audit, playOrder: playOrder, events: events, describe: describe
	};
	if (typeof module !== 'undefined' && module.exports) { module.exports = NM; } else { root.NM = NM; }
})(typeof window !== 'undefined' ? window : this);
