/* Leith Bass Space NOTATE · the room.

   The ribbon, the keypad, the inspector, the status bar, the dialogs, the keyboard and the
   mouse, all wired to the editor (editor.js). Pages are drawn by layout.js. */
(function (root) {
	'use strict';
	var NM = root.NM, NL = root.NL, NE = root.NE, NP = root.NP, NIO = root.NIO, RDM = root.RDM, RDStave = root.RDStave, GL = root.RDGlyphs;
	var $ = function (id) { return document.getElementById(id); };
	var SP = 24, HALF = 12, HEAD = GL.noteheadBlack.w * SP;
	var ui = { tab: 'home', zoom: 1, layout: null, byI: {}, hover: null, playing: -1, entry: null, frame: 0, savedOk: true, midi: null, midiSounding: false };
	var VERSION = '0.6.1';
	var PX_PER_MM = 96 / 25.4;

	/* ---------- fonts ---------- */
	(function () { var st = document.createElement('style'); st.textContent = NIO.fontCSS(); document.head.appendChild(st); })();

	/* ---------- little pictures made from Bravura (Read's glyphs) ---------- */
	function g(name, x, y, s) { var gl = GL[name]; return gl ? '<path transform="translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')" d="' + gl.d + '"/>' : ''; }
	function svgIc(vb, inner) { return '<svg viewBox="' + vb + '" aria-hidden="true">' + inner + '</svg>'; }
	function noteIc(d) {
		var head = d === 'w' ? 'noteheadWhole' : d === 'h' ? 'noteheadHalf' : 'noteheadBlack';
		var s = g(head, 0, 3.6);
		if (d !== 'w') {
			s += '<rect x="1.06" y="0.25" width="0.13" height="3.25"/>';
			if (d === '8') { s += g('flag8thUp', 1.06, 0.25); }
			if (d === '16') { s += g('flag16thUp', 1.06, 0.25); }
			if (d === '32') { s += g('flag16thUp', 1.06, 0.25) + g('flag8thUp', 1.06, 1.15); }
		}
		return svgIc('-0.3 -0.2 2.8 4.5', s);
	}
	var IC = {
		w: noteIc('w'), h: noteIc('h'), q: noteIc('q'), '8': noteIc('8'), '16': noteIc('16'), '32': noteIc('32'),
		natural: svgIc('-0.4 -1.6 1.5 3.2', g('accidentalNatural', 0, 0)), sharp: svgIc('-0.3 -1.6 1.6 3.2', g('accidentalSharp', 0, 0)), flat: svgIc('-0.4 -1.9 1.7 3.2', g('accidentalFlat', 0, 0)),
		rest: svgIc('-0.4 -1.7 1.9 3.4', g('restQuarter', 0, 0)), dot: svgIc('-0.8 -0.8 2 1.6', g('augmentationDot', 0, 0, 1.6)),
		tie: svgIc('0 0 4 2', '<path d="M0.2 0.5 Q2 2.1 3.8 0.5 Q2 1.6 0.2 0.5Z"/>'),
		accent: svgIc('-0.3 -1.3 2 1.6', g('articAccentAbove', 0, 0)), staccato: svgIc('-0.8 -0.9 2 1.4', g('articStaccatoAbove', 0, 0, 1.4)),
		tenuto: svgIc('-0.3 -0.8 2 1.2', g('articTenutoAbove', 0, 0)), fermata: svgIc('-0.1 -1.6 2.7 1.9', g('fermataAbove', 0, 0)),
		ghost: svgIc('-0.3 -0.8 1.8 1.6', g('noteheadXBlack', 0, 0)), harm: svgIc('-0.3 -0.8 1.6 1.6', g('noteheadDiamondBlack', 0, 0)),
		slur: svgIc('0 0 4 2', '<path d="M0.2 1.6 Q2 -0.2 3.8 1.6 Q2 0.5 0.2 1.6Z"/>'),
		slide: svgIc('0 0 4 3', g('noteheadBlack', 0, 2.3, 0.8) + '<path d="M1.2 1.9 L2.6 1" stroke="currentColor" stroke-width="0.2"/>' + g('noteheadBlack', 2.7, 0.8, 0.8)),
		cresc: svgIc('0 0 4 2', '<path d="M3.8 0.2 L0.2 1 L3.8 1.8" fill="none" stroke="currentColor" stroke-width="0.18"/>'),
		dim: svgIc('0 0 4 2', '<path d="M0.2 0.2 L3.8 1 L0.2 1.8" fill="none" stroke="currentColor" stroke-width="0.18"/>'),
		segno: svgIc('-0.2 -3.2 2.6 3.5', g('segno', 0, 0)), coda: svgIc('-0.2 -3.8 4.2 4.6', g('coda', 0, 0)),
		theme: svgIc('0 0 2 2', '<circle cx="1" cy="1" r="0.9" fill="none" stroke="currentColor" stroke-width="0.14"/><path d="M1 0.1 A0.9 0.9 0 0 1 1 1.9Z"/>'),
		triplet: '<span class="tx">3</span>', thumb: '<span class="tx">T</span>', pop: '<span class="tx">P</span>', ova: '<span class="tx" style="font-style:italic">8va</span>'
	};
	function txtIc(s) { return '<span class="tx">' + s + '</span>'; }
	/* A crotchet, in Bravura, for text: Inter has no note sign of its own. */
	var CROTCHET = '<svg class="nt-inl" viewBox="-0.2 -0.1 1.6 4" aria-label="crotchet">' + g('noteheadBlack', 0, 3.6) + '<rect x="1.06" y="0.25" width="0.13" height="3.25"/></svg>';
	var CLEF_NAME = { bass: 'bass clef', treble: 'treble clef', grand: 'grand staff' };
	function isGrand() { return NE.score && NE.score.setup.clef === 'grand'; }
	/* The voice being written, in a word or two, where it isn't the first. */
	function voiceTag(sep) { return NE.partNames() ? sep + NE.PART[NE.voice] : NE.voice > 1 || isGrand() ? sep + 'voice ' + NE.voice : ''; }
	var VOICE_COLOUR = { 1: '#D86B25', 2: '#3B6EA8', 3: '#7A4FA0', 4: '#B0306A' };

	/* ---------- commands ---------- */
	function guard(fn) { return function () { NP.stop(); fn.apply(null, arguments); focusDesk(); }; }
	var C = {
		undo: guard(NE.undoStep), redo: guard(NE.redoStep),
		input: guard(NE.toggleInput),
		dur: function (d) { NE.setDur(d); focusDesk(); },
		dot: guard(NE.toggleDot), rest: guard(NE.rest), tie: guard(NE.toggleTie),
		acc: function (a) { NE.accidental(a); focusDesk(); },
		art: function (a) { NE.toggleArt(a); focusDesk(); },
		ghost: function () { NE.toggleFlag('ghost', 'Ghost note'); focusDesk(); },
		harm: function () { NE.toggleFlag('harm', 'Harmonic'); focusDesk(); },
		slide: function () { NE.toggleFlag('slide', 'Slide'); focusDesk(); },
		courtesy: function () { NE.toggleFlag('courtesy', 'Courtesy accidental'); focusDesk(); },
		slur: guard(NE.slur), cresc: function () { NE.hairpin('cresc'); focusDesk(); }, dim: function () { NE.hairpin('dim'); focusDesk(); },
		tuplet: function (n) { NE.tuplet(n); focusDesk(); },
		thumb: function () { NE.slap('T'); focusDesk(); }, pop: function () { NE.slap('P'); focusDesk(); }, ova: guard(NE.ottava),
		copy: guard(NE.copy), cut: guard(NE.cut), paste: guard(NE.paste), repeat: guard(NE.repeat),
		addBar: function () { NE.addBars(1); focusDesk(); }, insertBar: guard(NE.insertBar), deleteBars: guard(NE.deleteBars),
		sym: function () { openEntry('sym'); }, dyn: function () { openEntry('dyn'); }, text: function () { openEntry('text'); },
		sysBreak: function () { NE.breakAfter('system'); focusDesk(); }, pageBreak: function () { NE.breakAfter('page'); focusDesk(); },
		play: function () { togglePlay(); },
		toggleTab: function () { if (NE.score.setup.clef !== 'bass') { NE.say('TAB comes with bass clef: there is none with the ' + (NE.score.setup.clef === 'grand' ? 'grand staff' : 'treble clef')); focusDesk(); return; } NE.setView({ tab: !NE.score.view.tab }, 'TAB'); focusDesk(); },
		toggleNames: function () { NE.setView({ names: !NE.score.view.names }, 'Note names'); focusDesk(); },
		toggleCounts: function () { NE.setView({ counts: !NE.score.view.counts }, 'Counts'); focusDesk(); },
		toggleBarNumbers: function () { NE.setView({ barNumbers: !NE.score.view.barNumbers }, 'Bar numbers'); focusDesk(); },
		respell: guard(NE.respell),
		up: function () { NE.transpose(1); }, down: function () { NE.transpose(-1); },
		octUp: function () { NE.transpose(1, 'octave'); }, octDown: function () { NE.transpose(-1, 'octave'); },
		strUp: function () { NE.string(1); }, strDown: function () { NE.string(-1); }, strAuto: function () { NE.string(0); },
		reinput: guard(NE.startReinput), voice1: function () { NE.setVoice(1); focusDesk(); }, voice2: function () { NE.setVoice(2); focusDesk(); }, voice3: function () { NE.setVoice(3); focusDesk(); }, voice4: function () { NE.setVoice(4); focusDesk(); },
		finger: function () { openEntry('finger'); }, above: function () { openEntry('above'); }, fig: function () { openEntry('fig'); }, pxCheck: function () { pxCheck(); }, pxModel: function () { pxModel(); },
		toggleStringNums: function () { NE.setView({ stringNums: !NE.score.view.stringNums }, 'String numbers'); focusDesk(); },
		midi: function () { toggleMidi(); }
	};

	/* ---------- the ribbon ---------- */
	function btn(o) { return o; }
	var TABS = [
		{ id: 'file', name: 'File', groups: function () { return [
			{ cap: 'Score', items: [
				btn({ label: 'New', icon: txtIc('+'), act: dlgNew, title: 'A new score' }),
				btn({ label: 'Open', icon: txtIc('↥'), act: doOpen, key: 'Ctrl+O' }),
				btn({ label: 'Save', icon: txtIc('↧'), act: function () { doSave(false); }, key: 'Ctrl+S' }),
				btn({ label: 'Save as', icon: txtIc('⇣'), act: function () { doSave(true); }, key: 'Ctrl+Shift+S' }),
				btn({ label: 'Recent', icon: txtIc('☰'), act: dlgRecent }) ] }].concat(root.NCL && NCL.on() ? [
			{ cap: 'Nextcloud', items: [
				btn({ label: 'Open', icon: txtIc('☁'), act: cloudOpen, title: 'A score from your NOTATE folder in Nextcloud' }),
				btn({ label: 'Save', icon: txtIc('☁'), act: function () { cloudSave(false); }, title: 'To your NOTATE folder in Nextcloud, for your other devices. Once it is there, Ctrl+S saves it there' }),
				btn({ label: 'Save as', icon: txtIc('☁'), act: function () { cloudSave(true); }, title: 'To your NOTATE folder, under another name' }) ] }] : []).concat(NIO.canShareFiles() ? [
			{ cap: 'Share', items: [
				btn({ label: 'Score', icon: txtIc('⇪'), act: function () { dlgShare('score'); }, title: 'The .lbsn file: Save to Files (Nextcloud too), AirDrop, Mail' }),
				btn({ label: 'Pages', icon: txtIc('⇪'), act: function () { dlgShare('png'); }, title: 'Each page as a picture' }),
				btn({ label: 'MusicXML', icon: txtIc('⇪'), act: function () { dlgShare('xml'); } }) ] }] : []).concat([
			{ cap: 'Export', items: [
				btn({ label: 'PDF', icon: txtIc('PDF'), act: doPrint, key: 'Ctrl+P', title: 'Print, or choose Save as PDF in the print window' }),
				btn({ label: 'SVG', icon: txtIc('SVG'), act: function () { doPictures('svg'); }, title: 'Each page as an SVG, fonts inside' }),
				btn({ label: 'PNG', icon: txtIc('PNG'), act: function () { doPictures('png'); }, title: 'Each page as a 300 dpi picture' }),
				btn({ label: 'MusicXML', icon: txtIc('XML'), act: doMusicXML, title: 'For Sibelius, MuseScore, Dorico and the rest: the notes, marks, strings and frets' }) ] },
			{ cap: 'Leith Bass Space', items: [
				btn({ label: 'For Read', icon: txtIc('Rd'), act: dlgReadOut, title: 'The music as Read\'s notation string, for a figure in Read or its Guide' }),
				btn({ label: 'From Read', icon: txtIc('⇠'), act: dlgReadIn, title: 'Paste in a notation string from Read' }),
				btn({ label: 'For worksheets', icon: txtIc('WS'), act: dlgGroove, title: 'A groove file for the leith-bass-worksheets skill (engraved with LilyPond)' }) ] }
		]); } },
		{ id: 'home', name: 'Home', groups: function () { return [
			{ cap: 'Edit', items: [
				btn({ label: 'Undo', icon: txtIc('↶'), act: C.undo, key: 'Ctrl+Z' }), btn({ label: 'Redo', icon: txtIc('↷'), act: C.redo, key: 'Ctrl+Y' }),
				btn({ label: 'Copy', icon: txtIc('⧉'), act: C.copy, key: 'Ctrl+C' }), btn({ label: 'Paste', icon: txtIc('⎘'), act: C.paste, key: 'Ctrl+V' }),
				btn({ label: 'Repeat', icon: txtIc('R'), act: C.repeat, key: 'R', title: 'The selection again, straight after itself' }) ] },
			{ cap: 'Bars', items: [
				btn({ label: 'Add bar', icon: txtIc('+|'), act: C.addBar, key: 'Ctrl+B' }),
				btn({ label: 'Insert', icon: txtIc('|+|'), act: C.insertBar, key: 'Ctrl+Shift+B', title: 'A bar before the selection' }),
				btn({ label: 'Delete', icon: txtIc('|×|'), act: C.deleteBars, key: 'Ctrl+Delete' }) ] },
			{ cap: 'Score', items: [
				btn({ label: 'Score info', icon: txtIc('Aa'), act: dlgInfo, title: 'Title, subtitle, composer, copied by, tempo' }),
				btn({ label: 'Instrument, key, time', icon: txtIc('4/4'), act: dlgSetup }) ] },
			{ cap: 'Part way', items: [
				btn({ label: 'Key change', icon: IC.flat, act: function () { dlgChange('key'); }, title: 'A new key from the chosen bar' }),
				btn({ label: 'Time change', icon: txtIc('3/4'), act: function () { dlgChange('time'); }, title: 'A new time signature from the chosen bar (the music after it is rebarred)' }),
				btn({ label: 'Pickup', icon: txtIc('♪|'), act: dlgPickup, title: 'Make the first bar a pickup (an upbeat)' }),
				btn({ label: 'Transpose', icon: txtIc('↕'), act: dlgTranspose, title: 'Move the score or the chosen bars by an interval' }) ] },
			{ cap: 'Show', items: [
				btn({ label: 'TAB', icon: txtIc('TAB'), act: C.toggleTab, key: 'Shift+T', pressed: function () { return NE.score.view.tab && NE.score.setup.clef === 'bass'; } }),
				btn({ label: 'Note names', icon: txtIc('C♯'), act: C.toggleNames, key: 'Shift+N', pressed: function () { return NE.score.view.names; } }) ] }
		]; } },
		{ id: 'notes', name: 'Note input', groups: function () { return [
			{ cap: 'Input', items: [btn({ label: 'Note input', icon: txtIc('N'), act: C.input, key: 'N', pressed: function () { return NE.input; } }),
				btn({ label: 'Re-input pitches', icon: txtIc('I'), act: C.reinput, key: 'I or Ctrl+Shift+I', pressed: function () { return NE.reinput; }, title: 'New pitches for the notes from the selection on; the rhythm and marks stay' }),
				btn({ label: 'MIDI keyboard', icon: txtIc('MIDI'), act: C.midi, pressed: function () { return !!ui.midi; }, title: 'Play the pitches on a MIDI keyboard; type the lengths' })] },
			{ cap: 'Voice', items: [btn({ label: NE.partNames() ? 'Soprano' : 'Voice 1', icon: txtIc('1'), act: C.voice1, key: 'Alt+Shift+1', pressed: function () { return NE.voice === 1; }, title: 'Stems up when there are two voices (on a grand staff: the treble staff)' }),
				btn({ label: NE.partNames() ? 'Alto' : 'Voice 2', icon: txtIc('2'), act: C.voice2, key: 'Alt+Shift+2', pressed: function () { return NE.voice === 2; }, title: 'A second line on the same staff, stems down' })].concat(isGrand() ? [
				btn({ label: NE.partNames() ? 'Tenor' : 'Voice 3', icon: txtIc('3'), act: C.voice3, key: 'Ctrl+Alt+3', pressed: function () { return NE.voice === 3; }, title: 'The grand staff\'s bass staff' }),
				btn({ label: NE.partNames() ? 'Bass' : 'Voice 4', icon: txtIc('4'), act: C.voice4, key: 'Ctrl+Alt+4', pressed: function () { return NE.voice === 4; }, title: 'A second line on the bass staff, stems down' })] : []) },
			{ cap: 'Length', items: ['32', '16', '8', 'q', 'h', 'w'].map(function (d, k) {
				return btn({ label: NM.DUR_WORD[d].replace('demisemiquaver', 'demisemi.'), icon: IC[d], act: function () { C.dur(d); }, key: String(k + 1), pressed: function () { return keypadDur() === d; } });
			}).concat([btn({ label: 'Dot', icon: IC.dot, act: C.dot, key: '.', pressed: function () { return keypadDots() > 0; } })]) },
			{ cap: 'Pitch', items: [
				btn({ label: 'Natural', icon: IC.natural, act: function () { C.acc(0); }, key: '7' }), btn({ label: 'Sharp', icon: IC.sharp, act: function () { C.acc(1); }, key: '8' }),
				btn({ label: 'Flat', icon: IC.flat, act: function () { C.acc(-1); }, key: '9' }), btn({ label: 'Respell', icon: txtIc('♯♭'), act: C.respell, key: 'Shift+Enter' }),
				btn({ label: 'Octave up', icon: txtIc('8↑'), act: C.octUp, key: 'Ctrl+↑' }), btn({ label: 'Octave down', icon: txtIc('8↓'), act: C.octDown, key: 'Ctrl+↓' }) ] },
			{ cap: 'Rests and ties', items: [btn({ label: 'Rest', icon: IC.rest, act: C.rest, key: '0' }), btn({ label: 'Tie', icon: IC.tie, act: C.tie, key: 'Enter' })] },
			{ cap: 'Tuplets', items: [3, 5, 6].map(function (n) { return btn({ label: n === 3 ? 'Triplet' : n + ' in 4', icon: txtIc(String(n)), act: function () { C.tuplet(n); }, key: 'Alt+Shift+' + n }); }) },
			{ cap: 'TAB string', items: [btn({ label: 'String up', icon: txtIc('↑'), act: C.strUp, key: 'Alt+↑' }), btn({ label: 'String down', icon: txtIc('↓'), act: C.strDown, key: 'Alt+↓' }), btn({ label: 'Auto', icon: txtIc('A'), act: C.strAuto, title: 'Let NOTATE choose the string again' })] }
		]; } },
		{ id: 'notations', name: 'Notations', groups: function () { return [
			{ cap: 'Articulation', items: [
				btn({ label: 'Accent', icon: IC.accent, act: function () { C.art('accent'); }, key: 'Alt+1' }), btn({ label: 'Staccato', icon: IC.staccato, act: function () { C.art('staccato'); }, key: 'Alt+2' }),
				btn({ label: 'Tenuto', icon: IC.tenuto, act: function () { C.art('tenuto'); }, key: 'Alt+3' }), btn({ label: 'Pause', icon: IC.fermata, act: function () { C.art('fermata'); }, key: 'Alt+4' }) ] },
			{ cap: 'Bass technique', items: [
				btn({ label: 'Slur (H/P)', icon: IC.slur, act: C.slur, key: 'S', title: 'A slur: a hammer-on or pull-off on bass' }), btn({ label: 'Slide', icon: IC.slide, act: C.slide, key: '/' }),
				btn({ label: 'Ghost', icon: IC.ghost, act: C.ghost, key: 'X' }), btn({ label: 'Harmonic', icon: IC.harm, act: C.harm, key: 'O' }),
				btn({ label: 'Thumb', icon: IC.thumb, act: C.thumb, key: 'T' }), btn({ label: 'Pop', icon: IC.pop, act: C.pop, key: 'P' }), btn({ label: '8va', icon: IC.ova, act: C.ova }) ] },
			{ cap: 'Dynamics', items: [btn({ label: 'Dynamic', icon: txtIc('<i>mf</i>'), act: C.dyn, key: 'Ctrl+E' }), btn({ label: 'Crescendo', icon: IC.cresc, act: C.cresc, key: 'H' }), btn({ label: 'Dim.', icon: IC.dim, act: C.dim, key: 'Shift+H' })] },
			{ cap: 'Barlines', items: [
				btn({ label: 'Double', icon: txtIc('‖'), act: function () { endBar('||'); } }), btn({ label: 'Final', icon: txtIc('|▌'), act: function () { endBar('|]'); } }),
				btn({ label: 'Start repeat', icon: txtIc('▐:'), act: function () { NE.barProp('start', isStart() ? null : '|:'); focusDesk(); } }),
				btn({ label: 'End repeat', icon: txtIc(':▌'), act: function () { endBar(':|'); } }),
				btn({ label: '1st time', icon: txtIc('1.'), act: function () { NE.barProp('volta', 1); } }), btn({ label: '2nd time', icon: txtIc('2.'), act: function () { NE.barProp('volta', 2); } }) ] },
			{ cap: 'Roadmap', items: [
				btn({ label: 'Rehearsal', icon: txtIc('A'), act: rehearsal }), btn({ label: 'Segno', icon: IC.segno, act: function () { NE.toggleMark('segno'); } }),
				btn({ label: 'Coda', icon: IC.coda, act: function () { NE.toggleMark('coda'); } }), btn({ label: 'More…', icon: txtIc('D.S.'), act: function () { ui.tab = 'notations'; NE.say('D.S., D.C., Fine and To Coda are in the inspector, under Bar'); } }) ] }
		]; } },
		{ id: 'text', name: 'Text', groups: function () { return [
			{ cap: 'On the notes', items: [
				btn({ label: 'Chord symbol', icon: txtIc('C<sup>7</sup>'), act: C.sym, key: 'Ctrl+K' }),
				btn({ label: 'Under the note', icon: txtIc('1&'), act: C.text, key: 'Ctrl+L', title: 'Counting, a syllable, a finger: text under the note' }),
				btn({ label: 'Dynamic', icon: txtIc('<i>p</i>'), act: C.dyn, key: 'Ctrl+E' }),
				btn({ label: 'Words above', icon: txtIc('<i>rit.</i>'), act: C.above, key: 'Ctrl+Shift+E', title: 'rit., a tempo, sim., a position: words over the staff' }),
				btn({ label: 'Fingering', icon: txtIc('1 2'), act: C.finger, key: 'Ctrl+Shift+F', title: 'A left hand finger over the note (Space for the next)' }),
				btn({ label: 'Figures', icon: txtIc('<sup>6</sup><sub>4</sub>'), act: C.fig, key: 'Ctrl+Alt+F', title: 'Figured bass under the note: 6, 6/4, 7, ♯ (Space for the next; a comma shares a held note)' }) ] },
			{ cap: 'Score', items: [btn({ label: 'Title and composer', icon: txtIc('Aa'), act: dlgInfo }), btn({ label: 'Tempo', icon: CROTCHET + txtIc('='), act: dlgInfo })] },
			{ cap: 'Counting', items: [btn({ label: 'Counts', icon: txtIc('1e&a'), act: C.toggleCounts, pressed: function () { return NE.score.view.counts; }, title: 'The count each note starts on, under the music' })] }
		]; } },
		{ id: 'layout', name: 'Layout', groups: function () { var v = NE.score.view; return [
			{ cap: 'Breaks', items: [
				btn({ label: 'System break', icon: txtIc('↵'), act: C.sysBreak, key: 'Ctrl+Enter', title: 'Start a new line after the chosen bar' }),
				btn({ label: 'Page break', icon: txtIc('⤓'), act: C.pageBreak, key: 'Ctrl+Shift+Enter' }),
				btn({ label: 'Clear breaks', icon: txtIc('↺'), act: function () { NE.clearBreaks(); } }) ] },
			{ cap: 'Bars per line', html: '<div class="nt-stack"><label class="nt-field">Bars <select data-view="barsPerSystem">' + [0, 1, 2, 3, 4, 5, 6, 8].map(function (n) { return '<option value="' + n + '"' + (v.barsPerSystem === n ? ' selected' : '') + '>' + (n ? n : 'Auto') + '</option>'; }).join('') + '</select></label><span class="nt-field" style="color:var(--muted)">Auto fits as many as the spacing allows</span></div>' },
			{ cap: 'Staff size', html: '<div class="nt-stack"><label class="nt-field">Space <select data-view="staffSpace">' + [[1.5, 'Small (1.5 mm)'], [1.6, 'Compact (1.6 mm)'], [1.8, 'Standard (1.8 mm)'], [2.0, 'Large (2.0 mm)'], [2.3, 'Big (2.3 mm)']].map(function (o) { return '<option value="' + o[0] + '"' + (v.staffSpace === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div>' },
			{ cap: 'Spacing', html: '<div class="nt-stack"><label class="nt-field">Notes <input type="range" min="0.75" max="1.6" step="0.05" data-view="spacing" value="' + v.spacing + '"><span>' + Math.round(v.spacing * 100) + '%</span></label>' +
				'<label class="nt-field">Lines <input type="range" min="3" max="24" step="1" data-view="systemGap" value="' + v.systemGap + '"><span>' + v.systemGap + ' mm</span></label>' +
				'<label class="nt-field">Justify pages fuller than <input type="range" min="0.4" max="1" step="0.05" data-view="justify" value="' + v.justify + '"><span>' + Math.round(v.justify * 100) + '%</span></label></div>' },
			{ cap: 'Numbers', items: [btn({ label: 'Bar numbers', icon: txtIc('5'), act: C.toggleBarNumbers, pressed: function () { return v.barNumbers; } })] }
		]; } },
		{ id: 'view', name: 'View', groups: function () { return [
			{ cap: 'Music', items: [
				btn({ label: 'TAB', icon: txtIc('TAB'), act: C.toggleTab, key: 'Shift+T', pressed: function () { return NE.score.view.tab && NE.score.setup.clef === 'bass'; }, title: 'Hide the TAB to put reading first' }),
				btn({ label: 'Note names', icon: txtIc('C♯'), act: C.toggleNames, key: 'Shift+N', pressed: function () { return NE.score.view.names; } }),
				btn({ label: 'Counts', icon: txtIc('1e&a'), act: C.toggleCounts, pressed: function () { return NE.score.view.counts; } }),
			btn({ label: 'String numbers', icon: txtIc('③'), act: C.toggleStringNums, pressed: function () { return NE.score.view.stringNums !== false; }, title: 'With the TAB hidden, a circled string number over each note given a string by hand' }) ] },
		{ cap: 'Zoom', items: [btn({ label: 'Smaller', icon: txtIc('−'), act: function () { zoom(-1); }, key: 'Ctrl+−' }), btn({ label: '100%', icon: txtIc('1:1'), act: function () { zoom(0); }, key: 'Ctrl+0' }), btn({ label: 'Bigger', icon: txtIc('+'), act: function () { zoom(1); }, key: 'Ctrl+=' }), btn({ label: 'Fit width', icon: txtIc('↔'), act: fitWidth })] },
			{ cap: 'Panels', items: [
				btn({ label: 'Keypad', icon: txtIc('⌨'), act: function () { $('keypad').hidden = !$('keypad').hidden; sideEmpty(); refreshRibbon(); }, pressed: function () { return !$('keypad').hidden; } }),
				btn({ label: 'Inspector', icon: txtIc('ⓘ'), act: function () { if (isTouch()) { openSide(!document.documentElement.classList.contains('side-open')); refreshRibbon(); return; } $('inspector').hidden = !$('inspector').hidden; sideEmpty(); refreshInspector(); refreshRibbon(); }, pressed: function () { return isTouch() ? document.documentElement.classList.contains('side-open') : !$('inspector').hidden; } }),
				btn({ label: document.documentElement.classList.contains('theme-light') ? 'Dark room' : 'Light room', icon: IC.theme, act: toggleTheme }),
				btn({ label: 'Touch layout', icon: txtIc('☝'), act: function () { setTouch(!isTouch()); }, pressed: isTouch, title: 'The iPad layout: a note keypad along the bottom, the inspector as a drawer' }) ] }
		]; } },
		{ id: 'partimento', name: 'Partimento', groups: function () { return [
			{ cap: 'Exercise', items: [
				btn({ label: 'Collection', icon: txtIc('☰'), act: dlgCollection, title: 'Given basses and melodies to realise: NOTATE\'s and your own' }),
				btn({ label: 'Save as exercise', icon: txtIc('+'), act: dlgSaveExercise, title: 'This score\'s bass (or melody) into your collection, to figure and realise' }),
				btn({ label: 'How to', icon: txtIc('?'), act: dlgPxGuide, title: 'The partimento workflow, step by step' }) ] },
			{ cap: 'Parameters', items: ['root', 'first', 'second', 'all'].map(function (k) {
				return btn({ label: { root: 'Root only', first: '6/3 only', second: '6/4 only', all: 'All' }[k], icon: txtIc({ root: '<sup>5</sup><sub>3</sub>', first: '<sup>6</sup><sub>3</sub>', second: '<sup>6</sup><sub>4</sub>', all: '∗' }[k]), act: function () { setParams(k); }, pressed: function () { return pxParams() === k; }, title: NPT.PARAMS[k].name });
			}) },
			{ cap: 'Study', items: [
				btn({ label: 'Key and chords', icon: txtIc('I–vii'), act: function () { ui.pxChords = !ui.pxChords; showInspector(); refreshInspector(); refreshRibbon(); }, pressed: function () { return !!ui.pxChords; }, title: 'The key, and its chords spelled on each degree (in the inspector)' }),
				btn({ label: 'Options', icon: txtIc('I<sup>6</sup>'), act: function () { NE.setView({ options: !NE.score.view.options }, 'Options'); }, pressed: function () { return !!NE.score.view.options; }, title: 'Under each given note, the chords it could belong to' }),
				btn({ label: 'Figures', icon: txtIc('<sup>6</sup><sub>4</sub>'), act: C.fig, key: 'Ctrl+Alt+F', title: 'Figured bass under the note: 6, 6/4, 7, ♯ (Space for the next; a comma shares a held note)' }) ] },
			{ cap: 'Parts', items: [['Soprano', 1], ['Alto', 2], ['Tenor', 3], ['Bass', 4]].map(function (pv) {
				return btn({ label: pv[0], icon: txtIc(pv[0].charAt(0)), act: function () { if (!isGrand()) { NE.say('The four parts are on the grand staff: Instrument, key, time, Clef'); return; } NE.setVoice(pv[1]); refreshRibbon(); }, key: 'Ctrl+Alt+' + pv[1], pressed: function () { return isGrand() && NE.voice === pv[1]; }, title: 'Voice ' + pv[1] + (pv[1] === 4 ? ': where a given bass is' : '') + '. Choose it, click the note where the part starts, and press N' });
			}) },
			{ cap: 'Realise', items: [
				btn({ label: 'Check', icon: txtIc('✓'), act: pxCheck, key: 'Ctrl+Alt+K', pressed: function () { return !!ui.pxReview; }, title: 'Check the realisation against the rules of voice leading' }),
				btn({ label: 'Model answer', icon: txtIc('M'), act: pxModel, title: 'A realisation written into the voices (Undo takes it back)' }),
				btn({ label: 'Play', icon: txtIc('▶'), act: C.play, key: 'Space' }),
				btn({ label: 'Submit', icon: txtIc('↗'), act: dlgSubmit, title: 'A review sheet to send for review: the marks, the score, a PDF' }) ] }
		]; } },
		{ id: 'play', name: 'Play', groups: function () { return [
			{ cap: 'Transport', items: [btn({ label: NP.playing ? 'Stop' : 'Play', icon: txtIc(NP.playing ? '■' : '▶'), act: C.play, key: 'Space', title: 'From the selection, or the start' })] },
			{ cap: 'Click', items: [
				btn({ label: 'Click', icon: CROTCHET, act: function () { NP.click = !NP.click; refreshRibbon(); }, pressed: function () { return NP.click; } }),
				btn({ label: 'Count in', icon: txtIc('1234'), act: function () { NP.countIn = !NP.countIn; refreshRibbon(); }, pressed: function () { return NP.countIn; } }) ] },
		{ cap: 'Sound', items: [
			btn({ label: 'Bass', icon: txtIc('𝄢'), act: function () { NP.sound = NP.soundOf(NE.score) === 'bass' && NP.sound ? null : 'bass'; refreshRibbon(); NE.say('Playing ' + (NP.sound || 'as the clef suggests') + (NP.sound ? '' : ': ' + NP.soundOf(NE.score))); }, pressed: function () { return NP.soundOf(NE.score) === 'bass'; }, title: 'A bass, an octave below the written note (the sound for bass clef)' }),
			btn({ label: 'Piano', icon: txtIc('𝄞'), act: function () { NP.sound = NP.soundOf(NE.score) === 'piano' && NP.sound ? null : 'piano'; refreshRibbon(); NE.say('Playing ' + (NP.sound || 'as the clef suggests') + (NP.sound ? '' : ': ' + NP.soundOf(NE.score))); }, pressed: function () { return NP.soundOf(NE.score) === 'piano'; }, title: 'A piano, as written (the sound for the grand staff)' }) ] },
		{ cap: 'Feel', items: [
			btn({ label: 'Swing', icon: txtIc('♪♪'), act: function () { NP.swing = !NP.swing; refreshRibbon(); }, pressed: function () { return NP.swing; }, title: 'Pairs of quavers long and short' }),
			btn({ label: 'Repeats', icon: txtIc(':|'), act: function () { NP.repeats = !NP.repeats; refreshRibbon(); }, pressed: function () { return NP.repeats; }, title: 'Take the repeats, endings, D.C. and D.S.' }) ] },
			{ cap: 'Tempo', html: '<div class="nt-stack"><label class="nt-field">Play at <input type="number" min="20" max="320" step="1" id="playTempo" value="' + (NP.tempo || NE.score.meta.tempo || 80) + '" style="width:70px"> bpm</label><span class="nt-field" style="color:var(--muted)">The score\'s own tempo is in Score info</span></div>' }
		]; } },
		{ id: 'help', name: 'Help', groups: function () { return [
			{ cap: 'Help', items: [btn({ label: 'Shortcuts', icon: txtIc('?'), act: dlgKeys, key: '?' }), btn({ label: 'Saving', icon: txtIc('↧'), act: dlgSaveGuide, title: 'Where your work is kept, and how Save, Recent and New work' }), btn({ label: 'Partimento', icon: txtIc('<sup>6</sup><sub>4</sub>'), act: dlgPxGuide, title: 'How to make a given bass, keep it in the collection, realise it and check it' }), btn({ label: 'About', icon: txtIc('i'), act: dlgAbout })] },
			{ cap: 'Examples', items: (root.NotateExamples || []).map(function (ex) { return btn({ label: ex.label, icon: txtIc('♪'), act: function () { confirmDiscard(function () { NE.load(NM.clone(ex.score)); fitWidth(); }); } }); }) }
		]; } }
	];
	function sideEmpty() { $('side').classList.toggle('empty', $('keypad').hidden && $('inspector').hidden); }
	function isStart() { var b = NE.selectedBars(); return b.length && NE.score.bars[b[0]].start === '|:'; }
	function endBar(kind) { var b = NE.selectedBars(); if (!b.length) { NE.say('Choose a bar first'); return; } var cur = NE.score.bars[b[b.length - 1]].end; NE.barProp('end', cur === kind ? null : kind, [b[b.length - 1]]); focusDesk(); }
	function rehearsal() {
		var b = NE.selectedBars(); if (!b.length) { NE.say('Choose a bar first'); return; }
		if (NE.score.bars[b[0]].rehearsal) { NE.barProp('rehearsal', null, [b[0]]); return; }
		var used = NE.score.bars.filter(function (x, k) { return x.rehearsal && k < b[0]; }).length;
		NE.barProp('rehearsal', String.fromCharCode(65 + Math.min(25, used)), [b[0]]); focusDesk();
	}

	function renderTabs() {
		$('tabs').innerHTML = TABS.map(function (t) { return '<button role="tab" type="button" data-tab="' + t.id + '" aria-selected="' + (ui.tab === t.id) + '">' + t.name + '</button>'; }).join('');
	}
	var ribbonActs = [];
	function refreshRibbon() {
		var tab = TABS.filter(function (t) { return t.id === ui.tab; })[0];
		ribbonActs = [];
		$('ribbon').innerHTML = tab.groups().map(function (gr) {
			var body = gr.html || '<div class="row">' + gr.items.map(function (b) {
				var n = ribbonActs.push(b) - 1;
				var pr = b.pressed ? ' aria-pressed="' + !!b.pressed() + '"' : '';
				return '<button class="nt-btn" type="button" data-b="' + n + '"' + pr + ' title="' + esc((b.title || b.label) + (b.key ? ' (' + b.key + ')' : '')) + '"><span class="ic">' + (b.icon || '') + '</span><span>' + esc(b.label) + '</span></button>';
			}).join('') + '</div>';
			return '<div class="nt-group">' + body + '<div class="cap">' + gr.cap + '</div></div>';
		}).join('');
		$('tabs').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.tab === ui.tab); });
	}

	/* ---------- the keypad ---------- */
	var KEYPAD = [
		['32', '16', '8', 'q', 'h', 'w'].map(function (d, k) { return { ic: IC[d], sc: String(k + 1), t: NM.DUR_WORD[d], act: function () { C.dur(d); }, on: function () { return keypadDur() === d; } }; }),
		[{ ic: IC.natural, sc: '7', t: 'Natural', act: function () { C.acc(0); } }, { ic: IC.sharp, sc: '8', t: 'Sharp', act: function () { C.acc(1); } }, { ic: IC.flat, sc: '9', t: 'Flat', act: function () { C.acc(-1); } },
			{ ic: IC.rest, sc: '0', t: 'Rest', act: C.rest }, { ic: IC.dot, sc: '.', t: 'Dot', act: C.dot, on: function () { return keypadDots() > 0; } }, { ic: IC.tie, sc: '↵', t: 'Tie', act: C.tie, on: function () { var it = firstNote(); return !!(it && it.tie); } }],
		[{ ic: IC.accent, sc: '⌥1', t: 'Accent', act: function () { C.art('accent'); }, on: artOn('accent') }, { ic: IC.staccato, sc: '⌥2', t: 'Staccato', act: function () { C.art('staccato'); }, on: artOn('staccato') },
			{ ic: IC.tenuto, sc: '⌥3', t: 'Tenuto', act: function () { C.art('tenuto'); }, on: artOn('tenuto') }, { ic: IC.fermata, sc: '⌥4', t: 'Pause', act: function () { C.art('fermata'); }, on: artOn('fermata') },
			{ ic: IC.ghost, sc: 'X', t: 'Ghost note', act: C.ghost, on: flagOn('ghost') }, { ic: IC.harm, sc: 'O', t: 'Harmonic', act: C.harm, on: flagOn('harm') }],
		[{ ic: IC.slur, sc: 'S', t: 'Slur (hammer-on, pull-off)', act: C.slur }, { ic: IC.slide, sc: '/', t: 'Slide', act: C.slide, on: flagOn('slide') }, { ic: IC.triplet, sc: '⌥⇧3', t: 'Triplet', act: function () { C.tuplet(3); } },
			{ ic: IC.thumb, sc: 'T', t: 'Thumb', act: C.thumb }, { ic: IC.pop, sc: 'P', t: 'Pop', act: C.pop }, { ic: IC.cresc, sc: 'H', t: 'Crescendo', act: C.cresc }]
	];
	function artOn(a) { return function () { var it = firstItem(); return !!(it && it.art && it.art.indexOf(a) >= 0); }; }
	function flagOn(f) { return function () { var it = firstItem(); return !!(it && it[f]); }; }
	function firstItem() { var t = NE.targets(); return t.length ? NE.item(t[0]) : null; }
	function firstNote() { var t = NE.noteTargets(); return t.length ? NE.item(t[0]) : null; }
	function keypadDur() { if (!NE.input && !NE.reinput && NE.sel && NE.sel.type === 'item') { var it = NE.item(NE.sel.a); if (it && !it.full) { return it.d; } } return NE.dur; }
	function keypadDots() { if (!NE.input && NE.sel && NE.sel.type === 'item') { var it = NE.item(NE.sel.a); if (it) { return it.full ? 0 : it.dots; } } return NE.dots; }
	var keypadActs = [];
	function refreshKeypad() {
		keypadActs = [];
		var rows = KEYPAD.map(function (row) {
			return row.map(function (k) {
				var n = keypadActs.push(k) - 1;
				return '<button class="k" type="button" data-k="' + n + '" title="' + esc(k.t) + ' (' + k.sc.replace('⌥', 'Alt+').replace('⇧', 'Shift+') + ')"' + (k.on ? ' aria-pressed="' + !!k.on() + '"' : '') + '>' + k.ic + '<span class="sc">' + k.sc + '</span></button>';
			}).join('');
		});
		$('keypad').innerHTML = '<div class="bar"><span>Keypad · ' + (NE.input ? '<b>note input' + voiceTag(', ') + '</b>' : NE.reinput ? '<b>re-input</b>' : 'edit') + '</span><button type="button" data-close title="Hide (View, Keypad)">×</button></div><div class="grid">' + rows.join('<div class="sep"></div>') + '</div>';
	}

	/* ---------- the dock: the touch layout's keypad, with the note names on it ---------- */
	function isTouch() { return document.documentElement.classList.contains('touch'); }
	var dockActs = [];
	function dk(ic, label, act, on, cls) { return { ic: ic, label: label, act: act, on: on, cls: cls }; }
	function refreshDock() {
		if (!isTouch()) { return; }
		dockActs = [];
		var rows = [
			[dk(txtIc('N'), NE.reinput ? 'Re-input' : 'Input', function () { if (NE.reinput) { NE.stopInput(); } else { C.input(); } }, function () { return NE.input || NE.reinput; })]
				.concat(['32', '16', '8', 'q', 'h', 'w'].map(function (d, k) { return dk(IC[d], '', function () { C.dur(d); }, function () { return keypadDur() === d; }, k === 0 ? 'gap' : ''); }))
				.concat([dk(IC.dot, '', C.dot, function () { return keypadDots() > 0; }), dk(IC.rest, '', C.rest, null, 'gap'), dk(IC.tie, '', C.tie, function () { var it = firstNote(); return !!(it && it.tie); }),
					dk(IC.natural, '', function () { C.acc(0); }, null, 'gap'), dk(IC.sharp, '', function () { C.acc(1); }), dk(IC.flat, '', function () { C.acc(-1); })]),
			'CDEFGAB'.split('').map(function (L) { return dk(txtIc(L), '', function () { letter(L); }, null, 'letter'); })
				.concat([dk(txtIc('+'), 'Chord', function () { ui.chord = !ui.chord; refreshDock(); }, function () { return !!ui.chord; }, 'gap'),
					dk(txtIc('8↓'), '', C.octDown), dk(txtIc('8↑'), '', C.octUp), dk(txtIc('⌫'), '', function () { NE.del(); }, null, 'gap'),
					dk(txtIc('↶'), '', C.undo, null, 'gap'), dk(txtIc('↷'), '', C.redo), dk(txtIc(NP.playing ? '■' : '▶'), '', C.play),
					dk(txtIc('⋯'), 'More', function () { ui.more = !ui.more; refreshDock(); }, function () { return !!ui.more; }, 'gap'), dk(txtIc('ⓘ'), '', function () { openSide(!document.documentElement.classList.contains('side-open')); }, function () { return document.documentElement.classList.contains('side-open'); })])
		];
		var more = [
			dk(txtIc('←'), '', function () { NE.move(-1, !!ui.range); }), dk(txtIc('→'), '', function () { NE.move(1, !!ui.range); }), dk(txtIc('⇤⇥'), 'Range', function () { ui.range = !ui.range; refreshDock(); }, function () { return !!ui.range; }),
			dk(IC.accent, '', function () { C.art('accent'); }, artOn('accent'), 'gap'), dk(IC.staccato, '', function () { C.art('staccato'); }, artOn('staccato')), dk(IC.tenuto, '', function () { C.art('tenuto'); }, artOn('tenuto')), dk(IC.fermata, '', function () { C.art('fermata'); }, artOn('fermata')),
			dk(IC.slur, '', C.slur, null, 'gap'), dk(IC.slide, '', C.slide, flagOn('slide')), dk(IC.ghost, '', C.ghost, flagOn('ghost')), dk(IC.triplet, '', function () { C.tuplet(3); }),
			dk(txtIc('V' + NE.voice), 'Voice', function () { var vs = NM.voicesOf(NE.score); NE.setVoice(vs[(vs.indexOf(NE.voice) + 1) % vs.length]); refreshDock(); }, function () { return NE.voice > 1; }, 'gap'), dk(txtIc('I'), 'Re-input', C.reinput, function () { return NE.reinput; }),
			dk(txtIc('C<sup>7</sup>'), 'Chord', C.sym, null, 'gap'), dk(txtIc('1&'), 'Text', C.text), dk(txtIc('1 2'), 'Finger', C.finger)
		];
		function row(list, hidden) {
			return '<div class="row"' + (hidden ? ' hidden' : '') + '>' + list.map(function (k) {
				var n = dockActs.push(k) - 1;
				return '<button type="button" class="' + (k.cls || '') + '" data-d="' + n + '"' + (k.on ? ' aria-pressed="' + !!k.on() + '"' : '') + '>' + k.ic + (k.label ? '<span class="lb">' + k.label + '</span>' : '') + '</button>';
			}).join('') + '</div>';
		}
		$('dock').innerHTML = row(more, !ui.more) + row(rows[0]) + row(rows[1]);
	}
	/* A note name from the dock: a new note, or (with Chord on) one more note above the last. */
	function letter(L) { if (ui.chord) { NE.addToChord(L); ui.chord = false; refreshDock(); } else { NE.letter(L); } }
	$('dock').addEventListener('click', function (ev) { var b = ev.target.closest('[data-d]'); if (b && dockActs[+b.dataset.d]) { NP.stop(); dockActs[+b.dataset.d].act(); refreshDock(); } });
	/* The inspector as a drawer from the right, in the touch layout. */
	function openSide(open) { document.documentElement.classList.toggle('side-open', !!open); if (open) { $('inspector').hidden = false; refreshInspector(); } refreshDock(); }
	$('sideClose').addEventListener('click', function () { openSide(false); });
	$('scrim').addEventListener('click', function () { openSide(false); });
	function setTouch(on) {
		document.documentElement.classList.toggle('touch', on);
		if (!on) { document.documentElement.classList.remove('side-open'); }
		try { localStorage.setItem('lbs-notate.touch', on ? 'on' : 'off'); } catch (e) { /* private window */ }
		refreshDock(); refreshRibbon(); fitWidth();
	}

	/* ---------- drawing the pages ---------- */
	/* Draw once a frame, however many changes come in it. */
	function queueRedraw(after) { if (ui.frame) { return; } ui.frame = root.requestAnimationFrame(function () { ui.frame = 0; redraw(); if (after) { after(); } }); }
	function redraw() {
		if (ui.frame) { root.cancelAnimationFrame(ui.frame); ui.frame = 0; }
		var L;
		try { L = NL.layout(NE.score); }
		catch (err) { NE.message = 'The engraver could not draw this: ' + err.message; refreshStatus(); console.error(err); return; }
		ui.layout = L; ui.byI = {};
		L.engraved.r.notes.forEach(function (n) { ui.byI[n.i] = n; });
		var w = Math.round(210 * PX_PER_MM * ui.zoom);
		$('pages').innerHTML = L.pages.map(function (p, k) { return '<div class="nt-page" data-page="' + k + '" style="width:' + w + 'px">' + p.svg + '</div>'; }).join('');
		refreshOverlay();
	}
	function sysEl(si) { return $('pages').querySelector('.nt-sys[data-sys="' + si + '"]'); }
	function sysInfo(si) { return ui.layout && ui.layout.engraved.r.systems[si]; }
	function sysOfBar(bi) { var ss = ui.layout ? ui.layout.engraved.r.systems : []; for (var k = 0; k < ss.length; k++) { if (ss[k].bars.indexOf(bi) >= 0) { return k; } } return ss.length - 1; }

	function refreshOverlay() {
		if (!ui.layout) { return; }
		var css = [], S = NE.score;
		var col = '#D86B25';
		NE.targets().forEach(function (r) {
			var n = NM.indexOf(S, r.bi, r.ii, r.v);
			css.push('.nt-music [data-i="' + n + '"]', '.nt-music [data-fret="' + n + '"]', '.nt-music [data-name="' + n + '"]');
		});
		var rule = '';
		if (ui.pxReview) {
			// the checker's marks: faults in red, weaknesses in dark orange, better choices in blue
			var byLevel = { fault: [], weak: [], tip: [] };
			ui.pxReview.marks.forEach(function (m) { m.refs.forEach(function (r) { var n = NM.indexOf(S, r.bi, r.ii, r.v); byLevel[m.level].push('.nt-music [data-i="' + n + '"]'); }); });
			[['tip', '#3B6EA8'], ['weak', '#A84912'], ['fault', '#C0392B']].forEach(function (lc) { if (byLevel[lc[0]].length) { rule += byLevel[lc[0]].join(',') + '{fill:' + lc[1] + '}'; } });
		}
		rule += css.length ? css.join(',') + '{fill:' + col + '}' : '';
		if (ui.playing >= 0) { rule += '.nt-music [data-i="' + ui.playing + '"],.nt-music [data-fret="' + ui.playing + '"]{fill:#E87102}'; }
		$('nt-sel-style').textContent = '@media screen{' + rule + '}';
		$('pages').querySelectorAll('.nt-overlay').forEach(function (o) { o.innerHTML = ''; });
		// bars chosen
		if (NE.sel && NE.sel.type === 'bars') {
			for (var b = NE.sel.a; b <= NE.sel.b; b++) {
				var si = sysOfBar(b), sy = sysInfo(si), el = sysEl(si); if (!sy || !el) { continue; }
				var bx = sy.barX.filter(function (x) { return x.k === b; })[0]; if (!bx) { continue; }
				var top = sy.staves[0].top - SP, bot = sy.bottom;
				el.querySelector('.nt-overlay').insertAdjacentHTML('beforeend', '<rect x="' + bx.x0 + '" y="' + top + '" width="' + (bx.x1 - bx.x0) + '" height="' + (bot - top) + '" fill="rgba(216,107,37,.10)" stroke="#D86B25" stroke-width="3" rx="6"/>');
			}
		}
		// the caret in note input
		if (NE.input) { drawCaret(); }
		if (ui.hover) { drawShadow(ui.hover); }
	}
	function caretXY() {
		var S = NE.score, c = NE.caret;
		var bi = Math.min(c.bi, S.bars.length - 1), L = NM.barLen(S, bi), tick = c.bi >= S.bars.length ? L : c.tick;
		var si = sysOfBar(bi), sy = sysInfo(si); if (!sy) { return null; }
		var x;
		var at = tick < L ? NM.itemAt(S, bi, tick, NE.voice) || NM.itemAt(S, bi, tick, 1) : null;
		if (at) { var n = ui.byI[NM.indexOf(S, bi, at.i, NM.itemAt(S, bi, tick, NE.voice) ? NE.voice : 1)]; x = n ? n.x - HEAD / 2 - 0.55 * SP : null; }
		if (x == null && tick < L) {
			// the second voice has nothing here yet: place the caret by the first voice's notes at this moment, or between them
			var st = NM.starts(S.bars[bi], L, 1), best = null;
			st.forEach(function (t, ii) { if (t <= tick) { best = { t: t, ii: ii }; } });
			if (best) { var nb = ui.byI[NM.indexOf(S, bi, best.ii, 1)]; if (nb) { x = nb.x - HEAD / 2 - 0.55 * SP + (tick - best.t) / Math.max(1, NM.ticksOf(S.bars[bi].items[best.ii], L)) * 2 * SP; } }
		}
		if (x == null) { var bx = sy.barX.filter(function (q) { return q.k === bi; })[0]; x = bx ? bx.x1 - 0.5 * SP : sy.x1; }
		return { si: si, x: x, top: sy.staves[0].top, h: sy.staves[sy.staves.length - 1].top - sy.staves[0].top + 7 * SP };
	}
	function drawCaret() {
		var c = caretXY(); if (!c) { return; }
		var el = sysEl(c.si); if (!el) { return; }
		el.querySelector('.nt-overlay').insertAdjacentHTML('beforeend', '<rect class="nt-caret" x="' + (c.x - 2) + '" y="' + (c.top - SP * 1.5) + '" width="4" height="' + c.h + '" fill="' + (NE.reinput ? '#2F6A43' : VOICE_COLOUR[NE.voice] || '#D86B25') + '" rx="2"><animate attributeName="opacity" values="1;0.25;1" dur="1.1s" repeatCount="indefinite"/></rect>');
	}
	function drawShadow(h) {
		var el = sysEl(h.si); if (!el) { return; }
		var top = h.top, y = top + (h.mid + 4 - h.step) * HALF, x = h.x, s = '';
		var hi = h.mid + 4, lo = h.mid - 4;
		for (var st = hi + 2; st <= h.step; st += 2) { s += '<rect x="' + (x - 10) + '" y="' + (top + (h.mid + 4 - st) * HALF - 1.4) + '" width="' + (HEAD + 20) + '" height="2.8"/>'; }
		for (st = lo - 2; st >= h.step; st -= 2) { s += '<rect x="' + (x - 10) + '" y="' + (top + (h.mid + 4 - st) * HALF - 1.4) + '" width="' + (HEAD + 20) + '" height="2.8"/>'; }
		s += '<path transform="translate(' + x + ' ' + y + ') scale(24)" d="' + GL.noteheadBlack.d + '"/>';
		el.querySelector('.nt-overlay').insertAdjacentHTML('beforeend', '<g fill="#D86B25" opacity=".55">' + s + '</g>');
	}

	/* ---------- the inspector ---------- */
	function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
	function pretty(s) { return String(s || '').replace(/([A-G])b/g, '$1♭').replace(/([A-G])#/g, '$1♯'); }
	function refreshInspector() {
		var el = $('inspector'); if (el.hidden) { return; }
		var focused = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.f : null;
		var S = NE.score, h = '';
		var t = NE.targets(), it = t.length === 1 ? NE.item(t[0]) : null;
		h += '<h2>' + (NE.input ? 'Note input' + voiceTag(', ') : NE.reinput ? 'Re-input' : 'Selection') + '</h2>';
		if (NE.input) {
			h += '<p class="what">' + esc(caretWords()) + '</p><p class="hint">Choose a length (1 to 6), then type the note\'s letter' + (ui.midi ? ' or play it' : '') + '. Esc ends note input.' + (isGrand() ? ' Shift+click adds a note to a chord; clicking the other staff writes there (voices 1 and 2 treble, 3 and 4 bass).' : NE.voice === 2 ? ' Alt+Shift+1 goes back to the first voice.' : ' Shift+click on the staff adds a note to the chord.') + '</p>';
		}
		if (NE.reinput) { h += '<p class="what">' + esc(caretWords()) + '</p><p class="hint">Type' + (ui.midi ? ' or play' : '') + ' the new pitches; each takes the next note\'s place and keeps its rhythm, ties and marks. Rests are passed over. Esc to stop.</p>'; }
		if (!t.length && !NE.input && !NE.reinput) { h += '<p class="what">Nothing chosen.</p><p class="hint">Click a note, or a bar\'s empty space to choose the bar. Press N to start writing notes.</p>'; }
		if (t.length > 1) { h += '<p class="what">' + t.length + ' notes and rests' + (NE.sel && NE.sel.type === 'bars' ? ', bars ' + NM.barNumber(S, NE.sel.a) + (NE.sel.b > NE.sel.a ? ' to ' + NM.barNumber(S, NE.sel.b) : '') : '') + '</p>'; }
		if (it) {
			var r = t[0];
			h += '<p class="what">' + esc(pretty(NM.describe(S, r.bi, r.ii, r.v))) + '</p>';
			if (it.k === 'n') {
				h += '<div class="btns pitch"><button data-c="down" title="Down a semitone (↓)">↓</button><button data-c="up" title="Up a semitone (↑)">↑</button><button data-c="acc-1" title="Flat (9)">♭</button><button data-c="acc0" title="Natural (7)">♮</button><button data-c="acc1" title="Sharp (8)">♯</button><button data-c="respell" title="Respell (Shift+Enter)">♯/♭</button><button data-c="octDown" title="Octave down (Ctrl+↓)">8↓</button><button data-c="octUp" title="Octave up (Ctrl+↑)">8↑</button></div>';
				if (S.setup.clef === 'bass') {
					var places = NM.placesFor(S, it.p[0]), fr = NM.fretsFor(S, r.v)[r.bi + ':' + r.ii];
					h += '<label>String <select data-f="pos"><option value="">Auto' + (fr ? ' (' + NM.stringLetter(S, fr.s) + ' ' + (fr.f || 'open') + ')' : '') + '</option>' + places.map(function (p) { return '<option value="' + p.letter + '"' + (it.pos && it.pos.s === p.letter ? ' selected' : '') + '>' + p.letter + ' string, ' + (p.f ? 'fret ' + p.f : 'open') + '</option>'; }).join('') + '</select></label>';
				}
			}
			h += '<label>Chord symbol <input type="text" data-f="sym" value="' + esc(it.sym || '') + '" placeholder="Cmaj7, F#m7b5"></label>';
			h += '<label>Under the note <input type="text" data-f="text" value="' + esc(it.text || '') + '" placeholder="1 & 2, a finger"></label>';
			h += '<label>Dynamic <input type="text" data-f="dyn" value="' + esc(it.dyn || '') + '" placeholder="mf"></label>';
			h += '<label>Words above <input type="text" data-f="above" value="' + esc(it.above || '') + '" placeholder="rit., sim."></label>';
			if (it.k === 'n') { h += '<label>Fingering <input type="text" data-f="finger" maxlength="1" value="' + esc(it.finger || '') + '" placeholder="1 to 4"></label>'; }
			if (it.k === 'n') {
				h += '<div class="btns">' + [['accent', '>', 'Accent'], ['staccato', '·', 'Staccato'], ['tenuto', '–', 'Tenuto'], ['fermata', '𝄐', 'Pause']].map(function (a) { return '<button data-art="' + a[0] + '" title="' + a[2] + '" aria-pressed="' + ((it.art || []).indexOf(a[0]) >= 0) + '">' + a[1] + '</button>'; }).join('') +
					[['tie', 'Tie'], ['ghost', 'Ghost'], ['slide', 'Slide'], ['harm', 'Harm.'], ['courtesy', 'Courtesy']].map(function (f) { return '<button data-flag="' + f[0] + '" aria-pressed="' + !!it[f[0]] + '">' + f[1] + '</button>'; }).join('') + '</div>';
			}
		}
		var bars = NE.selectedBars();
		if (bars.length) {
			var b0 = bars[0], bl = bars[bars.length - 1], bar = S.bars[b0], last = S.bars[bl];
			h += '<hr><h2>' + (b0 === 0 && S.bars[0].len ? 'Pickup' : 'Bar ' + NM.barNumber(S, b0)) + (bl > b0 ? ' to ' + NM.barNumber(S, bl) : '') + '</h2>';
			var kHere = NM.keyAt(S, b0), tHere = NM.timeAt(S, b0);
			h += '<label>Key from here <select data-b="key">' + keyOptions(kHere) + '</select></label>';
			h += '<label>Time from here <select data-b="time">' + TIMES.map(function (tm) { return '<option' + (tHere === tm ? ' selected' : '') + '>' + tm + '</option>'; }).join('') + '</select></label>';
			if (b0 === 0) { h += '<label>Pickup <select data-b="pickup">' + pickupOptions() + '</select></label>'; }
			h += '<label>Barline after <select data-b="end">' + [['', 'Normal'], ['||', 'Double'], ['|]', 'Final'], [':|', 'End repeat']].map(function (o) { return '<option value="' + o[0] + '"' + ((last.end || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
			h += '<label class="check"><input type="checkbox" data-b="start"' + (bar.start ? ' checked' : '') + '> Start repeat here</label>';
			h += '<label>Ending <select data-b="volta">' + [['', 'None'], ['1', '1st time'], ['2', '2nd time'], ['3', '3rd time']].map(function (o) { return '<option value="' + o[0] + '"' + (String(bar.volta || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
			h += '<label>Rehearsal mark <input type="text" data-b="rehearsal" maxlength="3" value="' + esc(bar.rehearsal || '') + '" placeholder="A, B, C"></label>';
			h += '<label>Line starts <select data-b="brk"' + (b0 === 0 ? ' disabled' : '') + '>' + [['', 'Where it falls'], ['system', 'On a new line'], ['page', 'On a new page']].map(function (o) { return '<option value="' + o[0] + '"' + ((bar.brk || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
			h += '<p class="hint">Roadmap</p><div class="btns">' + [['segno', 'Segno'], ['coda', 'Coda'], ['fine', 'Fine'], ['dc', 'D.C.'], ['ds', 'D.S.'], ['dcalfine', 'D.C. al Fine'], ['dsalfine', 'D.S. al Fine'], ['dsalcoda', 'D.S. al Coda'], ['dcalcoda', 'D.C. al Coda'], ['tocoda', 'To Coda']].map(function (m) { return '<button data-mark="' + m[0] + '" aria-pressed="' + (bar.marks.indexOf(m[0]) >= 0) + '">' + m[1] + '</button>'; }).join('') + '</div>';
		}
		h += '<hr><h2>Score</h2><p class="what">' + esc(pretty(S.meta.title)) + '</p><p class="hint">' + (isGrand() ? 'Piano' : S.setup.strings + '-string bass, ' + S.setup.frets + ' frets') + ' · ' + CLEF_NAME[S.setup.clef] + ' · ' + RDM.keyName(S.setup.key, S.setup.mode) + ' · ' + S.setup.time + ' · ' + S.bars.length + ' bars' + (S.meta.tempo ? ' · ' + CROTCHET + ' = ' + S.meta.tempo : '') + '</p>' +
			'<div class="btns"><button data-c="info">Score info</button><button data-c="setup">Instrument, key, time</button><button data-c="toggleTab" aria-pressed="' + !!(S.view.tab && S.setup.clef === 'bass') + '">TAB</button></div>';
		// the partimento's panel first, on its tab or while checking
		if (ui.tab === 'partimento' || ui.pxReview || ui.pxChords) { h = pxPanel(S).replace(/^<hr>/, '') + '<hr>' + h; }
		else if (S.partimento) { h += pxPanel(S); }
		el.innerHTML = h;
		if (focused) { var f = el.querySelector('[data-f="' + focused + '"]'); if (f) { f.focus(); } }
	}
	function caretWords() {
		var S = NE.score, c = NE.caret, bi = Math.min(c.bi, S.bars.length - 1), L = NM.barLen(S, bi), B = NM.beatLen(S, bi), t = c.tick + NM.barOffset(S, bi);
		var len = NE.reinput ? '' : ' Length: ' + (NE.dots ? 'dotted ' : '') + NM.DUR_WORD[NE.dur] + '.';
		if (c.bi >= S.bars.length || (c.bi === S.bars.length - 1 && c.tick >= L)) { return 'At the end: the next note adds a bar.' + len; }
		return (NE.reinput ? 'Next note to change: ' : 'Next note: ') + (bi === 0 && S.bars[0].len ? 'pickup' : 'bar ' + NM.barNumber(S, bi)) + ', beat ' + (Math.floor(t / B) + 1) + (t % B ? ' and a bit' : '') + '.' + len;
	}
	function pickupOptions() {
		var S = NE.score, full = NM.nominalLen(S, 0), cur = S.bars[0].len || 0, out = '<option value="0"' + (!cur ? ' selected' : '') + '>None</option>';
		var unit = NM.beatLen(S, 0) === 720 ? 240 : NM.beatLen(S, 0) / (NM.beatLen(S, 0) === 960 ? 2 : 2);
		for (var t = unit; t < full; t += unit) { out += '<option value="' + t + '"' + (cur === t ? ' selected' : '') + '>' + (t % 480 === 0 ? t / 480 + (t === 480 ? ' crotchet' : ' crotchets') : t / 240 + (t === 240 ? ' quaver' : ' quavers')) + '</option>'; }
		return out;
	}

	/* ---------- the status bar ---------- */
	var msgTimer = null;
	function refreshStatus() {
		var S = NE.score, t = NE.targets(), sel = '';
		if (NE.input || NE.reinput) { sel = caretWords(); }
		else if (t.length === 1) { sel = pretty(NM.describe(S, t[0].bi, t[0].ii, t[0].v)); }
		else if (t.length) { sel = t.length + ' items'; }
		var pages = ui.layout ? ui.layout.pages.length : 1;
		$('status').innerHTML = '<span class="mode' + (NE.input || NE.reinput ? ' on' : '') + '">' + (NE.input ? 'Note input' + voiceTag(' · ') : NE.reinput ? 'Re-input' : 'Edit') + '</span><span>' + pages + (pages > 1 ? ' pages' : ' page') + ' · ' + S.bars.length + ' bars</span><span>' + esc(sel) + '</span><span class="msg">' + esc(NE.message || '') + '</span>' +
			(ui.update ? '<button type="button" class="nt-update" data-update>A new version is ready: reload</button>' : '') +
			'<span class="zoom"><button type="button" data-z="-1" title="Smaller">−</button><span>' + Math.round(ui.zoom * 100) + '%</span><button type="button" data-z="1" title="Bigger">+</button></span>';
		$('docTitle').textContent = pretty(S.meta.title || 'Untitled');
		$('docState').textContent = (NE.file.name ? (NE.file.cloud ? 'Nextcloud: ' : '') + NE.file.name : 'not saved to a file') + (NE.dirty ? ' · changed' : '');
		$('modePill').classList.toggle('on', NE.input || NE.reinput);
		$('modePill').lastElementChild.textContent = NE.reinput ? 'Re-input' : NE.input && NE.partNames() ? NE.PART[NE.voice].charAt(0).toUpperCase() + NE.PART[NE.voice].slice(1) : NE.input && (NE.voice > 1 || isGrand()) ? 'Voice ' + NE.voice : 'Note input';
		$('desk').classList.toggle('input', NE.input || NE.reinput);
		document.title = (NE.dirty ? '• ' : '') + (S.meta.title || 'Untitled') + ' · NOTATE';
	}

	/* ---------- updates ---------- */
	var saveTimer = null;
	function keepCopy() {
		var ok = NIO.autosave(NE.score, NE.file, NE.dirty);
		if (!ok && ui.savedOk) { NE.say('This browser would not keep a copy of the score (its storage is full or blocked): save to a file with Ctrl+S'); }
		ui.savedOk = ok;
	}
	NE.on(function (what) {
		if (what === 'load') { ui.pxReview = null; redraw(); $('desk').scrollTop = 0; $('desk').scrollLeft = 0; clearTimeout(saveTimer); saveTimer = setTimeout(keepCopy, 250); }
		else if (what === 'score') { if (ui.pxReview) { ui.pxReview = pxRun(); } queueRedraw(function () { refreshInspector(); }); clearTimeout(saveTimer); saveTimer = setTimeout(keepCopy, 250); }
		else if (!ui.frame) { refreshOverlay(); }
		if (what === 'message') { clearTimeout(msgTimer); msgTimer = setTimeout(function () { NE.message = ''; refreshStatus(); }, 6000); }
		if (what !== 'message') { if (what !== 'score') { refreshInspector(); } refreshKeypad(); refreshDock(); refreshRibbon(); }
		refreshStatus();
		if (what === 'caret' || what === 'selection') { if (ui.frame) { setTimeout(scrollToCurrent, 30); } else { scrollToCurrent(); } }
	});
	function scrollToCurrent() {
		var el = null;
		if (NE.input) { var c = caretXY(); if (c) { el = sysEl(c.si); } }
		else if (NE.sel) { var r = NE.sel.type === 'item' ? NE.sel.b : { bi: NE.sel.b, ii: 0, v: 1 }; var n = ui.byI[NM.indexOf(NE.score, r.bi, r.ii, r.v)]; if (n) { el = sysEl(n.sys); } }
		if (!el) { return; }
		var rb = el.getBoundingClientRect(), db = $('desk').getBoundingClientRect();
		if (rb.top < db.top + 20 || rb.bottom > db.bottom - 20) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
	}

	/* ---------- the mouse ---------- */
	function pointIn(el, ev) { var p = el.ownerSVGElement ? el.ownerSVGElement.createSVGPoint() : el.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; return p.matrixTransform(el.getScreenCTM().inverse()); }
	function hitTest(ev) {
		var el = ev.target.closest && ev.target.closest('.nt-sys'); if (!el) { return null; }
		var si = +el.dataset.sys, sy = sysInfo(si); if (!sy) { return null; }
		var p = pointIn(el, ev), k = staffNear(sy, p.y), top = sy.staves[k].top, mid = sy.staves[k].mid;
		var first = sy.staves[0].top, last = sy.staves[sy.staves.length - 1].top;
		var best = null;
		// the nearest note across, on the staff pointed at first (a grand staff has two), notes before rests
		ui.layout.engraved.r.notes.forEach(function (n) { if (n.sys !== si) { return; } var d = Math.abs(n.x - p.x) + (sy.staves.length > 1 && staffNear(sy, n.y) !== k ? 3 * SP : 0) + (n.rest ? 0.3 * SP : 0); if (!best || d < best.d) { best = { n: n, d: d }; } });
		var bar = sy.barX.filter(function (b) { return p.x >= b.x0 && p.x <= b.x1; })[0];
		var zone = p.y < first - 7 * SP ? 'above' : p.y <= last + 9 * SP ? 'staff' : 'below';
		var step = RDStave.stepAt(sy, k, p.y);
		var bx = best ? Math.abs(best.n.x - p.x) : 0;
		return { si: si, staff: k, x: p.x, y: p.y, top: top, mid: mid, near: best && bx < 1.3 * SP ? best.n : null, nearest: best && best.n, bar: bar ? bar.k : null, zone: zone, step: step };
	}
	/* On a grand staff, the staff a point is nearest (measured from each staff's middle line). */
	function staffNear(sy, y) {
		var k = 0;
		sy.staves.forEach(function (st, j) { if (Math.abs(y - (st.top + 2 * SP)) < Math.abs(y - (sy.staves[k].top + 2 * SP))) { k = j; } });
		return k;
	}
	function pitchOfStep(step, bi) {
		var L = 'CDEFGAB'.charAt(((step % 7) + 7) % 7);
		return RDM.fromStep(step, RDM.keyAccidentals(NM.keyAt(NE.score, bi || 0))[L] || 0);
	}
	/* A press on the music. With a mouse it acts at once. A finger or the Pencil acts when it lifts
	   without having moved (so a finger can scroll the pages); a finger held still is a long press
	   (the note's inspector), two taps close together are a double tap (its text). The Pencil
	   writes a note where it taps on the staff, note input or not. */
	function pressAt(ev, pen) {
		NP.stop();
		if (ev.target.closest && ev.target.closest('.nt-titles')) { dlgInfo(); return; }
		var h = hitTest(ev);
		focusDesk();
		if (!h) { if (!NE.input) { NE.deselect(); } return; }
		var S = NE.score;
		if (pen && !NE.input && !NE.reinput && h.zone === 'staff') { NE.startInput(); }
		if ((NE.input || NE.reinput) && h.zone === 'staff') {
			var target = h.nearest && (h.bar == null || h.nearest.bar === h.bar) ? h.nearest : null;
			var r = target ? NM.fromIndex(S, target.i) : null;
			if (r) { NE.caret = { bi: r.bi, tick: NM.startOf(S, r.bi, r.ii, r.v) }; }
			else if (h.bar != null) { NE.caret = { bi: h.bar, tick: 0 }; }
			// on a grand staff, the staff clicked chooses the voice: 1 or 2 on the treble, 3 or 4 on the bass
			if (isGrand() && NE.input) {
				// voice 4 (where a partimento's given bass is) only when chosen: a click from voice 2 goes to the tenor
				var want = h.staff === 1 ? (NE.voice === 4 ? 4 : 3) : (NE.voice === 2 ? 2 : 1);
				if (want !== NE.voice) { NE.voice = want; }
			}
			var pc = pitchOfStep(h.step, NE.caret.bi);
			// Shift (or Chord on the dock): add the pitch to the chord already there
			if ((ev.shiftKey || ui.chord) && NE.input) {
				var at = NM.itemAt(S, NE.caret.bi, NE.caret.tick, NE.voice);
				if (at && at.start === NE.caret.tick && at.item.k === 'n') { NE.addPitchAt({ bi: NE.caret.bi, ii: at.i, v: NE.voice }, pc); if (ui.chord) { ui.chord = false; refreshDock(); } return; }
			}
			NE.writePitches([pc], 'Note');
			return;
		}
		var extend = ev.shiftKey || !!ui.range;
		if (h.near && h.zone !== 'above') { NE.selectItem(NM.fromIndex(S, h.near.i), extend); }
		else if (h.bar != null) { NE.selectBars(h.bar, h.bar, extend); }
		else { NE.deselect(); }
	}
	function textAt(ev) {
		var h = hitTest(ev); if (!h || !h.nearest) { return false; }
		var r = NM.fromIndex(NE.score, h.nearest.i); if (!r) { return false; }
		var it = NE.item(r), sy = sysInfo(h.si), top = sy.staves[0].top, low = sy.staves[sy.staves.length - 1].top;
		if (h.y < top - 0.5 * SP) { openEntry(it.above && !it.sym ? 'above' : 'sym', r); return true; }
		if (sy.staves.length > 1 ? h.y > low + 4.5 * SP : h.y > top + 4.5 * SP && (!NE.score.view.tab || h.y < top + 6.5 * SP || it.text)) { openEntry('text', r); return true; }
		return false;
	}
	var touches = {}, tap = null, lastTap = null, pinch = null;
	$('pages').addEventListener('pointerdown', function (ev) {
		if (ev.pointerType === 'mouse') { if (ev.button !== 0) { return; } pressAt(ev, false); ev.preventDefault(); return; }
		touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
		var ids = Object.keys(touches);
		if (ids.length === 2) { startPinch(); tap = null; return; }
		if (ids.length > 2) { tap = null; return; }
		var fake = { clientX: ev.clientX, clientY: ev.clientY, target: ev.target, shiftKey: ev.shiftKey };
		tap = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: Date.now(), pen: ev.pointerType === 'pen', ev: fake, long: null };
		if (ev.pointerType === 'touch') {
			tap.long = setTimeout(function () {
				if (!tap) { return; }
				// a long press: choose the note and open its inspector
				var h = hitTest(tap.ev); tap = null;
				if (h && h.near) { NE.selectItem(NM.fromIndex(NE.score, h.near.i)); openSide(true); if (navigator.vibrate) { navigator.vibrate(10); } }
			}, 550);
		}
	});
	$('pages').addEventListener('pointerup', function (ev) {
		if (ev.pointerType === 'mouse') { return; }
		delete touches[ev.pointerId];
		if (pinch) { if (!Object.keys(touches).length) { endPinch(); } return; }
		if (!tap || tap.id !== ev.pointerId) { return; }
		clearTimeout(tap.long);
		var moved = Math.abs(ev.clientX - tap.x) + Math.abs(ev.clientY - tap.y);
		if (moved > 12 || Date.now() - tap.t > 700) { tap = null; return; }
		var t = tap; tap = null;
		if (lastTap && Date.now() - lastTap.t < 350 && Math.abs(t.x - lastTap.x) + Math.abs(t.y - lastTap.y) < 30 && !NE.input && textAt(t.ev)) { lastTap = null; return; }
		lastTap = { t: Date.now(), x: t.x, y: t.y };
		pressAt(t.ev, t.pen);
	});
	$('pages').addEventListener('pointercancel', function (ev) { delete touches[ev.pointerId]; if (tap) { clearTimeout(tap.long); } tap = null; if (pinch && !Object.keys(touches).length) { endPinch(); } });
	/* Two fingers: pinch to zoom, the point between them kept where it was. */
	function dist() { var p = Object.keys(touches).map(function (k) { return touches[k]; }); return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
	function mid() { var p = Object.keys(touches).map(function (k) { return touches[k]; }); return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }; }
	function startPinch() { var d = $('desk'), m = mid(), r = d.getBoundingClientRect(); pinch = { d0: dist(), z0: ui.zoom, fx: (d.scrollLeft + m.x - r.left) / d.scrollWidth, fy: (d.scrollTop + m.y - r.top) / d.scrollHeight, mx: m.x - r.left, my: m.y - r.top }; }
	function endPinch() { pinch = null; try { localStorage.setItem('lbs-notate.zoom', ui.zoom); } catch (e) { /* private window */ } refreshStatus(); }
	$('pages').addEventListener('pointermove', function (ev) {
		if (ev.pointerType === 'mouse' || !touches[ev.pointerId]) { return; }
		touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
		if (tap && tap.id === ev.pointerId && Math.abs(ev.clientX - tap.x) + Math.abs(ev.clientY - tap.y) > 12) { clearTimeout(tap.long); }
		if (!pinch || Object.keys(touches).length < 2 || !pinch.d0) { return; }
		var z = Math.max(0.4, Math.min(3, pinch.z0 * dist() / pinch.d0));
		ui.zoom = Math.round(z * 100) / 100;
		var w = Math.round(210 * PX_PER_MM * ui.zoom);
		$('pages').querySelectorAll('.nt-page').forEach(function (p) { p.style.width = w + 'px'; });
		var d = $('desk'); d.scrollLeft = pinch.fx * d.scrollWidth - pinch.mx; d.scrollTop = pinch.fy * d.scrollHeight - pinch.my;
		ev.preventDefault();
	});
	$('pages').addEventListener('pointermove', function (ev) {
		if (ev.pointerType === 'touch') { return; }
		if (!NE.input) { if (ui.hover) { ui.hover = null; refreshOverlay(); } return; }
		var h = hitTest(ev);
		var nh = null;
		if (h && h.zone === 'staff' && h.nearest) { nh = { si: h.si, x: h.nearest.x - HEAD / 2, top: h.top, mid: h.mid, step: h.step }; }
		if (JSON.stringify(nh) !== JSON.stringify(ui.hover)) { ui.hover = nh; refreshOverlay(); }
	});
	$('pages').addEventListener('pointerleave', function () { if (ui.hover) { ui.hover = null; refreshOverlay(); } });
	/* Double click a note's chord symbol, words or text to change it: above the staff a chord symbol, below it the text. */
	$('pages').addEventListener('dblclick', function (ev) { if (isTouch() && ev.pointerType !== 'mouse' && !ev.detail) { return; } if (textAt(ev)) { ev.preventDefault(); } });
	['gesturestart', 'gesturechange'].forEach(function (t) { document.addEventListener(t, function (ev) { if (isTouch()) { ev.preventDefault(); } }, { passive: false }); });
	$('desk').addEventListener('wheel', function (ev) { if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); zoom(ev.deltaY < 0 ? 1 : -1); } }, { passive: false });

	/* ---------- clicks on the chrome ---------- */
	$('tabs').addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (!b) { return; } ui.tab = b.dataset.tab; refreshRibbon(); refreshInspector(); });
	$('ribbon').addEventListener('click', function (ev) { var b = ev.target.closest('[data-b]'); if (b && ribbonActs[+b.dataset.b]) { ribbonActs[+b.dataset.b].act(); } });
	$('ribbon').addEventListener('input', function (ev) {
		var t = ev.target;
		if (t.dataset.view) { var v = {}; v[t.dataset.view] = +t.value; if (t.nextElementSibling && t.type === 'range') { t.nextElementSibling.textContent = t.dataset.view === 'systemGap' ? t.value + ' mm' : Math.round(t.value * 100) + '%'; } liveView(v); }
		if (t.id === 'playTempo') { NP.tempo = +t.value || null; }
	});
	$('ribbon').addEventListener('change', function (ev) { if (ev.target.dataset.view) { commitView(); } });
	var viewTimer = null, viewBase = null;
	/* A slider redraws as it moves; one step to undo is kept when it is let go. */
	function liveView(v) {
		if (!viewBase) { viewBase = JSON.stringify(NE.score); }
		Object.assign(NE.score.view, v);
		clearTimeout(viewTimer); viewTimer = setTimeout(redraw, 30);
	}
	function commitView() {
		if (!viewBase) { return; }
		var now = NM.clone(NE.score.view); NE.score = JSON.parse(viewBase); viewBase = null;
		NE.setView(now, 'Layout');
	}
	$('keypad').addEventListener('click', function (ev) {
		if (ev.target.closest('[data-close]')) { $('keypad').hidden = true; sideEmpty(); refreshRibbon(); return; }
		var b = ev.target.closest('[data-k]'); if (b && keypadActs[+b.dataset.k]) { keypadActs[+b.dataset.k].act(); }
	});
	$('modePill').addEventListener('click', function () { if (NE.reinput) { NE.stopInput(); } else { C.input(); } });
	$('status').addEventListener('click', function (ev) { var z = ev.target.closest('[data-z]'); if (z) { zoom(+z.dataset.z); } if (ev.target.closest('[data-update]')) { NIO.autosave(NE.score, NE.file, NE.dirty); if (ui.update && ui.update.postMessage) { navigator.serviceWorker.addEventListener('controllerchange', function () { location.reload(); }); ui.update.postMessage('skipWaiting'); } else { location.reload(); } } });
	$('inspector').addEventListener('click', function (ev) {
		var b = ev.target.closest('button'); if (!b) { return; }
		if (b.dataset.c) {
			var c = b.dataset.c;
			if (c === 'info') { dlgInfo(); } else if (c === 'setup') { dlgSetup(); }
			else if (/^acc/.test(c)) { C.acc(+c.slice(3)); } else if (C[c]) { C[c](); }
		}
		if (b.dataset.px != null && ui.pxReview) { var m = ui.pxReview.marks[+b.dataset.px]; if (m) { pxGoTo(m); } return; }
		if (b.dataset.art) { C.art(b.dataset.art); }
		if (b.dataset.flag) { if (b.dataset.flag === 'tie') { NE.change(function (it) { it.tie = !it.tie; }, 'Tie'); } else { NE.toggleFlag(b.dataset.flag); } }
		if (b.dataset.mark) { NE.toggleMark(b.dataset.mark); }
	});
	$('inspector').addEventListener('change', function (ev) {
		var t = ev.target, r = NE.targets()[0];
		if (t.dataset.f === 'pos' && r) { NE.setPlace(r, t.value); }
		else if (t.dataset.f && r) { NE.setText(r, t.dataset.f, t.value); }
		if (t.dataset.b === 'key') { NE.keyChange(NE.selectedBars()[0], +t.value); return; }
		if (t.dataset.b === 'time') { NE.timeChange(NE.selectedBars()[0], t.value); return; }
		if (t.dataset.b === 'pickup') { NE.setPickup(+t.value); return; }
		if (t.dataset.b) {
			var v = t.type === 'checkbox' ? (t.checked ? '|:' : null) : t.value;
			if (t.dataset.b === 'volta') { v = v ? +v : null; }
			if (t.dataset.b === 'rehearsal') { v = v ? v.toUpperCase() : null; }
			var bars = NE.selectedBars();
			NE.barProp(t.dataset.b, v, t.dataset.b === 'end' ? [bars[bars.length - 1]] : t.dataset.b === 'start' || t.dataset.b === 'volta' || t.dataset.b === 'rehearsal' || t.dataset.b === 'brk' ? [bars[0]] : bars);
		}
	});
	$('inspector').addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.target.blur(); focusDesk(); } if (ev.key === 'Escape') { focusDesk(); } });

	/* ---------- typing text onto the score (chord symbols, dynamics, text under notes) ---------- */
	var ENTRY = { sym: 'Chord', dyn: 'Dynamic', text: 'Under the note', above: 'Words above', finger: 'Finger', fig: 'Figures' };
	var PLACEHOLDER = { sym: 'Cmaj7', dyn: 'mf', text: '1 &', above: 'rit.', finger: '1', fig: '6/4, 5/3' };
	function openEntry(field, ref) {
		var r = ref || (NE.input ? (NE.last || (function () { var c = NE.caret, bi = Math.min(c.bi, NE.score.bars.length - 1); var at = NM.itemAt(NE.score, bi, c.tick, NE.voice); return at ? { bi: bi, ii: at.i, v: NE.voice } : null; })()) : NE.targets()[0]);
		if (!r) { NE.say('Choose the note the ' + ENTRY[field].toLowerCase() + ' goes on'); return; }
		if (NE.input || NE.reinput) { NE.stopInput(); }
		NE.selectItem(r);
		var n = ui.byI[NM.indexOf(NE.score, r.bi, r.ii, r.v)], el = n && sysEl(n.sys);
		if (!el) { return; }
		var sy = sysInfo(n.sys), y = field === 'sym' || field === 'above' ? sy.staves[0].top - 2.6 * SP : field === 'finger' ? n.y - 2.6 * SP : sy.staves[staffNear(sy, n.y)].top + 6.2 * SP;
		var p = el.createSVGPoint(); p.x = n.x - HEAD / 2; p.y = y; p = p.matrixTransform(el.getScreenCTM());
		var box = $('entry'); box.classList.add('on'); box.style.left = Math.max(8, p.x - 10) + 'px'; box.style.top = Math.max(8, p.y - 18) + 'px';
		$('entryLabel').textContent = ENTRY[field];
		var inp = $('entryInput'); inp.value = field === 'fig' ? NM.figsText(NE.item(r).figs).replace(/#/g, '♯').replace(/b(?=\d|$)/g, '♭') : NE.item(r)[field] || ''; inp.placeholder = PLACEHOLDER[field];
		ui.entry = { field: field, ref: r };
		inp.focus(); inp.select();
	}
	function closeEntry() { $('entry').classList.remove('on'); ui.entry = null; focusDesk(); }
	$('entryInput').addEventListener('keydown', function (ev) {
		var e = ui.entry; if (!e) { return; }
		var inp = $('entryInput');
		if (ev.key === 'Escape') { ev.preventDefault(); closeEntry(); return; }
		var go = ev.key === 'Enter' ? 0 : (ev.key === ' ' && e.field !== 'text' && e.field !== 'above') || ev.key === 'Tab' ? (ev.shiftKey ? -1 : 1) : null;
		if (go === null) { return; }
		ev.preventDefault();
		var okay = NE.setText(e.ref, e.field, inp.value.replace(/♭/g, 'b').replace(/♯/g, '#'));
		if (okay === false) { return; }
		if (!go) { closeEntry(); return; }
		// the next or previous note in the same voice (for fingering, the next note, passing rests)
		var list = NM.flat(NE.score, e.ref.v), k = -1;
		list.forEach(function (x, j) { if (x.bi === e.ref.bi && x.ii === e.ref.ii) { k = j; } });
		var nk = k + go;
		while ((e.field === 'finger' || e.field === 'fig') && list[nk] && list[nk].item.k !== 'n') { nk += go; }
		var r = list[nk];
		if (!r) { closeEntry(); return; }
		openEntry(e.field, { bi: r.bi, ii: r.ii, v: r.v });
	});
	$('entryInput').addEventListener('blur', function () { setTimeout(function () { if (ui.entry && document.activeElement !== $('entryInput')) { NE.setText(ui.entry.ref, ui.entry.field, $('entryInput').value); $('entry').classList.remove('on'); ui.entry = null; } }, 120); });

	/* ---------- partimento ---------- */

	function pxParams() { return (NE.score.partimento || {}).params || 'all'; }
	function setParams(k) {
		NE.edit(function () { var s = NE.score; s.partimento = s.partimento || { given: 'bass', id: 'px' + Date.now().toString(36) }; s.partimento.params = k; }, 'Parameters');
		NE.say('Parameters: ' + NPT.PARAMS[k].name.toLowerCase());
	}
	function showInspector() { if (isTouch()) { openSide(true); } else if ($('inspector').hidden) { $('inspector').hidden = false; sideEmpty(); } }
	function pxRun() { return NPT.review(NE.score); }
	function pxCheck() {
		if (!isGrand()) { NE.say('A realisation is checked on the grand staff: Instrument, key, time, Clef'); }
		ui.pxReview = ui.pxReview ? null : pxRun();
		if (ui.pxReview) { NE.say(ui.pxReview.verdict); showInspector(); }
		refreshInspector(); refreshOverlay(); refreshRibbon();
	}
	/* Where a mark is, in words: bar and beat. */
	function pxWhere(at) {
		var S = NE.score, B = NM.beatLen(S, at.bi), t = at.tick + NM.barOffset(S, at.bi);
		return (at.bi === 0 && S.bars[0].len ? 'Pickup' : 'Bar ' + NM.barNumber(S, at.bi)) + ', beat ' + (Math.floor(t / B) + 1) + (t % B ? '+' : '');
	}
	function pxGoTo(m) {
		var r = m.refs[0];
		if (r) { NE.selectItem(r); for (var k = 1; k < m.refs.length; k++) { NE.selectItem(m.refs[k], true); } }
		NE.say(pxWhere(m.at) + ': ' + m.text);
	}
	var LEVEL_WORD = { fault: 'Fault', weak: 'Style', tip: 'Better' };
	function pxPanel(S) {
		var px = S.partimento || {}, key = NPT.keyInfo(S.setup.key, S.setup.mode), h = '<hr><h2>Partimento</h2>';
		h += '<p class="what">' + esc(pretty(px.title || S.meta.title || 'Untitled')) + '</p>';
		if (px.note) { h += '<p class="hint">' + esc(px.note) + '</p>'; }
		h += '<p class="hint">' + (px.source ? esc(pretty(px.source)) + ' · ' : '') + 'Given ' + (px.given === 'melody' ? 'melody' : 'bass') + (px.figured ? ', figured (no figure: 5/3)' : '') + ' · ' + NPT.PARAMS[pxParams()].name.toLowerCase() + (isGrand() ? '' : ' · <b>realise on the grand staff</b> (Instrument, key, time)') + '</p>';
		if (ui.pxChords) {
			h += '<p class="hint">' + esc(key.name) + (key.mode === 'minor' ? ' (V and vii° with the raised leading note)' : '') + '</p><table class="nt-px-chords"><tbody>' +
				NPT.chordsOf(key).map(function (c) { return '<tr><th>' + c.roman + '</th><td>' + c.tones.map(NPT.pcPretty).join(' ') + '</td><td class="q">' + esc(c.symbol) + '</td></tr>'; }).join('') + '</tbody></table>';
		}
		if (ui.pxReview) {
			var rv = ui.pxReview;
			h += '<p class="nt-px-verdict ' + (rv.faults ? 'fault' : rv.weak ? 'weak' : 'ok') + '">' + esc(rv.verdict) + '</p>';
			if (rv.marks.length) {
				h += '<div class="nt-px-marks">' + rv.marks.map(function (m, k) { return '<button type="button" class="nt-px-mark ' + m.level + '" data-px="' + k + '"><b>' + LEVEL_WORD[m.level] + '</b> ' + esc(pxWhere(m.at)) + ': ' + esc(pretty(m.text)) + '</button>'; }).join('') + '</div>';
			}
			h += '<p class="hint">Checking as you write. Red: a fault against the rules; orange: a point of style; blue: a better choice there was to make.</p>';
		}
		h += '<div class="btns"><button data-c="pxCheck" aria-pressed="' + !!ui.pxReview + '">' + (ui.pxReview ? 'Stop checking' : 'Check') + '</button><button data-c="pxModel">Model answer</button></div>';
		return h;
	}
	/* The model realisation written into the voices: one step, so Undo brings back what was there. */
	function pxModel() {
		var S = NE.score, own = [1, 2, 3].some(function (v) { return S.bars.some(function (b) { var l = NM.itemsOf(b, v); return l && l.some(function (it) { return it.k === 'n'; }); }); });
		if ((S.partimento || {}).given === 'melody') { own = [2, 3, 4].some(function (v) { return S.bars.some(function (b) { var l = NM.itemsOf(b, v); return l && l.some(function (it) { return it.k === 'n'; }); }); }); }
		function go() {
			var ok = NE.edit(function () {
				var m = NPT.modelScore(NE.score);
				if (!m) { throw new Error('there is no realisation of this within the rules and the parameters'); }
				NE.score.bars = m.score.bars; NE.score.setup.clef = 'grand'; NE.score.view.tab = false;
				return true;
			}, 'Model answer');
			if (ok) { NE.say('A model realisation: compare it with yours (Ctrl+Z brings yours back)'); }
		}
		if (own) { dialog('Model answer', '<p>The model realisation takes the place of the notes in your realisation. <b>Undo</b> (Ctrl+Z) brings yours back.</p>', [{ label: 'Cancel', quiet: true }, { label: 'Write the model', act: go }]); }
		else { go(); }
	}
	/* The collection: NOTATE's exercises and your own. */
	function dlgCollection() {
		var mine = NPX.mine(), groups = {};
		NPX.list.forEach(function (ex, k) { var g = (ex.source || '').split(' · ')[0] || 'NOTATE'; (groups[g] = groups[g] || []).push({ ex: ex, k: k }); });
		var body = Object.keys(groups).map(function (g) {
			return '<h3 class="nt-px-h">' + esc(pretty(g)) + '</h3>' + groups[g].map(function (e) { return '<button type="button" class="nt-px-ex" data-open="b' + e.k + '"><b>' + esc(pretty(e.ex.title)) + '</b><span>' + esc(pretty((e.ex.source || '').split(' · ').slice(1).join(' · ') || RDM.keyName(e.ex.key, e.ex.mode))) + ' · given ' + e.ex.given + '</span></button>'; }).join('');
		}).join('');
		// yours, grouped by where they come from (a source's first part), in the order they came
		var mineGroups = [], byName = {};
		mine.forEach(function (s, k) { var g = (s.partimento.source || '').split(' · ')[0] || 'Mine'; if (!byName[g]) { byName[g] = []; mineGroups.push(g); } byName[g].push(k); });
		body += mine.length ? mineGroups.map(function (g) {
			return '<h3 class="nt-px-h">' + esc(pretty(g)) + '</h3>' + byName[g].map(function (k) { var s = mine[k], rest = (s.partimento.source || '').split(' · ').slice(1).join(' · ');
				return '<div class="nt-px-row"><button type="button" class="nt-px-ex" data-open="m' + k + '"><b>' + esc(pretty(s.partimento.title || s.meta.title)) + '</b><span>' + esc(pretty(rest || RDM.keyName(s.setup.key, s.setup.mode))) + ' · ' + esc(RDM.keyName(s.setup.key, s.setup.mode)) + ' · given ' + s.partimento.given + '</span></button><button type="button" class="nt-quiet" data-forget="' + k + '" title="Take it out of your collection">×</button></div>'; }).join('');
		}).join('') : '<h3 class="nt-px-h">Mine</h3><p class="hint">None yet. Write a bass or melody, then Partimento: Save as exercise; or Import a file of exercises.</p>';
		var d = dialog('Partimento collection', '<div class="nt-px-list">' + body + '</div>', [
			{ label: 'Close', quiet: true },
			{ label: 'Export mine', act: function () { if (!mine.length) { NE.say('Your collection is empty'); return false; } NIO.download('partimento-collection.partimenti.json', NPX.exportText(), 'application/json'); NE.say('Your collection, as a file: Import it in another browser'); return false; } },
			{ label: 'Import…', act: function () { pxImport(d); return false; } }].concat(root.NCL && NCL.on() ? [
			{ label: 'Nextcloud', act: function () { cloudCollection(); return false; }, title: 'Bring in your collection from Nextcloud and send it back with this browser\'s exercises, so every device has them all' }] : []), 'Choose a given bass or melody to figure and realise.');
		d.querySelector('.nt-px-list').addEventListener('click', function (ev) {
			var b = ev.target.closest('button'); if (!b) { return; }
			if (b.dataset.forget != null) { var s0 = mine[+b.dataset.forget]; NPX.forget(s0.partimento.id); d.close(); dlgCollection(); NE.say('Taken out of your collection'); return; }
			if (!b.dataset.open) { return; }
			var o = b.dataset.open, score = o.charAt(0) === 'b' ? NPX.build(NPX.list[+o.slice(1)]) : NM.check(NM.clone(mine[+o.slice(1)]));
			delete score.id; score = NM.check(score);
			d.close();
			confirmDiscard(function () {
				NE.load(score); fitWidth();
				ui.tab = 'partimento'; refreshRibbon(); showInspector(); refreshInspector();
				NE.say('Given ' + score.partimento.given + ': write the realisation in voices ' + (score.partimento.given === 'melody' ? '2 to 4' : '1 to 3') + ' (Ctrl+Alt+1 to 4), or keyboard style in voice 1');
			});
		});
	}
	/* A file of exercises (a .partimenti.json) into your collection. */
	function pxImport(d) {
		var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
		inp.onchange = function () {
			var f = inp.files && inp.files[0]; if (!f) { return; }
			f.text().then(function (text) {
				try { var n = NPX.importText(text); NE.say(n + (n === 1 ? ' exercise' : ' exercises') + ' added to your collection'); if (d && d.open) { d.close(); } dlgCollection(); }
				catch (e) { NE.say(e.message); }
			});
		};
		inp.click();
	}
	/* This score's bass (or melody) as an exercise in your collection. */
	function dlgSaveExercise() {
		var S = NE.score, px = S.partimento || {};
		var guess = px.given || (isGrand() && !S.bars.some(function (b) { return b.v3 || b.v4; }) ? 'melody' : 'bass');
		dialog('Save as exercise', '<div class="grid2">' +
			'<label for="px-title">Title</label><input id="px-title" type="text" value="' + esc(px.title || S.meta.title || '') + '">' +
			'<label for="px-source">Source</label><input id="px-source" type="text" value="' + esc(px.source || S.meta.subtitle || '') + '" placeholder="Vidal, 5/3 basses no. 3">' +
			'<label for="px-given">Given</label><select id="px-given"><option value="bass"' + (guess === 'bass' ? ' selected' : '') + '>The bass</option><option value="melody"' + (guess === 'melody' ? ' selected' : '') + '>The melody</option></select>' +
			'<label for="px-params">Parameters</label><select id="px-params">' + ['root', 'first', 'second', 'all'].map(function (k) { return '<option value="' + k + '"' + (pxParams() === k ? ' selected' : '') + '>' + NPT.PARAMS[k].name + '</option>'; }).join('') + '</select>' +
			'</div><p class="hint">The given part is kept, with its figures; the other voices are left empty for the realisation.</p>', [
			{ label: 'Cancel', quiet: true },
			{ label: 'Save to my collection', act: function () {
				var given = val('px-given'), ex = pxExercise(NE.score, given);
				if (!ex) { NE.say('There is no ' + given + ' to save: write it first'); return; }
				ex.meta.title = val('px-title').trim() || 'Untitled'; ex.meta.subtitle = val('px-source').trim();
				ex = NPT.makeExercise(ex, { given: given, params: val('px-params'), source: ex.meta.subtitle, id: px.id });
				ex.partimento.title = ex.meta.title;
				NE.say(NPX.keep(ex) ? 'Saved to your collection (Partimento: Collection)' : 'The browser would not keep it: it may be full');
			} }]);
	}
	/* The given part alone on a grand staff: the bass in voice 4, or the melody in voice 1. */
	function pxExercise(S, given) {
		var src = given === 'melody' ? 1 : S.setup.clef !== 'grand' ? 1 : S.bars.some(function (b) { return b.v4 && b.v4.some(function (it) { return it.k === 'n'; }); }) ? 4 : S.bars.some(function (b) { return b.v3; }) ? 3 : 1;
		var s = NM.clone(S), any = false;
		s.setup.clef = 'grand'; s.view.tab = false; delete s.partimento;
		s.bars.forEach(function (b, bi) {
			var list = (NM.itemsOf(S.bars[bi], src) || NM.emptyItems()).map(function (it) {
				var c = NM.clone(it);
				if (c.k === 'n') { c.p = [given === 'melody' ? c.p[c.p.length - 1] : c.p[0]]; any = true; delete c.pos; }
				return c;
			});
			b.items = given === 'melody' ? list : NM.emptyItems(); delete b.v2; delete b.v3; delete b.v4;
			if (given !== 'melody') { b.v4 = list; }
			[1, 2, 3, 4].forEach(function (v) { NM.tidyBar(s, bi, v); });
		});
		return any ? s : null;
	}
	/* Submit for review: the verdict and the marks, to copy into a message, with the score and a PDF. */
	function dlgSubmit() {
		var S = NE.score, rv = NPT.review(S), px = S.partimento || {}, key = NPT.keyInfo(S.setup.key, S.setup.mode);
		var text = 'Partimento: ' + (px.title || S.meta.title) + (px.source ? ' (' + px.source + ')' : '') + '\n' +
			key.name + ' · given ' + (px.given || 'bass') + ' · ' + NPT.PARAMS[pxParams()].name.toLowerCase() + '\n' +
			'Chords: ' + rv.info.map(function (i) { return i.label; }).join(' ') + '\n\n' +
			'Checked by NOTATE: ' + rv.verdict + '\n' +
			rv.marks.map(function (m) { return '- ' + LEVEL_WORD[m.level] + ', ' + pxWhere(m.at) + ': ' + m.text; }).join('\n');
		dialog('Submit for review', '<p class="nt-px-verdict ' + (rv.faults ? 'fault' : rv.weak ? 'weak' : 'ok') + '">' + esc(rv.verdict) + '</p>' +
			'<label>The review, to paste into a message</label><textarea id="px-text" readonly style="min-height:180px">' + esc(pretty(text)) + '</textarea>' +
			'<p class="hint">Send it with the score file (it opens in NOTATE with the marks) and a PDF of the page.</p>', [
			{ label: 'Close', quiet: true },
			{ label: 'Copy the review', act: function () { copyText(pretty(text)); return false; } },
			{ label: 'Save the score', act: function () { doSave(true); } },
			{ label: 'Print or PDF', act: function () { doPrint(); } }]);
	}

	/* ---------- the keyboard ---------- */
	function focusDesk() { if (document.activeElement !== $('desk') && !ui.entry) { $('desk').focus({ preventScroll: true }); } }
	var DIG = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5, Digit6: 6, Digit7: 7, Digit8: 8, Digit9: 9, Digit0: 0, Numpad1: 1, Numpad2: 2, Numpad3: 3, Numpad4: 4, Numpad5: 5, Numpad6: 6, Numpad7: 7, Numpad8: 8, Numpad9: 9, Numpad0: 0 };
	var DUR_OF = { 1: '32', 2: '16', 3: '8', 4: 'q', 5: 'h', 6: 'w' };
	document.addEventListener('keydown', function (ev) {
		if ($('dialog').open || ui.entry) { return; }
		var tg = ev.target, tag = tg && tg.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') { return; }
		var k = ev.key, code = ev.code, mod = ev.ctrlKey || ev.metaKey, sh = ev.shiftKey, alt = ev.altKey;
		var done = true;
		if (k !== ' ' && NP.playing && !mod) { NP.stop(); }
		if (mod && alt && /^Digit[1-4]$/.test(code)) { NE.setVoice(DIG[code]); } // Sibelius's voice keys
		else if (mod && alt && code === 'KeyF') { C.fig(); } // Sibelius's figured bass
		else if (mod && alt && code === 'KeyK') { pxCheck(); }
		else if (mod) {
			var lk = k.length === 1 ? k.toLowerCase() : k;
			if (lk === 'z') { sh ? C.redo() : C.undo(); }
			else if (lk === 'y') { C.redo(); }
			else if (lk === 's') { doSave(sh); }
			else if (lk === 'o') { doOpen(); }
			else if (lk === 'p') { doPrint(); }
			else if (lk === 'a') { NE.selectAll(); }
			else if (lk === 'c') { C.copy(); }
			else if (lk === 'x') { C.cut(); }
			else if (lk === 'v') { C.paste(); }
			else if (lk === 'b') { sh ? C.insertBar() : C.addBar(); }
			else if (lk === 'k') { C.sym(); }
			else if (lk === 'e') { sh ? C.above() : C.dyn(); }
			else if (lk === 'f' && sh) { C.finger(); }
			else if (lk === 'i' && sh) { C.reinput(); }
			else if (lk === 'l') { C.text(); }
			else if (lk === '=' || lk === '+') { zoom(1); }
			else if (lk === '-') { zoom(-1); }
			else if (lk === '0') { zoom(0); }
			else if (k === 'Enter') { sh ? C.pageBreak() : C.sysBreak(); }
			else if (k === 'ArrowUp') { C.octUp(); }
			else if (k === 'ArrowDown') { C.octDown(); }
			else if (k === 'ArrowLeft' || k === 'ArrowRight') { NE.move(k === 'ArrowLeft' ? -1 : 1, sh, true); }
			else if (k === 'Backspace' || k === 'Delete') { C.deleteBars(); }
			else { done = false; }
		} else if (alt && sh && (code === 'Digit3' || code === 'Digit5' || code === 'Digit6')) { C.tuplet(DIG[code]); }
		else if (alt && sh && (code === 'Digit1' || code === 'Digit2')) { NE.setVoice(DIG[code]); }
		else if (alt && (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4')) { C.art(['accent', 'staccato', 'tenuto', 'fermata'][DIG[code] - 1]); }
		else if (alt && (k === 'ArrowUp' || k === 'ArrowDown')) { k === 'ArrowUp' ? C.strUp() : C.strDown(); }
		else if (!alt && /^[a-gA-G]$/.test(k)) { if (sh) { NE.addToChord(k.toUpperCase()); } else { NE.letter(k.toUpperCase()); } }
		else if (!alt && sh && /^Digit[2-8]$/.test(code)) { NE.addToChord(null, DIG[code]); }
		else if (!alt && DIG[code] != null) {
			var d = DIG[code];
			if (DUR_OF[d]) { C.dur(DUR_OF[d]); }
			else if (d === 7) { C.acc(0); } else if (d === 8) { C.acc(1); } else if (d === 9) { C.acc(-1); }
			else if (d === 0) { C.rest(); }
		}
		else if (k === '.' || code === 'NumpadDecimal') { C.dot(); }
		else if (k === 'Enter') { sh ? C.respell() : C.tie(); }
		else if (k === 'ArrowUp' || k === 'ArrowDown') { NE.transpose(k === 'ArrowUp' ? 1 : -1, sh ? 'step' : null); }
		else if (k === 'ArrowLeft' || k === 'ArrowRight') { NE.move(k === 'ArrowLeft' ? -1 : 1, sh); }
		else if (k === 'Backspace' || k === 'Delete') { NE.del(); }
		else if (k === 'Escape') { if (NE.input || NE.reinput) { NE.stopInput(); } else { NE.deselect(); } }
		else if (k === 'i' || k === 'I') { C.reinput(); }
		else if (k === 'n') { C.input(); }
		else if (k === 'N') { C.toggleNames(); }
		else if (k === 'T') { C.toggleTab(); }
		else if (k === 't') { C.thumb(); }
		else if (k === 'p' || k === 'P') { C.pop(); }
		else if (k === 's') { C.slur(); }
		else if (k === 'h') { C.cresc(); }
		else if (k === 'H') { C.dim(); }
		else if (k === 'x' || k === 'X') { C.ghost(); }
		else if (k === 'o' || k === 'O') { C.harm(); }
		else if (k === '/') { C.slide(); }
		else if (k === 'r' || k === 'R') { C.repeat(); }
		else if (k === ' ') { C.play(); }
		else if (k === '?' || k === 'F1') { dlgKeys(); }
		else { done = false; }
		if (done) { ev.preventDefault(); }
	});

	/* ---------- playing ---------- */
	function togglePlay() {
		if (NP.playing) { NP.stop(); return; }
		var from = NE.input ? null : NE.sel ? (NE.sel.type === 'item' ? NM.indexOf(NE.score, NE.sel.a.bi, NE.sel.a.ii, NE.sel.a.v) : NM.indexOf(NE.score, NE.sel.a, 0, 1)) : null;
		if (!NP.play(NE.score, from)) { NE.say('This browser can\'t play sound'); return; }
		NE.say('Playing (Space stops). A plain synth bass, an octave below written, as a bass sounds');
		refreshRibbon();
	}
	NP.onTick = function (i) { if (i !== ui.playing) { ui.playing = i; refreshOverlay(); if (i >= 0 && ui.byI[i]) { var el = sysEl(ui.byI[i].sys); var rb = el && el.getBoundingClientRect(), db = $('desk').getBoundingClientRect(); if (rb && (rb.bottom > db.bottom || rb.top < db.top)) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } } } };
	NP.onStop = function () { ui.playing = -1; refreshOverlay(); refreshRibbon(); };

	/* ---------- zoom and theme ---------- */
	function zoom(dir) {
		var steps = [0.5, 0.6, 0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5];
		if (dir === 0) { ui.zoom = 1; }
		else { var k = 0; while (k < steps.length - 1 && steps[k] < ui.zoom - 1e-6) { k++; } if (dir > 0) { k = steps[k] > ui.zoom + 1e-6 ? k : Math.min(steps.length - 1, k + 1); } else { k = steps[k] < ui.zoom - 1e-6 ? k : Math.max(0, k - 1); } ui.zoom = steps[k]; }
		var w = Math.round(210 * PX_PER_MM * ui.zoom);
		$('pages').querySelectorAll('.nt-page').forEach(function (p) { p.style.width = w + 'px'; });
		try { localStorage.setItem('lbs-notate.zoom', ui.zoom); } catch (e) { /* private window */ }
		refreshStatus();
	}
	function fitWidth() {
		var avail = $('desk').clientWidth - (isTouch() ? 24 : 64);
		ui.zoom = Math.max(0.5, Math.min(2.5, Math.round(avail / (210 * PX_PER_MM) * 20) / 20));
		zoom(NaN);
	}
	function toggleTheme() {
		var light = document.documentElement.classList.toggle('theme-light');
		try { localStorage.setItem('lbs-notate.theme', light ? 'light' : 'dark'); } catch (e) { /* private window */ }
		document.querySelector('meta[name="theme-color"]').content = light ? '#F3EFE7' : '#090909';
		refreshRibbon();
	}

	/* ---------- files ---------- */
	function confirmDiscard(go) {
		if (!NE.dirty) { go(); return; }
		dialog('Save the changes first?', '<p><b>' + esc(pretty(NE.score.meta.title)) + '</b> has changes that are not saved to a file' + (NE.file && NE.file.name ? ' (' + esc(NE.file.name) + ')' : '') + '.</p>' +
			'<p class="hint"><b>Save first</b> saves it to its file' + (NE.file && NE.file.cloud ? ' in Nextcloud' : '') + ', then goes on. <b>Don\'t save</b> goes on without saving to a file: the score as it is now stays in <b>File: Recent</b> in this browser, to open again. <b>Cancel</b> goes back to it.</p>', [
			{ label: 'Cancel', quiet: true },
			{ label: 'Don\'t save', quiet: true, act: function () { NIO.remember(NE.score, NE.file.name, NE.file); go(); } },
			{ label: 'Save first', act: function () { doSave(false).then(function () { if (!NE.dirty) { go(); } }); } }]);
	}
	function doSave(as) {
		if (!as && NE.file && NE.file.cloud && root.NCL && NCL.on()) { return cloudSave(false); }
		if (!root.showSaveFilePicker && NIO.canShareFiles() && isTouch()) { dlgShare('score'); return Promise.resolve(); }
		return NIO.save(NE.score, NE.file, as).then(function (f) { NE.file = f; NE.dirty = false; NIO.autosave(NE.score, NE.file, false); NE.say('Saved as ' + f.name); refreshStatus(); }, function (err) { if (err && err.name !== 'AbortError') { NE.say('Not saved: ' + err.message); } });
	}
	function doOpen() {
		confirmDiscard(function () {
			NIO.open().then(function (o) {
				NE.load(o.score, o.file); NIO.remember(o.score, o.file.name, o.file); fitWidth();
				var probs = NM.audit(o.score);
				NE.say('Opened ' + o.file.name + (probs.length ? '. ' + probs.length + (probs.length > 1 ? ' things need' : ' thing needs') + ' a look: ' + probs[0] : ''));
			}, function (err) { if (err && err.name !== 'AbortError' && err.message !== 'No file') { NE.say('Not opened: ' + err.message); } });
		});
	}
	/* ---------- Nextcloud (Jack's own login: cloud.js) ---------- */
	function cloudOpen() {
		NE.say('Looking in your NOTATE folder…');
		NCL.list().then(function (o) {
			var files = o.files.filter(function (f) { return /\.lbsn$/i.test(f.name); });
			dialog('Open from Nextcloud', files.length ? '<ul class="nt-recent">' + files.map(function (f, k) { return '<li><button type="button" data-c="' + k + '">' + esc(f.name.replace(/\.lbsn$/i, '')) + '<small>' + esc(f.name) + (f.modified ? ' · ' + new Date(f.modified * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '') + '</small></button></li>'; }).join('') + '</ul>' :
				'<p>There are no scores in ' + esc(o.folder) + ' yet. <b>File: Nextcloud: Save</b> puts the score you have open there.</p>', [{ label: 'Close', quiet: true }], 'Your NOTATE folder, ' + o.folder + ', newest first.');
			$('dialog').querySelectorAll('[data-c]').forEach(function (b) { b.addEventListener('click', function () {
				var f = files[+b.dataset.c]; $('dialog').close();
				confirmDiscard(function () { cloudLoad(f.name); });
			}); });
			NE.say('');
		}, function (err) { NE.say('Nextcloud: ' + err.message); });
	}
	function cloudLoad(name) {
		NE.say('Opening ' + name + '…');
		return NCL.get(name).then(function (o) {
			var sc; try { sc = NM.check(JSON.parse(o.text)); } catch (e) { NE.say(name + ' isn\'t a NOTATE score'); return; }
			var file = { name: o.name, handle: null, cloud: true, etag: o.etag };
			NE.load(sc, file); NIO.autosave(NE.score, NE.file, false); NIO.remember(sc, o.name, file); fitWidth();
			var probs = NM.audit(sc);
			NE.say('Opened ' + o.name + ' from Nextcloud' + (probs.length ? '. ' + probs[0] : ''));
		}, function (err) { NE.say('Not opened: ' + err.message); });
	}
	/* Save to the folder. A score from the folder goes back to its own file, unless it has changed
	   there since (another device): then it asks. A new one is given a name first. */
	function cloudSave(as) {
		if (as || !NE.file.cloud) {
			return new Promise(function (resolve) {
				dialog(as ? 'Save to Nextcloud as' : 'Save to Nextcloud', '<label for="f-cn">File name</label><input id="f-cn" type="text" value="' + esc(NCL.nameFor(NE.score, as ? null : NE.file).replace(/\.lbsn$/i, '')) + '"><p class="hint">It goes in your NOTATE folder as a .lbsn file. Open it on another device with <b>File: Nextcloud: Open</b>.</p>', [
					{ label: 'Cancel', quiet: true, act: function () { resolve(); } },
					{ label: 'Save', act: function () {
						var n = NIO.safeName(val('f-cn').replace(/\.lbsn$/i, '')); if (!n) { return false; }
						cloudPut(n + '.lbsn', '', false).then(resolve, resolve);
					} }]);
				setTimeout(function () { var i = document.getElementById('f-cn'); if (i) { i.select(); } }, 30);
			});
		}
		return cloudPut(NE.file.name, NE.file.etag || '', false);
	}
	function cloudPut(name, base, force) {
		var S = NE.score, text = JSON.stringify(S, null, 1);
		NE.say('Saving ' + name + ' to Nextcloud…');
		return NCL.put(name, text, base, force).then(function (o) {
			if (NE.score !== S) { return; }
			NE.file = { name: o.name, handle: null, cloud: true, etag: o.etag }; NE.dirty = false;
			NIO.autosave(S, NE.file, false); NIO.remember(S, o.name, NE.file);
			NE.say('Saved to Nextcloud as ' + o.name); refreshStatus();
		}, function (err) {
			if (err.exists) {
				dialog('Replace ' + name + '?', '<p>There is already a score called <b>' + esc(name) + '</b> in your NOTATE folder' + whenWas(err.modified) + '.</p><p class="hint"><b>Replace it</b> puts this score in its place. <b>Cancel</b> keeps it, so you can choose another name with <b>Nextcloud: Save as</b>.</p>', [
					{ label: 'Cancel', quiet: true }, { label: 'Replace it', act: function () { cloudPut(name, '', true); } }]);
			} else if (err.conflict) {
				dialog('Changed on another device', '<p><b>' + esc(name) + '</b> has been saved to Nextcloud from somewhere else' + whenWas(err.modified) + ' since you opened it here.</p><p class="hint"><b>Save as a copy</b> keeps both: this one under a new name. <b>Open theirs</b> puts this aside (it stays in File: Recent) and opens the other one. <b>Save over it</b> replaces the other one with this.</p>', [
					{ label: 'Cancel', quiet: true },
					{ label: 'Open theirs', quiet: true, act: function () { NIO.remember(S, null); cloudLoad(name); } },
					{ label: 'Save over it', quiet: true, act: function () { cloudPut(name, '', true); } },
					{ label: 'Save as a copy', act: function () { cloudPut(name.replace(/\.lbsn$/i, '') + ' (' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ').lbsn', '', false); } }]);
			} else { NE.say('Not saved to Nextcloud: ' + err.message + '. Your changes are still kept in this browser.'); }
		});
	}
	function whenWas(t) { return t ? ' (' + new Date(t * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) + ')' : ''; }
	/* The collection: Nextcloud's exercises come in (one with the same id is replaced), then the
	   lot goes back, so each device ends with everything either had. */
	function cloudCollection(again) {
		NE.say('Bringing in your collection from Nextcloud…');
		NCL.get(NCL.COLLECTION).then(function (o) { return o; }, function (err) { if (err.status === 404) { return { text: null, etag: '' }; } throw err; }).then(function (o) {
			var n = o.text ? NPX.importText(o.text) : 0;
			return NCL.put(NCL.COLLECTION, NPX.exportText(), o.etag, false).then(function () {
				var all = NPX.mine().length;
				NE.say('Collection in step with Nextcloud: ' + all + (all === 1 ? ' exercise' : ' exercises') + (n ? ' (' + n + ' from Nextcloud)' : ''));
				if ($('dialog').open && $('dialog').querySelector('.nt-px-list')) { $('dialog').close(); dlgCollection(); }
			});
		}).catch(function (err) {
			if ((err.conflict || err.exists) && !again) { cloudCollection(true); return; } // saved from elsewhere just now: once more
			NE.say('Collection not in step with Nextcloud: ' + err.message);
		});
	}
	function doPrint() { NE.deselect(); if (NE.input || NE.reinput) { NE.stopInput(); NE.deselect(); } setTimeout(function () { root.print(); }, 60); }
	/* The PDF is named after the score: the browser takes the window's title. */
	var titleBefore = null;
	window.addEventListener('beforeprint', function () { titleBefore = document.title; document.title = NIO.safeName(NE.score.meta.title); });
	window.addEventListener('afterprint', function () { if (titleBefore != null) { document.title = titleBefore; titleBefore = null; } });
	function doMusicXML() {
		if (isTouch() && NIO.canShareFiles()) { dlgShare('xml'); return; } NIO.download(NIO.safeName(NE.score.meta.title) + '.musicxml', NIO.musicXML(NE.score), 'application/vnd.recordare.musicxml+xml'); NE.say('Saved as MusicXML: the notes, marks, strings and frets, for another notation program'); }
	function doPictures(kind) {
		if (!ui.layout) { return; }
		if (kind === 'png' && isTouch() && NIO.canShareFiles()) { dlgShare('png'); return; }
		var base = NIO.safeName(NE.score.meta.title), n = ui.layout.pages.length;
		var chain = Promise.resolve();
		ui.layout.pages.forEach(function (p, k) {
			var name = base + (n > 1 ? ' p' + (k + 1) : '') + '.' + kind;
			chain = chain.then(function () {
				if (kind === 'svg') { NIO.download(name, NIO.pageSVG(p.svg), 'image/svg+xml'); return new Promise(function (r) { setTimeout(r, 250); }); }
				return NIO.pagePNG(p.svg, 300).then(function (b) { NIO.download(name, b); });
			});
		});
		chain.then(function () { NE.say((n > 1 ? n + ' pages' : 'The page') + ' saved as ' + kind.toUpperCase()); }, function (err) { NE.say('Not saved: ' + err.message); });
	}

	/* Sharing (iPad): the files are made first, then the Share button hands them to the share sheet,
	   which wants a tap of its own. Save to Files reaches iCloud Drive, the iPad and the Nextcloud app. */
	function dlgShare(kind) {
		var base = NIO.safeName(NE.score.meta.title);
		var make = kind === 'score' ? Promise.resolve([new File([JSON.stringify(NE.score, null, 1)], base + '.lbsn', { type: 'application/json' })])
			: kind === 'xml' ? Promise.resolve([new File([NIO.musicXML(NE.score)], base + '.musicxml', { type: 'application/xml' })])
			: Promise.all(ui.layout.pages.map(function (p, k) { return NIO.pagePNG(p.svg, 200).then(function (b) { return new File([b], base + (ui.layout.pages.length > 1 ? ' p' + (k + 1) : '') + '.png', { type: 'image/png' }); }); }));
		dialog('Share', '<p id="f-share">Getting ' + (kind === 'png' ? 'the pages' : 'the file') + ' ready…</p>', [{ label: 'Close', quiet: true }, { label: 'Share', act: function () {
			if (!ui.shareFiles) { return false; }
			NIO.share(ui.shareFiles, NE.score.meta.title).then(function () {
				if (kind === 'score') { NE.dirty = false; NE.file = { name: base + '.lbsn', handle: null }; NIO.autosave(NE.score, NE.file, false); refreshStatus(); }
				NE.say('Shared');
			}, function (err) { if (err && err.name !== 'AbortError') { NE.say('Not shared: ' + err.message); } });
		} }]);
		ui.shareFiles = null;
		make.then(function (files) { ui.shareFiles = files; var el = document.getElementById('f-share'); if (el) { el.textContent = files.map(function (f) { return f.name; }).join(', ') + ': ready. Share, then choose Save to Files, AirDrop or Mail.'; } },
			function (err) { var el = document.getElementById('f-share'); if (el) { el.textContent = 'That could not be made: ' + err.message; } });
	}

	/* ---------- dialogs ---------- */
	var dialogGen = 0;
	function dialog(title, body, buttons, lead) {
		var d = $('dialog'), gen = ++dialogGen;
		d.innerHTML = '<form method="dialog"><div class="hd"><h1>' + esc(title) + '</h1>' + (lead ? '<p>' + lead + '</p>' : '') + '</div><div class="bd">' + body + '</div><div class="ft">' +
			buttons.map(function (b, k) { return '<button type="' + (b.submit ? 'submit' : 'button') + '" class="' + (b.quiet ? 'nt-quiet' : 'nt-action') + '" data-d="' + k + '">' + esc(b.label) + '</button>'; }).join('') + '</div></form>';
		d.querySelectorAll('[data-d]').forEach(function (el) {
			el.addEventListener('click', function (ev) {
				ev.preventDefault();
				var b = buttons[+el.dataset.d];
				var keep = b.act ? b.act(d) === false : false;
				// a button whose act opened another box (New after Don't save, say) leaves that one open
				if (gen !== dialogGen) { return; }
				if (!keep) { d.close(); focusDesk(); }
			});
		});
		d.addEventListener('close', function () { focusDesk(); }, { once: true });
		d.showModal();
		var first = d.querySelector('input,select,textarea'); if (first) { first.focus(); if (first.select) { first.select(); } }
		return d;
	}
	function keyOptions(fifths, mode) {
		var out = '';
		for (var f = -7; f <= 7; f++) { out += '<option value="' + f + '"' + (f === fifths ? ' selected' : '') + '>' + RDM.keyName(f, 'major') + ' / ' + RDM.keyName(f, 'minor') + (f ? ' (' + Math.abs(f) + (f > 0 ? '♯' : '♭') + ')' : '') + '</option>'; }
		return out;
	}
	var TIMES = ['2/4', '3/4', '4/4', '5/4', '6/4', '2/2', '3/8', '5/8', '6/8', '7/8', '9/8', '12/8'];
	function setupFields(s, isNew) {
		return '<div class="grid2">' +
			'<label for="f-strings">Instrument</label><select id="f-strings"' + (s.setup.clef === 'grand' ? ' disabled' : '') + '>' + [4, 5, 6].map(function (n) { return '<option value="' + n + '"' + (s.setup.strings === n ? ' selected' : '') + '>' + n + '-string bass (' + NM.TUNINGS[n].map(function (p) { return RDM.parse(p).L; }).join(' ') + ')</option>'; }).join('') + '</select>' +
			'<label for="f-frets">Frets</label><select id="f-frets"' + (s.setup.clef === 'grand' ? ' disabled' : '') + '>' + [20, 21, 22, 24].map(function (n) { return '<option' + ((s.setup.frets || 24) === n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select>' +
			'<label for="f-clef">Clef</label><select id="f-clef"><option value="bass"' + (s.setup.clef === 'bass' ? ' selected' : '') + '>Bass clef (written an octave above sounding)</option><option value="grand"' + (s.setup.clef === 'grand' ? ' selected' : '') + '>Grand staff: piano, as written, 88 keys (no TAB)</option><option value="treble"' + (s.setup.clef === 'treble' ? ' selected' : '') + '>Treble clef (no TAB)</option></select>' +
			'<label for="f-key">Key signature</label><select id="f-key">' + keyOptions(s.setup.key) + '</select>' +
			'<label for="f-mode">Major or minor</label><select id="f-mode"><option value="major"' + (s.setup.mode !== 'minor' ? ' selected' : '') + '>Major</option><option value="minor"' + (s.setup.mode === 'minor' ? ' selected' : '') + '>Minor</option></select>' +
			'<label for="f-time">Time signature</label><select id="f-time">' + TIMES.map(function (t) { return '<option' + (s.setup.time === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
			(isNew ? '<label for="f-bars">Bars</label><input id="f-bars" type="number" min="1" max="400" value="16">' +
				'<label for="f-pickup">Pickup</label><select id="f-pickup"><option value="0">None</option><option value="240">A quaver</option><option value="480">A crotchet</option><option value="960">Two crotchets</option><option value="1440">Three crotchets</option></select>' +
				'<label for="f-bpl">Bars per line</label><select id="f-bpl"><option value="0">Auto</option><option value="2">2</option><option value="3">3</option><option value="4" selected>4</option><option value="5">5</option><option value="6">6</option><option value="8">8</option></select>' +
				'<label for="f-tab">TAB</label><label class="check"><input id="f-tab" type="checkbox" checked> TAB under the staff (Shift+T hides it later)</label>' : '') +
			'</div>';
	}
	function infoFields(m) {
		return '<div class="grid2">' +
			'<label for="f-title">Title</label><input id="f-title" type="text" value="' + esc(m.title) + '">' +
			'<label for="f-subtitle">Subtitle</label><input id="f-subtitle" type="text" value="' + esc(m.subtitle) + '" placeholder="Given bass no. 12, or a study\'s source">' +
			'<label for="f-composer">Composer</label><input id="f-composer" type="text" value="' + esc(m.composer) + '" placeholder="Paul Vidal">' +
			'<label for="f-copyist">Under the composer</label><input id="f-copyist" type="text" value="' + esc(m.copyist) + '" placeholder="Copied by Jack Elliot">' +
			'<label for="f-tempo">Tempo (bpm)</label><input id="f-tempo" type="number" min="0" max="320" value="' + (m.tempo || '') + '" placeholder="None">' +
			'<label for="f-style">Tempo words</label><input id="f-style" type="text" value="' + esc(m.style) + '" placeholder="Andante, Slow swing">' +
			'</div>';
	}
	function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
	/* A piano has no strings, frets or TAB: those fields rest while the grand staff is chosen. */
	document.addEventListener('change', function (ev) {
		if (!ev.target || ev.target.id !== 'f-clef') { return; }
		var grand = ev.target.value === 'grand';
		['f-strings', 'f-frets', 'f-tab'].forEach(function (id) { var e = document.getElementById(id); if (e) { e.disabled = grand || (id === 'f-tab' && ev.target.value !== 'bass'); } });
	});
	function readInfo() { return { title: val('f-title').trim() || 'Untitled', subtitle: val('f-subtitle').trim(), composer: val('f-composer').trim(), copyist: val('f-copyist').trim(), tempo: +val('f-tempo') || null, style: val('f-style').trim() }; }
	function readSetup() { return { strings: +val('f-strings'), frets: +val('f-frets') || 24, clef: val('f-clef'), key: +val('f-key'), mode: val('f-mode'), time: val('f-time') }; }
	function dlgNew() {
		confirmDiscard(function () {
			var s = NM.newScore({});
			dialog('New score', infoFields(s.meta) + '<hr style="border:0;border-top:1px solid var(--rule);margin:16px 0">' + setupFields(s, true), [
				{ label: 'Cancel', quiet: true },
				{ label: 'Make the score', act: function () {
					var st = readSetup(), pu = +val('f-pickup') || 0;
					var sc = NM.newScore({ bars: Math.max(1, Math.min(400, +val('f-bars') || 16)) + (pu ? 1 : 0), strings: st.strings, frets: st.frets, clef: st.clef, key: st.key, mode: st.mode, time: st.time, tab: document.getElementById('f-tab').checked && st.clef === 'bass', barsPerSystem: +val('f-bpl'), pickup: pu < NM.nominalLen({ setup: st, bars: [{}] }, 0) ? pu : 0 });
					Object.assign(sc.meta, readInfo());
					NE.load(sc); fitWidth(); NE.startInput(); NE.say('Note input is on: choose a length (1 to 6) and type the note names');
				} }]);
		});
	}
	function dlgInfo() {
		dialog('Score info', infoFields(NE.score.meta), [{ label: 'Cancel', quiet: true }, { label: 'Done', act: function () { NE.setMeta(readInfo()); } }]);
	}
	function dlgSetup() {
		dialog('Instrument, key and time', setupFields(NE.score, false), [{ label: 'Cancel', quiet: true }, { label: 'Done', act: function () { var r = NE.setSetup(readSetup()); if (r === false) { return false; } } }],
			'A new key keeps every note where it is and changes the signature. A new time signature rebars the music: every note is written again, tied over the new barlines where it has to be, and repeats and marks keep their moment in the music.');
	}
	/* A key or time change from the chosen bar. */
	function dlgChange(kind) {
		var bars = NE.selectedBars(); if (!bars.length) { NE.say('Choose the bar the change starts at'); return; }
		var bi = bars[0], S = NE.score;
		var body = kind === 'key' ? '<div class="grid2"><label for="f-ck">New key</label><select id="f-ck">' + keyOptions(NM.keyAt(S, bi)) + '</select></div>'
			: '<div class="grid2"><label for="f-ct">New time</label><select id="f-ct">' + TIMES.map(function (t) { return '<option' + (NM.timeAt(S, bi) === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>';
		dialog(kind === 'key' ? 'Key change' : 'Time change', body, [
			{ label: 'Cancel', quiet: true },
			bi > 0 && (kind === 'key' ? S.bars[bi].key != null : S.bars[bi].time) ? { label: 'Take it away', quiet: true, act: function () { if (kind === 'key') { NE.keyChange(bi, null); } else { NE.timeChange(bi, null); } } } : null,
			{ label: 'Done', act: function () { if (kind === 'key') { NE.keyChange(bi, +val('f-ck')); } else { NE.timeChange(bi, val('f-ct')); } } }].filter(Boolean),
			(bi === 0 ? 'At the first bar this changes the score\'s own ' + kind + '.' : 'From ' + (bi === 0 ? 'the pickup' : 'bar ' + NM.barNumber(S, bi)) + ' on.') + (kind === 'time' ? ' The music after it is rebarred, tied over the new barlines where it has to be.' : ' The notes stay as they are; the signature changes.'));
	}
	function dlgPickup() {
		dialog('Pickup', '<div class="grid2"><label for="f-pu">The first bar</label><select id="f-pu">' + pickupOptions() + '</select></div>', [
			{ label: 'Cancel', quiet: true }, { label: 'Done', act: function () { NE.setPickup(+val('f-pu')); } }],
			'A pickup (an upbeat) is a short first bar; the next bar is bar 1. Its notes sit at the end of the bar. Choosing a pickup for a score without one adds the bar in front.');
	}
	var IVS = [['m2', 'Semitone'], ['M2', 'Tone'], ['m3', 'Minor third'], ['M3', 'Major third'], ['P4', 'Fourth'], ['A4', 'Tritone (augmented fourth)'], ['d5', 'Tritone (diminished fifth)'], ['P5', 'Fifth'], ['m6', 'Minor sixth'], ['M6', 'Major sixth'], ['m7', 'Minor seventh'], ['M7', 'Major seventh'], ['P8', 'Octave']];
	function dlgTranspose() {
		var bars = NE.selectedBars(), S = NE.score;
		dialog('Transpose', '<div class="grid2"><label for="f-iv">By</label><select id="f-iv">' + IVS.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') + '</select>' +
			'<label for="f-dir">Which way</label><select id="f-dir"><option value="up">Up</option><option value="down">Down</option></select>' +
			'<label for="f-what">What</label><select id="f-what"><option value="all">The whole score (the key changes too)</option>' + (bars.length ? '<option value="sel" selected>Bars ' + NM.barNumber(S, bars[0]) + ' to ' + NM.barNumber(S, bars[bars.length - 1]) + ' (the key stays)</option>' : '') + '</select></div>', [
			{ label: 'Cancel', quiet: true }, { label: 'Transpose', act: function () { NE.transposeBy(val('f-iv'), val('f-dir') === 'down', val('f-what') !== 'sel'); } }],
			'Each note moves by the interval and is spelled for it (up a tone from F♯ is G♯). Chord symbols move too. Strings chosen by hand go back to automatic.');
	}
	function dlgRecent() {
		NIO.recent().then(showRecent);
	}
	function showRecent(list) {
		dialog('Recent scores', list.length ? '<ul class="nt-recent">' + list.map(function (r, k) { return '<li><button type="button" data-r="' + k + '">' + esc(pretty(r.title)) + '<small>' + esc(r.name ? (r.cloud ? 'Nextcloud: ' : '') + r.name : 'kept in this browser') + ' · ' + new Date(r.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) + '</small></button></li>'; }).join('') + '</ul>' : '<p>Nothing yet. Scores you open or save appear here.</p>', [{ label: 'Close', quiet: true }]);
		$('dialog').querySelectorAll('[data-r]').forEach(function (b) { b.addEventListener('click', function () {
			var r = list[+b.dataset.r]; $('dialog').close();
			confirmDiscard(function () { var sc = NM.check(NM.clone(r.score)); NIO.handleFor(sc.id).then(function (h) { NE.load(sc, r.cloud ? { name: r.name, handle: null, cloud: true, etag: r.cloud.etag } : { name: r.name, handle: h || null }); fitWidth(); }); });
		}); });
	}
	function dlgReadOut() {
		var f = NIO.readFigure(NE.score);
		dialog('For Read', '<p>The music as Read\'s notation string. Paste it into a figure in Read\'s Guide (or anything else that uses Read\'s engraver).</p>' + (f.left.length ? '<p class="nt-warn">Read\'s figures don\'t have ' + esc(f.left.join(', ')) + ' yet, so they are left out.</p>' : '') + '<label>Notation string</label><textarea id="f-src" readonly>' + esc(f.src) + '</textarea><label>Figure settings</label><textarea id="f-spec" readonly style="min-height:90px">' + esc(JSON.stringify(f.spec, null, 1)) + '</textarea>', [
			{ label: 'Close', quiet: true },
			{ label: 'Copy the figure', act: function () { copyText(JSON.stringify(f.spec)); return false; } },
			{ label: 'Copy the string', act: function () { copyText(f.src); return false; } }]);
	}
	function copyText(s) { if (navigator.clipboard) { navigator.clipboard.writeText(s).then(function () { NE.say('Copied'); }, function () { NE.say('Select the text and copy it with Ctrl+C'); }); } }
	function dlgReadIn() {
		dialog('From Read', '<p>Paste a notation string from Read (for example <code>E2/q G2/q A2/h | ...</code>). It replaces the music in this score, in its key and time; Ctrl+Z puts it back.</p><textarea id="f-in" placeholder="E2/8 E3/8 r/8 E2/8 G2/q A2/q |"></textarea><p id="f-err" class="nt-warn"></p>', [
			{ label: 'Cancel', quiet: true },
			{ label: 'Bring it in', act: function () {
				var src = val('f-in').trim(); if (!src) { return false; }
				var bars;
				try { bars = NM.fromNotation(src, NE.score); } catch (err) { document.getElementById('f-err').textContent = err.message; return false; }
				NE.edit(function () { NE.score.bars = bars; }, 'From Read');
				var probs = NM.audit(NE.score); NE.say(probs.length ? probs[0] : 'Brought in ' + bars.length + ' bars');
			} }]);
	}
	function dlgGroove() {
		var g = NIO.groove(NE.score);
		dialog('For worksheets', '<p>A groove file for the leith-bass-worksheets skill: <code>groove.js</code> engraves it with LilyPond for a printed worksheet or session note. Strings and frets are as the TAB shows them.</p>' +
			(g.warnings.length ? '<p class="nt-warn">Left out, because a worksheet groove can\'t draw them yet:</p><ul>' + g.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '<p>Everything in the score goes across.</p>') +
			'<textarea readonly>' + esc(JSON.stringify(g.json, null, 1)) + '</textarea>', [
			{ label: 'Close', quiet: true },
			{ label: 'Save the file', act: function () { NIO.download(NIO.safeName(NE.score.meta.title) + '.groove.json', JSON.stringify(g.json, null, 2), 'application/json'); return false; } }]);
	}
	function dlgAbout() {
		dialog('About NOTATE', '<p>Leith Bass Space NOTATE writes bass notation and TAB in the house style, for clean copies of studies, session material and anything to send to another player.</p>' +
			'<p>The music is drawn by the same engraver as the Read room (Read 1.14.0), in Bravura\'s symbols, so a page from here and a figure in the app look like one hand. Bravura is © Steinberg Media Technologies, under the SIL Open Font License; Oswald, Inter and DejaVu Sans Mono are under their own open licences (see the fonts folder).</p>' +
			'<p>Version ' + VERSION + ' · desktop. Scores are kept in this browser as you work and saved as .lbsn files.</p>', [{ label: 'Close' }]);
	}
	/* Help: the partimento workflow, from a new given bass to a checked realisation. */
	function dlgSaveGuide() {
		var cloud = root.NCL && NCL.on(), apple = !root.showSaveFilePicker && NIO.canShareFiles() && isTouch();
		var sec = function (title, items) { return '<h3 class="nt-keys">' + title + '</h3><ul class="nt-guide">' + items.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ul>'; };
		var body =
			'<p>NOTATE keeps your work in two places: a <b>copy in this browser</b>, kept as you go, and a <b>file</b>, when you save. The bottom right of the window always says which: a file name, or <b>not saved to a file</b>, with <b>changed</b> when there are changes the file doesn\'t have yet.</p>' +
			sec('Kept as you go', [
				'Every change is kept in this browser straight away. Close the window or reload, and the score is back as you left it, changes and all.',
				'<b>File: Recent</b> lists the last 12 scores you opened, saved or put aside, in this browser. Choose one to carry on with it.',
				'The browser\'s copy is not a backup. Clearing the browser\'s data, a private window, or another browser or device won\'t have it. Save to a file for anything you want to keep.']) +
			sec('Saving to a file', [
				'<b>Save</b> (<kbd>Ctrl</kbd>+<kbd>S</kbd>) and <b>Save as</b> (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>) write a <b>.lbsn</b> file: the score itself, which any copy of NOTATE opens.',
				'<b>Chrome and Edge</b> on a computer ask where the first time, then Save writes over that same file. Save as starts a new one.',
				'<b>Safari and Firefox</b> on a computer can\'t write back to a file: each Save downloads a new copy to Downloads (score.lbsn, then score (1).lbsn and so on). Keep the newest.',
				'<b>On an iPad</b>, Save opens the share sheet: <b>Save to Files</b> puts it on the iPad, in iCloud Drive or in the Nextcloud app\'s folders.' + (apple ? ' (That is how this device saves.)' : ''),
				'<b>File: Open</b> (<kbd>Ctrl</kbd>+<kbd>O</kbd>) opens a .lbsn file. <b>PDF</b>, <b>SVG</b>, <b>PNG</b> and <b>MusicXML</b> are copies to print or send on: they don\'t open again as a score.']) +
			sec('New, Open and unsaved changes', [
				'<b>File: New</b> and <b>Open</b> (and the examples, Recent and the collection) replace the score on screen. If it has changes not saved to a file, NOTATE asks first:',
				'<b>Save first</b> saves it, then goes on. <b>Don\'t save</b> goes on without saving to a file: the score as it was stays in <b>File: Recent</b>, so nothing is lost until it drops off the list. <b>Cancel</b> goes back to it.',
				'A score with nothing unsaved (just saved, or just opened) is replaced without asking.']) +
			(cloud ? sec('Nextcloud (yours alone)', [
				'<b>File: Nextcloud: Save</b> puts the score in your NOTATE folder in Nextcloud. From then on <kbd>Ctrl</kbd>+<kbd>S</kbd> saves it there, and the bottom right says <b>Nextcloud:</b> and its name.',
				'<b>File: Nextcloud: Open</b>, on any device signed in to leithbass.space as you, lists the folder, newest first.',
				'If the same score was saved from another device after you opened it here, Save asks: keep both (<b>Save as a copy</b>), <b>Open theirs</b>, or <b>Save over it</b>. Nothing is overwritten without asking.',
				'Offline, it is still kept in this browser: save to Nextcloud when you are back online.',
				'<b>Partimento: Collection: Nextcloud</b> brings in the exercises kept there and sends back everything this browser has, so each device ends up with them all. Do it on each device after adding exercises. (An exercise you forget on one device comes back from Nextcloud unless you forget it everywhere.)']) : '') +
			sec('The partimento collection', [
				'Your own exercises (<b>Partimento: Save as exercise</b>, or imported) are kept in this browser, apart from scores. <b>Export mine</b> writes them to a file; <b>Import</b> brings a file of them into another browser.']);
		dialog('Saving and where your work is kept', body, [{ label: 'Close' }]);
	}
	function dlgPxGuide() {
		var K = function (k) { return k.split(' ').map(function (x) { return /^[A-Z0-9↑↓←→+]|^Ctrl|^Alt|^Shift|^Space|^Esc|^Enter/.test(x) && x.length < 18 ? '<kbd>' + esc(x) + '</kbd>' : esc(x); }).join(' '); };
		var sec = function (title, steps) { return '<h3 class="nt-keys">' + title + '</h3><ol class="nt-guide">' + steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>'; };
		var body =
			'<p>A partimento is a given bass (or melody) that you figure and realise in four parts. NOTATE keeps given basses in a <b>collection</b>, opens one on a grand staff with the bass in place, and checks your realisation against the rules of voice leading as you write.</p>' +
			sec('1 · Make a new given bass', [
				'<b>File: New</b>, then <b>Instrument, key, time</b>: the key and time signature. Leave the clef as <b>bass clef</b> (or choose the <b>grand staff</b>, and write the bass on the bass staff).',
				'Write the bass: press ' + K('N') + ' for note input, choose a length (' + K('4') + ' a crotchet, ' + K('5') + ' a minim, ' + K('6') + ' a semibreve), then type the letters ' + K('A') + ' to ' + K('G') + ' (' + K('Ctrl+↑') + ' ' + K('Ctrl+↓') + ' move a note an octave). ' + K('Esc') + ' ends note input.',
				'Add figures if it is a figured bass: click the first note, press ' + K('Ctrl+Alt+F') + ', type the figure (<b>6</b>, <b>6/4</b>, <b>7</b>, <b>♯</b>, <b>+6/3</b>) and ' + K('Space') + ' for the next note; ' + K('Enter') + ' to finish. A comma shares a held note between figures (<b>6/4, 5/3</b>); <b>@</b> puts one on a beat (<b>6/4@3</b>).',
				'<b>Partimento: Save as exercise</b>. Give it a title and a source, set <b>Given</b> to <b>The bass</b> and choose the <b>parameters</b> (root position only, first inversion only, second inversion only, or all). It goes into your collection with the bass and its figures only: the score you wrote it in is untouched.'
			]) +
			sec('2 · Open a given bass from the collection', [
				'<b>Partimento: Collection</b>. NOTATE\'s own exercises are at the top; yours are under their source. <b>Import…</b> adds a file of exercises (the Vidal triads, say); <b>Export mine</b> saves yours as a file, to keep or to open in another browser. Your collection lives in this browser until you export it.',
				'Choose one. It opens on a grand staff: the given bass in <b>voice 4</b> on the bass staff, the treble staff empty, and the exercise\'s notes in the inspector.'
			]) +
			sec('3 · Study it first', [
				'<b>Key and chords</b> shows the key\'s chords spelled on each degree (in minor, V and vii° with the raised leading note). Try spelling them yourself first.',
				'<b>Options</b> writes under each bass note the chords it could belong to, under the parameters. Write your own choices on paper first if you like, then compare.',
				'The parameter buttons change what is allowed (and what the checker expects).'
			]) +
			sec('4 · Realise it yourself, in four parts', [
				'Press ' + K('N') + ' for note input. The parts: <b>soprano</b> voice 1, <b>alto</b> voice 2 (treble staff), <b>tenor</b> voice 3 (bass staff), and the given <b>bass</b> in voice 4. Choose a voice with ' + K('Ctrl+Alt+1') + ' ' + K('Ctrl+Alt+2') + ' ' + K('Ctrl+Alt+3') + ' (⌘⌥ on a Mac), or the Voice buttons in the Note input tab.',
				'Write one part at a time through the whole exercise. With note input off: choose the part\'s voice (' + K('Ctrl+Alt+1') + ' for the soprano), click the bass\'s first note, and press ' + K('N') + '. Writing starts at that note, in that voice. Choose the length (' + K('5') + ' a minim, say) and type the letters, one note per bass note: each lands as near as it can to the note before (' + K('Ctrl+↑') + ' ' + K('Ctrl+↓') + ' move the note just written an octave). ' + K('Esc') + ', then do the same for the next part.',
				'Or with the mouse: in note input, a click on the staff writes a note at that pitch. On the treble staff it writes in voice 1 (or 2, if you are writing the alto); on the bass staff, in voice 3 (the tenor). Voice 4, the given bass, is left alone unless you choose it.',
				'Or keyboard style: three notes over the bass, all in voice 1. Write the top note, then add the others with ' + K('Shift+A') + ' to ' + K('Shift+G') + ' adds that note above, ' + K('Shift+2') + ' to ' + K('Shift+8') + ' (an interval above), or ' + K('Shift') + '+click on the staff.',
				'A wrong note: click it and type the right letter, or ' + K('↑') + ' ' + K('↓') + ' to move it. ' + K('Ctrl+Z') + ' undoes.'
			]) +
			sec('5 · Check it', [
				'<b>Partimento: Check</b> (' + K('Ctrl+Alt+K') + '). The verdict and the marks appear in the inspector, and the notes they concern are coloured: <b style="color:#E0604F">red</b> a fault against the rules (parallel fifths and octaves, a doubled leading note, a chord that is not the figure\'s…), <b style="color:#E08A4A">orange</b> a point of style, <b style="color:#6E9BD1">blue</b> a better choice there was to make.',
				'Click a mark to choose its notes, put it right, and watch the mark go: it checks again as you write. Check again to stop.',
				'Stuck? <b>Model answer</b> writes a realisation into the voices to compare with yours; ' + K('Ctrl+Z') + ' brings yours back.'
			]) +
			sec('6 · Play it and send it', [
				'<b>Play</b> (' + K('Space') + '): the grand staff plays on a piano, as written. The Play tab\'s Sound buttons choose bass or piano.',
				'<b>Save</b> your realisation (' + K('Ctrl+S') + ') as a .lbsn file. The exercise in the collection stays clean, ready to realise again.',
				'<b>Partimento: Submit</b> gives the verdict and the marks as text to paste into a message, with buttons to save the score and print a PDF, for your teacher to review.'
			]);
		dialog('Partimento: how to', body, [{ label: 'Close' }]);
	}
	function dlgKeys() {
		var K = [
			['Writing notes', [['N', 'Note input on or off (Esc ends it)'], ['I, Ctrl+Shift+I', 'Re-input: new pitches for the notes from the selection on, keeping the rhythm'], ['Alt+Shift+1, Alt+Shift+2', 'The first voice, or a second voice (stems down) on the same staff'], ['Ctrl+Alt+1 to 4', 'A voice by number: on a grand staff 1 and 2 are the treble staff, 3 and 4 the bass. Chosen before N, writing starts at the note chosen, in that voice'], ['1 2 3 4 5 6', 'Length: demisemiquaver, semiquaver, quaver, crotchet, minim, semibreve'], ['.', 'Dot (after the length; a new length starts without it)'], ['A to G', 'A note: the key\'s accidental, in the octave nearest the one before'], ['0', 'A rest of the length chosen, kept as written; out of note input, the note chosen becomes a rest'], ['Enter', 'Tie the note just written to a new one of the same pitch'], ['Shift+A to G', 'Add that note above, to make a chord'], ['Shift+2 to 8', 'Add a 2nd to an octave above'], ['Backspace', 'Back over the last note'], ['Click the staff', 'A note at that pitch (in note input); on a grand staff, in that staff\'s voice'], ['Shift+click the staff', 'Add that pitch to the chord there']]],
			['Changing notes', [['↑ ↓', 'Up or down a semitone'], ['Shift+↑ ↓', 'Up or down a step of the key'], ['Ctrl+↑ ↓', 'Up or down an octave'], ['7 8 9', 'Natural, sharp, flat'], ['Shift+Enter', 'Respell (C♯ and D♭)'], ['Alt+↑ ↓', 'Up or down a string, in TAB'], ['1 to 6 and .', 'With a note chosen: its length'], ['Delete', 'Notes become rests'], ['Alt+Shift+3, 5, 6', 'Make a triplet (or 5 or 6 in the space of 4) from the note']]],
			['Marks', [['Alt+1 2 3 4', 'Accent, staccato, tenuto, pause'], ['S', 'Slur over the selection, or to the next note: a hammer-on or pull-off'], ['/', 'Slide into the next note'], ['X', 'Ghost note'], ['O', 'Harmonic'], ['T, P', 'Thumb, pop'], ['H, Shift+H', 'Crescendo, diminuendo over the selection'], ['Ctrl+K', 'Chord symbol (Space for the next note)'], ['Ctrl+L', 'Text under the note (Tab for the next)'], ['Ctrl+E', 'Dynamic'], ['Ctrl+Shift+E', 'Words above the staff: rit., sim.'], ['Ctrl+Shift+F', 'Fingering (Space for the next note)'], ['Ctrl+Alt+K', 'Check a partimento realisation (Partimento tab)'], ['Ctrl+Alt+F', 'Figured bass: 6, 6/4, 7, ♯ (Space for the next note; a comma shares a held note)'], ['Double click', 'Change a chord symbol, words or text']]],
			['Selecting and moving', [['Click', 'A note; the empty part of a bar chooses the bar'], ['Shift+click, Shift+← →', 'More'], ['← →', 'The next or previous note'], ['Ctrl+← →', 'The next or previous bar'], ['Ctrl+A', 'Everything'], ['Ctrl+C, X, V', 'Copy, cut, paste'], ['R', 'Repeat the selection after itself']]],
			['Bars and layout', [['Ctrl+B', 'Add a bar at the end'], ['Ctrl+Shift+B', 'Insert a bar before the selection'], ['Ctrl+Delete', 'Delete the chosen bars'], ['Ctrl+Enter', 'Start a new line after the chosen bar'], ['Ctrl+Shift+Enter', 'Start a new page after it']]],
			['Touch (iPad)', [['Tap', 'A note; in note input, the staff writes a note at that pitch'], ['Pencil tap', 'Writes a note, note input or not'], ['Hold', 'A note and its inspector'], ['Double tap', 'Above a note: its chord symbol; below: its text'], ['Pinch', 'Zoom'], ['Range', 'On the dock\'s More row: taps add to the selection']]],
			['The score', [['Shift+T', 'TAB shown or hidden'], ['Shift+N', 'Note names shown or hidden'], ['Space', 'Play from the selection, or stop'], ['Ctrl+Z, Ctrl+Y', 'Undo, redo'], ['Ctrl+S, Ctrl+O, Ctrl+P', 'Save, open, print or save as PDF'], ['Ctrl+= − 0', 'Zoom'], ['?', 'This list']]]
		];
		dialog('Shortcuts', K.map(function (sec) { return '<h3 class="nt-keys">' + sec[0] + '</h3><table class="nt-keys">' + sec[1].map(function (r) { return '<tr><td>' + r[0].split(', ').map(function (x) { return '<kbd>' + esc(x) + '</kbd>'; }).join(' ') + '</td><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>'; }).join('') +
			'<p class="hint" style="color:var(--muted)">On a Mac, Ctrl is ⌘ and Alt is ⌥. Some browsers keep a few Ctrl shortcuts for themselves; installed as an app (Chrome: Install NOTATE), NOTATE gets them back.</p>', [{ label: 'Close' }]);
	}

	/* ---------- starting ---------- */
	try { var z = parseFloat(localStorage.getItem('lbs-notate.zoom')); if (z) { ui.zoom = z; } } catch (e) { /* private window */ }
	renderTabs();
	var saved = NIO.restore(), restored = null;
	try { if (saved) { restored = NM.check(saved.score); } } catch (e) { restored = null; }
	if (restored) {
		// the dirty flag as it was left: a score with changes the file doesn't have still says so
		NE.load(restored, saved.cloud ? { name: saved.name, handle: null, cloud: true, etag: saved.cloud.etag } : { name: saved.name || null, handle: null }, saved.dirty == null ? !saved.name : !!saved.dirty);
		if (!saved.cloud) { NIO.handleFor(restored.id).then(function (h) { if (h && NE.score.id === restored.id) { NE.file.handle = h; } }); }
		if (NE.dirty && saved.name) { NE.say('Your changes to ' + saved.name + ' were kept in the browser. Ctrl+S saves them to the file.'); }
		else { NE.say(isTouch() ? 'Tap N on the dock for note input, then tap the note names.' : 'Press N for note input, then type the note names. ? lists every shortcut.'); }
	} else {
		NE.load((root.NotateExamples && root.NotateExamples[0]) ? NM.check(NM.clone(root.NotateExamples[0].score)) : NM.newScore({})); fitWidth();
		NE.say(isTouch() ? 'Tap N on the dock for note input, then tap the note names.' : 'Press N for note input, then type the note names. ? lists every shortcut.');
	}
	focusDesk();
	window.addEventListener('beforeunload', function () { NIO.autosave(NE.score, NE.file, NE.dirty); });
	/* A new version of NOTATE: offered, not forced, so nothing is lost mid edit. */
	if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
		navigator.serviceWorker.register('sw.js').then(function (reg) {
			function waiting(w) { if (w && navigator.serviceWorker.controller) { ui.update = w; refreshStatus(); } }
			waiting(reg.waiting);
			reg.addEventListener('updatefound', function () { var w = reg.installing; if (w) { w.addEventListener('statechange', function () { if (w.state === 'installed') { waiting(w); } }); } });
		}).catch(function () { /* fine without */ });
	}

	/* ---------- a MIDI keyboard ---------- */
	/* Notes played together (within 40 ms) make a chord. The keyboard plays written pitch, as the
	   staff shows it (middle C is the C on the bass staff's top ledger line... C4); "sounding"
	   reads it an octave up, as a bass sounds an octave below written. */
	var midiHeld = [], midiTimer = null;
	function toggleMidi() {
		if (ui.midi) { ui.midi.inputs.forEach(function (i) { i.onmidimessage = null; }); ui.midi = null; NE.say('MIDI keyboard off'); refreshRibbon(); return; }
		if (!navigator.requestMIDIAccess) { NE.say('This browser has no MIDI (Chrome and Edge do)'); return; }
		navigator.requestMIDIAccess().then(function (acc) {
			ui.midi = acc;
			var n = 0; acc.inputs.forEach(function (i) { i.onmidimessage = onMidi; n++; });
			acc.onstatechange = function () { acc.inputs.forEach(function (i) { i.onmidimessage = onMidi; }); };
			NE.say(n ? 'MIDI keyboard on: in note input, choose a length and play the note' : 'No MIDI keyboard found: plug one in and it will be heard');
			refreshRibbon();
		}, function () { NE.say('The browser was not allowed to use MIDI'); });
	}
	function onMidi(msg) {
		var d = msg.data, cmd = d[0] & 0xf0;
		if (cmd !== 0x90 || !d[2]) { return; }
		midiHeld.push(d[1]);
		clearTimeout(midiTimer);
		midiTimer = setTimeout(function () {
			var notes = midiHeld.slice().sort(function (a, b) { return a - b; }); midiHeld = [];
			if ($('dialog').open || ui.entry) { return; }
			if (!NE.input && !NE.reinput) { NE.startInput(); }
			var bi = Math.min(NE.caret.bi, NE.score.bars.length - 1), key = NM.keyAt(NE.score, bi);
			var ps = notes.filter(function (m, k) { return notes.indexOf(m) === k; }).map(function (m) { return NM.fromMidi(m + (ui.midiSounding && !isGrand() ? 12 : 0), key); });
			NE.writePitches(ps.slice(0, isGrand() ? 10 : 4), 'Note');
		}, 40);
	}
	/* Hosted on leithbass.space (the members plugin serves it at /notate/ and says so): the name in the
	   top bar goes back to the site. */
	if (root.NOTATE_HOST && root.NOTATE_HOST.home) {
		var k = document.querySelector('.nt-brand .k'), back = document.createElement('a');
		back.className = 'k'; back.href = root.NOTATE_HOST.home; back.textContent = k.textContent; back.title = 'Back to ' + (root.NOTATE_HOST.name || 'the site');
		k.parentNode.replaceChild(back, k);
	}
	refreshDock();
	if (isTouch()) { fitWidth(); }
	window.addEventListener('resize', function () { if (isTouch()) { clearTimeout(ui.fitTimer); ui.fitTimer = setTimeout(fitWidth, 150); } });
	ui.redraw = redraw; ui.setTouch = setTouch; ui.openSide = openSide;
	root.NotateUI = ui;
})(window);
