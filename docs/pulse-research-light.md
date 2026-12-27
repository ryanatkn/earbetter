# Pulse research: light

The pulse page has no flashing light. These are notes for if it gets one:
whether it's safe, whether a monitor can show it, what the studies used, and
whether it does what's hoped. The [overview](pulse-research.md) has what the
studies measure, the cautions, and what each entry's "read", "abstract", and
other tags mean.

In short: a full-screen 40 Hz flash is a recognized seizure risk and fails
WCAG by design, so a light would need a warning and an opt-in, and a smaller
or dimmer flash is safer but weaker. A monitor needs a refresh rate above
80 Hz to show 40 Hz at all, and shows identical cycles only at multiples of
40, like 120 and 240 Hz. The studies used dedicated lights, often brighter than a monitor and
nearer the eye, and the response peaked between 32 and 40 Hz depending on the
study and age.

## Safety

- Fisher et al., Visually sensitive seizures: an updated review by the
  Epilepsy Foundation (Epilepsia 63, 2022, DOI `10.1111/epi.17175`), abstract:
  "flashes brighter than 20 candelas/m2 at 3-60 (particularly 15-20) Hz
  occupying at least 10 to 25% of the visual field are a risk". A full-screen
  40 Hz flash on a monitor meets all three, which is reasoning.
- [Kasteleijn-Nolst Trenité et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC11995705)
  (Epilepsy and Behavior Reports, 2025), read: "maximal risk usually in the
  range of 10–25 flashes per second", with some people affected from 3 up to
  60, and phone flashes rarely a cause "because of the small screen size". The
  part of the page saying how much lower the risk is at 40 Hz than at its
  peak couldn't be read.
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
  dim flash is safer and a weaker stimulus, which is reasoning. Nothing found
  addresses seizure risk from 40 Hz stimulation in particular.

## On a monitor

A monitor shows whole frames, so the refresh rate decides what's possible.

- A refresh rate that's a whole multiple of 40 gives identical cycles: three
  frames per cycle at 120 Hz, six at 240 Hz. Only an even count allows half on
  and half off, so at 120 Hz a flash is one or two frames of the three.
- [Chen et al.](https://doi.org/10.1088/1741-2552/ab2b7d) (Journal of Neural
  Engineering 16, 2019), abstract, is the nearest precedent for flicker near
  40 Hz on a monitor: sine and square
  flicker from 6 to 40 Hz "on a conventional 120 Hz LCD screen", both of which
  drove strong responses in twelve people. The square did better for its
  purpose, telling flickers apart quickly. It gives no result for 40 Hz alone.
- For refresh rates that aren't a multiple of the flicker's rate,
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

## What the studies used

- Dedicated lights, not screens. The two trials in
  [Sound](pulse-research-sound.md#sound) paired light with their clicks.
  Martorell et al. used an LED bulb in a dark chamber, on and off for 12.5 ms
  each. Chan et al. used a white LED panel two feet square, about 400 lux at
  the eyes, and how much of each cycle it was on wasn't found. Both from
  summaries of the pages.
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
- A typical monitor at full brightness is at or under the 400 cd/m² of Lee
  et al. and Park et al., from memory, and the glasses sat two centimeters from the eye,
  filling far more of the view than a screen does. Lux at the eyes and cd/m²
  at the source don't convert without the geometry.

## Gentler light

- [Hansen et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC11606973)
  (Scientific Reports, 2024), read in part. LEDs behind a diffuser compared a
  full on and off flicker, a color flicker, and "invisible spectral flicker",
  which alternates two whites that look alike. From a summary of the page: the
  40 Hz response was strongest for the full flicker and weakest for the
  invisible one, and the discomfort ran the same way. It also cites a lighting
  guideline that recommends very shallow flicker at rates this low.
- The pattern across these is that the comfortable versions give the weaker
  response, the same trade as sound's
  [envelope shape](pulse-research-sound.md#envelope-shape).

## Whether the light does what's hoped

- [Soula et al., Forty-hertz light stimulation does not entrain native gamma oscillations in Alzheimer's disease model mice](https://pmc.ncbi.nlm.nih.gov/articles/PMC10839995)
  (Nature Neuroscience 26, 2023), abstract. The flicker "did not engage native
  gamma oscillations", reached deep structures only weakly, left plaques
  unchanged, and "mice avoided 40-Hz flickering light".
- [Duecker et al., No evidence for entrainment: endogenous gamma oscillations and rhythmic flicker responses coexist in visual cortex](https://pmc.ncbi.nlm.nih.gov/articles/PMC8336697)
  (Journal of Neuroscience, 2021), read. In twenty-two people, with a
  sine-shaped flicker from 52 to 90 Hz, the response to the flicker and the
  brain's own gamma rhythm came from "separate, coexistent generators". It
  didn't test 40 Hz.

So a response at the flicker's rate, which every study in these notes
measures, may not be the brain's own rhythm being driven.
