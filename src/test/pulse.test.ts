import * as s from '@fuzdev/fuz_schema/schema.ts';
import { create_random_alea } from '@fuzdev/fuz_util/random_alea.ts';
import { describe, test, assert } from 'vitest';

import { SMOOTH_GAIN_TIME_CONSTANT, volume_to_gain } from '#lib/audio_helpers.ts';
import {
	create_pulse_click_shape,
	create_pulse_gate_shape,
	create_pulse_noise_samples,
	create_pulse_pip_shape,
	create_pulse_soft_click_shape,
	create_pulse_train_loop,
	create_pulse_train_samples,
	create_pulse_swell_wave,
	to_pulse_swell_exponent,
	to_pulse_swell_level,
	to_pulse_swell_value,
	pulse_sound_has_sharpness,
	PulseSharpness,
	PULSE_SWELL_EXPONENT_MAX,
	type PulseSwellWave,
	DEFAULT_PULSE_DUTY,
	DEFAULT_PULSE_PITCH,
	DEFAULT_PULSE_WIDTHS,
	PULSE_DUTY_LEVEL_REFERENCE,
	PULSE_WIDTH_LEVEL_MAX,
	to_pulse_gate_level,
	to_pulse_loudness,
	type PulseTrainParams,
	type PulseTrainSound,
	pulse_sound_has_depth,
	pulse_sound_is_pitched,
	pulse_sound_is_train,
	pulse_sounds,
	pulse_waveforms,
	to_pulse_shape_duration,
	to_pulse_width_range,
	to_pulse_width_position,
	from_pulse_width_position,
	PULSE_DUTY_MAX,
	PULSE_DUTY_MIN,
	PULSE_SOFT_CLICK_WIDTH_MAX,
	PULSE_WIDTH_MAX,
	PULSE_WIDTH_MIN,
	PULSE_WAVEFORM_LEVELS,
	PULSE_RATE_MAX,
	PULSE_RATE_MIN,
	PULSE_PITCH_MAX,
	PULSE_PITCH_MIN,
	PULSE_TONE_LEVEL,
	PULSE_SWAP_FADE_LENGTH,
	PULSE_SWAP_FADE_TIME_CONSTANT,
	PULSE_LOOP_LOOKAHEAD,
	to_pulse_train_reference_loudness,
	PulseDepth,
	PulseDuty,
	PulsePitch,
	PulseRate,
	PulseSound,
	PulseWidth,
	start_pulse
} from '#lib/pulse.ts';
import { create_fake_pulse_audio } from './pulse_test_helpers.ts';

/**
 * When a swap requested at `time` lets the new loop start and stops the old one.
 */
const to_swap_times = (time: number, sample_rate = 48000): { start: number; stop: number } => {
	const start = Math.round((time + PULSE_LOOP_LOOKAHEAD) * sample_rate) / sample_rate;
	return { start, stop: start + PULSE_SWAP_FADE_TIME_CONSTANT * PULSE_SWAP_FADE_LENGTH };
};

/**
 * Returns the index of each sample where a pulse begins after silence.
 */
const find_pulse_starts = (samples: Float32Array): Array<number> => {
	const starts: Array<number> = [];
	for (let i = 0; i < samples.length; i++) {
		if (samples[i] !== 0 && (i === 0 || samples[i - 1] === 0)) starts.push(i);
	}
	return starts;
};

const to_peak = (samples: Float32Array): number =>
	samples.reduce((peak, v) => Math.max(peak, Math.abs(v)), 0);

const train_loop = (
	sound: PulseTrainSound,
	sample_rate: number,
	params: Partial<PulseTrainParams> & Pick<PulseTrainParams, 'rate'>
): Float32Array =>
	create_pulse_train_loop(sound, sample_rate, {
		pitch: DEFAULT_PULSE_PITCH,
		width: DEFAULT_PULSE_WIDTHS[sound],
		waveform: 'sine',
		...params
	});

const audible_power_of = (samples: Float32Array): number => {
	const mean = samples.reduce((sum, v) => sum + v, 0) / samples.length;
	return samples.reduce((sum, v) => sum + (v - mean) ** 2, 0) / samples.length;
};

const assert_close = (actual: number, expected: number, tolerance = 1e-6): void => {
	assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be near ${expected}`);
};

describe('PulseRate', () => {
	test('rounds to one decimal', () => {
		assert.strictEqual(s.parse_or_throw(PulseRate, 40.04), 40);
		assert.strictEqual(s.parse_or_throw(PulseRate, 7.26), 7.3);
	});

	test('rejects out of range and non-numbers', () => {
		assert.ok(!s.parse(PulseRate, PULSE_RATE_MIN - 0.1).ok);
		assert.ok(!s.parse(PulseRate, PULSE_RATE_MAX + 0.1).ok);
		assert.ok(!s.parse(PulseRate, null).ok);
	});
});

describe('PulsePitch', () => {
	test('accepts the notes of a piano', () => {
		assert.strictEqual(s.parse_or_throw(PulsePitch, PULSE_PITCH_MIN), 21);
		assert.strictEqual(s.parse_or_throw(PulsePitch, PULSE_PITCH_MAX), 108);
	});

	test('rejects out of range and fractional notes', () => {
		assert.ok(!s.parse(PulsePitch, PULSE_PITCH_MIN - 1).ok);
		assert.ok(!s.parse(PulsePitch, PULSE_PITCH_MAX + 1).ok);
		assert.ok(!s.parse(PulsePitch, 60.5).ok);
	});
});

test('PulseSound accepts only the known sounds', () => {
	for (const sound of pulse_sounds) assert.ok(s.parse(PulseSound, sound).ok);
	assert.ok(!s.parse(PulseSound, 'buzz').ok);
});

test('pulse_sound_is_pitched is true for the sounds made from a tone', () => {
	assert.deepEqual(
		pulse_sounds.filter((sound) => pulse_sound_is_pitched(sound)),
		['pip', 'tone', 'gated_tone']
	);
});

test('pulse_sound_is_train is true for the sounds made of short shapes', () => {
	assert.deepEqual(
		pulse_sounds.filter((sound) => pulse_sound_is_train(sound)),
		['click', 'soft_click', 'pip']
	);
});

test('pulse_sound_has_depth is true for the sounds that modulate a carrier', () => {
	assert.deepEqual(
		pulse_sounds.filter((sound) => pulse_sound_has_depth(sound)),
		['tone', 'gated_tone', 'noise']
	);
});

test('PulseWidth keeps four significant digits at every size', () => {
	assert.strictEqual(s.parse_or_throw(PulseWidth, 0.023456), 0.02346);
	assert.strictEqual(s.parse_or_throw(PulseWidth, 2.0004), 2);
	assert.strictEqual(s.parse_or_throw(PulseWidth, 24.984), 24.98);
	assert.strictEqual(s.parse_or_throw(PulseWidth, 999.94), 999.9);
	assert.strictEqual(s.parse_or_throw(PulseWidth, PULSE_WIDTH_MIN), PULSE_WIDTH_MIN);
	assert.strictEqual(s.parse_or_throw(PulseWidth, PULSE_WIDTH_MAX), PULSE_WIDTH_MAX);
});

test('PulseWidth rejects out of range', () => {
	assert.ok(!s.parse(PulseWidth, 0).ok);
	assert.ok(!s.parse(PulseWidth, PULSE_WIDTH_MIN / 2).ok);
	assert.ok(!s.parse(PulseWidth, PULSE_WIDTH_MAX + 1).ok);
});

describe('to_pulse_width_range', () => {
	test('a click stops short of a period, where it would be a constant offset', () => {
		assert.deepEqual(to_pulse_width_range('click', 40), {
			min: PULSE_WIDTH_MIN,
			max: 25 - PULSE_WIDTH_MIN,
			mirrored: true
		});
	});

	test('a soft click ends where it becomes too smooth to hear', () => {
		assert.deepEqual(to_pulse_width_range('soft_click', 40), {
			min: PULSE_WIDTH_MIN,
			max: PULSE_SOFT_CLICK_WIDTH_MAX,
			mirrored: false
		});
		assert.strictEqual(to_pulse_width_range('soft_click', 100).max, PULSE_SOFT_CLICK_WIDTH_MAX);
	});

	test('a pip ends at a period', () => {
		assert.deepEqual(to_pulse_width_range('pip', 40), {
			min: PULSE_WIDTH_MIN,
			max: 25,
			mirrored: false
		});
	});

	test('lets a click span nearly a period at the slowest rate', () => {
		assert.strictEqual(to_pulse_width_range('click', 1).max, PULSE_WIDTH_MAX - PULSE_WIDTH_MIN);
		assert.strictEqual(to_pulse_width_range('pip', 1).max, PULSE_WIDTH_MAX);
	});
});

test('PulseDuty rounds to two decimals and rejects always on or off', () => {
	assert.strictEqual(s.parse_or_throw(PulseDuty, 0.333), 0.33);
	assert.ok(!s.parse(PulseDuty, 0).ok);
	assert.ok(!s.parse(PulseDuty, 1).ok);
});

test('PulseDepth spans steady to silent', () => {
	assert.strictEqual(s.parse_or_throw(PulseDepth, 0), 0);
	assert.strictEqual(s.parse_or_throw(PulseDepth, 1), 1);
	assert.ok(!s.parse(PulseDepth, -0.1).ok);
	assert.ok(!s.parse(PulseDepth, 1.1).ok);
});

describe('to_pulse_width_position', () => {
	const click = to_pulse_width_range('click', 40);
	const pip = to_pulse_width_range('pip', 40);

	test('spans the range logarithmically', () => {
		assert.strictEqual(to_pulse_width_position(pip.min, pip), 0);
		assert_close(to_pulse_width_position(pip.max, pip), 1);
		// halfway is the geometric middle
		assert_close(to_pulse_width_position(Math.sqrt(pip.min * pip.max), pip), 0.5);
	});

	test('mirrors a click, giving the narrowest gaps the travel of the narrowest clicks', () => {
		assert.strictEqual(to_pulse_width_position(click.min, click), 0);
		assert_close(to_pulse_width_position(12.5, click), 0.5);
		assert_close(to_pulse_width_position(click.max, click), 1);
		const narrow = to_pulse_width_position(0.1, click);
		const narrow_gap = to_pulse_width_position(25 - 0.1, click);
		assert_close(narrow + narrow_gap, 1);
	});

	test('clamps widths outside the range', () => {
		assert.strictEqual(to_pulse_width_position(0, pip), 0);
		assert_close(to_pulse_width_position(1000, click), 1);
	});

	test('round trips through from_pulse_width_position', () => {
		for (const range of [click, pip]) {
			for (const position of [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1]) {
				const width = from_pulse_width_position(position, range);
				assert_close(to_pulse_width_position(width, range), position, 1e-9);
			}
		}
	});
});

test('to_pulse_shape_duration converts to seconds and moves into the range that sounds', () => {
	assert.strictEqual(to_pulse_shape_duration('pip', 5, 40), 0.005);
	assert.strictEqual(to_pulse_shape_duration('pip', 100, 40), 0.025);
	assert.strictEqual(
		to_pulse_shape_duration('soft_click', 100, 40),
		PULSE_SOFT_CLICK_WIDTH_MAX / 1000
	);
	assert.strictEqual(to_pulse_shape_duration('pip', 0.01, 40), PULSE_WIDTH_MIN / 1000);
});

describe('create_pulse_click_shape', () => {
	test('is a rectangular pulse of the duration', () => {
		assert.deepEqual(Array.from(create_pulse_click_shape(48000, 0.001)), new Array(48).fill(1));
	});

	test('ends with the fraction of a sample the duration ends partway through', () => {
		assert.deepEqual(Array.from(create_pulse_click_shape(1000, 0.0025)), [1, 1, 0.5]);
	});

	test('is one quieter sample when shorter than a sample', () => {
		const shape = create_pulse_click_shape(8000, 0.00001);
		assert.strictEqual(shape.length, 1);
		assert_close(shape[0]!, 0.08);
	});

	test('adds no sample for float error', () => {
		// 0.001 * 48000 is a hair over 48 in floating point
		assert.strictEqual(create_pulse_click_shape(48000, 0.001).length, 48);
	});
});

describe('create_pulse_soft_click_shape', () => {
	test('eases symmetrically from near silence up to near full', () => {
		const shape = create_pulse_soft_click_shape(48000, 0.001);
		assert.strictEqual(shape.length, 48);
		assert.ok(shape[0]! < 0.01);
		assert.ok(to_peak(shape) > 0.99 && to_peak(shape) <= 1);
		for (let i = 0; i < 24; i++) {
			assert_close(shape[i]!, shape[47 - i]!);
			if (i > 0) assert.ok(shape[i]! > shape[i - 1]!);
		}
	});

	test('is one quieter sample when shorter than a sample', () => {
		const shape = create_pulse_soft_click_shape(8000, 0.00001);
		assert.strictEqual(shape.length, 1);
		assert_close(shape[0]!, 0.08);
	});

	test('carries less energy than the click it softens', () => {
		const energy = (shape: Float32Array): number => shape.reduce((sum, v) => sum + v * v, 0);
		assert.ok(
			energy(create_pulse_soft_click_shape(48000)) < energy(create_pulse_click_shape(48000))
		);
	});
});

describe('create_pulse_pip_shape', () => {
	test('is a burst of the frequency that eases in and out', () => {
		const shape = create_pulse_pip_shape(48000, 1000, 0.005);
		assert.strictEqual(shape.length, 240);
		assert.ok(Math.abs(shape[0]!) < 0.01);
		assert.ok(Math.abs(shape.at(-1)!) < 0.01);
		assert.ok(to_peak(shape) > 0.9 && to_peak(shape) <= 1);
		// five cycles fit, each crossing upward through zero once
		let upward_crossings = 0;
		for (let i = 1; i < shape.length; i++) {
			if (shape[i - 1]! <= 0 && shape[i]! > 0) upward_crossings++;
		}
		assert.strictEqual(upward_crossings, 5);
	});

	test('peaks at full scale in its middle, on a crest of the wave', () => {
		const shape = create_pulse_pip_shape(48000, 1000, 0.005);
		assert_close(Math.max(shape[119]!, shape[120]!), 1, 0.01);
	});

	test('is a full bump like a soft click when narrower than a cycle', () => {
		// a tenth of a cycle of A2
		const pip = create_pulse_pip_shape(48000, 110, 0.0009);
		const soft_click = create_pulse_soft_click_shape(48000, 0.0009);
		assert.ok(to_peak(pip) > 0.95);
		for (let i = 0; i < pip.length; i++) assert_close(pip[i]!, soft_click[i]!, 0.05);
	});

	test('swings both ways evenly, so it has almost no offset', () => {
		const shape = create_pulse_pip_shape(48000, 2000);
		const mean = shape.reduce((sum, v) => sum + v, 0) / shape.length;
		assert_close(mean, 0, 1e-3);
	});

	const energy = (shape: Float32Array): number => shape.reduce((sum, v) => sum + v * v, 0);

	test.each(pulse_waveforms.map((w) => [w]))('a %s pip never clips', (waveform) => {
		for (const frequency of [55, 440, 4000]) {
			const shape = create_pulse_pip_shape(48000, frequency, 0.02, waveform);
			assert.ok(to_peak(shape) <= 1 + 1e-6);
			assert.ok(to_peak(shape) > 0.5);
		}
	});

	test('a square pip carries about the energy of a sine pip', () => {
		const sine = energy(create_pulse_pip_shape(48000, 440, 0.02, 'sine'));
		const square = energy(create_pulse_pip_shape(48000, 440, 0.02, 'square'));
		assert.ok(Math.abs(square / sine - 1) < 0.1, `square/sine energy ${square / sine}`);
	});

	test('a square pip follows the sign of its sine', () => {
		const sine = create_pulse_pip_shape(48000, 100, 0.02, 'sine');
		const square = create_pulse_pip_shape(48000, 100, 0.02, 'square');
		// away from the edges of each half cycle, where the band-limited square crosses zero
		for (let i = 0; i < sine.length; i++) {
			if (Math.abs(sine[i]!) > 0.2) assert.strictEqual(Math.sign(square[i]!), Math.sign(sine[i]!));
		}
	});

	test('leaves out the harmonics that would alias', () => {
		// above a third of the Nyquist frequency a square has only its fundamental, so it's a sine
		const sine = create_pulse_pip_shape(48000, 9000, 0.005, 'sine');
		const square = create_pulse_pip_shape(48000, 9000, 0.005, 'square');
		const scale = (4 / Math.PI) * PULSE_WAVEFORM_LEVELS.square;
		for (let i = 0; i < sine.length; i++) assert_close(square[i]!, sine[i]! * scale, 1e-5);
	});
});

describe('create_pulse_gate_shape', () => {
	test('is on for the default duty', () => {
		assert.strictEqual(create_pulse_gate_shape(48000, 40).length, 1200 * DEFAULT_PULSE_DUTY);
		assert.strictEqual(create_pulse_gate_shape(48000, 100).length, 480 * DEFAULT_PULSE_DUTY);
	});

	test('reaches a sliver of a period at either end of the duty', () => {
		assert.strictEqual(create_pulse_gate_shape(48000, 40, PULSE_DUTY_MIN).length, 12);
		assert.strictEqual(create_pulse_gate_shape(48000, 40, PULSE_DUTY_MAX).length, 1188);
	});

	test('is on for the duty share of a period', () => {
		assert.strictEqual(create_pulse_gate_shape(48000, 40, 0.25).length, 300);
		assert.strictEqual(create_pulse_gate_shape(48000, 40, 0.9).length, 1080);
	});

	test('ramps up and down at the edges and holds full between', () => {
		const shape = create_pulse_gate_shape(48000, 40, 0.5, 0.001);
		assert.ok(shape[0]! < 0.01);
		assert.ok(shape.at(-1)! < 0.01);
		for (let i = 1; i < 48; i++) assert.ok(shape[i]! > shape[i - 1]!);
		for (let i = 48; i < 600 - 48; i++) assert.strictEqual(shape[i], 1);
		for (let i = 0; i < 48; i++) assert_close(shape[i]!, shape[599 - i]!);
	});

	test('shortens the ramps to fit a gate that is too brief for them', () => {
		const shape = create_pulse_gate_shape(1000, 100, 0.5, 0.01);
		assert.strictEqual(shape.length, 5);
		assert.strictEqual(shape[2], 1);
		assert.ok(shape[0]! < shape[1]! && shape[1]! < 1);
		assert_close(shape[0]!, shape[4]!);
	});
});

describe('create_pulse_train_samples', () => {
	const click = create_pulse_click_shape(48000);

	test('spaces pulses evenly when the period is a whole number of samples', () => {
		const samples = create_pulse_train_samples(48000, 40, click);
		assert.strictEqual(samples.length, 48000);
		const starts = find_pulse_starts(samples);
		assert.strictEqual(starts.length, 40);
		starts.forEach((start, i) => assert.strictEqual(start, i * 1200));
	});

	test('places the shape at each pulse and leaves silence between', () => {
		const shape = new Float32Array([0.25, 0.5, -1]);
		const samples = create_pulse_train_samples(1000, 100, shape);
		assert.strictEqual(samples.length, 1000);
		for (let i = 0; i < samples.length; i++) {
			assert.strictEqual(samples[i], i % 10 < 3 ? shape[i % 10] : 0);
		}
	});

	test('keeps the rate exact when the period is a fraction of a sample', () => {
		const samples = create_pulse_train_samples(44100, 40, create_pulse_click_shape(44100));
		// one rounded period would be 1102 or 1103 samples and loop at the wrong rate
		assert.strictEqual(samples.length, 44100);
		const starts = find_pulse_starts(samples);
		assert.strictEqual(starts.length, 40);
		starts.forEach((start, i) => assert.ok(Math.abs(start - i * 1102.5) <= 0.5));
	});

	const rate_cases: Array<[sample_rate: number, rate: number]> = [
		[44100, PULSE_RATE_MIN],
		[44100, 1.4],
		[44100, 37.3],
		[48000, 99.9],
		[96000, PULSE_RATE_MAX]
	];
	test.each(rate_cases)(
		'loops at the requested rate, %i samples/s at %f Hz',
		(sample_rate, rate) => {
			const samples = create_pulse_train_samples(
				sample_rate,
				rate,
				create_pulse_click_shape(sample_rate)
			);
			const starts = find_pulse_starts(samples);
			const looped_rate = (starts.length * sample_rate) / samples.length;
			assert.ok(Math.abs(looped_rate - rate) / rate < 1e-4);
			// the gap that wraps around the loop matches the others to within a sample
			const period = sample_rate / rate;
			const wrap_gap = samples.length - starts.at(-1)!;
			assert.ok(Math.abs(wrap_gap - period) <= 1);
		}
	);

	test('cuts off a shape that runs past the end of the loop', () => {
		const samples = create_pulse_train_samples(1000, 1, new Float32Array(1500).fill(1));
		assert.strictEqual(samples.length, 1000);
		assert.ok(samples.every((v) => v === 1));
	});

	test('fits the longest shapes at the fastest rate', () => {
		for (const sample_rate of [44100, 48000]) {
			const period = sample_rate / PULSE_RATE_MAX;
			assert.ok(create_pulse_pip_shape(sample_rate, 440).length <= period);
			assert.ok(create_pulse_gate_shape(sample_rate, PULSE_RATE_MAX).length <= period);
		}
	});
});

describe('to_pulse_loudness', () => {
	const sine = (frequency: number, sample_rate = 48000): Float32Array => {
		const samples = new Float32Array(sample_rate);
		for (let i = 0; i < samples.length; i++) {
			samples[i] = Math.sin((2 * Math.PI * frequency * i) / sample_rate);
		}
		return samples;
	};

	test('hears low frequencies far less than the middle', () => {
		const ratio_db = (a: number, b: number): number =>
			10 * Math.log10(to_pulse_loudness(sine(a), 48000) / to_pulse_loudness(sine(b), 48000));
		// A-weighting is about -34.5 dB at 40 Hz and -19.1 dB at 100 Hz relative to 1 kHz
		assert_close(ratio_db(40, 1000), -34.5, 0.5);
		assert_close(ratio_db(100, 1000), -19.1, 0.5);
		assert_close(ratio_db(2000, 1000), 1.2, 0.5);
	});

	test('ignores a constant offset', () => {
		assert.strictEqual(to_pulse_loudness(new Float32Array(48000).fill(0.5), 48000) < 1e-6, true);
	});
});

describe('to_pulse_gate_level', () => {
	/**
	 * Renders a second of a gated sine and measures its power, the way it's heard.
	 */
	const gated_power = (duty: number, depth: number, level: number): number => {
		const gate = create_pulse_train_samples(48000, 40, create_pulse_gate_shape(48000, 40, duty));
		let sum = 0;
		for (let i = 0; i < gate.length; i++) {
			const envelope = level * (1 - depth + depth * gate[i]!);
			sum += (envelope * Math.sin((2 * Math.PI * 1000 * i) / 48000)) ** 2;
		}
		return sum / gate.length;
	};

	test('is exactly 1 at the reference duty', () => {
		assert.strictEqual(to_pulse_gate_level(48000, 40, PULSE_DUTY_LEVEL_REFERENCE, 1), 1);
	});

	test('turns up the default duty, which is on for less than the reference', () => {
		assert.isAbove(to_pulse_gate_level(48000, 40, DEFAULT_PULSE_DUTY, 1), 1);
	});

	const cases: Array<[duty: number, depth: number]> = [
		[0.2, 1],
		[0.9, 1],
		[0.1, 0.5],
		[0.99, 0.3]
	];
	test.each(cases)('keeps the power of the reference duty at %f with depth %f', (duty, depth) => {
		const reference = gated_power(0.5, depth, 1);
		const power = gated_power(duty, depth, to_pulse_gate_level(48000, 40, duty, depth));
		assert_close(power / reference, 1, 0.01);
	});

	test('changes nothing with no depth', () => {
		assert_close(to_pulse_gate_level(48000, 40, 0.1, 0), 1);
	});

	test('is capped for the narrowest duty', () => {
		assert.strictEqual(to_pulse_gate_level(48000, 40, PULSE_DUTY_MIN, 1), PULSE_WIDTH_LEVEL_MAX);
	});
});

test('PulseSharpness spans a sine swell to the narrowest', () => {
	assert.deepEqual(s.parse(PulseSharpness, 0), { ok: true, value: 0 });
	assert.deepEqual(s.parse(PulseSharpness, 0.555), { ok: true, value: 0.56 });
	assert.ok(!s.parse(PulseSharpness, -0.1).ok);
	assert.ok(!s.parse(PulseSharpness, 1.1).ok);
});

test('pulse_sound_has_sharpness is true for the sounds that swell', () => {
	assert.deepEqual(
		pulse_sounds.filter((sound) => pulse_sound_has_sharpness(sound)),
		['tone', 'noise']
	);
});

test('to_pulse_swell_exponent spans a sine swell to the sharpest', () => {
	assert.strictEqual(to_pulse_swell_exponent(0), 1);
	assert.strictEqual(to_pulse_swell_exponent(0.5), Math.sqrt(PULSE_SWELL_EXPONENT_MAX));
	assert.strictEqual(to_pulse_swell_exponent(1), PULSE_SWELL_EXPONENT_MAX);
});

describe('create_pulse_swell_wave', () => {
	// plays the wave like an oscillator does, then undoes the doubling and centering
	const to_swell = (wave: PulseSwellWave, phase: number): number => {
		let sum = 0;
		for (let k = 1; k < wave.real.length; k++) sum += wave.real[k]! * Math.cos(k * phase);
		return sum / 2 + wave.mean;
	};

	test('is exactly a sine with no sharpness', () => {
		const wave = create_pulse_swell_wave(0);
		assert.deepEqual(wave.real, new Float32Array([0, 1]));
		assert.strictEqual(wave.mean, 0.5);
		assert.strictEqual(wave.power, 0.375);
	});

	test.each([0.01, 0.25, 0.5, 0.77, 1])('rebuilds the swell at sharpness %f', (sharpness) => {
		const wave = create_pulse_swell_wave(sharpness);
		const exponent = to_pulse_swell_exponent(sharpness);
		assert.ok(wave.imag.every((v) => v === 0));
		for (let i = 0; i < 64; i++) {
			const phase = (2 * Math.PI * i) / 64;
			// an exponent between whole numbers has faint harmonics past the ones kept
			assert.closeTo(to_swell(wave, phase), to_pulse_swell_value(phase, exponent), 1e-4);
		}
	});

	test('narrows as it sharpens, so it averages lower', () => {
		const means = [0, 0.25, 0.5, 0.75, 1].map((v) => create_pulse_swell_wave(v).mean);
		for (let i = 1; i < means.length; i++) assert.isBelow(means[i]!, means[i - 1]!);
	});
});

describe('to_pulse_swell_level', () => {
	const swell_power = (sharpness: number, depth: number, level: number): number => {
		const exponent = to_pulse_swell_exponent(sharpness);
		let sum = 0;
		for (let i = 0; i < 4096; i++) {
			const v = to_pulse_swell_value((2 * Math.PI * i) / 4096, exponent);
			sum += (level * (1 - depth + depth * v)) ** 2;
		}
		return sum / 4096;
	};

	test('is exactly 1 for a sine swell', () => {
		assert.strictEqual(to_pulse_swell_level(create_pulse_swell_wave(0), 1), 1);
		assert.strictEqual(to_pulse_swell_level(create_pulse_swell_wave(0), 0.3), 1);
	});

	const cases: Array<[sharpness: number, depth: number]> = [
		[0.5, 1],
		[1, 1],
		[1, 0.5],
		[0.25, 0.1]
	];
	test.each(cases)('keeps the power of a sine swell at %f with depth %f', (sharpness, depth) => {
		const level = to_pulse_swell_level(create_pulse_swell_wave(sharpness), depth);
		assert.isAtMost(level, PULSE_WIDTH_LEVEL_MAX);
		assert.closeTo(swell_power(sharpness, depth, level), swell_power(0, depth, 1), 1e-6);
	});

	test('changes nothing with no depth', () => {
		assert.strictEqual(to_pulse_swell_level(create_pulse_swell_wave(1), 0), 1);
	});
});

describe('create_pulse_train_loop', () => {
	test('is the train of the shape at the default width, without its offset', () => {
		const samples = train_loop('click', 48000, { rate: 40 });
		const plain = create_pulse_train_samples(48000, 40, create_pulse_click_shape(48000));
		const offset = 40 / 1000; // 1 ms on in each 25 ms
		for (let i = 0; i < samples.length; i++) assert_close(samples[i]!, plain[i]! - offset);
	});

	test('levels to the reference loudness it is given, asking for it only off the default width', () => {
		const params = { rate: 40, pitch: DEFAULT_PULSE_PITCH, waveform: 'sine' } as const;
		let calls = 0;
		const get_reference_loudness = (): number => {
			calls++;
			return to_pulse_train_reference_loudness('click', 48000, { ...params, width: 1 });
		};
		create_pulse_train_loop('click', 48000, { ...params, width: 1 }, get_reference_loudness);
		assert.strictEqual(calls, 0);
		assert.deepEqual(
			create_pulse_train_loop('click', 48000, { ...params, width: 4 }, get_reference_loudness),
			create_pulse_train_loop('click', 48000, { ...params, width: 4 })
		);
		assert.strictEqual(calls, 1);
	});

	test('has no constant offset at any width', () => {
		for (const width of [0.02, 1, 12, 24.9]) {
			const samples = train_loop('click', 48000, { rate: 40, width });
			const mean = samples.reduce((sum, v) => sum + v, 0) / samples.length;
			assert_close(mean, 0, 1e-4);
		}
	});

	const level_cases: Array<[sound: PulseTrainSound, width: number]> = [
		['click', 0.05],
		['click', 4],
		['click', 12.5], // a square wave, whose power is mostly in the barely heard fundamental
		['click', 20],
		['click', 24.9],
		['soft_click', 0.5],
		['soft_click', PULSE_SOFT_CLICK_WIDTH_MAX],
		['pip', 1],
		['pip', 20]
	];
	test.each(level_cases)('a %s %f ms wide is as loud as at its default width', (sound, width) => {
		const reference = to_pulse_loudness(train_loop(sound, 48000, { rate: 40 }), 48000);
		const loudness = to_pulse_loudness(train_loop(sound, 48000, { rate: 40, width }), 48000);
		assert_close(loudness / reference, 1, 1e-3);
	});

	test('turns up the narrowest click only as far as the cap', () => {
		const samples = train_loop('click', 48000, { rate: 40, width: 0.02 });
		const reference = to_pulse_loudness(train_loop('click', 48000, { rate: 40 }), 48000);
		assert.ok(to_pulse_loudness(samples, 48000) < reference);
		assert.ok(to_peak(samples) <= PULSE_WIDTH_LEVEL_MAX);
	});
});

describe('create_pulse_noise_samples', () => {
	test('fills the duration and peaks at full scale', () => {
		const samples = create_pulse_noise_samples(8000, create_random_alea('noise'), 0.5);
		assert.strictEqual(samples.length, 4000);
		assert_close(to_peak(samples), 1);
	});

	test('is deterministic for a given random', () => {
		assert.deepEqual(
			create_pulse_noise_samples(8000, create_random_alea('a'), 0.25),
			create_pulse_noise_samples(8000, create_random_alea('a'), 0.25)
		);
		assert.notDeepEqual(
			create_pulse_noise_samples(8000, create_random_alea('a'), 0.25),
			create_pulse_noise_samples(8000, create_random_alea('b'), 0.25)
		);
	});

	test('has more energy in the low frequencies than white noise does', () => {
		// white noise changes as much from one sample to the next as its own size, pink far less
		const samples = create_pulse_noise_samples(48000, create_random_alea('pink'), 1);
		let power = 0;
		let difference_power = 0;
		for (let i = 1; i < samples.length; i++) {
			power += samples[i]! ** 2;
			difference_power += (samples[i]! - samples[i - 1]!) ** 2;
		}
		assert.ok(difference_power < power);
	});

	test('wraps around without a jump at the seam', () => {
		const samples = create_pulse_noise_samples(48000, create_random_alea('seam'), 1);
		let largest_step = 0;
		for (let i = 1; i < samples.length; i++) {
			largest_step = Math.max(largest_step, Math.abs(samples[i]! - samples[i - 1]!));
		}
		assert.ok(Math.abs(samples[0]! - samples.at(-1)!) <= largest_step);
	});
});

describe('start_pulse', () => {
	test('fades the output in to the volume', () => {
		const audio = create_fake_pulse_audio();
		start_pulse(audio.ac, { sound: 'click', rate: 40, volume: 0.5 });
		const output = audio.gains[0]!;
		assert.deepEqual(output.gain.setValueAtTime.mock.calls, [[0, 0]]);
		assert.deepEqual(output.gain.setTargetAtTime.mock.calls, [
			[volume_to_gain(0.5), 0, SMOOTH_GAIN_TIME_CONSTANT]
		]);
		assert.deepEqual(output.connect.mock.calls, [[audio.ac.destination]]);
	});

	test.each([['click'], ['tone'], ['noise'], ['gated_tone']] as const)(
		'%s disconnects its output once its stop has faded out',
		(sound) => {
			const audio = create_fake_pulse_audio(8000);
			const voice = start_pulse(audio.ac, { sound, rate: 40 });
			voice.stop();
			const output = audio.gains[0]!;
			const ended = [...audio.oscillators, ...audio.buffer_sources].find((n) => n.onended);
			assert.ok(ended);
			assert.strictEqual(output.disconnect.mock.calls.length, 0);
			ended.onended!();
			assert.strictEqual(output.disconnect.mock.calls.length, 1);
		}
	);

	test('click loops a buffer of clicks into the output', () => {
		const audio = create_fake_pulse_audio(48000);
		start_pulse(audio.ac, { sound: 'click', rate: 40 });
		assert.strictEqual(audio.oscillators.length, 0);
		assert.strictEqual(audio.buffer_sources.length, 1);
		const source = audio.buffer_sources[0]!;
		assert.ok(source.loop);
		assert.ok(source.buffer?.samples);
		assert.deepEqual(source.buffer.samples, train_loop('click', 48000, { rate: 40 }));
		assert.strictEqual(source.buffer.sampleRate, 48000);
		// through its own fade, which crossfades it with the next loop when it's swapped
		const [output, fade] = audio.gains;
		assert.ok(output && fade);
		assert.deepEqual(source.connect.mock.calls, [[fade]]);
		assert.deepEqual(fade.connect.mock.calls, [[output]]);
		assert.deepEqual(source.start.mock.calls, [[to_swap_times(0).start, 0]]);
	});

	test('click swaps its buffer when the rate changes', () => {
		const audio = create_fake_pulse_audio(48000);
		const voice = start_pulse(audio.ac, { sound: 'click', rate: 40 });
		audio.set_time(3);
		voice.set_rate(20);
		assert.strictEqual(audio.buffer_sources.length, 2);
		const [first, second] = audio.buffer_sources as [any, any];
		const times = to_swap_times(3);
		assert.deepEqual(first.stop.mock.calls, [[times.stop]]);
		assert.strictEqual(second.start.mock.calls[0]![0], times.start);
		assert.deepEqual(second.buffer.samples, train_loop('click', 48000, { rate: 20 }));
		assert.strictEqual(second.stop.mock.calls.length, 0);
	});

	test('a swap starts the new loop at the same point in its pulse', () => {
		const audio = create_fake_pulse_audio(48000);
		const voice = start_pulse(audio.ac, { sound: 'click', rate: 40 });
		audio.set_time(3.01);
		voice.set_rate(20);
		// the first loop of 40 pulses is a second long and started at 0.02s,
		// so at 3.03s it's 0.01s in, 0.4 of a pulse
		assert.closeTo(audio.buffer_sources[1]!.start.mock.calls[0]![1]!, 0.4 / 20, 1e-9);
		audio.set_time(3.5);
		voice.set_rate(40);
		// the second started 0.02s in at 3.03s, so at 3.52s it's 0.51s into its 20 pulses
		assert.closeTo(audio.buffer_sources[2]!.start.mock.calls[0]![1]!, ((0.51 * 20) % 1) / 40, 1e-9);
	});

	test('a swap schedules further ahead for a context with big buffers', () => {
		const audio = create_fake_pulse_audio(48000);
		(audio.ac as { baseLatency: number }).baseLatency = 0.05;
		const voice = start_pulse(audio.ac, { sound: 'click', rate: 40 });
		assert.strictEqual(audio.buffer_sources[0]!.start.mock.calls[0]![0], 0.1);
		audio.set_time(1);
		voice.set_rate(20);
		assert.strictEqual(audio.buffer_sources[1]!.start.mock.calls[0]![0], 1.1);
	});

	test('a swap disconnects the old loop once it has faded out', () => {
		const audio = create_fake_pulse_audio(48000);
		const voice = start_pulse(audio.ac, { sound: 'click', rate: 40 });
		voice.set_rate(20);
		const old_fade = audio.gains[1]!;
		assert.strictEqual(old_fade.disconnect.mock.calls.length, 0);
		audio.buffer_sources[0]!.onended!();
		assert.strictEqual(old_fade.disconnect.mock.calls.length, 1);
	});

	test('a swap crossfades from the old loop to the new one', () => {
		const audio = create_fake_pulse_audio(48000);
		const voice = start_pulse(audio.ac, { sound: 'click', rate: 40 });
		audio.set_time(1);
		voice.set_width(2);
		const [, old_fade, new_fade] = audio.gains;
		assert.ok(old_fade && new_fade);
		const { start } = to_swap_times(1);
		assert.deepEqual(old_fade.gain.setTargetAtTime.mock.calls, [
			[0, start, PULSE_SWAP_FADE_TIME_CONSTANT]
		]);
		assert.deepEqual(new_fade.gain.setValueAtTime.mock.calls, [[0, start]]);
		assert.deepEqual(new_fade.gain.setTargetAtTime.mock.calls, [
			[1, start, PULSE_SWAP_FADE_TIME_CONSTANT]
		]);
	});

	test('tone modulates the loudness of a carrier at the rate', () => {
		const audio = create_fake_pulse_audio();
		start_pulse(audio.ac, { sound: 'tone', rate: 40, sharpness: 0 });
		assert.strictEqual(audio.buffer_sources.length, 0);
		const [carrier, modulator] = audio.oscillators;
		assert.ok(carrier && modulator);
		assert.deepEqual(carrier.frequency.setValueAtTime.mock.calls, [[440, 0]]);
		assert.deepEqual(modulator.frequency.setValueAtTime.mock.calls, [[40, 0]]);
		const [output, envelope, level, swing] = audio.gains;
		assert.ok(output && envelope && level && swing);
		// the envelope rests at the size of the swing, so the gain reaches silence without inverting
		assert.deepEqual(envelope.gain.setValueAtTime.mock.calls, swing.gain.setValueAtTime.mock.calls);
		assert.deepEqual(swing.gain.setValueAtTime.mock.calls, [[PULSE_TONE_LEVEL / 2, 0]]);
		assert.deepEqual(modulator.connect.mock.calls, [[swing]]);
		assert.deepEqual(swing.connect.mock.calls, [[envelope.gain]]);
		assert.strictEqual(carrier.type, 'sine');
		assert.deepEqual(carrier.connect.mock.calls, [[level]]);
		assert.deepEqual(level.gain.setValueAtTime.mock.calls, [[1, 0]]);
		assert.deepEqual(level.connect.mock.calls, [[envelope]]);
		assert.deepEqual(envelope.connect.mock.calls, [[output]]);
		assert.strictEqual(carrier.start.mock.calls.length, 1);
		assert.strictEqual(modulator.start.mock.calls.length, 1);
	});

	test('tone glides the modulator when the rate changes', () => {
		const audio = create_fake_pulse_audio();
		const voice = start_pulse(audio.ac, { sound: 'tone', rate: 40 });
		audio.set_time(2);
		voice.set_rate(8);
		assert.strictEqual(audio.oscillators.length, 2);
		assert.deepEqual(audio.oscillators[1]!.frequency.setTargetAtTime.mock.calls, [
			[8, 2, SMOOTH_GAIN_TIME_CONSTANT]
		]);
	});

	test('tone starts its carrier at the pitch', () => {
		const audio = create_fake_pulse_audio();
		start_pulse(audio.ac, { sound: 'tone', rate: 40, pitch: 57 });
		assert.deepEqual(audio.oscillators[0]!.frequency.setValueAtTime.mock.calls, [[220, 0]]);
	});

	test('tone glides the carrier when the pitch changes', () => {
		const audio = create_fake_pulse_audio();
		const voice = start_pulse(audio.ac, { sound: 'tone', rate: 40 });
		audio.set_time(2);
		voice.set_pitch(81);
		assert.strictEqual(audio.oscillators.length, 2);
		assert.deepEqual(audio.oscillators[0]!.frequency.setTargetAtTime.mock.calls, [
			[880, 2, SMOOTH_GAIN_TIME_CONSTANT]
		]);
		assert.strictEqual(audio.oscillators[1]!.frequency.setTargetAtTime.mock.calls.length, 0);
	});

	test('click ignores the pitch', () => {
		const audio = create_fake_pulse_audio();
		const voice = start_pulse(audio.ac, { sound: 'click', rate: 40, pitch: 57 });
		voice.set_pitch(81);
		assert.strictEqual(audio.oscillators.length, 0);
		assert.strictEqual(audio.buffer_sources.length, 1);
		assert.strictEqual(audio.buffer_sources[0]!.stop.mock.calls.length, 0);
	});

	test('soft_click loops a train of softened clicks', () => {
		const audio = create_fake_pulse_audio(48000);
		start_pulse(audio.ac, { sound: 'soft_click', rate: 40 });
		assert.strictEqual(audio.oscillators.length, 0);
		assert.deepEqual(
			audio.buffer_sources[0]!.buffer!.samples,
			train_loop('soft_click', 48000, { rate: 40 })
		);
	});

	test('pip loops a train of bursts at the pitch', () => {
		const audio = create_fake_pulse_audio(48000);
		start_pulse(audio.ac, { sound: 'pip', rate: 40, pitch: 81 });
		assert.strictEqual(audio.oscillators.length, 0);
		assert.deepEqual(
			audio.buffer_sources[0]!.buffer!.samples,
			train_loop('pip', 48000, { rate: 40, pitch: 81 })
		);
	});

	test('pip swaps its buffer when the pitch or rate changes, keeping both', () => {
		const audio = create_fake_pulse_audio(48000);
		const voice = start_pulse(audio.ac, { sound: 'pip', rate: 40, pitch: 81 });
		audio.set_time(1);
		voice.set_pitch(57);
		audio.set_time(2);
		voice.set_rate(20);
		assert.strictEqual(audio.buffer_sources.length, 3);
		const [first, second, third] = audio.buffer_sources as [any, any, any];
		assert.deepEqual(first.stop.mock.calls, [[to_swap_times(1).stop]]);
		assert.strictEqual(second.start.mock.calls[0]![0], to_swap_times(1).start);
		assert.deepEqual(second.buffer.samples, train_loop('pip', 48000, { rate: 40, pitch: 57 }));
		assert.deepEqual(second.stop.mock.calls, [[to_swap_times(2).stop]]);
		assert.deepEqual(third.buffer.samples, train_loop('pip', 48000, { rate: 20, pitch: 57 }));
	});

	test('gated_tone switches a carrier on and off with a looping gate', () => {
		const audio = create_fake_pulse_audio(48000);
		start_pulse(audio.ac, {
			sound: 'gated_tone',
			rate: 40,
			pitch: 57,
			duty: PULSE_DUTY_LEVEL_REFERENCE
		});
		assert.strictEqual(audio.oscillators.length, 1);
		const carrier = audio.oscillators[0]!;
		assert.deepEqual(carrier.frequency.setValueAtTime.mock.calls, [[220, 0]]);
		const [output, envelope, level, swing] = audio.gains;
		assert.ok(output && envelope && level && swing);
		// the envelope rests at silence and the gate lifts it to the tone level
		assert.deepEqual(envelope.gain.setValueAtTime.mock.calls, [[0, 0]]);
		assert.deepEqual(swing.gain.setValueAtTime.mock.calls, [[PULSE_TONE_LEVEL, 0]]);
		assert.deepEqual(swing.connect.mock.calls, [[envelope.gain]]);
		assert.deepEqual(carrier.connect.mock.calls, [[level]]);
		assert.deepEqual(level.connect.mock.calls, [[envelope]]);
		assert.deepEqual(envelope.connect.mock.calls, [[output]]);
		const gate = audio.buffer_sources[0]!;
		assert.ok(gate.loop);
		const fade = audio.gains[4]!;
		assert.deepEqual(gate.connect.mock.calls, [[fade]]);
		assert.deepEqual(fade.connect.mock.calls, [[swing]]);
		assert.deepEqual(
			gate.buffer!.samples,
			create_pulse_train_samples(
				48000,
				40,
				create_pulse_gate_shape(48000, 40, PULSE_DUTY_LEVEL_REFERENCE)
			)
		);
	});

	test('gated_tone swaps its gate when the rate changes and glides its pitch', () => {
		const audio = create_fake_pulse_audio(48000);
		const voice = start_pulse(audio.ac, { sound: 'gated_tone', rate: 40 });
		audio.set_time(1);
		voice.set_rate(10);
		voice.set_pitch(81);
		assert.strictEqual(audio.oscillators.length, 1);
		assert.strictEqual(audio.buffer_sources.length, 2);
		assert.deepEqual(audio.buffer_sources[0]!.stop.mock.calls, [[to_swap_times(1).stop]]);
		assert.deepEqual(
			audio.buffer_sources[1]!.buffer!.samples,
			create_pulse_train_samples(48000, 10, create_pulse_gate_shape(48000, 10))
		);
		assert.deepEqual(audio.oscillators[0]!.frequency.setTargetAtTime.mock.calls, [
			[880, 1, SMOOTH_GAIN_TIME_CONSTANT]
		]);
	});

	test('noise swells a loop of noise at the rate', () => {
		const audio = create_fake_pulse_audio(8000);
		start_pulse(audio.ac, {
			sound: 'noise',
			rate: 40,
			sharpness: 0,
			random: create_random_alea('noise')
		});
		const [output, envelope, swing] = audio.gains;
		assert.ok(output && envelope && swing);
		const noise = audio.buffer_sources[0]!;
		assert.ok(noise.loop);
		assert.deepEqual(noise.connect.mock.calls, [[envelope]]);
		assert.deepEqual(
			noise.buffer!.samples,
			create_pulse_noise_samples(8000, create_random_alea('noise'))
		);
		// the noise swells to full, not to the tone level
		assert.deepEqual(envelope.gain.setValueAtTime.mock.calls, [[0.5, 0]]);
		assert.deepEqual(swing.gain.setValueAtTime.mock.calls, [[0.5, 0]]);
		assert.strictEqual(audio.oscillators.length, 1);
		const modulator = audio.oscillators[0]!;
		assert.deepEqual(modulator.frequency.setValueAtTime.mock.calls, [[40, 0]]);
		assert.deepEqual(modulator.connect.mock.calls, [[swing]]);
		assert.deepEqual(swing.connect.mock.calls, [[envelope.gain]]);
	});

	test('noise glides its modulator when the rate changes and ignores the pitch', () => {
		const audio = create_fake_pulse_audio(8000);
		const voice = start_pulse(audio.ac, { sound: 'noise', rate: 40 });
		audio.set_time(1);
		voice.set_rate(8);
		voice.set_pitch(81);
		assert.strictEqual(audio.buffer_sources.length, 1);
		assert.deepEqual(audio.oscillators[0]!.frequency.setTargetAtTime.mock.calls, [
			[8, 1, SMOOTH_GAIN_TIME_CONSTANT]
		]);
	});

	test('click renders its clicks at the width and swaps when it changes', () => {
		const audio = create_fake_pulse_audio(48000);
		const voice = start_pulse(audio.ac, { sound: 'click', rate: 40, width: 2 });
		assert.deepEqual(
			audio.buffer_sources[0]!.buffer!.samples,
			train_loop('click', 48000, { rate: 40, width: 2 })
		);
		audio.set_time(1);
		voice.set_width(0.5);
		assert.strictEqual(audio.buffer_sources.length, 2);
		assert.deepEqual(audio.buffer_sources[0]!.stop.mock.calls, [[to_swap_times(1).stop]]);
		assert.deepEqual(
			audio.buffer_sources[1]!.buffer!.samples,
			train_loop('click', 48000, { rate: 40, width: 0.5 })
		);
	});

	test('a width longer than a period is shortened to fit', () => {
		const audio = create_fake_pulse_audio(48000);
		start_pulse(audio.ac, { sound: 'pip', rate: 100, width: 50 });
		assert.deepEqual(
			audio.buffer_sources[0]!.buffer!.samples,
			train_loop('pip', 48000, { rate: 100, width: 10 })
		);
	});

	test('a click never becomes a constant offset with no sound', () => {
		const audio = create_fake_pulse_audio(48000);
		start_pulse(audio.ac, { sound: 'click', rate: 40, width: 25 });
		const samples = audio.buffer_sources[0]!.buffer!.samples!;
		assert.ok(audible_power_of(samples) > 0);
	});

	test('pip renders and swaps its waveform', () => {
		const audio = create_fake_pulse_audio(48000);
		const voice = start_pulse(audio.ac, { sound: 'pip', rate: 40, waveform: 'square' });
		assert.deepEqual(
			audio.buffer_sources[0]!.buffer!.samples,
			train_loop('pip', 48000, { rate: 40, waveform: 'square' })
		);
		voice.set_waveform('sawtooth');
		assert.deepEqual(
			audio.buffer_sources[1]!.buffer!.samples,
			train_loop('pip', 48000, { rate: 40, waveform: 'sawtooth' })
		);
	});

	test('click ignores the duty, depth, and waveform', () => {
		const audio = create_fake_pulse_audio();
		const voice = start_pulse(audio.ac, { sound: 'click', rate: 40 });
		voice.set_duty(0.25);
		voice.set_depth(0.5);
		voice.set_waveform('square');
		assert.strictEqual(audio.buffer_sources.length, 1);
		// the output and the loop's fade
		assert.strictEqual(audio.gains.length, 2);
	});

	test('tone swells by the depth and glides when it changes', () => {
		const audio = create_fake_pulse_audio();
		const voice = start_pulse(audio.ac, { sound: 'tone', rate: 40, depth: 0.5, sharpness: 0 });
		const [, envelope, , swing] = audio.gains;
		assert.ok(envelope && swing);
		// swings a quarter of the level each way from three quarters, so it dips to half
		assert.deepEqual(swing.gain.setValueAtTime.mock.calls, [[PULSE_TONE_LEVEL / 4, 0]]);
		assert.deepEqual(envelope.gain.setValueAtTime.mock.calls, [[(PULSE_TONE_LEVEL * 3) / 4, 0]]);
		audio.set_time(2);
		voice.set_depth(0);
		assert.deepEqual(swing.gain.setTargetAtTime.mock.calls, [[0, 2, SMOOTH_GAIN_TIME_CONSTANT]]);
		assert.deepEqual(envelope.gain.setTargetAtTime.mock.calls, [
			[PULSE_TONE_LEVEL, 2, SMOOTH_GAIN_TIME_CONSTANT]
		]);
	});

	test('tone swells in the shape of the sharpness and swaps it when it changes', () => {
		const audio = create_fake_pulse_audio();
		const voice = start_pulse(audio.ac, { sound: 'tone', rate: 40, sharpness: 0.5 });
		const [, envelope, , swing] = audio.gains;
		const modulator = audio.oscillators[1];
		assert.ok(envelope && swing && modulator);
		const wave = create_pulse_swell_wave(0.5);
		assert.deepEqual(modulator.setPeriodicWave.mock.calls, [
			[{ real: wave.real, imag: wave.imag, constraints: { disableNormalization: true } }]
		]);
		// the swell's highest reaches the leveled tone and its lowest reaches silence
		const leveled = PULSE_TONE_LEVEL * to_pulse_swell_level(wave, 1);
		const swing_value = swing.gain.setValueAtTime.mock.calls[0]![0];
		const rest_value = envelope.gain.setValueAtTime.mock.calls[0]![0];
		assert.closeTo(rest_value + swing_value * 2 * (1 - wave.mean), leveled, 1e-9);
		assert.closeTo(rest_value - swing_value * 2 * wave.mean, 0, 1e-9);
		audio.set_time(2);
		voice.set_sharpness(0);
		assert.deepEqual(modulator.setPeriodicWave.mock.calls[1]![0].real, new Float32Array([0, 1]));
		assert.deepEqual(swing.gain.setTargetAtTime.mock.calls, [
			[PULSE_TONE_LEVEL / 2, 2, SMOOTH_GAIN_TIME_CONSTANT]
		]);
		assert.deepEqual(envelope.gain.setTargetAtTime.mock.calls, [
			[PULSE_TONE_LEVEL / 2, 2, SMOOTH_GAIN_TIME_CONSTANT]
		]);
	});

	test('tone sets its waveform and evens out its loudness', () => {
		const audio = create_fake_pulse_audio();
		const voice = start_pulse(audio.ac, { sound: 'tone', rate: 40, waveform: 'square' });
		const carrier = audio.oscillators[0]!;
		const level = audio.gains[2]!;
		assert.strictEqual(carrier.type, 'square');
		assert.deepEqual(level.gain.setValueAtTime.mock.calls, [[PULSE_WAVEFORM_LEVELS.square, 0]]);
		audio.set_time(1);
		voice.set_waveform('triangle');
		assert.strictEqual(carrier.type, 'triangle');
		assert.deepEqual(level.gain.setTargetAtTime.mock.calls, [
			[PULSE_WAVEFORM_LEVELS.triangle, 1, SMOOTH_GAIN_TIME_CONSTANT]
		]);
	});

	test('gated_tone rests at the floor of the depth', () => {
		const audio = create_fake_pulse_audio();
		start_pulse(audio.ac, {
			sound: 'gated_tone',
			rate: 40,
			depth: 0.25,
			duty: PULSE_DUTY_LEVEL_REFERENCE
		});
		const [, envelope, , swing] = audio.gains;
		assert.ok(envelope && swing);
		assert.deepEqual(swing.gain.setValueAtTime.mock.calls, [[PULSE_TONE_LEVEL / 4, 0]]);
		assert.deepEqual(envelope.gain.setValueAtTime.mock.calls, [[(PULSE_TONE_LEVEL * 3) / 4, 0]]);
	});

	test('gated_tone gates for the duty and swaps when it changes', () => {
		const audio = create_fake_pulse_audio(48000);
		const voice = start_pulse(audio.ac, { sound: 'gated_tone', rate: 40, duty: 0.25 });
		assert.deepEqual(
			audio.buffer_sources[0]!.buffer!.samples,
			create_pulse_train_samples(48000, 40, create_pulse_gate_shape(48000, 40, 0.25))
		);
		voice.set_duty(0.75);
		assert.strictEqual(audio.buffer_sources.length, 2);
		assert.deepEqual(
			audio.buffer_sources[1]!.buffer!.samples,
			create_pulse_train_samples(48000, 40, create_pulse_gate_shape(48000, 40, 0.75))
		);
		// turned back down from the narrow duty's boost to below the default level
		const swing = audio.gains[3]!;
		const leveled = to_pulse_gate_level(48000, 40, 0.75, 1);
		assert.ok(leveled < 1);
		assert.deepEqual(swing.gain.setTargetAtTime.mock.calls.at(-1), [
			PULSE_TONE_LEVEL * leveled,
			0,
			SMOOTH_GAIN_TIME_CONSTANT
		]);
		voice.set_width(10); // ignored, the duty is its width
		assert.strictEqual(audio.buffer_sources.length, 2);
	});

	test('noise ignores the waveform', () => {
		const audio = create_fake_pulse_audio(8000);
		const voice = start_pulse(audio.ac, { sound: 'noise', rate: 40 });
		voice.set_waveform('square');
		assert.strictEqual(audio.oscillators[0]!.type, 'sine');
	});

	const stop_cases: Array<[sound: PulseSound]> = pulse_sounds.map((sound) => [sound]);
	test.each(stop_cases)('stop ends every source of %s after the fade', (sound) => {
		const audio = create_fake_pulse_audio(8000);
		const voice = start_pulse(audio.ac, { sound, rate: 40 });
		audio.set_time(4);
		voice.stop();
		const sources = [...audio.oscillators, ...audio.buffer_sources];
		assert.ok(sources.length > 0);
		for (const source of sources) {
			assert.strictEqual(source.stop.mock.calls.length, 1);
			assert.ok(source.stop.mock.calls[0]![0]! > 4);
		}
	});

	test('set_volume retargets the output gain', () => {
		const audio = create_fake_pulse_audio();
		const voice = start_pulse(audio.ac, { sound: 'click', rate: 40, volume: 0.5 });
		audio.set_time(1);
		voice.set_volume(0.9);
		assert.deepEqual(audio.gains[0]!.gain.setTargetAtTime.mock.calls.at(-1), [
			volume_to_gain(0.9),
			1,
			SMOOTH_GAIN_TIME_CONSTANT
		]);
	});

	test('stop fades out before stopping the sources', () => {
		const audio = create_fake_pulse_audio();
		const voice = start_pulse(audio.ac, { sound: 'tone', rate: 40 });
		audio.set_time(4);
		voice.stop();
		assert.deepEqual(audio.gains[0]!.gain.setTargetAtTime.mock.calls.at(-1), [
			0,
			4,
			SMOOTH_GAIN_TIME_CONSTANT
		]);
		for (const oscillator of audio.oscillators) {
			assert.strictEqual(oscillator.stop.mock.calls.length, 1);
			assert.ok(oscillator.stop.mock.calls[0]![0]! > 4);
		}
	});

	test('a stopped voice ignores further calls', () => {
		const audio = create_fake_pulse_audio();
		const voice = start_pulse(audio.ac, { sound: 'click', rate: 40 });
		voice.stop();
		const output_calls = audio.gains[0]!.gain.setTargetAtTime.mock.calls.length;
		voice.stop();
		voice.set_rate(20);
		voice.set_pitch(60);
		voice.set_width(5);
		voice.set_volume(1);
		assert.strictEqual(audio.buffer_sources.length, 1);
		assert.strictEqual(audio.buffer_sources[0]!.stop.mock.calls.length, 1);
		assert.strictEqual(audio.gains[0]!.gain.setTargetAtTime.mock.calls.length, output_calls);
	});
});
