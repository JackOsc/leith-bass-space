# Leith Bass Space

The code behind leithbass.space, Jack Elliot's bass teaching site in Leith, Edinburgh.

| Folder | What it is |
| :-- | :-- |
| `plugin/leithbass-members/` | The WordPress plugin: the Members Portal, the Shed (metronome, drone, tuner and the rest), and the three rooms: Ear Training, Read and Harmonic Elements |
| `theme/leithbass-theme/` | The WordPress theme |
| `skill/leith-bass-worksheets/` | The Claude skill that makes worksheets and session notes in the house style |
| `tests/` | Node test suites. Each takes the path to the files it checks |
| `tools/` | Scripts that build generated files (the Guides, the sound packs), and `copy-notate.py`, which copies NOTATE into the plugin |

## Releasing

The site takes two zips, uploaded through wp-admin, plugin first:

    cd plugin && zip -r ../leithbass-members-X.Y.Z.zip leithbass-members
    cd theme  && zip -r ../leithbassX.Y.Z.zip leithbass-theme

Nothing is launched by installing: each room has its own Launch tickbox in the theme.

## NOTATE

NOTATE, the notation editor at /notate/, is built in JackOsc/LBS_Notate. To bring a new version in:

    python3 tools/copy-notate.py path/to/LBS_Notate

## Tests

    node tests/harmonic-elements-rules-test-1.13.js plugin/leithbass-members/assets/harmonic
    node tests/metronome-rules-test-1.13.js plugin/leithbass-members/assets
    node tests/ear-training-rules-test.js plugin/leithbass-members/assets
    node tests/read-rules-test.js plugin/leithbass-members/assets/read

Read's Guide is built from its course text (kept in the Claude Project as `claude/read-course-text.md`):

    python3 tools/read-build-guide.py read-course-text.md plugin/leithbass-members/assets/read/rd-guide.js

## House rules

No frameworks, no build step, no new dependencies. Samples are CC0 and credited. The fuller brief, the build notes for each release and the course texts are kept in the Claude Project "Leith Bass Space".
