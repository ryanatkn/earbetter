# Pulse research

Notes on the studies behind the defaults of the pulse page, `src/lib/pulse.ts`,
and on what a flashing light would take. They inform the defaults and nothing
more: the site makes no claims about what the sounds do.

Nearly everything here is about how strongly the brain's electrical activity
follows the rate of a stimulus, measured with EEG or MEG: the auditory
steady-state response (ASSR) for sound and the steady-state visual evoked
potential (SSVEP) for light. A stronger response is not evidence of a benefit.

Each entry says how it was read:

- **read**: the paper's own text, at least its methods and results
- **abstract**: the abstract or a database record
- **secondhand**: another paper's description, or a search summary
- **memory**: recalled, not looked up

These notes were gathered with an AI assistant from web lookups and haven't
been checked by anyone who works in the field. Quoted text comes from the
pages themselves. Figures given without quotes, like sound levels and
brightness, often come from a machine summary of a page, and long pages were
read only partway, so check them at the source before relying on them. Lines
marked as reasoning are the notes' own, not a study's.

## Rate

The response is largest when a sound repeats near 40 Hz, for clicks and for
amplitude-modulated tones and noise alike. Reviews credit this to Galambos et
al. (1981) and Picton et al. (2003), both secondhand.

- [Test-retest reliability of the 40 Hz EEG auditory steady-state response](https://pmc.ncbi.nlm.nih.gov/articles/PMC3899078)
  (PLoS ONE, 2014), secondhand.
- [A 2024 rat study](https://link.springer.com/article/10.1038/s41598-024-66697-4)
  found 40 Hz amplitude modulation gave a larger response than 20, 30, and
  80 Hz, and attributes it to more consistent timing, not a larger signal.
  Secondhand.

## Sound

Click trains are the classic stimulus and the one the trials of 40 Hz
stimulation use. Sounds made by modulating a carrier are the other standard.
No direct comparison of their response strength in people was found.

- [Martorell et al., Multi-sensory gamma stimulation ameliorates Alzheimer's-associated pathology and improves cognition](https://pmc.ncbi.nlm.nih.gov/articles/PMC6774262/)
  (Cell, 2019), read. In mice: "1 ms-long, 10 kHz tones" every 25 ms, a `pip`
  in this app's terms, for an hour a day. The high pitch presumably suits a
  mouse's hearing, which is reasoning.
- [Chan et al., Gamma frequency sensory stimulation in mild probable Alzheimer's dementia patients](https://pmc.ncbi.nlm.nih.gov/articles/PMC9714926)
  (PLoS ONE, 2022), read in part. In people: 1 ms rectangular clicks every
  25 ms, at 68 to 78 dB, with a flickering LED panel, for an hour a day. A
  small pilot that wasn't powered to detect the differences it reports. The
  stimulus figures are from a summary of the page, and the weighting of the
  dB values is unknown.
- The [test-retest study](https://pmc.ncbi.nlm.nih.gov/articles/PMC3899078)
  used 2 ms clicks and found them more consistent than modulated white noise.
  It measured reliability, not strength. Secondhand.
- Clicks are reported to give larger responses than amplitude-modulated sounds
  in macaques, secondhand and unsourced.
- Griškova-Bulanova et al., 40 Hz auditory steady-state response in
  schizophrenia: sensitivity to stimulation type (clicks versus flutter
  amplitude-modulated tones) (Neuroscience Letters 662) compares the two in
  people. Not read, so which is stronger is unknown here.
- No study found compares click widths.

## Envelope shape

How the loudness rises and falls each pulse. Two studies compare a sine
envelope against a square one and disagree, and a third finds that sparser
shapes beat a sine.

- [Han et al., Enhancement of the neural response during 40 Hz auditory entrainment in closed-eye state in human prefrontal region](https://pmc.ncbi.nlm.nih.gov/articles/PMC10050539/)
  (Cognitive Neurodynamics 17, online in 2022 and in print in 2023), read.
  With eyes closed, the sine sound
  gave the strongest 40 Hz response over the central-frontal region, and the
  square sound suppressed alpha rhythms. Limits:
  - Ten participants, two minutes per condition, a dry-electrode EEG.
  - The stimuli are described in a few sentences, as two "40 Hz auditory
    waveform with a 400 Hz barrier", which reads as a 400 Hz carrier shaped by
    a 40 Hz sine or square. That reading is a guess at a typo, and it would
    make the comparison `tone` against `gated_tone` here, not the `waveform`
    setting.
  - The square sound is described as 12.5 ms pulses with onsets 12.5 ms
    apart, which isn't 40 Hz as written, so half on and half off is assumed.
  - The differences are reported at p < 0.05 for the 40 Hz response and
    p < 0.01 for alpha, by a bootstrap test, without effect sizes.
  - The sound level, the depth, and headphones or speakers aren't reported, so
    the two sounds may not have been equally loud.
- Nagatani et al., Gamma-modulated human speech-originated sound evokes and
  entrains gamma wave in human brain (Applied Acoustics 211, 2023, DOI
  `10.1016/j.apacoust.2023.109518`), secondhand through the safety study
  below, whose authors overlap. It found the opposite: "square-wave modulation
  induced stronger EEG entrainment but was perceived as more unnatural and
  uncomfortable", and sine modulation was "more comfortable despite slightly
  weaker neural entrainment". The stimuli, the participants, and the size of
  the difference are unknown here.
- [Van Canneyt et al., The effect of stimulus envelope shape on the auditory steady-state response](https://www.biorxiv.org/content/10.1101/541359v1)
  (Hearing Research 380, 2019, the link is its preprint), abstract. Twenty
  listeners, envelopes built
  from attack, hold, decay, and off segments, all at 40 Hz. More off time and
  more decay time gave larger responses, several dB over a sine envelope. The
  attack time moved the response's timing more than its size. It notes there
  is no evidence that the common sine envelope is the best one. Which shape
  was strongest, and whether a symmetric narrow swell like this app's gains as
  much as their long decay, wasn't read.
- John, Dimitrijevic, and Picton (2002) found sine envelopes raised to a power
  gave larger responses than a plain sine, credited to their steeper slopes.
  Secondhand, and their rates and exponents weren't read. This is the family
  of shape `PulseSharpness` uses, over a wider range of exponents than may
  have been tested.
- Nagatani, Chikamori, and Aiba
  ([Acoustical Science and Technology 46](https://www.jstage.jst.go.jp/article/ast/46/2/46_e24.70/_article/-char/en)),
  secondhand: matching loudness to a 40 Hz modulated sound took turning
  sinusoidal pulses down 13 dB and rectangular pulses down 21 dB. Sharper
  sounds are heard as louder at the same measured level, so comparisons that
  match the measured level may favor them, which is reasoning. What the
  pulses were and how many listeners matched them wasn't read.

## Depth

- Responses grow with modulation depth for tones and noise at 41 Hz, in a
  study that recorded at depths of 25, 50, 75, and 100%: Dimitrijevic et al.
  (Ear and Hearing, 2016), secondhand. Whether the growth levels off near full
  depth is from memory.

## Carrier

- [Ross et al., Frequency specificity of 40 Hz auditory steady-state responses](https://researchgate.net/profile/Terence-Picton/publication/8593375_Frequency_specificity_of_40-Hz_auditory_steady-state_responses/links/6641358208aa54017a054133/Frequency-specificity-of-40-Hz-auditory-steady-state-responses.pdf)
  (2004, MEG), secondhand. The response falls as the carrier rises, about
  three times larger at 250 Hz than at 4000 Hz. Carriers closer together,
  like 250 against 440 Hz, weren't confirmed.

## Level

Playback level is the setting the app can't control, since it doesn't know the
device's output. The human studies above played 68 to 78 dB clicks, or music
capped at 80 dBA and chosen by listeners at about 58 dBA. That responses grow
with level is from memory.

## Other formats

Not offered by the pulse page.

- Binaural beats, two tones a set distance apart with one in each ear.
  [Orozco Perez et al., Binaural beats through the auditory pathway](https://pmc.ncbi.nlm.nih.gov/articles/PMC7082494)
  (eNeuro, 2020), secondhand: they "weakly entrain the cortex when compared with
  monaural beat stimuli", and neither changed mood. The beat rates it tested
  weren't confirmed.
  [Engelbregt et al.](https://pubmed.ncbi.nlm.nih.gov/34245340/) (2021),
  secondhand: 40 Hz binaural beats showed no consistent rise in 40 Hz power.
- Modulated music.
  [Sato et al., Evaluation of safety and acceptability of 40 Hz amplitude-modulated auditory stimulation in healthy older people](https://www.mdpi.com/2227-9032/13/20/2638)
  (Healthcare, 2025), read in part. Songs split into vocals and backing, each
  sine-modulated at 40 Hz, the backing at full depth and the vocals at half,
  an hour a day for four weeks. Most listeners wanted to keep using it. It
  measured safety and comfort, not brain response.

## Light

The pulse page has no light. These are notes for if it gets one.

### What the studies used

- Dedicated LEDs, not screens. Martorell et al. used an LED bulb in a dark
  chamber, on and off for 12.5 ms each. Chan et al. used a white LED panel two
  feet square, about 400 lux at the eyes, its share of each cycle spent on not
  found. Both from summaries of the pages.
- [Zhang et al., 40 Hz light flicker alters human brain electroencephalography microstates and complexity](https://pmc.ncbi.nlm.nih.gov/articles/PMC8710722)
  (Frontiers in Neuroscience, 2021), read in part. LED strips switched between
  full brightness and dark by a microcontroller raised 40 Hz power over the
  back of the head in twenty young adults, after 30 seconds of flicker. Its
  methods contradict themselves in places, also describing a computer screen
  and a cycle length that isn't 40 Hz.
- Brighter light drove a stronger response in a comparison of 400 and
  700 cd/m², and the brighter one caused more adverse effects. Secondhand, the
  source not pinned down. A typical monitor at full brightness is at or under
  the lower of those, from memory, and lux at the eyes and cd/m² at the source
  don't convert without the geometry.
- Rates a little under 40 Hz may drive vision more strongly in people: reports
  favor 30 to 38 Hz over 40 Hz and up. Secondhand.
- Whether flicker drives the brain's own gamma rhythm at all is disputed. A
  2023 mouse study by Soula et al. reported that it doesn't. Memory, not
  confirmed.

### On a monitor

A monitor shows whole frames, so the refresh rate decides what's possible.

- A refresh rate that's a whole multiple of 40 gives identical cycles: three
  frames per flash at 120 Hz, six at 240 Hz. Only an even count allows half on
  and half off.
- At other rates,
  [Nakanishi et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC4053390)
  (PLoS ONE, 2014, read in part) samples a square wave once per frame, which
  mixes cycles of two lengths. The responses were comparable to an exact
  flicker in most measures. They tested up to 15 Hz on 75 and 120 Hz displays
  and state the limit: "any frequency up to half of the monitor refresh rate".
- So a 60 Hz display can't show 40 Hz, and a display needs more than 80 Hz to
  try. At 144 Hz the mixed cycles are three and four frames long, 48 and
  36 Hz. This follows from their stated limit and is reasoning: nothing near
  40 Hz was tested, and the mix may matter more with so few frames per cycle.
- LCD pixels take time to change and some backlights flicker on their own,
  which blurs or adds to a flash. Memory.
- Fading the brightness along a sine sampled each frame, instead of switching
  it, also puts a component at the refresh rate minus 40. This is reasoning,
  not a cited result. A search summary mentions the method on a 90 Hz headset.
- Refresh rates are often a little off their nominal value, 119.88 for 120, so
  a flash locked to frames drifts against a 40 Hz sound unless one rate is
  derived from the other.
- A browser paces frames with `requestAnimationFrame`, doesn't report the
  refresh rate, and can drop frames.

### Safety

- [Hermes et al., Gamma oscillations and photosensitive epilepsy](https://pmc.ncbi.nlm.nih.gov/articles/PMC5438467)
  (Current Biology, 2017), read: flicker "across many frequencies (3 Hz to
  60 Hz) can also be highly provocative". Photosensitivity affects up to a few
  percent of people, and photosensitive epilepsy about one in ten thousand,
  more among the young. The piece is mostly about still patterns, flicker is
  an aside, and it doesn't mention 40 Hz or rank the rates.
- [WCAG 2.3.1](https://www.w3.org/WAI/WCAG21/Understanding/three-flashes-or-below-threshold.html),
  read: content must not flash more than three times a second unless the
  flashing area is small, about 341 by 256 CSS pixels, or the change in
  brightness is slight. A full-screen 40 Hz flash fails it by design, so it
  would need a warning and an explicit choice to start. The rule gives no
  upper rate above which flashing is treated as safe.

## How the defaults follow

- The rate is 40 Hz and the sound is a `click` at 1 ms, the stimulus of the
  human trial.
- `DEFAULT_PULSE_SHARPNESS` is partway rather than a sine, on Van Canneyt et
  al. and John et al. The value is a pick, not a measured optimum.
- The depth is full.
- The pitch stays at A4 and the `gated_tone` width at half a period. The
  carrier and off-time results point lower for both, without a number to
  justify one.

## Open questions

- Why Han et al. and Nagatani et al. disagree on sine against square. Loudness
  matching is one candidate.
- Whether clicks or modulated tones drive a stronger response in people, which
  Griškova-Bulanova et al. may answer.
- Whether click width changes the response.
- What Van Canneyt et al.'s strongest shape was, to tune the sharpness and the
  `gated_tone` width against.
