# Earbetter

Ear trainer and music tools (`@ryanatkn/earbetter`): a static SvelteKit site
(adapter-static, prerendered) at earbetter.ryanatkn.com. Server rendering is
on only in dev (`src/routes/+layout.ts`), so a built page is an empty shell
until its JS runs.

## Gate

`gro check` runs typecheck, tests, and the format check. It doesn't lint or
build unless given `--lint` or `--build`, and CI passes `--build`. Tests live
in `src/test/`, mirroring `src/lib/`.

## Layout

- `src/routes/` — pages: the home page, `trainer/`, `piano/`, `pulse/`, plus
  the main menu (`MainMenu.svelte`, toggled with Escape) and site chrome
- `src/lib/earbetter/` — the ear trainer: `App` (`app.svelte.ts`, shared
  through `app_context`), levels, realms, and projects
- `src/lib/` — shared audio, MIDI, music theory, and the piano and pulse tools
- `docs/pulse-research.md` — the studies behind the pulse page's defaults:
  an overview linking the detail in `pulse-research-sound.md` and
  `pulse-research-light.md`. The pulse page and the main menu link to the
  overview by its GitHub URL, so a move or rename updates both

Settings and projects (with their realms, levels, and stats) persist to
`localStorage` through `src/lib/storage.ts`, each parsed by a fuz_schema
schema. A stored value that fails to parse on load is deleted, with two
exceptions: a project's text moves to its own key, and the trainer page offers
a copy (`UnreadableProjects.svelte`); and the list of projects is rebuilt from
the stored ones. A schema change that rejects old data still
takes the project away from its player: use `s.strip_object`, which drops
unknown keys, and give every new key a default. A nested `s.object`, like
`Scale` in `SiteData`, still rejects unknown keys.

## Audio

- **The shared context**: `audio_context_context` (`src/lib/audio_context.ts`)
  provides a lazy getter for one site-wide `AudioContext`, set in the root
  layout. `InitAudioContext` creates and resumes it on the first click or key
  press, for autoplay policies. It keeps the default low latency, which ear
  training needs for note feedback.
- **Notes**: `src/lib/play_note.ts` plays notes, and held notes go through
  `App.start_note` and `App.stop_note`.
- **The pulse page** plays for minutes, so it owns its own context with
  `latencyHint: 'playback'`, whose bigger buffers skip less on busy devices.
  `PulseAudioContext` (`src/lib/pulse_audio_context.svelte.ts`) creates it,
  suspends the shared context while in use, and closes its own on leaving.
  `PulseAudioReadout` shows its latency and, where the browser reports them,
  skips.
- **Pulse modules**, each depending only on the ones before it:
  `src/lib/pulse.ts` defines the settings (schemas, defaults, sound
  predicates), `src/lib/pulse_loudness.ts` estimates how loud samples are
  heard (A-weighting, the ear's bands) knowing nothing of the pulse sounds,
  `src/lib/pulse_render.ts` renders samples and levels them without an
  `AudioContext`, `src/lib/pulse_audio.ts` builds the
  audio graph (`start_pulse`), `src/lib/pulse.svelte.ts` holds the persisted
  settings (`Pulse`), and the `Pulse*Control.svelte` components and the shared
  `PercentControl` and `ChoiceControl` set them.
  Everything is scheduled on the audio clock, with no timers. Train sounds
  loop a rendered buffer, and a setting change renders a new loop and
  crossfades to it in phase.
- **Loudness balance**: a sound louder than `tone` at its defaults is turned
  down partway toward it, and a quieter one is never turned up, by
  `to_pulse_balance_level` in `pulse_render.ts`, over the band-sum estimate of
  `pulse_loudness.ts`, which is rough and fit to one study (see
  `docs/pulse-research-sound.md`). Trains bake it into their loop and
  modulated sounds pass through a balance gain.
- **Melody**: the pitched sounds can wander their pitch
  (`create_pulse_melody_walk`) while the pulses keep their rate and timing.
- **Testing audio**: `src/test/pulse_test_helpers.ts` fakes the slice of
  `AudioContext` the pulse uses and records every node, so tests assert the
  graph and its scheduling without a browser.
