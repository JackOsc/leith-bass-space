# Read's engraver in NOTATE

`rd-music.js`, `rd-stave.js`, `rd-glyphs.js` and `CREDITS.txt` are copies of the Read room's files in
`JackOsc/leith-bass-space`, branch `release-1.14.0`, folder `plugin/leithbass-members/assets/read/`
(Read 1.14.0, 15 November 2026). NOTATE draws with the same engraver as Read, so a page from NOTATE
and a figure in Read look like one hand.

`rd-music.js` and `rd-glyphs.js` are unchanged. `rd-stave.js` carries thirteen patches, applied by
`tools/patch-engraver.py` (which refuses to run twice, and stops if a patch no longer fits):

| | Spec | What it does |
| :-- | :-- | :-- |
| 1 | `spacing` | A multiplier on the gap after each note (1 is Read's spacing). Wider spacing also means fewer bars to a line. |
| 2 | `breaks` | Bars (counted from 0) that must start a new line: NOTATE's system and page breaks. |
| 3 | `justifyLast` | With `stretch`, a last line shorter than this share of the width (0.6) keeps its natural spacing, a single line included. |
| 4 | `systems[i].markup`, `top`, `bottom`, `barX` | Each line's own drawing, its height and its bars' left and right edges, so a page can place lines one at a time. |
| 5 | `barNumbers`, `barOffset` | A bar number over the clef at the start of every line but the first. |
| 6 | `paper` | The colour behind TAB digits (Read's cream unless given; NOTATE's pages are print white). |
| 7 | (always) | Chord symbols drawn with real signs: `Bb`, `F#m7b5` and `D/F#` draw as B♭, F♯m7♭5 and D/F♯. The string keeps plain b and #. |
| 8 | `pickup` | The first bar is a pickup: its notes count from the end of a full bar, so beams and counts fall on the right beats. |
| 9 | `fingers`, `stringNums`, `above` | Fingering (dark orange) and circled string numbers just over their note; words over the staff (rit., sim.) on a row of their own. Keyed by item number. |
| 10 | `changes` | Key and time changes part way: `{ bar: {key, time} }`. Each bar carries its own key and metre into accidentals, beaming and counts. A change is drawn at the start of its bar, or in the line's header when the bar starts a line. Not yet: courtesy signatures at the end of the line before. |
| 11 | `voice2`, `voice2Bars` | A second voice on the same staff: stems up for the first, down for the second, rests above and below, both voices in the one TAB. The second voice's items are numbered from 100000 (`data-i`, `data-fret`, `notes`). Not yet: noteheads of the two voices at a unison or a second are not moved apart. |
| 12 | `voices` | A grand staff with a second voice on either staff: `{treble: {one, two, twoBars}, bass: {one, two, twoBars}}`. Items are numbered by voice: the treble staff's from 0 and 100000, the bass staff's from 200000 and 300000 (`data-i`, `notes`, `fingers`). Both staves' first voices carry fingering, text, counts and names; words above go over the treble staff. |
| 12 (also) | `oneSilent` | In `voices`, the bars where a staff's first voice is silent (its rests not drawn) because only its second voice sounds: a given bass in voice 4. |
| 13 | `figures`, `under` | Figured bass: `{i: [{t, lines}]}`, each figure's lines stacked under its note in a row of their own, t in beats from the note's start for a figure part way through a held note; real ♯ ♭ ♮. `under` `{i: [lines]}` puts grey lines under a note below that (a partimento's options). |

Apart from 7, which Read wants too (the house style asks for real signs wherever a person reads),
none of them changes what Read draws when the new fields are left out, so all of them can go back into
Read itself. To update: copy the four files again from the leith-bass-space repository, then run the
patch script.
