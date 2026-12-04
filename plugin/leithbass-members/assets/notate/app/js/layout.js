/* Leith Bass Space NOTATE · the page.

   The music is drawn by Read's engraver (app/vendor/read/rd-stave.js) at the width of an A4
   page's text, then set on pages a line at a time. This is NOTATE's "magnetic" layout:

   - across a line, every column of the music gets room for its accidentals, dots and the
     length of its note, then the line is justified (the engraver's own spacing);
   - above and below the staff, chord symbols, dynamics, wedges, counts, names and TAB each
     find their own row, clear of whatever is already drawn (also the engraver's);
   - down the page, each line takes the height it needs, lines keep a minimum gap, and a page
     that is mostly full is justified, its spare room shared between the gaps.

   Sizes are in millimetres: a staff space is 1.8 mm by default, as in printed bass books
   and the house worksheets. The engraver works in units of 24 to a staff space. */
(function (root) {
	'use strict';
	var NM = root.NM, RDStave = root.RDStave, RDM = root.RDM;

	var PAGE = { w: 210, h: 297, left: 18, right: 18, top: 15, bottom: 16 };
	var INK = '#292724', ORANGE = '#D86B25', ACCENT = '#A84912', MUTED = '#6A645C';
	var DISPLAY = "'Oswald','Arial Narrow',sans-serif", BODY = "'Inter','Helvetica Neue',Arial,sans-serif";

	function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
	function n2(v) { return Math.round(v * 100) / 100; }
	function pretty(s) { return String(s || '').replace(/([A-G])b/g, '$1♭').replace(/([A-G])#/g, '$1♯'); }

	/* Where lines must start: the bars marked by hand, and every N bars if the layout asks. */
	function breaksFor(score) {
		var out = [], since = 0, n = score.view.barsPerSystem || 0;
		score.bars.forEach(function (b, bi) {
			if (bi === 0) { since = 1; return; }
			if (b.brk) { out.push(bi); since = 1; return; }
			if (n && since >= n) { out.push(bi); since = 1; return; }
			since++;
		});
		return out;
	}

	function engrave(score) {
		var ss = score.view.staffSpace || 1.8, u = 24 / ss;
		var contentW = PAGE.w - PAGE.left - PAGE.right;
		var W = Math.round(contentW * u);
		var nt = NM.toNotation(score, { places: true });
		var spec = {
			notes: nt.src, clef: score.setup.clef, key: score.setup.key, time: score.setup.time,
			changes: nt.changes, pickup: nt.pickup, fingers: nt.fingers, above: nt.above, stringNums: nt.stringNums, figures: nt.figures,
			voice2: nt.voice2, voice2Bars: nt.voice2Bars, barOffset: nt.pickup ? -1 : 0,
			voices: nt.voices,
			tab: !!score.view.tab && score.setup.clef === 'bass', strings: score.setup.strings,
			names: !!score.view.names, counts: !!score.view.counts,
			width: W * 0.64, scale: 1, stretch: true, plain: true, justifyLast: 0.6,
			breaks: breaksFor(score), maxBars: score.view.barsPerSystem || 0,
			barNumbers: score.view.barNumbers !== false, spacing: score.view.spacing || 1,
			tempo: score.meta.tempo || null, style: score.meta.style || '', title: score.meta.title, maxFret: 17, paper: '#FFFFFF'
		};
		if (score.view.options && root.NPT) { spec.under = root.NPT.optionsUnder(score); } // the partimento's options under each note
		var r = RDStave.render(spec);
		return { r: r, map: nt.map, src: nt.src, u: u, W: r.width, contentW: contentW, spec: spec, nt: nt };
	}

	/* The title block: how tall it is in mm, and its drawing. */
	function titleBlock(score, y) {
		var m = score.meta, out = '', x0 = PAGE.left, x1 = PAGE.w - PAGE.right, cx = PAGE.w / 2;
		var yy = y + 9;
		out += '<text class="nt-t-title" x="' + cx + '" y="' + n2(yy) + '" text-anchor="middle" font-size="9.2" font-weight="700" fill="' + INK + '" style="font-family:' + DISPLAY + '">' + esc(pretty(m.title || 'Untitled')) + '</text>';
		yy += 6.2;
		if (m.subtitle) { out += '<text class="nt-t-subtitle" x="' + cx + '" y="' + n2(yy) + '" text-anchor="middle" font-size="4.1" fill="' + MUTED + '" style="font-family:' + BODY + '">' + esc(pretty(m.subtitle)) + '</text>'; yy += 5; }
		var ry = yy + 1.2;
		if (m.composer) { out += '<text class="nt-t-composer" x="' + x1 + '" y="' + n2(ry) + '" text-anchor="end" font-size="3.6" font-weight="600" fill="' + INK + '" style="font-family:' + BODY + '">' + esc(pretty(m.composer)) + '</text>'; ry += 4.4; }
		if (m.copyist) { out += '<text class="nt-t-copyist" x="' + x1 + '" y="' + n2(ry) + '" text-anchor="end" font-size="3" fill="' + MUTED + '" style="font-family:' + BODY + '">' + esc(m.copyist) + '</text>'; ry += 4; }
		var bottom = Math.max(yy, ry) + 1.5;
		out += '<rect x="' + x0 + '" y="' + n2(bottom) + '" width="16" height="0.7" fill="' + ORANGE + '"/>';
		return { svg: out, h: bottom + 5 - y };
	}

	function footer(score, pi, np) {
		var y = PAGE.h - 8.5;
		return '<text x="' + PAGE.left + '" y="' + y + '" font-size="2.7" font-weight="600" fill="' + ACCENT + '" style="font-family:' + BODY + '">leithbass.space</text>' +
			(np > 1 ? '<text x="' + (PAGE.w - PAGE.right) + '" y="' + y + '" text-anchor="end" font-size="2.7" fill="' + MUTED + '" style="font-family:' + BODY + '">' + (pi + 1) + ' / ' + np + '</text>' : '') +
			(pi > 0 ? '<text x="' + PAGE.left + '" y="' + (PAGE.top - 4) + '" font-size="2.9" fill="' + MUTED + '" style="font-family:' + BODY + '">' + esc(pretty(score.meta.title || '')) + '</text>' : '');
	}

	/* The whole score on pages. Returns {pages: [{svg, systems}], systems: [...], engraved}. */
	function layout(score) {
		var e = engrave(score), r = e.r, u = e.u;
		var gap = score.view.systemGap == null ? 9 : score.view.systemGap;
		var justify = score.view.justify == null ? 0.7 : score.view.justify;
		var tb = titleBlock(score, PAGE.top);
		var pages = [], page = null, bottomLimit = PAGE.h - PAGE.bottom;
		function newPage(first) { page = { systems: [], top: first ? PAGE.top + tb.h : PAGE.top, y: first ? PAGE.top + tb.h : PAGE.top }; pages.push(page); }
		newPage(true);
		var placed = [];
		r.systems.forEach(function (sys, si) {
			var pad = 0.6 * 24; // a little air above and below the ink, in units
			var top = sys.top - pad, hU = sys.bottom - sys.top + 2 * pad, hmm = hU / u;
			var firstBar = sys.bars[0];
			var forced = si > 0 && score.bars[firstBar] && score.bars[firstBar].brk === 'page';
			if (page.systems.length && (forced || page.y + hmm > bottomLimit)) { newPage(false); }
			var p = { sys: sys, si: si, page: pages.length - 1, x: PAGE.left, y: page.y, w: e.contentW, h: hmm, vbTop: top, vbH: hU };
			page.systems.push(p); placed.push(p);
			page.y += hmm + gap;
		});
		// justify a page that is mostly full: share what is left between its gaps
		pages.forEach(function (pg, pi) {
			var n = pg.systems.length; if (n < 2) { return; }
			var used = pg.systems[n - 1].y + pg.systems[n - 1].h - pg.top, room = bottomLimit - pg.top;
			var fill = used / room;
			var isLast = pi === pages.length - 1;
			var nextForced = !isLast && pages[pi + 1].systems[0] && score.bars[pages[pi + 1].systems[0].sys.bars[0]].brk === 'page';
			if (fill < justify || (isLast && fill < Math.max(justify, 0.85)) || (nextForced && fill < justify)) { return; }
			var extra = (room - used) / (n - 1);
			pg.systems.forEach(function (p, k) { p.y += extra * k; });
		});
		pages.forEach(function (pg, pi) {
			var s = '<svg xmlns="http://www.w3.org/2000/svg" class="nt-page-svg" viewBox="0 0 ' + PAGE.w + ' ' + PAGE.h + '" data-page="' + pi + '">' +
				'<rect class="nt-paper" width="' + PAGE.w + '" height="' + PAGE.h + '" fill="#FFFFFF"/>';
			if (pi === 0) { s += '<g class="nt-titles">' + tb.svg + '</g>'; }
			pg.systems.forEach(function (p) {
				s += '<svg class="nt-sys" data-sys="' + p.si + '" x="' + n2(p.x) + '" y="' + n2(p.y) + '" width="' + n2(p.w) + '" height="' + n2(p.h) + '" viewBox="0 ' + n2(p.vbTop) + ' ' + e.W + ' ' + n2(p.vbH) + '" overflow="visible">' +
					'<rect class="nt-hit" x="0" y="' + n2(p.vbTop) + '" width="' + e.W + '" height="' + n2(p.vbH) + '" fill="#FFFFFF" fill-opacity="0"/>' +
					'<g class="nt-music" fill="' + INK + '">' + p.sys.markup + '</g><g class="nt-overlay"></g></svg>';
			});
			s += footer(score, pi, pages.length) + '</svg>';
			pg.svg = s;
		});
		return { pages: pages, systems: placed, engraved: e, page: PAGE };
	}

	root.NL = { layout: layout, engrave: engrave, breaksFor: breaksFor, PAGE: PAGE, COLOURS: { ink: INK, orange: ORANGE, accent: ACCENT, muted: MUTED } };
})(typeof window !== 'undefined' ? window : this);
