/* Leith Bass Space NOTATE · playing it back.

   A plain synthesised bass, an octave below the written note as a bass sounds, with an optional
   click and count in. It is there to check a copy against the book by ear, not to perform it.

   NP.schedule works out every sound in seconds and has no sound of its own, so Node can check
   it; NP.play hands that schedule to the browser's audio. Bars are played in play order:
   repeats, first and second time bars, D.C. and D.S. (model.js, playOrder). Swing plays pairs of
   quavers long and short, two thirds and one third of the beat. */
(function (root) {
	'use strict';
	var NM = root.NM || (typeof require === 'function' ? require('./model.js') : null);
	var P = { playing: false, ctx: null, timer: null, click: true, countIn: true, swing: false, repeats: true, onTick: null, onStop: null, tempo: null };

	/* Every sound, in seconds from the first click (or the first note, with no count in). */
	P.schedule = function (score, o) {
		o = o || {};
		var bpm = o.tempo || score.meta.tempo || 80;
		var ev = NM.events(score, { repeats: o.repeats !== false });
		// where to start: the item asked for, the first time it is played
		var fromTick = 0;
		if (o.from != null) { var hit = ev.times.filter(function (t) { return t.i === o.from; })[0]; if (hit) { fromTick = hit.tick; } }
		var barAt = ev.bars.filter(function (b) { return b.tick <= fromTick; }).pop() || ev.bars[0] || { tick: 0, len: 1920, beat: 480, off: 0 };
		var nominal = barAt.len + barAt.off, virtualStart = barAt.tick - barAt.off;
		var lead = o.countIn ? nominal : 0;
		var countFrom = virtualStart - lead;
		// seconds for a tick: each bar at its own beat (a dotted crotchet in compound time), swing within crotchet beats
		function rateAt(tick) { var b = ev.bars.filter(function (x) { return x.tick <= tick; }).pop() || barAt; return 60 / bpm / b.beat; }
		function warp(tick) {
			if (!o.swing) { return tick; }
			var b = ev.bars.filter(function (x) { return x.tick <= tick; }).pop() || barAt;
			if (b.beat !== 480) { return tick; }
			var rel = tick - b.tick + b.off, pos = ((rel % 480) + 480) % 480, base = tick - pos;
			return base + (pos < 240 ? pos * 320 / 240 : 320 + (pos - 240) * 160 / 240);
		}
		var marks = [countFrom].concat(ev.bars.map(function (b) { return b.tick; }).filter(function (t) { return t > countFrom; }));
		function sec(tick) {
			// add up bar by bar, so a change of metre changes the rate from its own bar
			tick = warp(tick);
			var s = 0, at = countFrom;
			for (var k = 1; k < marks.length && marks[k] < tick; k++) { s += (marks[k] - at) * rateAt(at); at = marks[k]; }
			return s + (tick - at) * rateAt(at);
		}
		var notes = [], clicks = [], items = [];
		ev.events.forEach(function (e) {
			if (e.tick + e.len <= fromTick) { return; }
			var on = Math.max(e.tick, fromTick), end = e.tick + e.len;
			var a = sec(on), b = sec(end);
			notes.push({ at: a, dur: Math.max(0.05, (b - a) * (e.stacc ? 0.45 : 0.92)), midi: e.midi, vel: e.accent ? 1.35 : 1, ghost: e.ghost, i: e.i });
		});
		ev.times.forEach(function (t) { if (t.tick + t.len > fromTick) { items.push({ at: sec(Math.max(t.tick, fromTick)), end: sec(t.tick + t.len), i: t.i }); } });
		var total = ev.total;
		// the count in: a bar before the bar playing starts in, clicking on up to the first note played
		if (o.countIn) { for (var k = countFrom; k < fromTick - 1e-6; k += barAt.beat) { clicks.push({ at: sec(k), strong: ((k - countFrom) % nominal) === 0, count: true }); } }
		// the click with the music: every beat of every bar played, from the first note on
		if (o.click) {
			ev.bars.forEach(function (b) {
				var vs = b.tick - b.off;
				for (var k2 = vs; k2 < b.tick + b.len - 1e-6; k2 += b.beat) { if (k2 < b.tick || k2 < fromTick) { continue; } clicks.push({ at: sec(k2), strong: k2 === vs }); }
			});
		}
		return { notes: notes, clicks: clicks, items: items, first: sec(fromTick), end: sec(total) };
	};

	/* ---------- the browser's audio ---------- */

	function ctx() {
		if (!P.ctx) { var C = root.AudioContext || root.webkitAudioContext; if (!C) { return null; } P.ctx = new C(); }
		if (P.ctx.state === 'suspended') { P.ctx.resume(); }
		return P.ctx;
	}
	function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
	function pluck(ac, out, t, dur, midi, vel, ghost) {
		var o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
		o1.type = 'sawtooth'; o2.type = 'sine';
		o1.frequency.value = hz(midi); o2.frequency.value = hz(midi);
		f.type = 'lowpass'; f.Q.value = 2;
		f.frequency.setValueAtTime(ghost ? 500 : 1800, t);
		f.frequency.exponentialRampToValueAtTime(ghost ? 200 : 420, t + Math.min(0.35, dur));
		var peak = (ghost ? 0.12 : 0.32) * vel, len = ghost ? 0.06 : dur;
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
		g.gain.exponentialRampToValueAtTime(peak * 0.55, t + Math.min(0.18, len));
		g.gain.setValueAtTime(peak * 0.55, t + Math.max(0.02, len - 0.04));
		g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.05);
		o1.connect(f); var g2 = ac.createGain(); g2.gain.value = 0.9; o2.connect(g2); g2.connect(f); f.connect(g); g.connect(out);
		o1.start(t); o2.start(t); o1.stop(t + len + 0.1); o2.stop(t + len + 0.1);
	}
	function tick(ac, out, t, strong) {
		var o = ac.createOscillator(), g = ac.createGain();
		o.type = 'square'; o.frequency.value = strong ? 1760 : 1320;
		g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(strong ? 0.12 : 0.07, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
		o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.05);
	}

	/* Play from an engraver item (or the start). */
	P.play = function (score, fromIndex) {
		P.stop();
		var ac = ctx(); if (!ac) { return false; }
		var sc = P.schedule(score, { from: fromIndex, countIn: P.countIn, click: P.click, tempo: P.tempo, swing: P.swing, repeats: P.repeats });
		var out = ac.createGain(); out.gain.value = 0.9; out.connect(ac.destination);
		var base = ac.currentTime + 0.12;
		sc.notes.forEach(function (n) { pluck(ac, out, base + n.at, n.dur, n.midi, n.vel, n.ghost); });
		sc.clicks.forEach(function (c) { tick(ac, out, base + c.at, c.strong); });
		P.playing = true; P.out = out;
		function loop() {
			if (!P.playing) { return; }
			var now = ac.currentTime - base;
			if (now > sc.end + 0.3) { P.stop(); return; }
			var cur = -1;
			if (now >= sc.first) { for (var i = 0; i < sc.items.length; i++) { if (sc.items[i].at <= now && now < sc.items[i].end) { cur = sc.items[i].i; break; } } }
			if (P.onTick) { P.onTick(cur); }
			P.timer = root.requestAnimationFrame(loop);
		}
		loop();
		return true;
	};
	P.stop = function () {
		if (P.timer && root.cancelAnimationFrame) { root.cancelAnimationFrame(P.timer); }
		P.timer = null;
		if (P.out) { try { P.out.gain.setValueAtTime(0.0001, P.ctx.currentTime); P.out.disconnect(); } catch (e) { /* already gone */ } P.out = null; }
		var was = P.playing; P.playing = false;
		if (was && P.onStop) { P.onStop(); }
	};
	if (typeof module !== 'undefined' && module.exports) { module.exports = P; } else { root.NP = P; }
})(typeof window !== 'undefined' ? window : this);
