import * as s from '@fuzdev/fuz_schema/schema.ts';
import { noop } from '@fuzdev/fuz_util/function.ts';
import { clamp, round } from '@fuzdev/fuz_util/maths.ts';

import {
	DEFAULT_VOLUME,
	SMOOTH_GAIN_TIME_CONSTANT,
	volume_to_gain,
	type Frequency,
	type Volume
} from './audio_helpers.ts';
import { midi_to_freq } from './music.ts';
import type { StopPlaying } from './play_note.ts';

export const PULSE_RATE_MIN = 1;
export const PULSE_RATE_MAX = 100;

/**
 * Pulses per second, in Hz. Slow rates are heard as a rhythm
 * and fast ones fuse into a low buzzing pitch.
 */
export const PulseRate = s.flavor(
	s.pipe(
		s.number,
		s.min_value(PULSE_RATE_MIN),
		s.max_value(PULSE_RATE_MAX),
		s.transform((v: number) => round(v, 1))
	),
	'PulseRate'
);
export type PulseRate = s.Infer<typeof PulseRate>;

export const DEFAULT_PULSE_RATE: PulseRate = 40;

/**
 * - `click` is a train of short clicks
 * - `soft_click` is the same with rounded edges, so it's duller and less harsh
 * - `pip` is a train of very short bursts of a tone
 * - `tone` is a steady tone whose loudness swells and fades once per pulse,
 *   in a shape set by `PulseSharpness`
 * - `gated_tone` is a tone switched on and off once per pulse
 * - `noise` is a steady hiss whose loudness swells and fades once per pulse, like `tone`
 */
export const pulse_sounds = ['click', 'soft_click', 'pip', 'tone', 'gated_tone', 'noise'] as const;
export const PulseSound = s.one_of(pulse_sounds);
export type PulseSound = s.Infer<typeof PulseSound>;

export const DEFAULT_PULSE_SOUND: PulseSound = 'click';

/**
 * The sounds rendered as a train of identical short shapes, one per pulse.
 */
export type PulseTrainSound = 'click' | 'soft_click' | 'pip';

/**
 * The sounds made by modulating the loudness of a continuous carrier.
 */
export type PulseModulatedSound = Exclude<PulseSound, PulseTrainSound>;

/**
 * Whether `sound` is a train of short shapes, so `PulseWidth` sets their length.
 */
export const pulse_sound_is_train = (sound: PulseSound): sound is PulseTrainSound =>
	sound === 'click' || sound === 'soft_click' || sound === 'pip';

/**
 * Whether `sound` is made from a tone, so `PulsePitch` and `PulseWaveform` affect it.
 */
export const pulse_sound_is_pitched = (sound: PulseSound): boolean =>
	sound === 'pip' || sound === 'tone' || sound === 'gated_tone';

/**
 * Whether `sound` modulates the loudness of a carrier, so `PulseDepth` affects it.
 */
export const pulse_sound_has_depth = (sound: PulseSound): sound is PulseModulatedSound =>
	!pulse_sound_is_train(sound);

/**
 * Whether the loudness of `sound` swells and fades, so `PulseSharpness` affects it.
 */
export const pulse_sound_has_sharpness = (sound: PulseSound): boolean =>
	sound === 'tone' || sound === 'noise';

/**
 * About a sample at the common sample rates, 48 kHz and 44.1 kHz.
 * A click can't be shorter than a sample, only quieter, so narrower widths would act like volume.
 */
export const PULSE_WIDTH_MIN = 0.02;
/**
 * A period at `PULSE_RATE_MIN`, so a click can span nearly all of one at every rate.
 */
export const PULSE_WIDTH_MAX = 1000;

/**
 * How many significant digits a `PulseWidth` keeps, so its precision scales with its size
 * like the logarithmic slider that sets it.
 */
const PULSE_WIDTH_DIGITS = 4;

const round_significant = (v: number, digits: number): number => {
	if (v === 0) return 0;
	return round(v, Math.max(0, digits - 1 - Math.floor(Math.log10(Math.abs(v)))));
};

/**
 * The length of each pulse of a train sound in milliseconds, see `pulse_sound_is_train`.
 * Where it sounds depends on the sound and rate, see `to_pulse_width_range`.
 */
export const PulseWidth = s.flavor(
	s.pipe(
		s.number,
		s.min_value(PULSE_WIDTH_MIN),
		s.max_value(PULSE_WIDTH_MAX),
		s.transform((v: number) => round_significant(v, PULSE_WIDTH_DIGITS))
	),
	'PulseWidth'
);
export type PulseWidth = s.Infer<typeof PulseWidth>;

/**
 * Above this a soft click is so smooth that nearly all its energy is below a few hundred Hz,
 * which small speakers barely play, even turned up to the loudness of its default width.
 */
export const PULSE_SOFT_CLICK_WIDTH_MAX = 3; // TODO tuned by ear on small speakers, headphones carry it further

export interface PulseWidthRange {
	min: PulseWidth;
	max: PulseWidth;
	/**
	 * Whether widths past the middle of the range mirror the ones below it,
	 * so the gap between pulses narrows from the middle up as the pulse narrows from it down.
	 */
	mirrored: boolean;
}

/**
 * The widths that change how `sound` sounds at `rate`, in milliseconds.
 * Widths outside it are moved into it when rendering.
 *
 * - a `click` stops short of a period by the narrowest width, because at a full period
 *   it's a constant offset with no sound; past half a period the gaps become the pulses,
 *   down to a gap as narrow as the narrowest click
 * - a `soft_click` is at most `PULSE_SOFT_CLICK_WIDTH_MAX`, and at most a period
 * - a `pip` is at most a period, so pulses never overlap
 */
export const to_pulse_width_range = (sound: PulseTrainSound, rate: PulseRate): PulseWidthRange => {
	const period = 1000 / rate;
	const max =
		sound === 'click'
			? period - PULSE_WIDTH_MIN
			: sound === 'soft_click'
				? Math.min(PULSE_SOFT_CLICK_WIDTH_MAX, period)
				: period;
	return {
		min: PULSE_WIDTH_MIN,
		max: Math.min(PULSE_WIDTH_MAX, max),
		mirrored: sound === 'click'
	};
};

/**
 * Converts a width to a slider position from 0 to 1, logarithmic because a change
 * to a short width is heard more than one to a long width.
 * A mirrored range is logarithmic in the width up to its middle and in the gap past it,
 * so the narrowest gaps get as much of the slider as the narrowest pulses.
 * @param width
 * @param range
 */
export const to_pulse_width_position = (width: number, range: PulseWidthRange): number => {
	const { min, max, mirrored } = range;
	if (max <= min) return 0;
	const w = clamp(width, min, max);
	if (!mirrored) return Math.log(w / min) / Math.log(max / min);
	const middle = (min + max) / 2;
	const half = Math.log(middle / min);
	return w <= middle
		? Math.log(w / min) / half / 2
		: 1 - Math.log((min + max - w) / min) / half / 2;
};

/**
 * Converts a slider position from 0 to 1 to a width, the inverse of `to_pulse_width_position`.
 * @param position
 * @param range
 */
export const from_pulse_width_position = (position: number, range: PulseWidthRange): number => {
	const { min, max, mirrored } = range;
	const p = clamp(position, 0, 1);
	if (!mirrored) return min * (max / min) ** p;
	const middle = (min + max) / 2;
	return p <= 0.5
		? min * (middle / min) ** (p * 2)
		: min + max - min * (middle / min) ** ((1 - p) * 2);
};

/**
 * Each train sound's own width, because what sounds right differs:
 * a click is a sharp edge, and a pip holds a few cycles of its tone.
 */
export const DEFAULT_PULSE_WIDTHS: Readonly<Record<PulseTrainSound, PulseWidth>> = {
	click: 1,
	soft_click: 1,
	pip: 5
};

export const PULSE_DUTY_MIN = 0.01;
export const PULSE_DUTY_MAX = 0.99;

/**
 * The share of each period a `gated_tone` is switched on, its width relative to the rate.
 */
export const PulseDuty = s.flavor(
	s.pipe(
		s.number,
		s.min_value(PULSE_DUTY_MIN),
		s.max_value(PULSE_DUTY_MAX),
		s.transform((v: number) => round(v, 2))
	),
	'PulseDuty'
);
export type PulseDuty = s.Infer<typeof PulseDuty>;

/**
 * A quarter on, because brain responses that follow the rate are reported to be stronger
 * for shapes with a longer quiet stretch than an even half on and half off.
 */
export const DEFAULT_PULSE_DUTY: PulseDuty = 0.25; // TODO tune, the studies give a direction and not a value

/**
 * The duty whose loudness every duty is leveled to, see `to_pulse_gate_level`.
 * Half on is the even gate that `PULSE_TONE_LEVEL` balances against the other sounds.
 */
export const PULSE_DUTY_LEVEL_REFERENCE: PulseDuty = 0.5;

/**
 * How far the loudness of a modulated sound dips each pulse, see `pulse_sound_has_depth`.
 * At `1` it dips to silence and at `0` it holds steady.
 */
export const PulseDepth = s.flavor(
	s.pipe(
		s.number,
		s.min_value(0),
		s.max_value(1),
		s.transform((v: number) => round(v, 2))
	),
	'PulseDepth'
);
export type PulseDepth = s.Infer<typeof PulseDepth>;

export const DEFAULT_PULSE_DEPTH: PulseDepth = 1;

/**
 * How narrow each swell of loudness is for the sounds that swell, see `pulse_sound_has_sharpness`.
 * At `0` the loudness follows a sine, spending as long loud as quiet,
 * and toward `1` each swell narrows to a brief peak with a long quiet stretch between,
 * approaching a `pip`.
 */
export const PulseSharpness = s.flavor(
	s.pipe(
		s.number,
		s.min_value(0),
		s.max_value(1),
		s.transform((v: number) => round(v, 2))
	),
	'PulseSharpness'
);
export type PulseSharpness = s.Infer<typeof PulseSharpness>;

/**
 * Partway, because brain responses that follow the rate are reported to be stronger
 * for swells with a longer quiet stretch than a sine's, and it still sounds like a swell.
 */
export const DEFAULT_PULSE_SHARPNESS: PulseSharpness = 0.5; // TODO tune, the studies don't share one shape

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
 * The shape of the tone's wave for the pitched sounds, see `pulse_sound_is_pitched`.
 * The names match `OscillatorType`.
 */
export const pulse_waveforms = ['sine', 'triangle', 'square', 'sawtooth'] as const;
export const PulseWaveform = s.one_of(pulse_waveforms);
export type PulseWaveform = s.Infer<typeof PulseWaveform>;

export const DEFAULT_PULSE_WAVEFORM: PulseWaveform = 'sine';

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

export const PULSE_PITCH_MIN = 21;
export const PULSE_PITCH_MAX = 108;

/**
 * The pitch of the sounds made from a tone, as a MIDI note spanning the keys of a piano.
 * It's flavored as `Midi` so it works with the music helpers.
 */
export const PulsePitch = s.flavor(
	s.pipe(s.number, s.integer, s.min_value(PULSE_PITCH_MIN), s.max_value(PULSE_PITCH_MAX)),
	'Midi'
);
export type PulsePitch = s.Infer<typeof PulsePitch>;

export const DEFAULT_PULSE_PITCH: PulsePitch = 69;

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
 * Scales the tones down toward the loudness of the `click` sound,
 * which is silent for most of each period.
 */
export const PULSE_TONE_LEVEL = 0.5; // TODO tune by ear, this roughly matches the sounds' power at the default rate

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
 * A playing pulse, adjustable until it's stopped.
 */
export interface PulseVoice {
	set_rate: (rate: PulseRate) => void;
	/**
	 * Ignored by the sounds that have no pitch, see `pulse_sound_is_pitched`.
	 */
	set_pitch: (pitch: PulsePitch) => void;
	/**
	 * Ignored by the sounds that aren't a train, see `pulse_sound_is_train`.
	 */
	set_width: (width: PulseWidth) => void;
	/**
	 * Ignored by every sound but `gated_tone`.
	 */
	set_duty: (duty: PulseDuty) => void;
	/**
	 * Ignored by the sounds that have no depth, see `pulse_sound_has_depth`.
	 */
	set_depth: (depth: PulseDepth) => void;
	/**
	 * Ignored by the sounds that don't swell, see `pulse_sound_has_sharpness`.
	 */
	set_sharpness: (sharpness: PulseSharpness) => void;
	/**
	 * Ignored by the sounds that have no pitch, see `pulse_sound_is_pitched`.
	 */
	set_waveform: (waveform: PulseWaveform) => void;
	set_volume: (volume: Volume) => void;
	/**
	 * Fades out and stops. A stopped voice ignores further calls.
	 */
	stop: StopPlaying;
}

export interface PulseVoiceOptions {
	sound: PulseSound;
	rate: PulseRate;
	/**
	 * Used by only the sounds that have a pitch, see `pulse_sound_is_pitched`.
	 */
	pitch?: PulsePitch;
	/**
	 * Used by only the train sounds, see `pulse_sound_is_train`,
	 * and defaults to the sound's own in `DEFAULT_PULSE_WIDTHS`.
	 */
	width?: PulseWidth;
	/**
	 * Used by only `gated_tone`.
	 */
	duty?: PulseDuty;
	/**
	 * Used by only the sounds that have a depth, see `pulse_sound_has_depth`.
	 */
	depth?: PulseDepth;
	/**
	 * Used by only the sounds that swell, see `pulse_sound_has_sharpness`.
	 */
	sharpness?: PulseSharpness;
	/**
	 * Used by only the sounds that have a pitch, see `pulse_sound_is_pitched`.
	 */
	waveform?: PulseWaveform;
	volume?: Volume;
	/**
	 * The source of the `noise` sound's randomness.
	 */
	random?: () => number;
}

/**
 * How long a pulse takes to fade out after its `stop`, in seconds.
 * Five time constants leave under 1% of the gain, so cutting the sound then is inaudible.
 */
export const PULSE_STOP_DURATION = SMOOTH_GAIN_TIME_CONSTANT * 5;

/**
 * Starts a continuous pulse that plays until its `stop` is called.
 *
 * Everything is scheduled on the audio clock and no timers are involved,
 * so the rate holds steady in a background tab where timers get throttled.
 */
export const start_pulse = (ac: AudioContext, options: PulseVoiceOptions): PulseVoice => {
	const {
		sound,
		rate,
		pitch = DEFAULT_PULSE_PITCH,
		duty = DEFAULT_PULSE_DUTY,
		depth = DEFAULT_PULSE_DEPTH,
		sharpness = DEFAULT_PULSE_SHARPNESS,
		waveform = DEFAULT_PULSE_WAVEFORM,
		volume = DEFAULT_VOLUME,
		random = Math.random
	} = options;
	const output = ac.createGain();
	output.gain.setValueAtTime(0, ac.currentTime);
	output.gain.setTargetAtTime(volume_to_gain(volume), ac.currentTime, SMOOTH_GAIN_TIME_CONSTANT);
	output.connect(ac.destination);

	const source = pulse_sound_is_train(sound)
		? start_train_source(ac, output, sound, {
				rate,
				pitch,
				width: options.width ?? DEFAULT_PULSE_WIDTHS[sound],
				waveform
			})
		: start_modulated_source(
				ac,
				output,
				sound,
				{ rate, pitch, duty, depth, sharpness, waveform },
				random
			);

	let stopped = false;
	return {
		set_rate: (rate) => {
			if (!stopped) source.set_rate(rate);
		},
		set_pitch: (pitch) => {
			if (!stopped) source.set_pitch(pitch);
		},
		set_width: (width) => {
			if (!stopped) source.set_width(width);
		},
		set_duty: (duty) => {
			if (!stopped) source.set_duty(duty);
		},
		set_depth: (depth) => {
			if (!stopped) source.set_depth(depth);
		},
		set_sharpness: (sharpness) => {
			if (!stopped) source.set_sharpness(sharpness);
		},
		set_waveform: (waveform) => {
			if (!stopped) source.set_waveform(waveform);
		},
		set_volume: (volume) => {
			if (stopped) return;
			output.gain.setTargetAtTime(
				volume_to_gain(volume),
				ac.currentTime,
				SMOOTH_GAIN_TIME_CONSTANT
			);
		},
		stop: () => {
			if (stopped) return;
			stopped = true;
			const time = ac.currentTime;
			output.gain.setTargetAtTime(0, time, SMOOTH_GAIN_TIME_CONSTANT);
			const ended = source.stop(time + PULSE_STOP_DURATION);
			// lets the stopped graph go, instead of leaving it attached to the destination
			ended.onended = () => output.disconnect();
		}
	};
};

type PulseSource = Pick<
	PulseVoice,
	| 'set_rate'
	| 'set_pitch'
	| 'set_width'
	| 'set_duty'
	| 'set_depth'
	| 'set_sharpness'
	| 'set_waveform'
> & {
	/**
	 * @param time - when to stop on the audio clock, in seconds
	 * @returns the node whose end is the end of the sound
	 */
	stop: (time: number) => AudioScheduledSourceNode;
};

const stop_node = <T extends AudioScheduledSourceNode>(node: T, time: number): T => {
	node.stop(time);
	return node;
};

/**
 * @param offset - where in the loop to start, in seconds
 */
const start_loop = (
	ac: AudioContext,
	destination: AudioNode,
	samples: Float32Array<ArrayBuffer>,
	time: number,
	offset = 0
): AudioBufferSourceNode => {
	const buffer = ac.createBuffer(1, samples.length, ac.sampleRate);
	buffer.copyToChannel(samples, 0);
	const node = ac.createBufferSource();
	node.buffer = buffer;
	node.loop = true;
	node.connect(destination);
	node.start(time, offset);
	return node;
};

/**
 * The least a loop is scheduled ahead of the audio clock, in seconds,
 * so it starts at the moment its phase was computed for,
 * instead of late by however long the message takes to reach the audio thread.
 * See `to_pulse_loop_lookahead`.
 */
export const PULSE_LOOP_LOOKAHEAD = 0.02;

/**
 * How far ahead of the audio clock a loop is scheduled, in seconds: at least `PULSE_LOOP_LOOKAHEAD`,
 * and more for a context with big buffers, because some browsers advance `currentTime`
 * a whole buffer at a time, so it can trail what's already been rendered by that much.
 * `baseLatency` is missing in some browsers.
 */
export const to_pulse_loop_lookahead = (ac: AudioContext): number =>
	Math.max(PULSE_LOOP_LOOKAHEAD, 2 * (ac.baseLatency || 0));

/**
 * Rounds `time` to the nearest sample, so a loop starts on a sample
 * instead of being interpolated between samples for as long as it plays, which dulls clicks.
 */
const to_sample_time = (time: number, sample_rate: number): number =>
	Math.round(time * sample_rate) / sample_rate;

/**
 * The time constant of the crossfade between swapped loops, in seconds.
 * The old loop fades out as the new one fades in with the same time constant,
 * so their gains always sum to one, and the loops are in phase so nothing doubles or cancels.
 */
export const PULSE_SWAP_FADE_TIME_CONSTANT = 0.002;

/**
 * How many fade time constants the old loop plays after a swap, leaving under 0.1% of it.
 */
export const PULSE_SWAP_FADE_LENGTH = 8;

/**
 * The samples of a loop with the rate its pulses repeat at,
 * which a swap uses to start the next loop at the same point in its pulse.
 */
interface PulseLoop {
	samples: Float32Array<ArrayBuffer>;
	rate: PulseRate;
}

interface SwappableLoop {
	/**
	 * Renders again and swaps in the new loop, for when what `render` reads has changed.
	 */
	swap: () => void;
	stop: (time: number) => AudioScheduledSourceNode;
}

interface PlayingLoop {
	node: AudioBufferSourceNode;
	fade: GainNode;
	rate: PulseRate;
	/**
	 * The length of the loop in seconds.
	 */
	duration: number;
	/**
	 * When the loop started on the audio clock, in seconds.
	 */
	time: number;
	/**
	 * Where in the loop it started, in seconds.
	 */
	offset: number;
}

/**
 * Loops what `render` returns. The rate of a loop is baked into its samples,
 * so changing it means rendering a new loop and swapping it in.
 *
 * A swap renders before it touches the playing loop, so the old one plays on while it renders,
 * then crossfades to the new one starting at the same point in its pulse,
 * so the rhythm continues through the swap without a gap, a doubled pulse, or a click.
 */
const start_swappable_loop = (
	ac: AudioContext,
	destination: AudioNode,
	render: () => PulseLoop
): SwappableLoop => {
	const play = (loop: PulseLoop, time: number, offset: number): PlayingLoop => {
		const fade = ac.createGain();
		fade.connect(destination);
		return {
			node: start_loop(ac, fade, loop.samples, time, offset),
			fade,
			rate: loop.rate,
			duration: loop.samples.length / ac.sampleRate,
			time,
			offset
		};
	};
	const to_start_time = (): number =>
		to_sample_time(ac.currentTime + to_pulse_loop_lookahead(ac), ac.sampleRate);
	let playing = play(render(), to_start_time(), 0);
	return {
		swap: () => {
			const loop = render();
			// read after rendering, so the time doesn't fall behind the clock while it renders
			const time = to_start_time();
			const previous = playing;
			const position = (previous.offset + time - previous.time) % previous.duration;
			const phase = (position * previous.rate) % 1;
			playing = play(loop, time, to_sample_time(phase / loop.rate, ac.sampleRate));
			playing.fade.gain.setValueAtTime(0, time);
			playing.fade.gain.setTargetAtTime(1, time, PULSE_SWAP_FADE_TIME_CONSTANT);
			// glides from wherever it is, so a loop swapped out while still fading in doesn't jump
			previous.fade.gain.setTargetAtTime(0, time, PULSE_SWAP_FADE_TIME_CONSTANT);
			previous.node.stop(time + PULSE_SWAP_FADE_TIME_CONSTANT * PULSE_SWAP_FADE_LENGTH);
			previous.node.onended = () => previous.fade.disconnect();
		},
		stop: (time) => stop_node(playing.node, time)
	};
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

const start_train_source = (
	ac: AudioContext,
	output: AudioNode,
	sound: PulseTrainSound,
	initial_params: PulseTrainParams
): PulseSource => {
	let params = initial_params;
	// the reference loudness outlives width changes, which are what a width slider sends
	let reference: { key: string; loudness: number } | null = null;
	const get_reference_loudness = (): number => {
		const key = `${params.rate} ${params.pitch} ${params.waveform}`;
		if (reference?.key !== key) {
			reference = {
				key,
				loudness: to_pulse_train_reference_loudness(sound, ac.sampleRate, params)
			};
		}
		return reference.loudness;
	};
	const loop = start_swappable_loop(ac, output, () => ({
		samples: create_pulse_train_loop(sound, ac.sampleRate, params, get_reference_loudness),
		rate: params.rate
	}));
	const update = (changes: Partial<PulseTrainParams>, affects_sound = true): void => {
		params = { ...params, ...changes };
		if (affects_sound) loop.swap();
	};
	const pitched = pulse_sound_is_pitched(sound);
	return {
		set_rate: (rate) => update({ rate }),
		set_pitch: (pitch) => update({ pitch }, pitched),
		set_width: (width) => update({ width }),
		set_duty: noop,
		set_depth: noop,
		set_sharpness: noop,
		set_waveform: (waveform) => update({ waveform }, pitched),
		stop: loop.stop
	};
};

/**
 * The settings a modulated sound starts from.
 */
interface PulseModulatedParams {
	rate: PulseRate;
	pitch: PulsePitch;
	duty: PulseDuty;
	depth: PulseDepth;
	sharpness: PulseSharpness;
	waveform: PulseWaveform;
}

const start_modulated_source = (
	ac: AudioContext,
	output: AudioNode,
	sound: PulseModulatedSound,
	params: PulseModulatedParams,
	random: () => number
): PulseSource => {
	// the carrier passes through `envelope`, whose gain the modulator moves between a floor and `level`
	const envelope = ac.createGain();
	envelope.connect(output);
	const level = sound === 'noise' ? 1 : PULSE_TONE_LEVEL;
	const carrier =
		sound === 'noise'
			? start_noise_carrier(ac, envelope, random)
			: start_tone_carrier(ac, envelope, params.pitch, params.waveform);
	const modulator =
		sound === 'gated_tone'
			? start_gate_modulator(ac, envelope.gain, params.rate, params.duty, params.depth, level)
			: start_swell_modulator(
					ac,
					envelope.gain,
					params.rate,
					params.depth,
					params.sharpness,
					level
				);
	return {
		set_rate: modulator.set_rate,
		set_pitch: carrier.set_pitch,
		set_width: noop,
		set_duty: modulator.set_duty,
		set_depth: modulator.set_depth,
		set_sharpness: modulator.set_sharpness,
		set_waveform: carrier.set_waveform,
		stop: (time) => {
			modulator.stop(time);
			return carrier.stop(time);
		}
	};
};

type PulseCarrier = Pick<PulseSource, 'set_pitch' | 'set_waveform' | 'stop'>;

type PulseModulator = Pick<
	PulseSource,
	'set_rate' | 'set_duty' | 'set_depth' | 'set_sharpness' | 'stop'
>;

const start_tone_carrier = (
	ac: AudioContext,
	destination: AudioNode,
	pitch: PulsePitch,
	waveform: PulseWaveform
): PulseCarrier => {
	// evens out the loudness of the waveforms
	const waveform_level = ac.createGain();
	waveform_level.gain.setValueAtTime(PULSE_WAVEFORM_LEVELS[waveform], ac.currentTime);
	waveform_level.connect(destination);
	const oscillator = ac.createOscillator();
	oscillator.type = waveform;
	oscillator.frequency.setValueAtTime(midi_to_freq(pitch), ac.currentTime);
	oscillator.connect(waveform_level);
	oscillator.start();
	return {
		set_pitch: (pitch) => {
			oscillator.frequency.setTargetAtTime(
				midi_to_freq(pitch),
				ac.currentTime,
				SMOOTH_GAIN_TIME_CONSTANT
			);
		},
		set_waveform: (waveform) => {
			oscillator.type = waveform;
			waveform_level.gain.setTargetAtTime(
				PULSE_WAVEFORM_LEVELS[waveform],
				ac.currentTime,
				SMOOTH_GAIN_TIME_CONSTANT
			);
		},
		stop: (time) => stop_node(oscillator, time)
	};
};

const start_noise_carrier = (
	ac: AudioContext,
	destination: AudioNode,
	random: () => number
): PulseCarrier => {
	const node = start_loop(
		ac,
		destination,
		create_pulse_noise_samples(ac.sampleRate, random),
		ac.currentTime
	);
	return {
		// noise has no pitch
		set_pitch: noop,
		set_waveform: noop,
		stop: (time) => stop_node(node, time)
	};
};

/**
 * Sets the gain the modulation rests at and the gain of the modulation's `swing`,
 * so the loudness moves between `level` and `level * (1 - depth)`.
 * @param span - how far the modulation swings from its lowest to its highest,
 * `1` for the gate and `2` for an oscillator
 * @param peak - how far above where it rests the modulation's highest is,
 * `1` for the gate, which only lifts, and for a sine, which swings evenly both ways
 * @param smooth - whether to glide to the new gains, for a change while playing
 */
const set_modulation_depth = (
	ac: AudioContext,
	rest: AudioParam,
	swing: AudioParam,
	depth: PulseDepth,
	level: number,
	span: number,
	peak: number,
	smooth: boolean
): void => {
	const swing_value = (level * depth) / span;
	const rest_value = level - swing_value * peak;
	if (smooth) {
		rest.setTargetAtTime(rest_value, ac.currentTime, SMOOTH_GAIN_TIME_CONSTANT);
		swing.setTargetAtTime(swing_value, ac.currentTime, SMOOTH_GAIN_TIME_CONSTANT);
	} else {
		rest.setValueAtTime(rest_value, ac.currentTime);
		swing.setValueAtTime(swing_value, ac.currentTime);
	}
};

/**
 * Swells `gain` smoothly down from `level` by `depth` and back once per pulse,
 * in the shape of the swell at `sharpness`, leveled by `to_pulse_swell_level`.
 */
const start_swell_modulator = (
	ac: AudioContext,
	gain: AudioParam,
	rate: PulseRate,
	initial_depth: PulseDepth,
	initial_sharpness: PulseSharpness,
	level: number
): PulseModulator => {
	let depth = initial_depth;
	let wave = create_pulse_swell_wave(initial_sharpness);
	// the oscillator swings the gain both ways from where it rests through `swing`,
	// so at full depth it reaches silence without inverting
	const swing = ac.createGain();
	const oscillator = ac.createOscillator();
	const set_wave = (): void => {
		oscillator.setPeriodicWave(
			ac.createPeriodicWave(wave.real, wave.imag, { disableNormalization: true })
		);
	};
	const update_level = (smooth: boolean): void => {
		const leveled = level * to_pulse_swell_level(wave, depth);
		set_modulation_depth(ac, gain, swing.gain, depth, leveled, 2, 2 * (1 - wave.mean), smooth);
	};
	set_wave();
	update_level(false);
	oscillator.frequency.setValueAtTime(rate, ac.currentTime);
	oscillator.connect(swing);
	swing.connect(gain);
	oscillator.start();
	return {
		set_rate: (rate) => {
			oscillator.frequency.setTargetAtTime(rate, ac.currentTime, SMOOTH_GAIN_TIME_CONSTANT);
		},
		set_duty: noop,
		set_depth: (value) => {
			depth = value;
			update_level(true);
		},
		set_sharpness: (sharpness) => {
			wave = create_pulse_swell_wave(sharpness);
			set_wave();
			update_level(true);
		},
		stop: (time) => stop_node(oscillator, time)
	};
};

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

/**
 * Switches `gain` up to `level` for the `duty` share of each pulse,
 * and down by `depth` for the rest.
 */
const start_gate_modulator = (
	ac: AudioContext,
	gain: AudioParam,
	initial_rate: PulseRate,
	initial_duty: PulseDuty,
	initial_depth: PulseDepth,
	level: number
): PulseModulator => {
	let rate = initial_rate;
	let duty = initial_duty;
	let depth = initial_depth;
	// the looping gate lifts the gain up from where it rests through `swing`
	const swing = ac.createGain();
	const update_level = (smooth: boolean): void => {
		const leveled = level * to_pulse_gate_level(ac.sampleRate, rate, duty, depth);
		set_modulation_depth(ac, gain, swing.gain, depth, leveled, 1, 1, smooth);
	};
	update_level(false);
	swing.connect(gain);
	const loop = start_swappable_loop(ac, swing, () => ({
		samples: create_pulse_train_samples(
			ac.sampleRate,
			rate,
			create_pulse_gate_shape(ac.sampleRate, rate, duty)
		),
		rate
	}));
	return {
		set_rate: (value) => {
			rate = value;
			loop.swap();
			update_level(true);
		},
		set_duty: (value) => {
			duty = value;
			loop.swap();
			update_level(true);
		},
		set_depth: (value) => {
			depth = value;
			update_level(true);
		},
		set_sharpness: noop,
		stop: loop.stop
	};
};
