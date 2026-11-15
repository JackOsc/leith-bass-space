# Read 1.14.0: build notes

15 Nov 2026. **Leith Bass Members 1.14.0** and **Leith Bass Space theme 3.21.0**, built on 1.13.0 and 3.20.0 (the repository's `release-1.13.0` branch). The source is branch `release-1.14.0` of `JackOsc/leith-bass-space`. For the whole project, start from `claude/leith-bass-space-agent-setup.md`; for Read before this, `claude/read-1.12.0-build-notes.md`.

**Nothing is installed and nothing is launched.** Read's Launch tickbox is Jack's.

## What Jack asked for

He asked for a review of Read's course text, "consider this first as a text and then we look at how to improve the app", which became the second edition of the text and `claude/read-review-2026-11-15.md`. Then: "Let's build these changes in the app." That is the second edition built into the Guide, and the nine app changes in section 5 of the review.

## Installing

1. If 1.13.0 and 3.20.0 are not installed yet, skip them: 1.14.0 and 3.21.0 contain them.
2. Take a backup. Install the plugin, then the theme. Open any wp-admin page once (the theme's content migration runs there).
3. With **Use the app as yourself** on, open Read and go through "First checks" below.

Going back: reinstall 1.13.0 and 3.20.0 (or 1.12.1 and 3.19.0). Nothing in the database is converted. Record lines for the new rhythm levels (`R13` to `R15`) are kept and ignored by older versions.

## What is in it

### The Guide (the course text's second edition)

36 pages in 6 parts, 87 figures. The text is in the Project as `claude/read-course-text.md` (now the second edition; the review explains every change). Built by `tools/read-build-guide.py`, which is in the repository now.

- **New pages**: The path, Up the neck, The keys you will meet, Dynamics and expression, Writing it down, Why the room works.
- **Links between pages**: `[[id]]` in the text becomes a link with the page's title (`[[id|other words]]` for other words). A link to a page that doesn't exist stops the build. 27 of them on The path, and a reference wherever the text named another page.
- **The path figure**: `::: path {"drill":"sight"}`. Drawn by `pathFigure()` in `read.js` from the player's own record.
- **Dojo buttons for the Map** (`{"drill":"map"}`) and **Where am I?** (`{"drill":"map","where":true}`).
- Figures that use the new marks: plain slashes on the chart page, accents on a push, wedges and a fermata on the dynamics page, harmonics and an 8va passage on the bass notation page, slap marks over the notes, and seven eight beamed in its groups.

### The path

- `RD.path(log, drill)` in `rd-data.js`, for `'sight'` (the default), `'band'` or `'tap'`. A level is **passed** when it is recognised by the house rule (four clean of the last five, on two different days). **Here** is the first level not passed (`RD.levelReached`, as Today uses). Each sight level carries its rhythm levels and whether they are passed.
- The Guide's path figure: twelve rows, passed (solid number), here (orange), ahead (outlined), how many of the last five were clean, the Tap it level beside each, each row a button into Sight read at that level.
- The level lists in Tap it, Hear it, Write it, Sight read and With the band put ✓ beside a level passed and ● beside where you are (only once there is a record). The record line says "The path: N of 12 levels passed".

### The Dojo

- **Rhythm levels 13 to 15**: cut time, five four (grouped three and two), seven eight (two, two and three quavers). `startOk()` decides where a cell may start: in a grouped metre it must sit inside one group and leave the rest of the group fillable; otherwise the old four four rules (now applied to cut time too). Tap it, Hear it and Write it all use the new levels. Seven eight clicks every quaver, accented on the bar and normal on each group's first quaver, soft inside.
- **Play it from the treble clef**: the Treble staff and Treble ledger lines sets are offered in Play it. The line is written in treble clef (`q.line`) and played an octave lower (`q.play`), where a tune lies on the bass. What is recorded is the note played on the neck, so the Map credits the place on the neck.
- **With the band's charts** (levels 10 to 12, four four styles) come in four shapes, chosen at random (`RD.CHART_SHAPES`): `ab` as before; `push` (B's first bar in slashes with a hit on its first note, a simile bar, the five written with home pushed onto the "and" of 4 and tied into the last bar); `stop` (a bar of `"N.C." r/w` before the slashes); `dsfine` (A comes home and carries Fine, B ends on the five with D.S. al Fine, the sign at the top of A after the two bars' rest). Six eight charts keep the first shape.
- **N.C.** stops the keys until the next symbol, and the drummer sits out any bar that starts in N.C.
- **A drummer in six eight**: `METER_FEELS` in `he-kit.js` holds a "Six eight" feel (grid of 12 to a six eight bar, three grooves, brushes, studio, tight or rock kits, no fills). It is put in the lookup by name only and **not in `HE.kit.FEELS`**, so it can't appear in the metronome's, Elements' or Ear Training's lists of feels. `STYLES.ballad68` now names it, and `playMusic` lets the drummer play in six eight when the feel exists.

### The engraver and the notation string

| Write | Draws |
| :-- | :-- |
| `T/q` | a plain slash with no stem: play time |
| `S/q>` | an accent over a rhythm slash's stem (a hit) |
| `E2/q@` | a fermata over a note, rest or slash |
| `E4/qo` | a harmonic, with a diamond head |
| `E2/8:T`, `E3/8:P` | slap marks on a row over the notes |
| `!<` `!>` ... `!.` | a crescendo or diminuendo wedge from the next note to the next dynamic (or `!.`), open at a line's end when it carries on |
| `!8va` ... `!loco` | an 8va line; the notes under it are drawn an octave below the pitch written in the string, which is the pitch played (TAB and sound stay there) |

- Seven eight and five eight beam by their groups (`RDM.beatGroups`); five four still beams by the beat.
- Three Bravura glyphs added (`noteheadDiamondBlack`, `Half`, `Whole`) by `tools/read-build-glyphs.py` from VexFlow 4.2.5's copy. The other 45 are byte for byte as before. There is no 8va glyph in that copy, so "8va" is set in italic bold, as many engravers do.
- Alt text names the new marks (play time, accented, harmonic, thumb or pop, pause) and cut time.
- **Two bugs fixed.** (1) Open minim slashes, slides (and now wedges) were stroked in `currentColor`, which in the dark room is the near white ink: they almost vanished on the cream panel. Since 1.12.0. They are now the music's own charcoal. (2) A tie inside a bar that a simile sign repeats (a bossa chart) drew a curve at no position, with `NaN` errors in the console. Since 1.12.0. Curves now skip simile bars. Both are pinned by tests.

### Theme 3.21.0

The Read page's list of parts (default copy) mentions fifteen rhythm levels, the path, charts with the band, up the neck and the treble clef in Play it. Migration `leithbass_migrate_read_copy()` clears saved wording only where it still equals the 3.20.0 default.

## Files

Plugin: `assets/read/rd-music.js`, `rd-stave.js`, `rd-data.js`, `rd-glyphs.js` (rebuilt), `rd-guide.js` (rebuilt), `read.js`, `read.css`, `CREDITS.txt`; `assets/harmonic/he-kit.js` (the six eight feel); `leithbass-members.php` (version); `README.md`.

Theme: `inc/content.php`, `functions.php` (migration, version), `style.css` (version), `README.md`.

Repository: `tests/read-rules-test.js` (moved in from the Project and extended), `tools/read-build-guide.py`, `tools/read-build-glyphs.py`, this note. Root README lists the four suites.

Project: `claude/read-course-text.md` (the second edition), `claude/read-build-guide.py` and `claude/read-rules-test.js` (copies of the repository's), this note.

## Decisions taken on Jack's behalf (for him to confirm)

1. **Passed** on the path is the house rule (four clean of the last five on two days), the same as recognised everywhere else. A stricter rule (at the tempo, with the microphone) is possible later.
2. **The path shows Sight read's twelve levels**, with the rhythm level beside each. With the band's levels and Tap it's are marked in their own lists, not drawn as paths in the Guide (the figure can do them: `{"drill":"band"}`).
3. **Treble clef in Play it is played an octave lower than written.** As written, most of the treble staff is above the 12th fret. The Guide says so on the treble clef page and in the drill.
4. **Rhythm levels 13 to 15 are off the path**: the twelve sight levels don't use them. The Guide says so.
5. **Chart shapes are picked at random**, a quarter each, in four four styles. Six eight charts keep the old shape.
6. **N.C. silences the drummer as well as the keys** for the bar. A real band might keep a hi hat going.
7. **The six eight feel's grooves are Claude's** (quavers on the hat or ride, kick on one, cross stick or snare on the second beat). Nobody has heard them.
8. **Seven eight's click** is every quaver: accented on one, normal on each group's first quaver, soft inside the groups.
9. The course text's edition line says **Second edition**. The revised copy saved earlier today (`claude/read-course-text-revised-2026-11-15.md`) is now the source file itself and has been removed, so there is one copy of the second edition. The older `read-course-text.md` at the top of the Project (the first edition, 11 Nov) is left alone for Jack to remove.
10. **Theme bumped to 3.21.0** for one default and its migration, keeping plugin and theme released together.

## Checked

- **Node suites, all passing**: Read **230,624 checks** (`tests/read-rules-test.js`; was 213,930), Harmonic Elements 58,703, Ear Training 16,852, metronome 1,076. Elements and Ear Training load `he-kit.js`, which changed; their counts are unchanged.
- The Read suite now also checks: the new tokens, the marks drawn and named in the alt text, a note under 8va drawn an octave down and keeping its pitch, seven eight beamed in three groups, no figure or generated chart drawing at `NaN` or in `currentColor`, rhythm levels 13 to 15 (bars add up and no note crosses a group), Play it from treble (every note an octave down and in reach), every chart shape coming up and ending at home along the play order, the six eight feel's name on six eight pieces, the path's states (five clean on one day is not yet passed), every Guide link going to a page, every Dojo button's drill, set and level (Hear it, Write it, intervals and chords included).
- **The two bugs' tests fail without the fixes** (16 failures) and pass with them.
- **Headless Chromium** (Playwright 1.63) on a static room page built from the plugin's own `read.php` markup with WordPress stubbed, at **390×844 and 1280×900**, with no page errors and no console errors: the path page (12 rows, "you are here" on level 1, 27 links); a link to Rests; a path row opening Sight read at level 3; The Map and Where am I? from the Guide; Tap it levels 13, 14 and 15 (and Start); Play it from the treble clef with the first note answered on the neck; With the band level 10 charts (the stop and D.S. al Fine shapes seen and played); level 11 played; Play on figures of six Guide pages; the level marks and the path's summary after a record was seeded ("1 of 12 levels passed").
- Figures looked at as pictures: every new mark, every new figure, the seven eight beams before and after the fix.
- The theme's migration against stubs: the old default cleared, a hand edit kept. `php -l` on every changed PHP file, `node --check` on every changed script.

## Not checked

- **WordPress.** Nothing has run on a real install. (No PHP changed in the plugin apart from its version; the theme's migration was run against stubs.)
- **A real phone**, Safari, Firefox, the installed app, offline.
- **Sound.** Nobody has heard the six eight drummer, the seven eight click, the charts' push, or N.C. stopping the band. The drum pattern was checked as data, not measured as audio.
- The path's look with a long record, and on a narrow phone beyond 390 px.
- The static page has no member record, so saving through REST was not exercised (unchanged code).

## First checks (Jack, in the app as yourself)

1. **Read → Guide → The path.** Twelve rows, you on level 1 (or where your record puts you). Tap a row: Sight read at that level.
2. A page with links (The open strings): tap "Pulse, bars and time".
3. **Sight read, level 1**, five pieces over two days: the path should then say level 1 passed.
4. **Tap it, level 15** (seven eight). Does the click make the groups clear?
5. **With the band, level 11** until a six eight ballad comes up, and **Hear it played**: is the drummer right? Then **level 10** a few times: a push, a stop (N.C.), a D.S. al Fine.
6. **Play it** with the **Treble staff** set: is an octave down the reading you want?
7. Guide pages **Dynamics and expression** and **Bass notation**: do the wedges, fermata, harmonics, 8va and slap marks look right on your phone?

## Open for Jack

- Read the second edition, especially the new pages and the decisions in the review.
- Belts: the path is the natural place for the beginner's course's belts (a level, or a group of levels, as a belt).
- Next steps that build on this: a path view of With the band's levels in the Guide; a stricter "passed" for sight reading (at the tempo, with the microphone); seven eight and five four in Sight read pieces; a recorded six eight drum loop from Kyle.
