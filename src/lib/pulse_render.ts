import { clamp } from '@fuzdev/fuz_util/maths.ts';

import type { Frequency } from './audio_helpers.ts';
import { midi_to_freq } from './music.ts';
import {
	PulseRate,
	type PulseTrainSound,
	PulseWidth,
	to_pulse_width_range,
	DEFAULT_PULSE_WIDTHS,
	PulseDuty,
	DEFAULT_PULSE_DUTY,
	PulseDepth,
	DEFAULT_PULSE_DEPTH,
	PulseSharpness,
	DEFAULT_PULSE_SHARPNESS,
	PulseWaveform,
	DEFAULT_PULSE_WAVEFORM,
	PulsePitch,
	DEFAULT_PULSE_PITCH,
	DEFAULT_PULSE_RATE,
	PULSE_MELODY_INTERVALS
} from './pulse.ts';
import {
	to_hann,
	to_pulse_bands,
	to_pulse_loudness,
	to_pulse_loudness_gain,
	transform_fourier
} from './pulse_loudness.ts';

/**
 * The exponent of the sharpest swell, see `to_pulse_swell_exponent`.
 * At this a swell is above half loudness for about an eighth of a period.
 */
export const PULSE_SWELL_EXPONENT_MAX = 16;

/**
 * Converts a sharpness to the exponent its swell raises a sine swell to, from `1` up to
 * `PULSE_SWELL_EXPONENT_MAX`, exponentially so the swell narrows evenly along the sharpness.
 */
export const to_pulse_swell_exponent = (sharpness: PulseSharpness): number =>
	PULSE_SWELL_EXPONENT_MAX ** sharpness;

/**
 * The loudness of a swell at `phase`, from silence up to `1` at phase `0`.
 * It's a sine swell raised to `exponent`, the exponential envelope of hearing research.
 * @param phase - in radians
 * @param exponent - see `to_pulse_swell_exponent`
 */
export const to_pulse_swell_value = (phase: number, exponent: number): number =>
	((1 + Math.cos(phase)) / 2) ** exponent;

/**
 * How many harmonics a swell is made from, more than the sharpest swell has above the noise floor.
 */
const PULSE_SWELL_HARMONICS = 32;

/**
 * How many points of a swell are measured to find its harmonics,
 * enough that the ones past `PULSE_SWELL_HARMONICS` don't fold back into them.
 */
const PULSE_SWELL_RESOLUTION = 1024;

/**
 * A swell as the harmonics of an oscillator, which can't hold a constant offset,
 * so the oscillator plays the swell centered on its `mean` and doubled:
 * it swings from `-2 * mean` up to `2 * (1 - mean)`, which for a sine swell is `-1` to `1`.
 */
export interface PulseSwellWave {
	/**
	 * The cosine terms for `createPeriodicWave`, to be used without normalization.
	 */
	readonly real: Float32Array<ArrayBuffer>;
	/**
	 * The sine terms, all zero because a swell is symmetric around its peak.
	 */
	readonly imag: Float32Array<ArrayBuffer>;
	/**
	 * The average of the swell, between `0` and `1`.
	 */
	readonly mean: number;
	/**
	 * The average of the swell's square.
	 */
	readonly power: number;
}

/**
 * The waves made by `to_pulse_swell_wave`, at most one per `PulseSharpness`,
 * which is rounded to hundredths.
 */
const swell_waves: Map<number, PulseSwellWave> = new Map();

/**
 * The wave of the swell at `sharpness`, shared by every caller, so its arrays must not be changed.
 * Playing it with an oscillator instead of a rendered loop keeps the rate exact
 * and lets it glide when the rate changes.
 */
export const to_pulse_swell_wave = (sharpness: PulseSharpness): PulseSwellWave => {
	let wave = swell_waves.get(sharpness);
	if (!wave) {
		wave = create_swell_wave(sharpness);
		swell_waves.set(sharpness, wave);
	}
	return wave;
};

const create_swell_wave = (sharpness: PulseSharpness): PulseSwellWave => {
	if (sharpness === 0) {
		// exactly a sine swell, with none of the rounding of measuring it
		return {
			real: new Float32Array([0, 1]),
			imag: new Float32Array(2),
			mean: 0.5,
			power: 0.375
		};
	}
	const exponent = to_pulse_swell_exponent(sharpness);
	const real = new Float32Array(PULSE_SWELL_HARMONICS + 1);
	let sum = 0;
	let sum_of_squares = 0;
	for (let i = 0; i < PULSE_SWELL_RESOLUTION; i++) {
		const phase = (2 * Math.PI * i) / PULSE_SWELL_RESOLUTION;
		const v = to_pulse_swell_value(phase, exponent);
		sum += v;
		sum_of_squares += v * v;
		for (let k = 1; k <= PULSE_SWELL_HARMONICS; k++) {
			// doubled once as a harmonic's share of the swell and again for the doubled swing
			real[k]! += (4 * v * Math.cos(k * phase)) / PULSE_SWELL_RESOLUTION;
		}
	}
	return {
		real,
		imag: new Float32Array(real.length),
		mean: sum / PULSE_SWELL_RESOLUTION,
		power: sum_of_squares / PULSE_SWELL_RESOLUTION
	};
};

/**
 * The average power of a carrier whose loudness follows an envelope that rests at `1 - depth`
 * and a shape lifts by `depth`, relative to the carrier's own.
 * @param mean - the average of the shape, from `0` to `1`
 * @param mean_square - the average of the shape's square
 * @param depth
 */
const to_envelope_power = (mean: number, mean_square: number, depth: PulseDepth): number => {
	const rest = 1 - depth;
	return rest * rest + 2 * rest * depth * mean + depth * depth * mean_square;
};

/**
 * The level that brings a sound of `power` up or down to `reference`,
 * capped at `PULSE_WIDTH_LEVEL_MAX`, and `1` for a silent sound.
 * The powers can be any measure that grows with the square of the samples.
 */
const to_matching_level = (reference: number, power: number): number => {
	if (power <= 0) return 1;
	return Math.min(PULSE_WIDTH_LEVEL_MAX, Math.sqrt(reference / power));
};

/**
 * The average power of a carrier whose loudness follows a swell, relative to the carrier's own,
 * for an envelope that rests at `1 - depth` and the swell lifts by `depth`.
 */
export const to_pulse_swell_power = (wave: PulseSwellWave, depth: PulseDepth): number =>
	to_envelope_power(wave.mean, wave.power, depth);

const SINE_SWELL_WAVE = to_pulse_swell_wave(0);

/**
 * The level that gives a swell the loudness of a sine swell, capped at `PULSE_WIDTH_LEVEL_MAX`,
 * so the sharpness changes the character of the sound and not its volume,
 * like `to_pulse_gate_level` does for the width of a `gated_tone`.
 * @param wave - the swell, see `to_pulse_swell_wave`
 * @param depth - the depth of the swell, which both shapes share
 */
export const to_pulse_swell_level = (wave: PulseSwellWave, depth: PulseDepth): number =>
	to_matching_level(
		to_pulse_swell_power(SINE_SWELL_WAVE, depth),
		to_pulse_swell_power(wave, depth)
	);

/**
 * Scales each waveform to about the loudness of a sine by matching their average power,
 * because a square carries twice the power of a sine with the same peak.
 */
export const PULSE_WAVEFORM_LEVELS: Readonly<Record<PulseWaveform, number>> = {
	sine: 1,
	triangle: Math.sqrt(3 / 2),
	square: Math.SQRT1_2,
	sawtooth: Math.sqrt(3 / 2)
};

/**
 * How long a `gated_tone` takes to switch on or off, in seconds.
 * An instant switch would add a click of its own at each edge.
 */
export const PULSE_GATE_RAMP_DURATION = 0.001;

/**
 * The length of the looped noise in seconds, long enough that the repetition isn't heard.
 */
export const PULSE_NOISE_DURATION = 2;

/**
 * How much of the looped noise blends its end into its start, in seconds.
 */
const NOISE_BLEND_DURATION = 0.05;

const to_shape_length = (sample_rate: number, duration: number): number =>
	Math.max(1, Math.round(duration * sample_rate));

/**
 * Converts a width to the duration of one pulse of `sound` at `rate`,
 * moved into the range that sounds, see `to_pulse_width_range`.
 * @param sound
 * @param width
 * @param rate
 * @returns the duration in seconds
 */
export const to_pulse_shape_duration = (
	sound: PulseTrainSound,
	width: PulseWidth,
	rate: PulseRate
): number => {
	const { min, max } = to_pulse_width_range(sound, rate);
	return clamp(width, min, max) / 1000;
};

/**
 * The length of a shape in samples, which may be fractional,
 * rounded off far below a sample so float error doesn't add a sample.
 */
const to_exact_length = (sample_rate: number, duration: number): number =>
	Math.round(duration * sample_rate * 1e6) / 1e6;

/**
 * Creates the shape of one `click`, a rectangular pulse.
 * A duration that ends partway through a sample ends with that fraction of a sample,
 * keeping the click's area, so the width changes the sound smoothly between whole samples
 * and a click shorter than a sample is one quieter sample.
 * @param sample_rate
 * @param duration - in seconds
 */
export const create_pulse_click_shape = (
	sample_rate: number,
	duration: number = DEFAULT_PULSE_WIDTHS.click / 1000
): Float32Array<ArrayBuffer> => {
	const length = to_exact_length(sample_rate, duration);
	const shape = new Float32Array(Math.max(1, Math.ceil(length))).fill(1);
	shape[shape.length - 1] = length - (shape.length - 1);
	return shape;
};

/**
 * Creates the shape of one `soft_click`, a click with its edges rounded off.
 * Shorter than a sample it's one sample scaled down like a `click`,
 * because there's no room left to round off.
 * @param sample_rate
 * @param duration - in seconds
 */
export const create_pulse_soft_click_shape = (
	sample_rate: number,
	duration: number = DEFAULT_PULSE_WIDTHS.soft_click / 1000
): Float32Array<ArrayBuffer> => {
	const length = to_exact_length(sample_rate, duration);
	if (length < 1) return new Float32Array([length]);
	const shape = new Float32Array(to_shape_length(sample_rate, duration));
	for (let i = 0; i < shape.length; i++) {
		shape[i] = to_hann(i, shape.length);
	}
	return shape;
};

/**
 * The amplitude of the `k`th harmonic of `waveform`, as a sine term,
 * from the series of the ideal wave with the peak of a sine.
 */
const to_waveform_harmonic = (waveform: PulseWaveform, k: number): number => {
	switch (waveform) {
		case 'sine':
			return k === 1 ? 1 : 0;
		case 'square':
			return k % 2 === 1 ? 4 / (Math.PI * k) : 0;
		case 'triangle':
			return k % 2 === 1 ? ((k % 4 === 1 ? 1 : -1) * 8) / (Math.PI * k) ** 2 : 0;
		case 'sawtooth':
			return ((k % 2 === 1 ? 1 : -1) * 2) / (Math.PI * k);
	}
};

/**
 * How many points of one cycle a waveform table holds per harmonic, at least,
 * so interpolating between them is off by about 2% of the highest harmonic and far less of the rest.
 */
const WAVEFORM_TABLE_POINTS_PER_HARMONIC = 16;

const WAVEFORM_TABLE_LENGTH_MIN = 1024;

/**
 * How many tables `to_waveform_table` keeps, room for every pitch a melody moves among
 * twice over, because a melody renders a pip at each, see `PULSE_MELODY_INTERVALS`.
 */
const WAVEFORM_TABLE_CACHE_SIZE = 2 * PULSE_MELODY_INTERVALS.length;

/**
 * The tables made by `to_waveform_table`, least recently used first.
 */
const waveform_tables: Map<string, Float64Array> = new Map();

/**
 * One cycle of `waveform` with its harmonics up to `harmonics`, for reading at any phase
 * with `to_table_value`, leaving out those above the Nyquist frequency like `OscillatorNode` does,
 * because a sharp-edged wave sampled directly would alias into tones that aren't in it.
 * It's built from its harmonics by one Fourier transform,
 * and the last point repeats the first, so reading never wraps.
 * @param waveform
 * @param harmonics - how many harmonics fit below the Nyquist frequency
 */
const to_waveform_table = (waveform: PulseWaveform, harmonics: number): Float64Array => {
	const key = `${waveform} ${harmonics}`;
	let values = waveform_tables.get(key);
	if (values) {
		// moves it to the end, the most recently used
		waveform_tables.delete(key);
		waveform_tables.set(key, values);
		return values;
	}
	let length = WAVEFORM_TABLE_LENGTH_MIN;
	while (length < harmonics * WAVEFORM_TABLE_POINTS_PER_HARMONIC) length <<= 1;
	// a transform of the sine terms placed in the imaginary parts
	// gives the sum of the sines in the real parts
	const real = new Float64Array(length);
	const imag = new Float64Array(length);
	for (let k = 1; k <= harmonics; k++) imag[k] = to_waveform_harmonic(waveform, k);
	transform_fourier(real, imag);
	values = new Float64Array(length + 1);
	values.set(real);
	values[length] = values[0]!;
	waveform_tables.set(key, values);
	if (waveform_tables.size > WAVEFORM_TABLE_CACHE_SIZE) {
		waveform_tables.delete(waveform_tables.keys().next().value!);
	}
	return values;
};

/**
 * Reads `table` at `phase`, interpolating between its points.
 * @param table - see `to_waveform_table`
 * @param phase - in radians
 */
const to_table_value = (table: Float64Array, phase: number): number => {
	const length = table.length - 1;
	const cycles = phase / (2 * Math.PI);
	const position = (cycles - Math.floor(cycles)) * length;
	const i = Math.min(Math.floor(position), length - 1);
	return table[i]! + (table[i + 1]! - table[i]!) * (position - i);
};

/**
 * Returns a reader of `waveform` at a tone of `frequency`, with its harmonics up to the Nyquist
 * frequency, that takes a phase in radians.
 * A sine is cheaper to compute exactly than to read from a table.
 */
const to_waveform_reader = (
	waveform: PulseWaveform,
	sample_rate: number,
	frequency: Frequency
): ((phase: number) => number) => {
	if (waveform === 'sine') return Math.sin;
	const table = to_waveform_table(waveform, Math.max(1, Math.floor(sample_rate / 2 / frequency)));
	return (phase) => to_table_value(table, phase);
};

/**
 * Creates the shape of one `pip`, a burst of a tone that eases in and out.
 * Every pip centers on a crest of the wave, so the pips of a train are identical,
 * and a pip narrower than a cycle is a bump like a `soft_click`
 * instead of a faint sliver of the wave near its zero crossing.
 * Waveforms are scaled by `PULSE_WAVEFORM_LEVELS` and then down to peak at full scale or less,
 * so a pip never clips but the waveforms with sharp peaks are a little quieter than a sine.
 * @param sample_rate
 * @param frequency - the frequency of the tone in Hz
 * @param duration - in seconds
 * @param waveform
 */
export const create_pulse_pip_shape = (
	sample_rate: number,
	frequency: Frequency,
	duration: number = DEFAULT_PULSE_WIDTHS.pip / 1000,
	waveform: PulseWaveform = DEFAULT_PULSE_WAVEFORM
): Float32Array<ArrayBuffer> => {
	const shape = new Float32Array(to_shape_length(sample_rate, duration));
	const level = PULSE_WAVEFORM_LEVELS[waveform];
	const read_wave = to_waveform_reader(waveform, sample_rate, frequency);
	let peak = 0;
	// the middle of the window, where the wave is at its crest, a quarter cycle into a sine
	const middle = (shape.length - 1) / 2;
	for (let i = 0; i < shape.length; i++) {
		const phase = (2 * Math.PI * frequency * (i - middle)) / sample_rate + Math.PI / 2;
		const v = to_hann(i, shape.length) * level * read_wave(phase);
		shape[i] = v;
		peak = Math.max(peak, Math.abs(v));
	}
	if (peak > 1) {
		for (let i = 0; i < shape.length; i++) shape[i]! /= peak;
	}
	return shape;
};

/**
 * Creates the loudness of a `gated_tone` across the share of a period it's switched on,
 * ramping up from silence and back down at the edges.
 * @param sample_rate
 * @param rate
 * @param duty
 * @param ramp_duration - in seconds
 */
export const create_pulse_gate_shape = (
	sample_rate: number,
	rate: PulseRate,
	duty: PulseDuty = DEFAULT_PULSE_DUTY,
	ramp_duration: number = PULSE_GATE_RAMP_DURATION
): Float32Array<ArrayBuffer> => {
	const shape = new Float32Array(Math.max(1, Math.floor((sample_rate / rate) * duty))).fill(1);
	const ramp_length = Math.min(Math.round(ramp_duration * sample_rate), shape.length >> 1);
	for (let i = 0; i < ramp_length; i++) {
		// the rising half of the window, mirrored for the falling edge
		const v = to_hann(i, ramp_length * 2);
		shape[i] = v;
		shape[shape.length - 1 - i] = v;
	}
	return shape;
};

/**
 * Renders a loop that repeats `shape` at `rate`.
 *
 * A period is rarely a whole number of samples, and looping one rounded period
 * would play a slightly wrong rate, so the loop spans about a second of whole periods
 * with each `shape` placed at its nearest sample.
 * @param sample_rate - the sample rate of the `AudioContext` that plays the loop
 * @param rate
 * @param shape - the samples of one pulse, which should be shorter than a period
 * @returns the samples of one channel, to be played looping
 */
export const create_pulse_train_samples = (
	sample_rate: number,
	rate: PulseRate,
	shape: Float32Array
): Float32Array<ArrayBuffer> => {
	const periods = Math.max(1, Math.round(rate));
	const samples = new Float32Array(Math.round((periods * sample_rate) / rate));
	for (let i = 0; i < periods; i++) {
		const start = Math.round((i * sample_rate) / rate);
		samples.set(shape.subarray(0, samples.length - start), start);
	}
	return samples;
};

/**
 * Renders a loop of pink noise, which sounds softer than white noise
 * because its energy falls off toward the high frequencies.
 * The end of the loop is blended into its start so the seam isn't heard.
 * @param sample_rate - the sample rate of the `AudioContext` that plays the loop
 * @param random
 * @param duration - in seconds
 * @returns the samples of one channel peaking at full scale, to be played looping
 */
export const create_pulse_noise_samples = (
	sample_rate: number,
	random: () => number = Math.random,
	duration: number = PULSE_NOISE_DURATION
): Float32Array<ArrayBuffer> => {
	const length = Math.max(1, Math.round(duration * sample_rate));
	const blend_length = Math.min(length, Math.round(NOISE_BLEND_DURATION * sample_rate));
	// Paul Kellet's economy filter turns white noise pink
	// https://www.firstpr.com.au/dsp/pink-noise/
	const raw = new Float32Array(length + blend_length);
	let b0 = 0;
	let b1 = 0;
	let b2 = 0;
	for (let i = 0; i < raw.length; i++) {
		const white = random() * 2 - 1;
		b0 = 0.99765 * b0 + white * 0.099046;
		b1 = 0.963 * b1 + white * 0.2965164;
		b2 = 0.57 * b2 + white * 1.0526913;
		raw[i] = b0 + b1 + b2 + white * 0.1848;
	}
	// the stretch that continues past the end fades out over the start as it fades in,
	// keeping the power even, so the last sample flows into the first
	const samples = raw.slice(0, length);
	for (let i = 0; i < blend_length; i++) {
		const t = (i + 0.5) / blend_length;
		samples[i] = raw[i]! * Math.sqrt(t) + raw[length + i]! * Math.sqrt(1 - t);
	}
	let peak = 0;
	for (const v of samples) peak = Math.max(peak, Math.abs(v));
	if (peak > 0) {
		for (let i = 0; i < length; i++) samples[i]! /= peak;
	}
	return samples;
};

/**
 * The settings a train sound renders its shape from.
 */
export interface PulseTrainParams {
	rate: PulseRate;
	pitch: PulsePitch;
	width: PulseWidth;
	waveform: PulseWaveform;
}

const create_train_shape = (
	sound: PulseTrainSound,
	sample_rate: number,
	params: PulseTrainParams
): Float32Array<ArrayBuffer> => {
	const duration = to_pulse_shape_duration(sound, params.width, params.rate);
	switch (sound) {
		case 'click':
			return create_pulse_click_shape(sample_rate, duration);
		case 'soft_click':
			return create_pulse_soft_click_shape(sample_rate, duration);
		case 'pip':
			return create_pulse_pip_shape(
				sample_rate,
				midi_to_freq(params.pitch),
				duration,
				params.waveform
			);
	}
};

/**
 * The most a pulse is turned up to keep its loudness as its width changes, about 10 dB,
 * for the train sounds and `gated_tone`.
 * At the default volume the output gain is about a third, so the boosted peaks stay under full scale.
 * Louder than that the narrowest pulses clip, which leaves a click's rectangle a rectangle.
 */
export const PULSE_WIDTH_LEVEL_MAX = 3;

/**
 * The level that gives a raw train loop the loudness it has at its width
 * in `DEFAULT_PULSE_WIDTHS`, capped at `PULSE_WIDTH_LEVEL_MAX`.
 * Loudness is compared with `to_pulse_loudness`, not by raw power, because a wide click
 * at a fast rate puts most of its power into low frequencies that are barely heard.
 * @param samples - the loop from `create_pulse_raw_train_loop` with the same arguments
 * @param sound
 * @param sample_rate
 * @param params
 * @param get_reference_loudness - the loudness at the default width,
 * see `to_pulse_train_reference_loudness`, called only when the width differs from it,
 * so a playing train can cache it across width changes
 */
export const to_pulse_train_level = (
	samples: Float32Array,
	sound: PulseTrainSound,
	sample_rate: number,
	params: PulseTrainParams,
	get_reference_loudness: () => number = () =>
		to_pulse_train_reference_loudness(sound, sample_rate, params)
): number => {
	if (params.width === DEFAULT_PULSE_WIDTHS[sound]) return 1;
	return to_matching_level(get_reference_loudness(), to_pulse_loudness(samples, sample_rate));
};

/**
 * The loudness of a train sound at its width in `DEFAULT_PULSE_WIDTHS`,
 * which `to_pulse_train_level` levels every width to.
 * It ignores `params.width`, so it changes only with the rate, pitch, and waveform.
 * @param sound
 * @param sample_rate
 * @param params
 */
export const to_pulse_train_reference_loudness = (
	sound: PulseTrainSound,
	sample_rate: number,
	params: PulseTrainParams
): number =>
	to_pulse_loudness(
		create_pulse_raw_train_loop(sound, sample_rate, {
			...params,
			width: DEFAULT_PULSE_WIDTHS[sound]
		}),
		sample_rate
	);

/**
 * Renders the loop of a train sound before any leveling: its shape at the width,
 * repeated at the rate.
 *
 * The loop's constant offset is removed: it isn't heard, it uses up headroom,
 * and it thumps as the sound fades in and out. A wide click is mostly offset.
 * @param sound
 * @param sample_rate - the sample rate of the `AudioContext` that plays the loop
 * @param params
 * @returns the samples of one channel, to be leveled before playing, see `to_pulse_balanced_train_level`
 */
export const create_pulse_raw_train_loop = (
	sound: PulseTrainSound,
	sample_rate: number,
	params: PulseTrainParams
): Float32Array<ArrayBuffer> => {
	const samples = create_pulse_train_samples(
		sample_rate,
		params.rate,
		create_train_shape(sound, sample_rate, params)
	);
	let sum = 0;
	for (const v of samples) sum += v;
	const offset = sum / samples.length;
	for (let i = 0; i < samples.length; i++) samples[i]! -= offset;
	return samples;
};

/**
 * Multiplies `samples` by `level` in place.
 * @mutates samples - scaled by `level`
 */
export const scale_samples = (samples: Float32Array, level: number): void => {
	for (let i = 0; i < samples.length; i++) samples[i]! *= level;
};

/**
 * The duty whose loudness every duty is leveled to, see `to_pulse_gate_level`.
 * Half on is the even gate that `PULSE_TONE_LEVEL` balances against the other sounds.
 */
export const PULSE_DUTY_LEVEL_REFERENCE: PulseDuty = 0.5;

/**
 * The average power of a gated carrier, relative to the carrier's own,
 * for an envelope that rests at `1 - depth` and the gate lifts by `depth`.
 */
const to_gate_power = (shape: Float32Array, period: number, depth: PulseDepth): number => {
	let sum = 0;
	let sum_of_squares = 0;
	for (const v of shape) {
		sum += v;
		sum_of_squares += v * v;
	}
	return to_envelope_power(sum / period, sum_of_squares / period, depth);
};

/**
 * The level that gives a `gated_tone` at `duty` the loudness it has at `PULSE_DUTY_LEVEL_REFERENCE`,
 * capped at `PULSE_WIDTH_LEVEL_MAX`, so the width changes the character of the sound
 * and not its volume, like `to_pulse_train_level` does for the train sounds.
 * The tone sits where hearing is about evenly sensitive around it,
 * so its loudness follows its average power.
 * @param sample_rate
 * @param rate
 * @param duty
 * @param depth - the depth of the gate, which both duties share
 */
export const to_pulse_gate_level = (
	sample_rate: number,
	rate: PulseRate,
	duty: PulseDuty,
	depth: PulseDepth
): number => {
	if (duty === PULSE_DUTY_LEVEL_REFERENCE) return 1;
	const period = sample_rate / rate;
	return to_matching_level(
		to_gate_power(
			create_pulse_gate_shape(sample_rate, rate, PULSE_DUTY_LEVEL_REFERENCE),
			period,
			depth
		),
		to_gate_power(create_pulse_gate_shape(sample_rate, rate, duty), period, depth)
	);
};

/**
 * Scales the tones down toward the loudness of the `click` sound,
 * which is silent for most of each period. It roughly matches the sounds' power
 * at the default rate, and `to_pulse_balance_level` moves them toward equal loudness from there.
 */
export const PULSE_TONE_LEVEL = 0.5;

/**
 * The settings a modulated sound is made from.
 */
export interface PulseModulatedParams {
	rate: PulseRate;
	pitch: PulsePitch;
	duty: PulseDuty;
	depth: PulseDepth;
	sharpness: PulseSharpness;
	waveform: PulseWaveform;
}

/**
 * How many samples of a sound that isn't a loop are measured by `to_pulse_bands`.
 */
export const PULSE_BANDS_LENGTH = 65536;

/**
 * Renders a stretch of `tone` or `gated_tone` as the audio graph plays it, at the level it plays at,
 * so its loudness can be measured without an `AudioContext`.
 * @param sound
 * @param sample_rate
 * @param params
 * @param length - in samples
 */
export const create_pulse_modulated_samples = (
	sound: 'tone' | 'gated_tone',
	sample_rate: number,
	params: PulseModulatedParams,
	length: number = PULSE_BANDS_LENGTH
): Float32Array<ArrayBuffer> => {
	const { rate, depth, waveform } = params;
	const frequency = midi_to_freq(params.pitch);
	const read_wave = to_waveform_reader(waveform, sample_rate, frequency);
	const carrier_step = (2 * Math.PI * frequency) / sample_rate;
	const rest = 1 - depth;
	const samples = new Float32Array(length);
	let level = PULSE_TONE_LEVEL * PULSE_WAVEFORM_LEVELS[waveform];
	let gate: Float32Array | null = null;
	let exponent = 1;
	if (sound === 'gated_tone') {
		level *= to_pulse_gate_level(sample_rate, rate, params.duty, depth);
		gate = create_pulse_train_samples(
			sample_rate,
			rate,
			create_pulse_gate_shape(sample_rate, rate, params.duty)
		);
	} else {
		level *= to_pulse_swell_level(to_pulse_swell_wave(params.sharpness), depth);
		exponent = to_pulse_swell_exponent(params.sharpness);
	}
	const swell_step = (2 * Math.PI * rate) / sample_rate;
	for (let i = 0; i < length; i++) {
		const lift = gate ? gate[i % gate.length]! : to_pulse_swell_value(i * swell_step, exponent);
		samples[i] = level * (rest + depth * lift) * read_wave(i * carrier_step);
	}
	return samples;
};

/**
 * How far the sounds are moved from their power-matched levels toward equal loudness
 * as `to_pulse_loudness_gain` estimates it, from `0` for none to `1` for all the way.
 * Partway because the estimate is rough, and the study it's fit to
 * matched sounds at one pitch and level over headphones.
 */
export const PULSE_LOUDNESS_BALANCE = 0.5;

const balance_references: Map<number, Float64Array> = new Map();

/**
 * The sound every other is balanced against: `tone` at its defaults, the quietest-sounding
 * of the sounds at their defaults, so balancing only ever turns a sound down.
 */
const to_balance_reference = (sample_rate: number): Float64Array => {
	let reference = balance_references.get(sample_rate);
	if (!reference) {
		reference = to_pulse_bands(
			create_pulse_modulated_samples('tone', sample_rate, {
				rate: DEFAULT_PULSE_RATE,
				pitch: DEFAULT_PULSE_PITCH,
				duty: DEFAULT_PULSE_DUTY,
				depth: DEFAULT_PULSE_DEPTH,
				sharpness: DEFAULT_PULSE_SHARPNESS,
				waveform: DEFAULT_PULSE_WAVEFORM
			}),
			sample_rate,
			true
		);
		balance_references.set(sample_rate, reference);
	}
	return reference;
};

/**
 * The level that moves a sound partway toward the loudness of `tone` at its defaults,
 * by `balance`. It never turns a sound up, which would cost headroom,
 * so a sound quieter than the reference is left as it is.
 * @param bands - the sound as it plays, from `to_pulse_bands`
 * @param sample_rate
 * @param balance - see `PULSE_LOUDNESS_BALANCE`
 */
export const to_pulse_balance_level = (
	bands: Float64Array,
	sample_rate: number,
	balance: number = PULSE_LOUDNESS_BALANCE
): number =>
	Math.min(1, to_pulse_loudness_gain(bands, to_balance_reference(sample_rate))) ** balance;

/**
 * The level a raw train loop plays at: leveled for its width by `to_pulse_train_level`,
 * then balanced against the other sounds by `to_pulse_balance_level`.
 * @param samples - the loop from `create_pulse_raw_train_loop` with the same arguments
 * @param sound
 * @param sample_rate
 * @param params
 * @param get_reference_loudness - see `to_pulse_train_level`
 */
export const to_pulse_balanced_train_level = (
	samples: Float32Array,
	sound: PulseTrainSound,
	sample_rate: number,
	params: PulseTrainParams,
	get_reference_loudness?: () => number
): number => {
	const width_level = to_pulse_train_level(
		samples,
		sound,
		sample_rate,
		params,
		get_reference_loudness
	);
	const bands = to_pulse_bands(samples, sample_rate, false);
	// the bands are powers, so leveling the samples scales them by its square
	if (width_level !== 1) for (let i = 0; i < bands.length; i++) bands[i]! *= width_level ** 2;
	return width_level * to_pulse_balance_level(bands, sample_rate);
};

/**
 * Renders the loop of a train sound, its shape at the width repeated at the rate,
 * leveled and balanced against the other sounds by `to_pulse_balanced_train_level`.
 * @param sound
 * @param sample_rate - the sample rate of the `AudioContext` that plays the loop
 * @param params
 * @param get_reference_loudness - see `to_pulse_train_level`
 * @returns the samples of one channel, to be played looping
 */
export const create_pulse_balanced_train_loop = (
	sound: PulseTrainSound,
	sample_rate: number,
	params: PulseTrainParams,
	get_reference_loudness?: () => number
): Float32Array<ArrayBuffer> => {
	const samples = create_pulse_raw_train_loop(sound, sample_rate, params);
	scale_samples(
		samples,
		to_pulse_balanced_train_level(samples, sound, sample_rate, params, get_reference_loudness)
	);
	return samples;
};
