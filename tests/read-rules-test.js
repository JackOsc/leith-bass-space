/*
 * Read: the rules, checked in Node. Run after any change to rd-music.js, rd-stave.js, rd-data.js or the course text.
 *   node tests/read-rules-test.js plugin/leithbass-members/assets/read
 * Prints a count of checks and every failure; exits 1 if any failed.
 *
 * 1.14.0 brought this suite into the repository (it was claude/read-rules-test.js in the Project) and added:
 * the new notation marks, odd metres and their beams, rhythm levels 13 to 15, Play it from the treble clef,
 * the chart shapes of With the band (ending at home along the play order), the six eight drummer's feel name,
 * the path, links between Guide pages, and Dojo buttons for the Map and for every drill's levels and sets.
 */
var path = require('path');
var DIR = path.resolve(process.argv[2] || path.join(__dirname, '../plugin/leithbass-members/assets/read'));
global.window = {};
require(path.join(DIR, 'rd-glyphs.js'));
var M = require(path.join(DIR, 'rd-music.js')); window.RDM = M;
var S = require(path.join(DIR, 'rd-stave.js'));
var RD = require(path.join(DIR, 'rd-data.js'));
var FG = require(path.join(DIR, 'rd-figures.js'));
require(path.join(DIR, 'rd-guide.js'));
var GUIDE = window.RD.GUIDE;

var n = 0, bad = 0;
function ok(cond, what) { n++; if (!cond) { bad++; if (bad < 60) { console.log('FAIL', what); } } }
function eq(a, b, what) { ok(JSON.stringify(a) === JSON.stringify(b), what + ': got ' + JSON.stringify(a) + ', wanted ' + JSON.stringify(b)); }

/* ---- theory ---- */
eq(M.scale('C3', 'major').join(' '), 'C3 D3 E3 F3 G3 A3 B3 C4', 'C major');
eq(M.scale('A2', 'minor').join(' '), 'A2 B2 C3 D3 E3 F3 G3 A3', 'A natural minor');
eq(M.scale('C3', 'minor').join(' '), 'C3 D3 Eb3 F3 G3 Ab3 Bb3 C4', 'C natural minor');
eq(M.scale('Eb3', 'major').join(' '), 'Eb3 F3 G3 Ab3 Bb3 C4 D4 Eb4', 'Eb major');
eq(M.scale('F#2', 'major').join(' '), 'F#2 G#2 A#2 B2 C#3 D#3 E#3 F#3', 'F# major keeps its E#');
for (var f = -7; f <= 7; f++) {
	['major', 'minor'].forEach(function (mode) {
		var tonic = (mode === 'major' ? M.majorOf(f) : M.minorOf(f)) + '3';
		var sc = M.scale(tonic, mode); sc.pop();
		var letters = sc.map(function (p) { return M.parse(p).L; });
		ok(new Set(letters).size === 7, 'seven letters in ' + tonic + ' ' + mode);
		var acc = M.keyAccidentals(f);
		sc.forEach(function (p) { var q = M.parse(p); ok((acc[q.L] || 0) === q.a, p + ' fits the signature of ' + M.keyName(f, mode)); });
	});
}
eq(M.keyName(-3), 'E♭ major', 'three flats'); eq(M.keyName(-3, 'minor'), 'C minor', 'three flats minor');
eq(M.keyName(4), 'E major', 'four sharps'); eq(M.fifthsOf('A', 'major'), 3, 'A major has three sharps');
eq(M.keyList(7).join(''), 'F♯C♯G♯D♯A♯E♯B♯', 'order of sharps'); eq(M.keyList(-7).join(''), 'B♭E♭A♭D♭G♭C♭F♭', 'order of flats');
var IV = [['C3', 'E3', 'M3'], ['C3', 'Eb3', 'm3'], ['E2', 'G3', 'm10'], ['F3', 'B3', 'A4'], ['B2', 'F3', 'd5'], ['C3', 'C4', 'P8'], ['G3', 'C3', 'P5'], ['A2', 'G3', 'm7'], ['C3', 'B3', 'M7'], ['C3', 'D3', 'M2'], ['E3', 'F3', 'm2'], ['C3', 'A3', 'M6'], ['C3', 'Ab3', 'm6']];
IV.forEach(function (t) { eq(M.interval(t[0], t[1]).code, t[2], t[0] + ' to ' + t[1]); });
['m2', 'M2', 'm3', 'M3', 'P4', 'A4', 'd5', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8', 'm9', 'M9', 'm10', 'M10'].forEach(function (code) {
	['C3', 'D3', 'E2', 'F2', 'G2', 'A2', 'B2', 'Bb2', 'F#2', 'Eb3'].forEach(function (p) {
		var q = M.transpose(p, code);
		eq(M.interval(p, q).code, code, 'transpose ' + p + ' by ' + code);
	});
});
eq(M.chord('C3', 'dim7').join(' '), 'C3 Eb3 Gb3 Bbb3', 'C°7 spelled in thirds');
eq(M.chord('C3', 'M', 1).join(' '), 'E3 G3 C4', 'C first inversion');
eq(M.diatonicChords('C3', 'major', true).map(function (c) { return c.symbol; }).join(' '), 'Cmaj7 Dm7 Em7 Fmaj7 G7 Am7 Bm7♭5', 'sevenths of C major');
eq(M.diatonicChords('A2', 'minor').map(function (c) { return c.symbol; }).join(' '), 'Am B° C Dm Em F G', 'triads of A minor');
eq(M.fromMidi(61, { key: -3 }), 'Db4', 'C#/Db in E flat'); eq(M.fromMidi(61, { key: 2 }), 'C#4', 'C#/Db in D');
eq(M.strings(4).join(' '), 'E2 A2 D3 G3', 'four strings, written');
eq(M.atFret(0, 8), 'C3', 'E string 8th fret is written C3'); eq(M.atFret(1, 3), 'C3', 'A string 3rd fret is written C3');
eq(M.atFret(3, 12), 'G4', 'G string 12th fret is G4, on the third ledger line');
eq(M.positions('D3').map(function (p) { return p.string + p.f; }).join(' '), 'E10 A5 D0', 'the D on the middle line lives in three places');
eq(M.positions('B1', { strings: 5 }).map(function (p) { return p.string + p.f; }).join(' '), 'B0', 'low B');
eq(M.ledgerCount('E2', 'bass'), 1, 'open E on one ledger line'); eq(M.ledgerCount('C4', 'bass'), 1, 'middle C one ledger above');
eq(M.ledgerCount('G4', 'bass'), 3, 'G4 three ledger lines'); eq(M.ledgerCount('C4', 'treble'), 1, 'middle C one below treble');
ok(M.onLine('D3', 'bass') && !M.onLine('A2', 'bass'), 'D3 on a line, A2 in a space');
var fl = M.fingerLine(['A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3'], { preferOpen: false });
ok(Math.max.apply(null, fl.map(function (x) { return x.f; })) - Math.min.apply(null, fl.map(function (x) { return x.f; })) <= 3, 'A minor without open strings fits a hand: ' + fl.map(function (x) { return x.string + x.f; }).join(' '));
eq(M.fingerLine(['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4'], { preferOpen: false }).map(function (x) { return x.string + x.f; }).join(' '), 'A3 A5 D2 D3 D5 G2 G4 G5', 'C major from the A string, one hand position');
eq(M.fingerLine(['E2', 'F2', 'G2', 'A2', 'B2', 'C3', 'D3', 'E3']).map(function (x) { return x.string + x.f; }).join(' '), 'E0 E1 E3 A0 A2 A3 D0 D2', 'first position with open strings');
// odd metres: how the beats are grouped (1.14.0)
eq(M.beatGroups('7/8'), [1, 1, 1.5], 'seven eight is two, two and three quavers');
eq(M.beatGroups('5/8'), [1, 1.5], 'five eight is two and three');
eq(M.beatGroups('5/4'), [3, 2], 'five four is three and two');
eq(M.beatGroups('4/4'), null, 'four four has no groups'); eq(M.beatGroups('6/8'), null, 'six eight beats in dotted crotchets');
eq(M.barBeats('7/8'), 3.5, 'seven eight is three and a half crotchets'); eq(M.barBeats('C|'), 4, 'cut time holds four crotchets');

/* ---- the notation string ---- */
var bars = M.parseNotes('|: "C" C3/q. D3/8~ D3/q r | {3 E3/8 F3 G3 } A3/h* :| [1. E2/w | [2. E2/h. r/q |]');
eq(bars.length, 4, 'four bars'); eq(bars[0].start, '|:', 'start repeat'); eq(bars[1].end, ':|', 'end repeat'); eq(bars[2].volta, 1, 'first time bar');
eq(bars[0].items.map(function (i) { return i.beats; }), [1.5, 0.5, 1, 1], 'beats of bar 1');
ok(Math.abs(bars[1].items[0].beats - 1 / 3) < 1e-9, 'a quaver triplet is a third of a beat');
eq(bars[0].items[0].sym, 'C', 'chord symbol'); eq(bars[1].items[3].art, ['staccato'], 'staccato');
eq(RD.playOrder(M.parseNotes('|: A2/w | B2/w | [1. C3/w :| [2. D3/w |]')), [0, 1, 2, 0, 1, 3], 'repeat with first and second time bars');
eq(RD.playOrder(M.parseNotes('A2/w | @segno B2/w | C3/w @tocoda | D3/w @dsalcoda | @coda E2/w |]')), [0, 1, 2, 3, 1, 2, 4], 'D.S. al Coda');
eq(RD.playOrder(M.parseNotes('A2/h E2/h | D3/h A2/h @fine | C3/h G2/h | E2/w @dcalfine |]')), [0, 1, 2, 3, 0, 1], 'D.C. al Fine');
eq(RD.playOrder(M.parseNotes('R2 | @segno A2/w | B2/w @fine || C3/w | D3/w @dsalfine ||')), [0, 1, 2, 3, 4, 1, 2], 'D.S. al Fine after bars of rest');
eq(RD.targets('A2/q. A2/8~ A2/q r/q').at, [0, 1.5], 'a tied note and a rest are not tapped');
// the marks added in 1.14.0
var mk = M.parseNotes('!< T/q T/q@ !f E4/qo E2/8:T E3/8=D2:P !8va G4/q A4 !loco G3/8x:T !> r/8 !. A2/q')[0].items;
ok(mk[0].slash && mk[0].time && mk[0].hairStart === 'cresc', 'a plain slash, and a crescendo from it');
ok(mk[1].art.indexOf('fermata') >= 0, 'a fermata'); ok(mk[2].harmonic && mk[2].dyn === 'f', 'a harmonic, with the dynamic that ends the wedge');
ok(mk[3].slap === 'T' && mk[4].slap === 'P' && mk[4].pos && mk[4].pos.s === 'D' && mk[4].pos.f === 2, 'slap marks, with a position written before them');
ok(mk[5].ottava && mk[6].ottava && !mk[7].ottava, 'an 8va line over two notes, loco after');
ok(mk[7].ghost && mk[7].slap === 'T', 'a ghost note with a slap mark');
ok(mk[8].rest && mk[8].hairStart === 'dim' && mk[9].hairEnd, 'a diminuendo from a rest to !.');
eq(mk[5].pitches, ['G4'], 'under 8va the pitch played is kept');

/* ---- the stave: every Guide figure engraves, and every metred bar adds up ---- */
GUIDE.figs.forEach(function (fig, i) {
	if (fig.type === 'stave') {
		var time = fig.spec.time === undefined ? '4/4' : fig.spec.time;
		var parts = typeof fig.spec.notes === 'object' ? Object.keys(fig.spec.notes).map(function (k) { return fig.spec.notes[k]; }) : [fig.spec.notes];
		if (time) {
			parts.forEach(function (src) {
				M.parseNotes(src).forEach(function (b, k) {
					if (b.multi) { return; } // a multi-bar rest stands for its bars and holds nothing
					var s = b.items.reduce(function (a, x) { return a + x.beats; }, 0);
					ok(Math.abs(s - M.barBeats(time)) < 1e-6, 'Guide figure ' + i + ' bar ' + (k + 1) + ' has ' + s + ' beats: ' + src);
				});
			});
		}
		[640, 360].forEach(function (w) {
			var r; try { r = S.render(Object.assign({ width: w }, fig.spec)); } catch (e) { ok(false, 'figure ' + i + ' throws ' + e.message); return; }
			ok(/^<svg/.test(r.svg) && r.width > 0 && r.height > 0, 'figure ' + i + ' at ' + w);
			ok(r.cssWidth <= w + 2, 'figure ' + i + ' fits ' + w + ' px (' + r.cssWidth + ')');
			ok(r.alt.length > 10, 'figure ' + i + ' has alt text');
			ok(!/NaN/.test(r.svg), 'figure ' + i + ' draws nothing at NaN');
			// the room is dark and the panel cream: the music's ink is named, never the page's currentColor
			ok(!/currentColor/.test(r.svg), 'figure ' + i + ' inks its own lines');
		});
		if (fig.spec.tab) {
			var r2 = S.render(Object.assign({ width: 640 }, fig.spec));
			r2.notes.forEach(function (nt) { if (!nt.rest && !nt.slash) { ok(nt.fret != null, 'figure ' + i + ' note ' + nt.i + ' has a fret'); if (nt.fret != null) { eq(M.midi(M.atFret(nt.string, nt.fret, { strings: fig.spec.strings || 4 })), M.midi(nt.pitches[0]), 'figure ' + i + ' TAB matches pitch ' + nt.pitches[0]); } } });
		}
	}
	if (fig.type === 'neck') {
		fig.spec.marks.forEach(function (m) {
			var tun = M.strings(fig.spec.strings || 4), s = tun.map(function (t) { return M.parse(t).L; }).indexOf(m.s);
			var fr = M.midi(m.p) - M.midi(tun[s]);
			ok(s >= 0 && fr >= (fig.spec.from || 0) && fr <= (fig.spec.to == null ? 12 : fig.spec.to), 'Guide neck ' + i + ': ' + m.p + ' on the ' + m.s + ' string is on the board');
		});
	}
	if (fig.type === 'keys') { ok(/^<svg/.test(FG.keys(fig.spec)), 'keyboard ' + i); }
	if (fig.type === 'circle') { ok(/^<svg/.test(FG.circle(fig.spec)), 'circle ' + i); }
	if (fig.type === 'path') { ok(['sight', 'band', 'tap'].indexOf(fig.spec.drill || 'sight') >= 0 && RD.path([], fig.spec.drill).length >= 12, 'path figure ' + i); }
});
var ids = []; GUIDE.parts.forEach(function (p) { p.pages.forEach(function (pg) { ids.push(pg.id); ok(pg.html.length > 200, 'page ' + pg.id + ' has text'); }); });
ok(ids.length >= 36, 'the Guide has its pages (' + ids.length + ')');
GUIDE.parts.forEach(function (p) { p.pages.forEach(function (pg) {
	// every Dojo button in the Guide names a drill (or the Map), and every set and level it names exists
	(pg.html.match(/data-dojo="([^"]+)"/g) || []).forEach(function (m) {
		var o = JSON.parse(m.slice(11, -1).replace(/&quot;/g, '"'));
		ok(!!RD.DRILLS[o.drill] || o.drill === 'map', pg.id + ': Dojo button for ' + o.drill);
		if (o.set && /^(name|find|write|play)$/.test(o.drill)) { ok(RD.NOTE_SETS.some(function (s) { return s.id === o.set; }), pg.id + ': note set ' + o.set); }
		if (o.set && o.drill === 'int') { ok(!!RD.INTERVALS[o.set], pg.id + ': interval set ' + o.set); }
		if (o.set && o.drill === 'chord') { ok(!!RD.CHORD_SETS[o.set], pg.id + ': chord set ' + o.set); }
		if (o.level && /^(tap|hear|rwrite)$/.test(o.drill)) { ok(!!RD.RHYTHM[o.level - 1], pg.id + ': rhythm level ' + o.level); }
		if (o.level && o.drill === 'sight') { ok(!!RD.SIGHT[o.level - 1], pg.id + ': sight level ' + o.level); }
		if (o.level && o.drill === 'band') { ok(!!RD.BASS[o.level - 1], pg.id + ': band level ' + o.level); }
		if (o.key != null) { ok(Math.abs(o.key) <= 5, pg.id + ': key ' + o.key + ' is in the Dojo'); }
	});
	// every link to another page goes to a page that exists
	(pg.html.match(/data-go="([^"]*)"/g) || []).forEach(function (m) { var id = m.slice(9, -1); ok(ids.indexOf(id) >= 0, pg.id + ': a link to ' + id); });
}); });
ok(GUIDE.figs.some(function (f) { return f.type === 'path'; }), 'the path is in the Guide');
// the stave's accidentals: the key signature is applied, and notes are tagged for lighting
var keyed = S.render({ notes: 'F#3/q G3 F3 G3', key: 1, width: 640 });
ok(keyed.svg.indexOf('data-i="2"') > 0, 'notes are tagged for lighting');
// the marks drawn (1.14.0)
var drawn = S.render({ notes: '"C" T/q T/q S/q> S/q | G4/qo A2/q:T r/q@ !p A2/q !< | A2/q A2 A2 !f A2 | !8va G4/q A4 !loco G3/h', width: 640 });
ok(drawn.svg.indexOf('8va') > 0 && /T</.test(drawn.svg), 'the 8va line and a slap mark are drawn');
ok(/play time for quarter/.test(drawn.alt) && /accented/.test(drawn.alt) && /harmonic/.test(drawn.alt) && /thumb/.test(drawn.alt), 'the new marks are in the alt text: ' + drawn.alt);
// (measured from the top of its staff: the 8va line above pushes the staff down the picture)
var hiR = S.render({ notes: '!8va G4/w', time: null, width: 300 }), loR = S.render({ notes: 'G3/w', time: null, width: 300 });
var high = hiR.notes[0], low = loR.notes[0];
ok(Math.abs((high.y - hiR.systems[0].staves[0].top) - (low.y - loR.systems[0].staves[0].top)) < 0.5, 'a note under 8va is drawn where the note an octave down would be');
eq(high.pitches, ['G4'], 'and keeps the pitch played');
var seven = S.render({ notes: 'A2/8 A2 A2 A2 A2 A2 A2', time: '7/8', width: 640 }).svg;
ok((seven.match(/<path d="M[^"]*Z"\/>/g) || []).length >= 3, 'seven eight is beamed in three groups');

/* ---- the Dojo's generators ---- */
var rnd = RD.seeded(11);
RD.RHYTHM.forEach(function (L) {
	for (var k = 0; k < 300; k++) {
		var line = RD.rhythmLine(L.n, 2, rnd, {});
		M.parseNotes(line).forEach(function (b) {
			var s = b.items.reduce(function (a, x) { return a + x.beats; }, 0); ok(Math.abs(s - M.barBeats(L.time)) < 1e-6, 'rhythm level ' + L.n + ' bar adds up: ' + line);
			// in a grouped metre no note crosses from one group into the next
			if (L.groups) {
				var edges = [], at0 = 0; L.groups.forEach(function (g) { at0 += g; edges.push(at0); });
				var t = 0; b.items.forEach(function (it) { var a = t, e = t + it.beats; ok(!edges.some(function (x) { return x > a + 1e-6 && x < e - 1e-6; }), 'rhythm level ' + L.n + ': nothing crosses a group: ' + line); t = e; });
			}
		});
		ok(RD.targets(line).at.length > 0, 'rhythm level ' + L.n + ' has notes');
		if (k < 2) { ok(/^<svg/.test(S.render({ notes: line, time: L.time, width: 640 }).svg), 'rhythm level ' + L.n + ' engraves'); }
	}
});
eq(RD.RHYTHM.length, 15, 'fifteen rhythm levels'); eq(RD.RHYTHM.slice(12).map(function (L) { return L.time; }), ['C|', '5/4', '7/8'], 'cut time, five four and seven eight');
RD.SIGHT.forEach(function (L) {
	for (var k = 0; k < 250; k++) {
		var pc = RD.sightPiece(L.n, rnd);
		M.parseNotes(pc.notes).forEach(function (b) {
			var s = b.items.reduce(function (a, x) { return a + x.beats; }, 0);
			ok(Math.abs(s - M.barBeats(pc.time)) < 1e-6, 'sight level ' + L.n + ' bar adds up');
			b.items.forEach(function (it) { (it.pitches || []).forEach(function (p) { ok(M.positions(p, { maxFret: 15 }).length > 0, 'sight level ' + L.n + ': ' + p + ' playable on four strings'); }); });
		});
		if (k < 3) { ok(/^<svg/.test(S.render({ notes: pc.notes, key: pc.key, time: pc.time, width: 640 }).svg), 'sight level ' + L.n + ' engraves'); }
	}
});
// bass parts with the band: bars add up (a multi-bar rest aside), every note playable from the open E, the
// chords named are chords the keys can voice (or N.C.), the roadmap plays every bar, and the piece ends at
// home: the last chord and the last bar along the play order (so a D.S. al Fine ends where Fine is)
var shapesSeen = {};
RD.BASS.forEach(function (L) {
	var styles = {};
	for (var k = 0; k < 250; k++) {
		var pc = RD.bassPiece(L.n, rnd), bars = M.parseNotes(pc.notes), per = M.barBeats(pc.time), syms = [];
		styles[pc.style] = true;
		if (pc.shape) { shapesSeen[pc.shape] = (shapesSeen[pc.shape] || 0) + 1; }
		ok(!!RD.STYLES[pc.style] && L.styles.indexOf(pc.style) >= 0, 'band level ' + L.n + ' style ' + pc.style);
		bars.forEach(function (b) {
			if (b.multi) { ok(b.items.length === 0 && b.multi >= 1, 'band level ' + L.n + ': a multi-bar rest is empty'); return; }
			var s = b.items.reduce(function (a, x) { return a + x.beats; }, 0);
			ok(Math.abs(s - per) < 1e-6, 'band level ' + L.n + ' bar adds up: ' + pc.notes);
			b.items.forEach(function (it) {
				if (it.sym) { syms.push(it.sym); }
				(it.pitches || []).forEach(function (p) { ok(M.midi(p) >= M.midi('E2') && M.positions(p, { maxFret: 15 }).length > 0, 'band level ' + L.n + ': ' + p + ' playable on four strings'); });
			});
		});
		ok(syms.length > 0 && syms.every(function (y) { if (y === 'N.C.') { return true; } var c = M.parseSymbol(y); return c && M.chord(c.root + '3', c.qual).length >= 3; }), 'band level ' + L.n + ': chord symbols read back');
		var order = RD.playOrder(bars);
		ok(bars.every(function (b, i) { return order.indexOf(i) >= 0; }), 'band level ' + L.n + ': the roadmap plays every bar');
		var home = M.parse((pc.mode === 'minor' ? M.minorOf(pc.key) : M.majorOf(pc.key)) + '3');
		var lastSym = null; order.forEach(function (bi) { bars[bi].items.forEach(function (it) { if (it.sym && it.sym !== 'N.C.') { lastSym = it.sym; } }); });
		var lastBar = bars[order[order.length - 1]];
		ok(M.parseSymbol(lastSym).root.charAt(0) === home.L, 'band level ' + L.n + ' ends on the key chord: ' + lastSym + ' in ' + pc.keyName + ' (' + pc.shape + ')');
		ok(lastBar.items.some(function (it) { return it.pitches && it.pitches.length && M.parse(it.pitches[0]).L === home.L; }), 'band level ' + L.n + ' ends on the root (' + pc.shape + ')');
		if (pc.shape === 'push') { ok(/~ \| [A-G][#b]*\d\/h\. r\/q$/.test(pc.notes), 'a push is tied over into the last bar'); }
		if (pc.shape === 'stop') { ok(pc.notes.indexOf('"N.C." r/w') > 0, 'a stop has a bar of N.C.'); }
		if (pc.shape === 'dsfine') { ok(/@segno/.test(pc.notes) && /@fine/.test(pc.notes) && /@dsalfine/.test(pc.notes), 'D.S. al Fine has its sign, Fine and the D.S.'); }
		if (pc.time === '6/8') { ok(pc.feel === 'Six eight', 'six eight has its own drum feel'); }
		if (k < 40) { var bsvg = S.render({ notes: pc.notes, key: pc.key, time: pc.time, width: k % 2 ? 360 : 640, tempo: pc.bpm, style: pc.styleWord, tab: true }).svg; ok(/^<svg/.test(bsvg) && !/NaN/.test(bsvg), 'band level ' + L.n + ' engraves, with nothing at NaN (' + pc.style + ', ' + pc.shape + ')'); }
		var q = RD.question('band', { level: L.n }, [], null, rnd);
		ok(q.item === 'B' + L.n && /^[A-Za-z0-9#.\-]{1,40}$/.test(q.item), 'band question code');
	}
	ok(Object.keys(styles).length === L.styles.length, 'band level ' + L.n + ' uses every one of its styles');
});
RD.CHART_SHAPES.forEach(function (s) { ok(shapesSeen[s] > 20, 'charts come in the ' + s + ' shape (' + (shapesSeen[s] || 0) + ')'); });
// Write the rhythm: every level's own answer is right, each cell fits where it goes
RD.RHYTHM.forEach(function (L) {
	for (var k = 0; k < 200; k++) {
		var q = RD.question('rwrite', { level: L.n }, [], null, rnd), at = 0;
		ok(RD.mark(q, q.cells).ok, 'rwrite level ' + L.n + ': own answer');
		q.cells.forEach(function (c) { ok(q.palette.indexOf(c) >= 0 && RD.cellFits(L.n, c, at), 'rwrite level ' + L.n + ': ' + c + ' fits at ' + at); at += RD.CELLS[c].b; });
		ok(Math.abs(at - M.barBeats(L.time)) < 1e-6, 'rwrite level ' + L.n + ' fills the bar');
		var m = RD.mark(q, q.cells);
		ok(m.beats === m.of, 'rwrite: every beat right');
	}
});
var qs = { drill: 'rwrite', level: 6, time: '4/4', notes: RD.cellsNotes(['syn', 'q', 'q'], 'A2') };
ok(RD.mark(qs, ['tie', 'q', 'q']).ok, 'a tied rhythm and a syncopated one that sound the same are both right');
ok(!RD.mark(qs, ['ee', 'ee', 'q', 'q']).ok && RD.mark(qs, ['dq', 'q', 'q']).beats >= 2, 'a different rhythm is wrong, beat by beat');
// positions: every note in a position set lives inside its box, and Find it only takes a place inside it
RD.NOTE_SETS.filter(function (s) { return s.box; }).forEach(function (set) {
	var p = RD.pool({ set: set.id, accidentals: 'all' });
	ok(p.length >= 10, set.id + ' has notes');
	p.forEach(function (x) { ok(M.positions(x, { minFret: set.box[0], maxFret: set.box[1] }).length > 0, set.id + ': ' + x + ' in the box'); });
	for (var k = 0; k < 60; k++) {
		var q = RD.question('find', { set: set.id }, [], null, rnd);
		ok(q.places.length > 0 && q.places.every(function (c) { return c.f >= set.box[0] && c.f <= set.box[1]; }), set.id + ': find places in the box');
		M.positions(q.pitch, { maxFret: 20 }).forEach(function (c) {
			var inBox = c.f >= set.box[0] && c.f <= set.box[1], mk2 = RD.mark(q, { s: c.s, f: c.f });
			ok(mk2.ok === inBox && (inBox || mk2.outside), set.id + ': ' + q.pitch + ' at ' + c.string + c.f + (inBox ? ' right' : ' outside'));
		});
		var qw = RD.question('write', { set: set.id }, [], null, rnd);
		ok(qw.spot.f >= set.box[0] && qw.spot.f <= set.box[1], set.id + ': write from a spot in the box');
	}
});
// Play it from the treble clef: written in treble, played an octave lower, every note in reach of the neck
['tstaff', 'tledger'].forEach(function (setId) {
	for (var k = 0; k < 80; k++) {
		var q = RD.question('play', { set: setId, length: 8, maxFret: 12 }, [], null, rnd);
		ok(q.clef === 'treble' && q.play && q.play.length === q.line.length, setId + ': a treble line with what to play');
		q.line.forEach(function (p, j) {
			eq(M.midi(q.play[j]), M.midi(p) - 12, setId + ': ' + p + ' is played an octave lower');
			ok(M.positions(q.play[j], { maxFret: 12 }).length > 0, setId + ': ' + q.play[j] + ' in reach');
			ok(RD.heardMatches(q.play[j], M.midi(q.play[j]) - 12).ok, setId + ': the note played is heard as right');
		});
	}
});
ok(RD.question('play', { set: 'first' }, [], null, rnd).play === undefined, 'a bass clef line is played as written');
// chord symbols read back as the chords that wrote them
['M', 'm', 'dim', 'aug', '7', 'M7', 'm7', 'h7', 'dim7', '6', 'm6', 'sus2', 'sus4'].forEach(function (q) {
	['C3', 'F#3', 'Bb2', 'Eb3'].forEach(function (r) { var y = M.chordSymbol(r, q), c = M.parseSymbol(y); ok(c && c.qual === q && M.parse(c.root + '3').L === M.parse(r).L, 'symbol ' + y + ' reads back'); });
});
// a tie inside a bar that a simile sign repeats (a bossa chart) draws no curve on the copy
ok(!/NaN/.test(S.render({ notes: '"C" S/q. S/8~ S/h | % | "G" C3/q. G2/8~ G2/h | % | C3/w', width: 640 }).svg), 'ties in a bar a simile repeats');
// the stave draws the chart marks: a multi-bar rest, a simile bar, rehearsal marks, a tempo mark, ghost notes, open slashes
var chart = S.render({ notes: 'R4 | #A |: "C" C3/q E3 G3 A3 | % :| #B "F" S/h. S/q | "G" G2/8x G2 A2/q% B2/h | "C" C3/w', time: '4/4', width: 640, tempo: 96, style: 'Soul' }).svg;
ok(/repeat1Bar|<path/.test(chart) && chart.indexOf('>A<') > 0 && chart.indexOf('>B<') > 0 && chart.indexOf('= 96') > 0 && chart.indexOf('>Soul<') > 0, 'chart marks draw');
// note drills: every set gives pitches, and the neck drills only playable ones
RD.NOTE_SETS.forEach(function (set) {
	['none', 'some', 'all'].forEach(function (a) {
		var p = RD.pool({ set: set.id, accidentals: a });
		ok(p.length > 0, set.id + ' ' + a + ' has notes');
		var neck = RD.pool({ set: set.id, accidentals: a, neck: true, strings: set.strings || 4 });
		neck.forEach(function (x) { ok(M.positions(x, { strings: set.strings || 4, maxFret: 12 }).length > 0, set.id + ': ' + x + ' playable'); });
	});
	for (var f2 = -5; f2 <= 5; f2++) { RD.pool({ set: set.id, key: f2 }).forEach(function (x) { var q = M.parse(x); ok((M.keyAccidentals(f2)[q.L] || 0) === q.a, set.id + ' in ' + M.keyName(f2) + ': ' + x); }); }
});
// every drill asks, and its own answer is marked right
for (var t = 0; t < 400; t++) {
	var qn = RD.question('name', { set: 'twelve', accidentals: 'some' }, [], null, rnd), pn = M.parse(qn.pitch);
	ok(RD.mark(qn, { L: pn.L, a: pn.a }).ok, 'name: own answer ' + qn.pitch);
	ok(!RD.mark(qn, { L: pn.L, a: pn.a + 1 }).ok, 'name: a different accidental is wrong');
	var qf = RD.question('find', { set: 'twelve' }, [], null, rnd);
	qf.places.forEach(function (c) { ok(RD.mark(qf, { s: c.s, f: c.f }).ok, 'find: ' + qf.pitch + ' at ' + c.string + c.f); });
	var qw = RD.question('write', { set: 'first', accidentals: 'some' }, [], null, rnd), pw = M.parse(qw.pitch);
	ok(RD.mark(qw, { step: pw.step, a: pw.a }).ok, 'write: own answer'); ok(M.midi(M.atFret(qw.spot.s, qw.spot.f)) === pw.midi, 'write: the spot sounds the pitch');
	var qk = RD.question('key', { range: 7, mode: 'both' }, [], null, rnd);
	ok(RD.mark(qk, qk.answer).ok, 'key: own answer'); ok(RD.mark(extend(qk, { reverse: true }), qk.key).ok, 'key reversed: own answer');
	var qi = RD.question('int', { set: 'wide' }, [], null, rnd);
	ok(RD.mark(qi, qi.code).ok && M.interval(qi.lo, qi.hi).code === qi.code, 'interval ' + qi.lo + ' ' + qi.hi + ' is ' + qi.code);
	ok(Math.abs(M.parse(qi.lo).a) <= 1 && Math.abs(M.parse(qi.hi).a) <= 1, 'interval spelled simply');
	['diatonic', 'triads', 'four', 'sevenths', 'inversions'].forEach(function (cs) {
		var qc = RD.question('chord', { set: cs }, [], null, rnd);
		ok(RD.mark(qc, { root: qc.root, qual: qc.qual }).ok, 'chord ' + cs + ': own answer ' + qc.root + qc.qual);
		if (cs !== 'diatonic' && cs !== 'sevenths') { ok(qc.tones.every(function (x) { return Math.abs(M.parse(x).a) <= 1 && !/^(Fb|Cb|E#|B#)/.test(x); }), 'chord ' + cs + ' spelled simply: ' + qc.tones.join(' ')); }
	});
	var qh = RD.question('hear', { level: 1 + (t % RD.RHYTHM.length) }, [], null, rnd);
	ok(qh.options.length === 3 && RD.mark(qh, qh.answer).ok, 'hear: three options, own answer');
}
function extend(a, b) { var o = {}, k; for (k in a) { o[k] = a[k]; } for (k in b) { o[k] = b[k]; } return o; }

/* ---- marking taps ---- */
var sc = RD.scoreTaps([0, 0.75, 1.5, 2.25], [0.01, 0.76, 1.49, 2.26], { beat: 0.75 });
ok(sc.ok && sc.onTime === 4, 'four taps on time');
sc = RD.scoreTaps([0, 0.75, 1.5], [0.02, 0.95, 2.2], { beat: 0.75 });
eq(sc.notes.map(function (x) { return x.how; }), ['ok', 'late', 'miss'], 'late and missed'); eq(sc.extra.length, 1, 'one extra tap');
sc = RD.scoreTaps([0, 0.375], [-0.05, 0.37], { beat: 0.75 }); ok(sc.onTime === 2, 'a little early is on time');

/* ---- the record ---- */
var CODE = /^[A-Za-z0-9#.\-]{1,40}$/;  // the PHP sanitiser's characters (lbs_read_clean_entry)
var log = [], day = 864e5, t0 = Date.now() - 10 * day;
['E2', 'A2', 'D3', 'G3'].forEach(function (p, k) {
	for (var r = 0; r < 5; r++) { log.push(RD.entry({ drill: 'name', item: p }, true, { now: t0 + r * day + k, ms: k === 3 ? 4000 : 900 })); }
});
log.forEach(function (e) { ok(CODE.test(e.q) && (e.x === '' || CODE.test(e.x)), 'record codes fit the PHP rule: ' + e.q); });
var st = RD.stats(log).items;
ok(st['name:E2'].recognised && st['name:E2'].immediate, 'E2 recognised and immediate');
ok(st['name:G3'].recognised && !st['name:G3'].immediate, 'G3 recognised but slow');
var mp = RD.map(log, { drills: ['name'] });
ok(mp.filter(function (c) { return c.status === 'immediate'; }).length === 3, 'the Map has three immediate notes');
ok(RD.weakest(mp.filter(function (c) { return c.level > 0; }), 1)[0].written === 'G3', 'the slowest note comes first');
var td = RD.today(log, Date.now());
ok(td.length >= 2 && td[0].only && td[0].only.indexOf('G3') >= 0, 'Today starts with the slow note');
eq(RD.today([], Date.now()).map(function (p) { return p.drill; }), ['name', 'find', 'tap'], 'Today with no record');
['R1', 'R12', 'R15', 'S5', 'B12', 'k-3', 'k4', 'm3', 'A4', 'h7', 'dim7', 'C#3', 'Bb2', 'line', '3.4'].forEach(function (c) { ok(CODE.test(c), 'code ' + c); });

/* ---- the path (1.14.0) ---- */
var pl = [];
for (var r2 = 0; r2 < 5; r2++) { pl.push(RD.entry({ drill: 'sight', item: 'S1' }, true, { now: t0 + r2 * day })); pl.push(RD.entry({ drill: 'tap', item: 'R1' }, r2 !== 2, { now: t0 + r2 * day })); }
pl.push(RD.entry({ drill: 'sight', item: 'S2' }, true, { now: t0 + 6 * day }));
var pth = RD.path(pl);
eq(pth.map(function (x) { return x.state; }).slice(0, 4), ['passed', 'here', 'ahead', 'ahead'], 'level 1 passed, here at level 2');
ok(pth[0].rhythmPassed && pth[0].clean === 5 && pth[1].tries === 1, 'the path counts tries and clean pieces, and the rhythm beside each level');
eq(RD.path([]).map(function (x) { return x.state; }).filter(function (s) { return s === 'here'; }).length, 1, 'with no record, one level is here');
eq(RD.path([])[0].state, 'here', 'and it is level 1');
eq(RD.path(pl, 'tap')[0].state, 'passed', 'four clean of five on two days passes a rhythm level');
eq(RD.path([], 'band').length, RD.BASS.length, 'With the band has its own path');
var lyingFiveSameDay = []; for (var r3 = 0; r3 < 5; r3++) { lyingFiveSameDay.push(RD.entry({ drill: 'sight', item: 'S1' }, true, { now: t0 + r3 })); }
eq(RD.path(lyingFiveSameDay)[0].state, 'here', 'five clean on one day is not yet passed');

console.log(n + ' checks, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
