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
	PulseSharpness,
	PulseWaveform,
	DEFAULT_PULSE_WAVEFORM,
	PulsePitch
} from './pulse.ts';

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
	real: Float32Array<ArrayBuffer>;
	/**
	 * The sine terms, all zero because a swell is symmetric around its peak.
	 */
	imag: Float32Array<ArrayBuffer>;
	/**
	 * The average of the swell, between `0` and `1`.
	 */
	mean: number;
	/**
	 * The average of the swell's square.
	 */
	power: number;
}

/**
 * Creates the wave of the swell at `sharpness`.
 * Playing it with an oscillator instead of a rendered loop keeps the rate exact
 * and lets it glide when the rate changes.
 */
export const create_pulse_swell_wave = (sharpness: PulseSharpness): PulseSwellWave => {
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
 * The average power of a carrier whose loudness follows a swell, relative to the carrier's own,
 * for an envelope that rests at `1 - depth` and the swell lifts by `depth`.
 */
const to_swell_power = (wave: PulseSwellWave, depth: PulseDepth): number => {
	const rest = 1 - depth;
	return rest * rest + 2 * rest * depth * wave.mean + depth * depth * wave.power;
};

const SINE_SWELL_WAVE = create_pulse_swell_wave(0);

/**
 * The level that gives a swell the loudness of a sine swell, capped at `PULSE_WIDTH_LEVEL_MAX`,
 * so the sharpness changes the character of the sound and not its volume,
 * like `to_pulse_gate_level` does for the width of a `gated_tone`.
 * @param wave - the swell, see `create_pulse_swell_wave`
 * @param depth - the depth of the swell, which both shapes share
 */
export const to_pulse_swell_level = (wave: PulseSwellWave, depth: PulseDepth): number => {
	const power = to_swell_power(wave, depth);
	if (power <= 0) return 1;
	return Math.min(PULSE_WIDTH_LEVEL_MAX, Math.sqrt(to_swell_power(SINE_SWELL_WAVE, depth) / power));
};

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

/**
 * A bell-shaped window that eases from silence up to full and back over `length` samples.
 */
const to_hann = (i: number, length: number): number =>
	0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / length);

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
 * Evaluates `waveform` at `phase` as a sum of its harmonics up to `harmonics`,
 * leaving out those above the Nyquist frequency like `OscillatorNode` does,
 * because a sharp-edged wave sampled directly would alias into tones that aren't in it.
 * The sines of the harmonics come from a recurrence, which is far cheaper than calling `Math.sin`.
 * @param waveform
 * @param phase - in radians
 * @param harmonics - how many harmonics fit below the Nyquist frequency
 */
const to_waveform_value = (waveform: PulseWaveform, phase: number, harmonics: number): number => {
	const sin_1 = Math.sin(phase);
	if (waveform === 'sine') return sin_1;
	const cos_2 = 2 * Math.cos(phase);
	let sin_previous = 0;
	let sin_k = sin_1;
	let sum = 0;
	for (let k = 1; k <= harmonics; k++) {
		switch (waveform) {
			case 'square':
				if (k % 2 === 1) sum += sin_k / k;
				break;
			case 'triangle':
				if (k % 2 === 1) sum += (k % 4 === 1 ? sin_k : -sin_k) / (k * k);
				break;
			case 'sawtooth':
				sum += (k % 2 === 1 ? sin_k : -sin_k) / k;
				break;
		}
		const sin_next = cos_2 * sin_k - sin_previous;
		sin_previous = sin_k;
		sin_k = sin_next;
	}
	switch (waveform) {
		case 'square':
			return (4 / Math.PI) * sum;
		case 'triangle':
			return (8 / Math.PI ** 2) * sum;
		case 'sawtooth':
			return (2 / Math.PI) * sum;
	}
};

/**
 * How many points of one cycle a waveform table holds per harmonic,
 * so interpolating between them is off by about 2% of the highest harmonic and far less of the rest.
 */
const WAVEFORM_TABLE_POINTS_PER_HARMONIC = 16;

const WAVEFORM_TABLE_LENGTH_MIN = 1024;

/**
 * The last table made by `to_waveform_table`, kept because a width slider renders pip after pip
 * with the same pitch and waveform, and a table at a low pitch costs tens of milliseconds.
 */
let last_waveform_table: {
	waveform: PulseWaveform;
	harmonics: number;
	values: Float64Array;
} | null = null;

/**
 * One cycle of `waveform` from `to_waveform_value`, for reading at any phase with `to_table_value`,
 * because summing every harmonic at every sample of a long pip at a low pitch is slow.
 * The last point repeats the first, so reading never wraps.
 */
const to_waveform_table = (waveform: PulseWaveform, harmonics: number): Float64Array => {
	const last = last_waveform_table;
	if (last?.waveform === waveform && last.harmonics === harmonics) return last.values;
	const length = Math.max(
		WAVEFORM_TABLE_LENGTH_MIN,
		harmonics * WAVEFORM_TABLE_POINTS_PER_HARMONIC
	);
	const values = new Float64Array(length + 1);
	for (let i = 0; i < length; i++) {
		values[i] = to_waveform_value(waveform, (2 * Math.PI * i) / length, harmonics);
	}
	values[length] = values[0]!;
	last_waveform_table = { waveform, harmonics, values };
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
	const harmonics = Math.max(1, Math.floor(sample_rate / 2 / frequency));
	const level = PULSE_WAVEFORM_LEVELS[waveform];
	// a sine is cheaper to compute exactly than to read from a table
	const table = waveform === 'sine' ? null : to_waveform_table(waveform, harmonics);
	let peak = 0;
	// the middle of the window, where the wave is at its crest, a quarter cycle into a sine
	const middle = (shape.length - 1) / 2;
	for (let i = 0; i < shape.length; i++) {
		const phase = (2 * Math.PI * frequency * (i - middle)) / sample_rate + Math.PI / 2;
		const wave = table ? to_table_value(table, phase) : Math.sin(phase);
		const v = to_hann(i, shape.length) * level * wave;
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
 * The corner frequencies of A-weighting in Hz, from IEC 61672.
 * Its analog form is a highpass section at each of the first four and a lowpass at each of the last two.
 */
const A_WEIGHTING_HIGHPASS_FREQUENCIES = [20.598997, 20.598997, 107.65265, 737.86223];

const A_WEIGHTING_LOWPASS_FREQUENCIES = [12194.217, 12194.217];

/**
 * Runs one first-order section over `signal` in place.
 * The coefficients come from the analog section by the bilinear transform,
 * which bends the highest corner a little toward the Nyquist frequency, a small error at the top
 * of hearing that's the same for every loop being compared.
 */
const filter_first_order = (
	signal: Float64Array,
	sample_rate: number,
	frequency: number,
	highpass: boolean
): void => {
	const k = 2 * sample_rate;
	const w = 2 * Math.PI * frequency;
	const b0 = highpass ? k / (k + w) : 1 / (k + w);
	const b1 = highpass ? -b0 : b0;
	const a1 = (w - k) / (k + w);
	let x_previous = 0;
	let y_previous = 0;
	for (let i = 0; i < signal.length; i++) {
		const x = signal[i]!;
		const y = b0 * x + b1 * x_previous - a1 * y_previous;
		x_previous = x;
		y_previous = y;
		signal[i] = y;
	}
};

/**
 * The power of a loop as it's heard, weighted by A-weighting,
 * which follows how much less sensitive hearing is to low and very high frequencies.
 * Small speakers roll off the lows too, so it's close to what they play as well.
 * The weighting's gain isn't normalized, so it's only for comparing loops.
 * @param samples - one loop, measured as it repeats
 * @param sample_rate
 */
export const to_pulse_loudness = (samples: Float32Array, sample_rate: number): number => {
	// twice around the loop, measuring the second time after the filters have settled
	const signal = new Float64Array(samples.length * 2);
	signal.set(samples);
	signal.set(samples, samples.length);
	for (const f of A_WEIGHTING_HIGHPASS_FREQUENCIES) {
		filter_first_order(signal, sample_rate, f, true);
	}
	for (const f of A_WEIGHTING_LOWPASS_FREQUENCIES) {
		filter_first_order(signal, sample_rate, f, false);
	}
	let sum = 0;
	for (let i = samples.length; i < signal.length; i++) sum += signal[i]! ** 2;
	return sum / samples.length;
};

/**
 * Renders the loop of a train sound: its shape at the width, repeated at the rate,
 * and leveled to the loudness it has at its width in `DEFAULT_PULSE_WIDTHS`,
 * so the width changes the character of the sound and not its volume.
 * Loudness is compared with `to_pulse_loudness`, not by raw power, because a wide click
 * at a fast rate puts most of its power into low frequencies that are barely heard,
 * and the level is capped at `PULSE_WIDTH_LEVEL_MAX`.
 *
 * The loop's constant offset is removed: it isn't heard, it uses up headroom,
 * and it thumps as the sound fades in and out. A wide click is mostly offset.
 * @param sound
 * @param sample_rate - the sample rate of the `AudioContext` that plays the loop
 * @param params
 * @param get_reference_loudness - the loudness at the default width,
 * see `to_pulse_train_reference_loudness`, called only when the width differs from it,
 * so a playing train can cache it across width changes
 * @returns the samples of one channel, to be played looping
 */
export const create_pulse_train_loop = (
	sound: PulseTrainSound,
	sample_rate: number,
	params: PulseTrainParams,
	get_reference_loudness: () => number = () =>
		to_pulse_train_reference_loudness(sound, sample_rate, params)
): Float32Array<ArrayBuffer> => {
	const samples = create_offset_free_train(sound, sample_rate, params);
	if (params.width === DEFAULT_PULSE_WIDTHS[sound]) return samples;
	const loudness = to_pulse_loudness(samples, sample_rate);
	const level =
		loudness > 0
			? Math.min(PULSE_WIDTH_LEVEL_MAX, Math.sqrt(get_reference_loudness() / loudness))
			: 1;
	for (let i = 0; i < samples.length; i++) samples[i]! *= level;
	return samples;
};

/**
 * The loudness of a train sound at its width in `DEFAULT_PULSE_WIDTHS`,
 * which `create_pulse_train_loop` levels every width to.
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
		create_offset_free_train(sound, sample_rate, { ...params, width: DEFAULT_PULSE_WIDTHS[sound] }),
		sample_rate
	);

const create_offset_free_train = (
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
	const rest = 1 - depth;
	return (
		rest * rest + (2 * rest * depth * sum) / period + (depth * depth * sum_of_squares) / period
	);
};

/**
 * The level that gives a `gated_tone` at `duty` the loudness it has at `PULSE_DUTY_LEVEL_REFERENCE`,
 * capped at `PULSE_WIDTH_LEVEL_MAX`, so the width changes the character of the sound
 * and not its volume, like `create_pulse_train_loop` does for the train sounds.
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
	const power = to_gate_power(create_pulse_gate_shape(sample_rate, rate, duty), period, depth);
	if (power <= 0) return 1;
	const reference = to_gate_power(
		create_pulse_gate_shape(sample_rate, rate, PULSE_DUTY_LEVEL_REFERENCE),
		period,
		depth
	);
	return Math.min(PULSE_WIDTH_LEVEL_MAX, Math.sqrt(reference / power));
};
