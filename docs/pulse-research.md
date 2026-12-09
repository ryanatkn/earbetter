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

- [A 2024 rat study](https://link.springer.com/article/10.1038/s41598-024-66697-4)
  found 40 Hz amplitude modulation gave a larger response than 20, 30, and
  80 Hz, and attributes it to more consistent timing, not a larger signal.
  Secondhand.

## Sound

Click trains are the classic stimulus and the one the trials of 40 Hz
stimulation use. Sounds made by modulating a carrier are the other standard.
The comparisons in people lean toward clicks without settling it.

What the trials played:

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

Clicks against modulated sounds:

- [McFadden et al., Test-retest reliability of the 40 Hz EEG auditory steady-state response](https://pmc.ncbi.nlm.nih.gov/articles/PMC3899078)
  (PLoS ONE, 2014), read. Nineteen adults heard 2 ms clicks every 25 ms and
  white noise modulated at 40 Hz at full depth, both at 75 dB SPL. The clicks
  gave "significantly increased 40 Hz power" by one analysis and a higher
  signal-to-noise ratio, but the difference didn't survive correction in the
  other analysis. The comparison is against noise, not a tone.
- [Legget et al., MEG and EEG demonstrate similar test-retest reliability of the 40 Hz auditory steady-state response](https://pmc.ncbi.nlm.nih.gov/articles/5348916/)
  (International Journal of Psychophysiology, 2017), read. The same sounds
  with MEG: the clicks' edge held only for how consistently the response was
  timed, in one hemisphere, and not for its power.
- [Hu et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC11055513) (PeerJ,
  2024), abstract: "Filtered clicks elicited larger ASSRs compared to
  high-frequency SAM tones", sine-modulated tones, while high-pitched sounds
  of either kind gave smaller responses than low-pitched modulated tones. So
  the pitch may matter as much as the kind of sound.
- [Nakamura et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC9524006) (BMC
  Neuroscience, 2022), a macaque study, read, states it as known: "Since
  clicks elicit larger ASSR responses than amplitude-modulated sounds". The
  study it cites for this wasn't identified.
- [Voicikas, Investigation of the dependence of brain auditory steady-state responses on stimulation type](https://epublications.vu.lt/object/elaba:39453151/39453151.pdf)
  (doctoral dissertation, Vilnius University, 2019), read. It compares 1.5 ms
  bursts of white noise, which it calls clicks, against a 440 Hz tone on for
  half of each cycle under a half-sine envelope, both at 40 Hz and 60 dBA.
  - Strength: in healthy listeners the bursts gave the larger response in
    every task, by a modest margin, for example a timing consistency of 0.28
    against 0.25 in twenty adults. The two weren't tested against each other
    directly, and in patients they were about equal.
  - Comfort: thirty listeners rated the bursts less pleasant, 2.4 against 4.1
    on a nine-point scale, and more arousing.
  - Attention: the response to the bursts rose when listeners counted them
    and fell when they read, and the response to the tone didn't change.
  - Its review states that such bursts are "known to produce the largest" and
    most reliable responses, that noise carriers give larger responses than
    tones, and that steeper slopes, shorter sounds, and longer pauses give
    larger responses and are less pleasant.
  - Its patient results are published as Griškova-Bulanova et al.
    (Neuroscience Letters 662, 2018).

The bursts in these comparisons are noise, where this app's `click` is a
single rectangular pulse like the human trial's. No study of click width in
people was found, after searching for one.

## Envelope shape

How the loudness rises and falls each pulse. Two studies compare a sine
envelope against a square one and disagree, and others find that sharper or
sparser shapes beat a sine.

- [Han et al., Enhancement of the neural response during 40 Hz auditory entrainment in closed-eye state in human prefrontal region](https://pmc.ncbi.nlm.nih.gov/articles/PMC10050539/)
  (Cognitive Neurodynamics 17, online in 2022 and in print in 2023), read.
  With eyes closed, the sine sound gave the strongest 40 Hz response over the
  central-frontal region, and the square sound suppressed alpha rhythms.
  Limits:
  - Ten participants, two minutes per condition, a dry-electrode EEG.
  - The stimuli are described in a few sentences, as two "40 Hz auditory
    waveform with a 400 Hz barrier", which reads as a 400 Hz carrier shaped by
    a 40 Hz sine or square. That reading is a guess at a typo, and it would
    make the comparison `tone` against `gated_tone` here, not the `waveform`
    setting.
  - The square sound is described as 12.5 ms pulses with onsets 12.5 ms
    apart, which isn't 40 Hz as written, so half on and half off is assumed.
  - The sound level, the depth, and headphones or speakers aren't reported, so
    the two sounds may not have been equally loud.
  - The differences are reported at p < 0.05 for the 40 Hz response and
    p < 0.01 for alpha, by a bootstrap test, without effect sizes.
- Nagatani et al., Gamma-modulated human speech-originated sound evokes and
  entrains gamma wave in human brain (Applied Acoustics 211, 2023, DOI
  `10.1016/j.apacoust.2023.109518`), secondhand through the safety study
  below, which shares an author. It found the opposite: "square-wave
  modulation induced stronger EEG entrainment but was perceived as more
  unnatural and uncomfortable", and sine modulation was "more comfortable
  despite slightly weaker neural entrainment". The paper is open access but
  couldn't be fetched, and no database carries its abstract, so its stimuli,
  its participants, and the size of the difference are unknown here. Its
  record lists the drug company Shionogi as funder, and the next entry lists
  its first author at Pixie Dust Technologies, so it isn't independent work.
- [Nagatani, Chikamori, and Aiba, Loudness matching of 40 Hz pulse and amplitude-modulated sounds for gamma wave entrainment in brain](https://www.jstage.jst.go.jp/article/ast/46/2/46_e24.70/_article/-char/en)
  (Acoustical Science and Technology 46, 2025), read. Twenty listeners matched
  three 40 Hz sounds to a steady 1 kHz tone at 60 dB, over headphones:
  - a 1 kHz tone sine-modulated at full depth, this app's `tone` with no
    sharpness
  - one cycle of 1 kHz every 25 ms, a `pip` of 1 ms
  - a 1 ms square pulse every 25 ms, the human trial's click and this app's
    default

  With their A-weighted levels equal, the modulated tone needed "a correction
  of only 0.1 dB", the one-cycle pulse had to come down 12.5 dB, and the
  square pulse 20.8 dB, to sound as loud. Two things follow, both reasoning:
  - Comparisons that match the measured level favor pulses, which may be part
    of why the two studies above disagree.
  - This app balances its sounds by A-weighted power, the same measure, so
    its `click` and `pip` likely sound much louder than its `tone` at one
    volume setting, and a response compared across them at one setting is
    confounded by loudness.

  The paper also cites a conference report by the same group that the
  consistency of the response's timing rises about 0.2% per dB.

- [Van Canneyt et al., The effect of stimulus envelope shape on the auditory steady-state response](https://www.biorxiv.org/content/10.1101/541359v1)
  (Hearing Research 380, 2019, the link is its preprint), abstract. Twenty
  listeners, tones shaped by envelopes built from attack, hold, decay, and off
  segments, all at 40 Hz. "Increased off time and/or increased decay time led
  to responses with a larger signal-to-noise-ratio", several dB over a sine
  envelope. The attack time moved the response's timing more than its size.
  The full text couldn't be fetched, so the carrier, which shape was
  strongest, whether a plain half-on gate was tested, and whether a symmetric
  narrow swell like this app's gains as much as their long decay are unknown.
- John, Dimitrijevic, and Picton, Auditory steady-state responses to
  exponential modulation envelopes (Ear and Hearing 23, 2002), abstract. Sine
  envelopes raised to powers of 2 to 4 "increased response amplitudes by 21%
  at 55 dB pSPL, and by 29% at 35 dB pSPL". This is the family of shape
  `PulseSharpness` uses, with two cautions: they tested rates of 75 to 95 Hz
  and not 40, and this app's sharpness runs to a power of 16, past what they
  tested. The default sharpness is their highest power.
- The half-sine envelope of the dissertation above, on for half of each cycle
  with smooth edges, sits between this app's `tone` and `gated_tone`.

## Depth

- [Dimitrijevic et al., Human envelope following responses to amplitude modulation](https://pmc.ncbi.nlm.nih.gov/articles/PMC5031488)
  (Ear and Hearing 37, 2016), read. Noise modulated at 41 Hz, with the depth
  swept and held at set values: "greater amplitude with larger AM depths".
  Young listeners rose about evenly up to peaks "typically elicited by the 95
  to 100% AM depth", and the oldest group leveled off sooner. Full depth is
  the strongest.

- Roß et al. (Journal of the Acoustical Society of America 108, 2000),
  secondhand through the dissertation above: the response "decreases linearly
  when stimulus modulation depth is decreased in logarithmic steps".

## Carrier

- [Ross et al., Frequency specificity of 40 Hz auditory steady-state responses](https://researchgate.net/profile/Terence-Picton/publication/8593375_Frequency_specificity_of_40-Hz_auditory_steady-state_responses/links/6641358208aa54017a054133/Frequency-specificity-of-40-Hz-auditory-steady-state-responses.pdf)
  (2004, MEG), secondhand. The response falls as the carrier rises, about
  three times larger at 250 Hz than at 4000 Hz. Carriers closer together,
  like 250 against 440 Hz, aren't covered.
- Hu et al., above, agree in direction: lower carriers gave larger responses.
- Kuriki et al. (Hearing Research 296, 2013), secondhand through the
  dissertation: from 440 to 990 Hz the response "was invariant with tone
  frequencies when the level of sound pressure was adjusted along an
  equal-loudness curve". So within the range a small speaker plays, the pitch
  may matter only through loudness.

## Level

Playback level is the setting the app can't control, since it doesn't know the
device's output.

- [Van Eeckhoutte et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC6196616)
  (Trends in Hearing 22, 2018), read: the 40 Hz response "increases with
  increasing level (dB SPL) and is related to loudness growth", from 40 to
  80 dB SPL, and how fast it grows differs between listeners.
- Roß et al. (2000), secondhand through the dissertation: the response
  "increases linearly with logarithm of" the intensity, above a floor of
  about 10 dB SPL.
- The human studies above played 68 to 78 dB clicks, 75 dB SPL clicks and
  noise, or music capped at 80 dBA and chosen by listeners at about 58 dBA.

## Other formats

Not offered by the pulse page.

- Binaural beats, two tones a set distance apart with one in each ear.
  [Orozco Perez et al., Binaural beats through the auditory pathway](https://pmc.ncbi.nlm.nih.gov/articles/PMC7082494)
  (eNeuro, 2020), read. Sixteen listeners, 380 and 420 Hz for a 40 Hz beat,
  each tone alone in one ear or both mixed in both ears. The mixed version
  "was able to entrain the cortex more strongly", and neither changed mood.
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

- Dedicated lights, not screens. Martorell et al. used an LED bulb in a dark
  chamber, on and off for 12.5 ms each. Chan et al. used a white LED panel two
  feet square, about 400 lux at the eyes, its share of each cycle spent on not
  found. Both from summaries of the pages.
- [Lee et al., Optimal flickering light stimulation for entraining gamma waves in the human brain](https://pmc.ncbi.nlm.nih.gov/articles/PMC8355349)
  (Scientific Reports, 2021), read. Sixteen young adults wore glasses with
  small OLED panels switched fully on and off, half of each cycle on, across
  rates, colors, and brightnesses.
  - Brightness: 400 and 700 cd/m² beat 100 and 10, and didn't differ from each
    other. At 700 the glare and eye strain were "moderate to severe".
  - Color: white and red beat green and blue.
  - Rate: the response "was highest at 38 Hz, followed by 36 Hz and 34 Hz",
    stronger than at 40 Hz.
  - Its conclusion: "400 cd/m2 white light flickering at 34–38 Hz was most
    optimal."
- [Park et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC9481621) (Scientific
  Reports, 2022), read. The same glasses on thirty-five adults around seventy:
  32 and 34 Hz beat 38 and 40 Hz, the best rate fell with age, and 700 cd/m²
  beat 400 only slightly.
- [Jones et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC6700637) (Journal of
  Alzheimer's Disease, 2019), abstract, found the opposite on rate in a few
  case studies, "the largest response at 40 Hz", and more response with
  brighter light and with eyes open.
- [Zhang et al., 40 Hz light flicker alters human brain electroencephalography microstates and complexity](https://pmc.ncbi.nlm.nih.gov/articles/PMC8710722)
  (Frontiers in Neuroscience, 2021), read in part. LED strips switched between
  full brightness and dark by a microcontroller raised 40 Hz power over the
  back of the head in twenty young adults, after 30 seconds of flicker. Its
  methods contradict themselves in places, also describing a computer screen
  and a cycle length that isn't 40 Hz.
- A typical monitor at full brightness is at or under the 400 cd/m² of those
  studies, from memory, and the glasses sat two centimeters from the eye,
  filling far more of the view than a screen does. Lux at the eyes and cd/m²
  at the source don't convert without the geometry.

### Whether the light does what's hoped

- [Soula et al., Forty-hertz light stimulation does not entrain native gamma oscillations in Alzheimer's disease model mice](https://pmc.ncbi.nlm.nih.gov/articles/PMC10839995)
  (Nature Neuroscience 26, 2023), abstract. The flicker "did not engage native
  gamma oscillations", reached deep structures only weakly, left plaques
  unchanged, and "mice avoided 40-Hz flickering light".
- [Duecker et al., No evidence for entrainment: endogenous gamma oscillations and rhythmic flicker responses coexist in visual cortex](https://pmc.ncbi.nlm.nih.gov/articles/PMC8336697)
  (Journal of Neuroscience, 2021), read. In twenty-two people, with a
  sine-shaped flicker from 52 to 90 Hz, the response to the flicker and the
  brain's own gamma rhythm came from "separate, coexistent generators". It
  didn't test 40 Hz.

So a response at the flicker's rate, which everything above measures, may not
be the brain's own rhythm being driven.

### Gentler light

- [Hansen et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC11606973)
  (Scientific Reports, 2024), read in part. LEDs behind a diffuser compared a
  full on and off flicker, a color flicker, and "invisible spectral flicker",
  which alternates two whites that look alike. From a summary of the page: the
  40 Hz response was strongest for the full flicker and weakest for the
  invisible one, and the discomfort ran the same way. It also cites a lighting
  guideline that recommends very shallow flicker at rates this low.
- The pattern across these is that the comfortable versions give the weaker
  response, the same trade as sound's envelope shape.

### On a monitor

A monitor shows whole frames, so the refresh rate decides what's possible.

- A refresh rate that's a whole multiple of 40 gives identical cycles: three
  frames per flash at 120 Hz, six at 240 Hz. Only an even count allows half on
  and half off.
- [Chen et al.](https://doi.org/10.1088/1741-2552/ab2b7d) (Journal of Neural
  Engineering 16, 2019), abstract, is the nearest precedent: sine and square
  flicker from 6 to 40 Hz "on a conventional 120 Hz LCD screen", both of which
  drove strong responses in twelve people. The square did better for its
  purpose, telling flickers apart quickly. It gives no result for 40 Hz alone.
- At other refresh rates,
  [Nakanishi et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC4053390)
  (PLoS ONE, 2014, read in part) samples a square wave once per frame, which
  mixes cycles of two lengths. The responses were comparable to an exact
  flicker in most measures. They tested up to 15 Hz on 75 and 120 Hz displays
  and state the limit: "any frequency up to half of the monitor refresh rate".
- So a 60 Hz display can't show 40 Hz, and a display needs more than 80 Hz to
  try. At 144 Hz the mixed cycles are three and four frames long, 48 and
  36 Hz. This follows from their stated limit and is reasoning: nothing near
  40 Hz was tested, and the mix may matter more with so few frames per cycle.
- [Andersen](https://pmc.ncbi.nlm.nih.gov/articles/PMC4687115)
  (BMC Neuroscience, 2015), from a summary of the page, blends each frame's
  brightness to reach rates the refresh rate doesn't divide, and reports stray
  components at an 85 Hz refresh rate that were gone at 120 Hz. Fading the
  brightness along a sine sampled each frame should likewise add a component
  at the refresh rate minus 40, which is reasoning.
- Refresh rates are often a little off their nominal value, 119.88 for 120, so
  a flash locked to frames drifts against a 40 Hz sound unless one rate is
  derived from the other. Memory and reasoning.
- A browser paces frames with `requestAnimationFrame`, doesn't report the
  refresh rate, and can drop frames.
- LCD pixels take time to change and some backlights flicker on their own,
  which blurs or adds to a flash. Memory.
- Studies have used ordinary screens and tablets for 40 Hz light without
  reporting the refresh rate or measuring the response, so they don't show
  that it works:
  [Hsiung et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC10901250) (Journal
  of Vision, 2024) and
  [McNett et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC10379682)
  (Healthcare, 2023), both from summaries.

### Safety

- Fisher et al., Visually sensitive seizures: an updated review by the
  Epilepsy Foundation (Epilepsia 63, 2022, DOI `10.1111/epi.17175`), abstract:
  "flashes brighter than 20 candelas/m2 at 3-60 (particularly 15-20) Hz
  occupying at least 10 to 25% of the visual field are a risk". A full-screen
  40 Hz flash on a monitor meets all three, which is reasoning.
- [Kasteleijn-Nolst Trenité et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC11995705)
  (Epilepsy and Behavior Reports, 2025), read: "maximal risk usually in the
  range of 10–25 flashes per second", with some people affected from 3 up to
  60, and phone flashes rarely a cause "because of the small screen size". How
  much lower the risk is at 40 Hz than at its peak wasn't readable.
- [Hermes et al., Gamma oscillations and photosensitive epilepsy](https://pmc.ncbi.nlm.nih.gov/articles/PMC5438467)
  (Current Biology, 2017), read: photosensitivity affects up to a few percent
  of people, and photosensitive epilepsy about one in ten thousand, more among
  the young. The piece is mostly about still patterns.
- [WCAG 2.3.1](https://www.w3.org/WAI/WCAG21/Understanding/three-flashes-or-below-threshold.html),
  read: content must not flash more than three times a second unless the
  flashing area is small, about 341 by 256 CSS pixels, or the change in
  brightness is slight. It gives no upper rate above which flashing is treated
  as safe, so a full-screen 40 Hz flash fails it by design.
- A light would need a warning and an explicit choice to start, and a small or
  dim flash is safer and a weaker stimulus. Nothing found addresses seizure
  risk from 40 Hz stimulation in particular.

## How the defaults follow

- The rate is 40 Hz and the sound is a `click` at 1 ms, the stimulus of the
  human trial, with some support for clicks over modulated noise.
- `DEFAULT_PULSE_SHARPNESS` is partway rather than a sine, on Van Canneyt et
  al. at 40 Hz and John et al. at higher rates. The value is a pick, not a
  measured optimum.
- The depth is full, on Dimitrijevic et al.
- `DEFAULT_PULSE_DUTY` is a quarter of a period rather than half, on the
  off-time result of Van Canneyt et al. and the dissertation's review. The
  value is a pick. Its loudness is held to that of half a period.
- The pitch stays at A4. Lower carriers gave larger responses across a wide
  range, but Kuriki et al. found none from 440 Hz up once loudness was
  matched, and small speakers lose the lows.

## Open questions

- Why Han et al. and Nagatani et al. disagree on sine against square. Loudness
  matching is one candidate, and reading Nagatani et al. would help.
- What Van Canneyt et al.'s strongest shape was, to tune the sharpness and the
  `gated_tone` width against. Needs the full text.
- Whether clicks or modulated tones drive a stronger response in people, at a
  matched pitch and a matched loudness.
- Whether to balance this app's sounds by loudness instead of power, given
  Nagatani, Chikamori, and Aiba's corrections. It would make `click` and `pip`
  far quieter than now.
- Whether click width changes the response. Nothing found.
- For a light, whether a rate under 40 Hz would be the better default, as Lee
  et al. and Park et al. found, and whether to tie it to the sound's rate.
