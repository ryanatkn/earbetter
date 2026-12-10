# Pulse research

The [pulse page](https://earbetter.ryanatkn.com/pulse) plays a sound that
repeats at a set rate, 40 Hz by default. That's the rate used in studies of
sensory stimulation for Alzheimer's disease, which played clicks or flickered a
light at 40 Hz for an hour a day. These notes collect the studies behind the
page's defaults. They inform the defaults and nothing more: the site makes no
claims about what the sounds do.

The details are in two docs:

- [Sound](pulse-research-sound.md): rate, the kind of sound, envelope shape,
  depth, carrier pitch, level, and formats the page doesn't offer
- [Light](pulse-research-light.md): what a flashing light would take, which
  the page doesn't have, starting with seizure safety

## What's measured

Nearly every study here measures how strongly the brain's electrical activity
follows the rate of a stimulus, recorded with EEG or MEG: the auditory
steady-state response (ASSR) for sound and the steady-state visual evoked
potential (SSVEP) for light. Two cautions apply to all of it:

- A stronger response is not evidence of a benefit.
- A response at the stimulus's rate may not be the brain's own gamma rhythm
  being driven. Studies of light found the two coming from separate sources
  (see [Light](pulse-research-light.md#whether-the-light-does-whats-hoped)),
  and nothing here shows sound is different.

Some studies measure the response's size, and some how consistent its timing
is from one repetition to the next (phase coherence). The two don't always
agree.

## How the notes were gathered

These notes were gathered with an AI assistant from web lookups and haven't
been checked by anyone who works in the field. Quoted text comes from the
pages themselves. Figures given without quotes, like sound levels and
brightness, often come from a machine summary of a page, and long pages were
read only partway, so check them at the source before relying on them.

Each entry says how it was read:

- **read**: the paper's own text, at least its methods and results
- **read in part**: some of the paper's own text, not all of its methods and
  results
- **summary**: a machine summary of the paper's own page
- **abstract**: the abstract or a database record
- **secondhand**: another paper's description of it, or a search summary
- **memory**: recalled, not looked up
- **reasoning**: the notes' own inference, not a study's

## The app's terms

The sounds:

- `click`: one rectangular pulse per period, 1 ms by default, the human
  trial's stimulus
- `soft_click`: a click with rounded edges, duller and less harsh
- `pip`: a short burst of a tone per period, 5 ms by default
- `tone`: a steady tone whose loudness swells and fades once per period
- `gated_tone`: a tone switched on for part of each period, with 1 ms ramps
- `noise`: a steady hiss that swells and fades like `tone`

The settings, each used only by the sounds it applies to:

- **rate**: pulses per second
- **width**: the length of each `click`, `soft_click`, or `pip`
- **duty**: the share of each period a `gated_tone` is on
- **depth**: how far a modulated sound's loudness dips each period, to
  silence at full depth
- **sharpness**: how narrow each swell of `tone` and `noise` is, from a sine
  at `0` to a brief peak at `1`, made by raising a sine swell to a power from
  1 to 16
- **pitch** and **waveform**: the tone inside `pip`, `tone`, and `gated_tone`
- **melody**: whether that tone's pitch holds or wanders, off by default. Only
  the pitch moves, and the pulses keep their rate and timing.

## How the defaults follow

- The rate is 40 Hz and the sound is a `click` at 1 ms, the stimulus of the
  human trial, with some support for clicks over modulated noise.
- The sharpness is partway rather than a sine, on Van Canneyt et al. at 40 Hz
  and John et al. at higher rates. Partway is a power of 4, the highest John
  et al. tested. The value is a pick, not a measured optimum.
- The depth is full, on Dimitrijevic et al.
- The duty is a quarter of a period rather than half, on the off-time result
  of Van Canneyt et al. and the Voicikas dissertation's review. The value is a
  pick. Its loudness is held to that of half a period.
- The pitch stays at A4. Lower carriers gave larger responses across a wide
  range, but Kuriki et al. found none from 440 Hz up once loudness was
  matched, and small speakers lose the lows.
- The waveform is a sine, the `pip` width of 5 ms holds a few cycles of its
  tone, and the `gated_tone` ramps are just long enough not to click. These
  are picks by ear, not from a study.
- The timing never varies, and the melody is off. A melody changes only the
  pitch, which Kuriki et al. found the response indifferent to at a matched
  loudness. See [Variation](pulse-research-sound.md#variation).
- The sounds' levels sit halfway between matching their power and matching
  an estimate of their loudness, on Nagatani, Chikamori, and Aiba. Halfway is
  a pick. See [Level](pulse-research-sound.md#level).

## The findings that matter most

- **Clicks lean stronger than modulated sounds, without settling it.**
  Comparisons in people favor clicks or noise bursts by modest margins, and
  some measures don't survive correction. Noise bursts were also rated less
  pleasant. See [Sound](pulse-research-sound.md#sound).
- **Shapes with a longer quiet stretch than a sine's gave larger
  responses** in most studies, though the two that compare a sine against a
  square disagree. See
  [Envelope shape](pulse-research-sound.md#envelope-shape).
- **The app's sounds likely aren't equally loud.** A loudness-matching study
  found a 1 ms click had to come down about 21 dB and a one-cycle pip about
  12 dB to sound as loud as a modulated tone at the same A-weighted level. The
  app moves its sounds halfway from matched power toward matched loudness, by
  an estimate fit to that study, so its `click` likely still sounds louder
  than its `tone` at one volume setting, which is reasoning. Since the
  response grows with loudness, comparisons across sounds at one setting are
  confounded by loudness. See
  [Envelope shape](pulse-research-sound.md#envelope-shape) and
  [Level](pulse-research-sound.md#level).
- **A full-screen 40 Hz flash is a seizure risk** and fails WCAG 2.3.1 by
  design. See [Light](pulse-research-light.md#safety).

## Open questions

- Why Han et al. and Nagatani et al. disagree on sine against square. Loudness
  matching is one candidate, and reading Nagatani et al. would help.
- What Van Canneyt et al.'s strongest shape was, to tune the sharpness and the
  `gated_tone` duty against. Needs the full text.
- Whether clicks or modulated tones drive a stronger response in people, at a
  matched pitch and a matched loudness.
- How far to balance this app's sounds toward equal loudness. It goes
  halfway, by an estimate that three matched sounds can't confirm, and the
  rest is for the ear to tune.
- Whether irregular timing weakens the response in people, and whether the
  mouse studies' irregular control is described right. Both are from memory
  under [Variation](pulse-research-sound.md#variation).
- Whether click width changes the response. Nothing found.
- For a light, whether a rate under 40 Hz would be the better default, as Lee
  et al. and Park et al. found, and whether to tie it to the sound's rate.

## To check

Upkeep of these notes, not research questions:

- The figures marked as from a summary of a page, against the papers
  themselves, starting with the ones the defaults rest on.
- The Legget et al. link, whose path was corrected without being opened.
- The Ross et al. link, a ResearchGate PDF that a DOI would outlast.
- Full titles for the entries that give only authors, looked up rather than
  recalled.
