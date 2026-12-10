# Pulse research: sound

The studies behind the sound defaults of the
[pulse page](https://earbetter.ryanatkn.com/pulse), set in `src/lib/pulse.ts`.
"The response" throughout is the auditory steady-state response (ASSR), the
brain activity that follows the sound's rate. The
[overview](pulse-research.md) has the defaults and how they follow, the app's
terms, the cautions about what the response means, and what each entry's
"read", "abstract", and other tags mean.

## Rate

The response is largest when a sound repeats near 40 Hz, for clicks and for
amplitude-modulated tones and noise alike. Reviews credit this to Galambos et
al. (1981) and Picton et al. (2003), both secondhand.

- [A 2024 rat study](https://link.springer.com/article/10.1038/s41598-024-66697-4)
  found 40 Hz amplitude modulation gave a larger response than 20, 30, and
  80 Hz, and attributes it to more consistent timing, not a larger signal.
  Secondhand.

## Sound

Click trains are the classic stimulus, and the one used by the trials of 40 Hz
stimulation for Alzheimer's disease, Martorell et al. and Chan et al. below.
Sounds made by modulating a carrier are the other standard.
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
- [Legget et al., MEG and EEG demonstrate similar test-retest reliability of the 40 Hz auditory steady-state response](https://pmc.ncbi.nlm.nih.gov/articles/PMC5348916)
  (International Journal of Psychophysiology, 2017), read. The same sounds
  with MEG: the clicks' edge held only for how consistently the response was
  timed, in one hemisphere, and not for its power.
- [Hu et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC11055513) (PeerJ,
  2024), abstract: "Filtered clicks elicited larger ASSRs compared to
  high-frequency SAM tones", meaning tones on a high carrier with their
  loudness modulated by a sine. High-pitched sounds of either kind gave
  smaller responses than low-pitched modulated tones, so the pitch may matter
  as much as the kind of sound.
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

Not every click here is this app's `click`, a single rectangular pulse like
the human trial's: Voicikas's are bursts of noise, and Hu et al.'s are
filtered. No study of click width in people was found, after searching for
one.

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
  `10.1016/j.apacoust.2023.109518`), secondhand through Sato et al.'s safety
  study under [Other formats](#other-formats), which shares an author. It
  found the opposite of Han et al.: "square-wave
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
  - Comparisons that match the measured level favor pulses, since the pulses
    then sound louder, which may be part of why Han et al. and Nagatani et
    al. disagree.
  - Matched by power, as this app's sounds were, a `click` and `pip` likely
    sound much louder than a `tone` at one volume setting, and a response
    compared across them at one setting is confounded by loudness. The app
    now goes halfway toward matching loudness, see [Level](#level).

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
  tested. This app's default sharpness of 0.5 is a power of 4, their highest.
- The half-sine envelope of Voicikas's dissertation, on for half of each cycle
  with smooth edges, sits between this app's `tone` and `gated_tone`.

## Depth

- [Dimitrijevic et al., Human envelope following responses to amplitude modulation](https://pmc.ncbi.nlm.nih.gov/articles/PMC5031488)
  (Ear and Hearing 37, 2016), read. Noise modulated at 41 Hz, with the depth
  swept and held at set values: "greater amplitude with larger AM depths".
  Young listeners rose about evenly up to peaks "typically elicited by the 95
  to 100% AM depth", and the oldest group leveled off sooner. Full depth is
  the strongest.
- Ross et al. (Journal of the Acoustical Society of America 108, 2000),
  secondhand through Voicikas's dissertation: the response "decreases linearly
  when stimulus modulation depth is decreased in logarithmic steps".

## Carrier

- [Ross et al., Frequency specificity of 40 Hz auditory steady-state responses](https://researchgate.net/profile/Terence-Picton/publication/8593375_Frequency_specificity_of_40-Hz_auditory_steady-state_responses/links/6641358208aa54017a054133/Frequency-specificity-of-40-Hz-auditory-steady-state-responses.pdf)
  (2004, MEG), secondhand. The response falls as the carrier rises, about
  three times larger at 250 Hz than at 4000 Hz. Carriers closer together,
  like 250 against 440 Hz, aren't covered.
- Hu et al., above, agree in direction: lower carriers gave larger responses.
- Kuriki et al. (Hearing Research 296, 2013), secondhand through Voicikas's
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
- Ross et al. (2000), secondhand through Voicikas's dissertation: the response
  "increases linearly with logarithm of" the intensity, above a floor of
  about 10 dB SPL.
- For comparison, Chan et al. played clicks at 68 to 78 dB, McFadden et al.
  clicks and noise at 75 dB SPL, Voicikas bursts and tones at 60 dBA, and
  Sato et al. music capped at 80 dBA that listeners set to about 58 dBA.

How the app balances its sounds, all reasoning:

- It estimates loudness by splitting a sound into the ear's frequency bands,
  compressing the power in each, and summing them. A click spreads its power
  across many bands and a tone keeps it in one, so at equal power the click
  comes out louder, which is the direction of Nagatani, Chikamori, and Aiba's
  corrections.
- The estimate's three constants are fit to that study's three sounds, which
  it reproduces at about 0, 13, and 19 dB against the measured 0.1, 12.5, and
  20.8. Three sounds can't confirm three constants, the study matched them at
  one pitch and level over headphones, and the estimate ignores how hearing
  follows a sound over time. It's a rough guide, not a measurement.
- So the app moves each sound only halfway, in dB, from its power-matched
  level toward the loudness of `tone` at its defaults, and only ever down. At
  the defaults that turns `click` and `noise` down the most, about 7 to 8 dB,
  and `pip` the least, about 2 dB. `noise` and `gated_tone` weren't in the
  study, so theirs rest on the estimate alone.

## Variation

Whether the sound can vary as it plays. The page keeps the timing fixed and
offers a melody, off by default, that moves only the pitch of `pip`, `tone`,
and `gated_tone`.

- Timing. The response is the brain following a steady rate, so irregular
  timing works against it. The mouse studies behind the trials, Iaccarino et
  al. (Nature, 2016) and Martorell et al. above, are recalled as including a
  control with pulses at irregular intervals and the same average rate, which
  didn't have the effects of the steady 40 Hz. Memory, not looked up, and no
  study of irregular timing in people was looked for.
- Pitch. Kuriki et al., under [Carrier](#carrier), found the response
  unchanged from 440 to 990 Hz at a matched loudness, so a pitch that moves
  inside a range like that should cost little. Reasoning: no study here
  varied the pitch while it played. The app's melody spans an octave each way
  from the pitch, wider than that range at its low end, and doesn't match the
  loudness of its notes.
- Content. Sato et al., under [Other formats](#other-formats), modulated
  whole songs at 40 Hz and most listeners wanted to keep using it, though it
  measured comfort and not the response.
- Attention. Voicikas, under [Sound](#sound), found the response to noise
  bursts rose when listeners attended to them and fell when they read. That
  a less monotonous sound holds attention better over an hour is a guess.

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
