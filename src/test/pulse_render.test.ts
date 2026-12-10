import { create_random_alea } from '@fuzdev/fuz_util/random_alea.ts';
import { describe, test, assert } from 'vitest';

import {
	DEFAULT_PULSE_DUTY,
	DEFAULT_PULSE_PITCH,
	PULSE_DUTY_MAX,
	PULSE_DUTY_MIN,
	PULSE_RATE_MAX,
	PULSE_RATE_MIN,
	PULSE_SOFT_CLICK_WIDTH_MAX,
	pulse_waveforms,
	PULSE_WIDTH_MIN,
	type PulseTrainSound
} from '#lib/pulse.ts';
import {
	create_pulse_click_shape,
	create_pulse_gate_shape,
	create_pulse_noise_samples,
	create_pulse_pip_shape,
	create_pulse_soft_click_shape,
	create_pulse_swell_wave,
	create_pulse_train_loop,
	create_pulse_train_samples,
	PULSE_DUTY_LEVEL_REFERENCE,
	PULSE_SWELL_EXPONENT_MAX,
	PULSE_WAVEFORM_LEVELS,
	PULSE_WIDTH_LEVEL_MAX,
	type PulseSwellWave,
	to_pulse_gate_level,
	to_pulse_loudness,
	to_pulse_shape_duration,
	to_pulse_swell_exponent,
	to_pulse_swell_level,
	to_pulse_swell_value,
	to_pulse_train_reference_loudness,
	PULSE_BAND_COUNT,
	PULSE_LOUDNESS_BALANCE,
	PULSE_TONE_LEVEL,
	create_pulse_balanced_train_loop,
	create_pulse_modulated_samples,
	type PulseModulatedParams,
	create_pulse_raw_train_loop,
	to_pulse_balance_level,
	to_pulse_bands,
	to_pulse_loudness_gain,
	to_pulse_train_level
} from '#lib/pulse_render.ts';
import { assert_close, train_loop } from './pulse_test_helpers.ts';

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

const SAMPLE_RATE = 48000;

const DEFAULT_MODULATED_PARAMS: PulseModulatedParams = {
	rate: 40,
	pitch: 69,
	duty: 0.25,
	depth: 1,
	sharpness: 0.5,
	waveform: 'sine'
};

const to_decibels = (gain: number): number => 20 * Math.log10(gain);

describe('create_pulse_raw_train_loop', () => {
	test('is the loop before leveling, which the level turns into the loop', () => {
		const params = { rate: 40, pitch: 69, width: 4, waveform: 'sine' } as const;
		const raw = create_pulse_raw_train_loop('click', SAMPLE_RATE, params);
		const level = to_pulse_train_level(raw, 'click', SAMPLE_RATE, params);
		assert.ok(level > 0 && level !== 1);
		assert.deepEqual(
			raw.map((v) => v * level),
			create_pulse_train_loop('click', SAMPLE_RATE, params)
		);
	});

	test('needs no leveling at the default width', () => {
		const params = { rate: 40, pitch: 69, width: 1, waveform: 'sine' } as const;
		const raw = create_pulse_raw_train_loop('click', SAMPLE_RATE, params);
		assert.strictEqual(to_pulse_train_level(raw, 'click', SAMPLE_RATE, params), 1);
	});
});

describe('create_pulse_modulated_samples', () => {
	test('a tone peaks at the level its envelope swells to', () => {
		const samples = create_pulse_modulated_samples('tone', SAMPLE_RATE, {
			...DEFAULT_MODULATED_PARAMS,
			sharpness: 0
		});
		const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
		assert_close(peak, PULSE_TONE_LEVEL, 0.01);
	});

	test('a gated tone at full depth is silent for the rest of each period', () => {
		const samples = create_pulse_modulated_samples('gated_tone', SAMPLE_RATE, {
			...DEFAULT_MODULATED_PARAMS,
			duty: 0.25
		});
		const period = SAMPLE_RATE / 40;
		for (let i = period / 2; i < period; i++) assert.strictEqual(samples[i], 0);
		assert.ok(samples.subarray(0, period / 4).some((v) => v !== 0));
	});

	test('a shallower depth leaves the tone sounding between pulses', () => {
		const samples = create_pulse_modulated_samples('gated_tone', SAMPLE_RATE, {
			...DEFAULT_MODULATED_PARAMS,
			depth: 0.5
		});
		const period = SAMPLE_RATE / 40;
		assert.ok(samples.subarray(period / 2, period).some((v) => Math.abs(v) > 0.1));
	});
});

describe('to_pulse_bands', () => {
	const to_tone = (frequency: number, amplitude = 1): Float32Array =>
		Float32Array.from(
			{ length: 65536 },
			(_, i) => amplitude * Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE)
		);

	test('returns a power for each band, strongest at the band of a tone', () => {
		const low = to_pulse_bands(to_tone(250), SAMPLE_RATE, true);
		const high = to_pulse_bands(to_tone(4000), SAMPLE_RATE, true);
		assert.strictEqual(low.length, PULSE_BAND_COUNT);
		assert.ok(low.indexOf(Math.max(...low)) < high.indexOf(Math.max(...high)));
	});

	test('scales with the power of the sound', () => {
		const one = to_pulse_bands(to_tone(1000), SAMPLE_RATE, true);
		const half = to_pulse_bands(to_tone(1000, 0.5), SAMPLE_RATE, true);
		for (let i = 0; i < one.length; i++) assert_close(half[i]!, one[i]! / 4, 1e-9);
	});

	test('weights a low tone below a tone the ear is more sensitive to', () => {
		const sum = (bands: Float64Array): number => bands.reduce((total, v) => total + v, 0);
		assert.ok(
			sum(to_pulse_bands(to_tone(100), SAMPLE_RATE, true)) <
				sum(to_pulse_bands(to_tone(1000), SAMPLE_RATE, true)) / 10
		);
	});

	test('measures a loop whole, the same wherever its pulse sits in it', () => {
		const loop = new Float32Array(SAMPLE_RATE);
		loop.fill(1, 0, 48);
		const shifted = new Float32Array(SAMPLE_RATE);
		shifted.fill(1, 30000, 30048);
		const a = to_pulse_bands(loop, SAMPLE_RATE, false);
		const b = to_pulse_bands(shifted, SAMPLE_RATE, false);
		for (let i = 0; i < a.length; i++) assert_close(b[i]! / a[i]!, 1, 1e-6);
	});
});

describe('to_pulse_loudness_gain', () => {
	const LENGTH = 65536;
	const PERIOD = SAMPLE_RATE / 40;
	const CARRIER = (2 * Math.PI * 1000) / SAMPLE_RATE;
	const create = (to_value: (i: number) => number): Float32Array =>
		Float32Array.from({ length: LENGTH }, (_, i) => to_value(i));

	/**
	 * How many dB `samples` has to come down to sound as loud as a steady 1 kHz tone,
	 * starting from the same A-weighted level, the measure of Nagatani, Chikamori, and Aiba (2025).
	 */
	const to_correction = (samples: Float32Array): number => {
		const reference = create((i) => Math.sin(CARRIER * i));
		const to_level = (v: Float32Array): number =>
			to_pulse_loudness(v.subarray(0, SAMPLE_RATE), SAMPLE_RATE);
		const matched = Math.sqrt(to_level(reference) / to_level(samples));
		return -to_decibels(
			to_pulse_loudness_gain(
				to_pulse_bands(
					samples.map((v) => v * matched),
					SAMPLE_RATE,
					true
				),
				to_pulse_bands(reference, SAMPLE_RATE, true)
			)
		);
	};

	// the study's corrections, each reproduced to within 2 dB
	test('a tone modulated at 40 Hz is about as loud as a steady one', () => {
		const samples = create(
			(i) => (0.5 + 0.5 * Math.cos((2 * Math.PI * 40 * i) / SAMPLE_RATE)) * Math.sin(CARRIER * i)
		);
		assert_close(to_correction(samples), 0.1, 2);
	});

	test('one cycle of a tone each period is much louder', () => {
		const samples = create((i) => (i % PERIOD < 48 ? Math.sin(CARRIER * (i % PERIOD)) : 0));
		assert_close(to_correction(samples), 12.5, 2);
	});

	test('a 1 ms click each period is louder still', () => {
		const samples = create((i) => (i % PERIOD < 48 ? 1 : 0));
		assert_close(to_correction(samples), 20.8, 2);
	});

	test('is 1 for the reference itself and for a silent sound', () => {
		const bands = to_pulse_bands(
			create((i) => Math.sin(CARRIER * i)),
			SAMPLE_RATE,
			true
		);
		assert_close(to_pulse_loudness_gain(bands, bands), 1, 1e-4);
		assert.strictEqual(to_pulse_loudness_gain(new Float64Array(PULSE_BAND_COUNT), bands), 1);
	});

	test('turns a quieter copy of the reference back up by what it lost', () => {
		const loud = to_pulse_bands(
			create((i) => Math.sin(CARRIER * i)),
			SAMPLE_RATE,
			true
		);
		assert_close(
			to_pulse_loudness_gain(
				loud.map((v) => v / 4),
				loud
			),
			2,
			1e-3
		);
	});
});

describe('to_pulse_balance_level', () => {
	const to_tone_bands = (params: Partial<PulseModulatedParams> = {}): Float64Array =>
		to_pulse_bands(
			create_pulse_modulated_samples('tone', SAMPLE_RATE, {
				...DEFAULT_MODULATED_PARAMS,
				...params
			}),
			SAMPLE_RATE,
			true
		);
	const to_train_bands = (sound: 'click' | 'soft_click' | 'pip'): Float64Array =>
		to_pulse_bands(train_loop(sound, SAMPLE_RATE, { rate: 40 }), SAMPLE_RATE, false);

	test('leaves the default tone as it is, the sound the others are balanced against', () => {
		assert_close(to_pulse_balance_level(to_tone_bands(), SAMPLE_RATE), 1, 1e-4);
	});

	test('turns each train sound down, the click the most', () => {
		const click = to_pulse_balance_level(to_train_bands('click'), SAMPLE_RATE);
		const soft_click = to_pulse_balance_level(to_train_bands('soft_click'), SAMPLE_RATE);
		const pip = to_pulse_balance_level(to_train_bands('pip'), SAMPLE_RATE);
		assert.ok(click < soft_click && soft_click < pip && pip < 1);
		// several dB, not a token nudge and not most of its level
		assert.ok(to_decibels(click) < -4 && to_decibels(click) > -12);
	});

	test('never turns a sound up', () => {
		assert.strictEqual(to_pulse_balance_level(to_tone_bands({ pitch: 45 }), SAMPLE_RATE), 1);
	});

	test('moves partway by the balance, from none of the way to all of it', () => {
		const bands = to_train_bands('click');
		const full = to_pulse_balance_level(bands, SAMPLE_RATE, 1);
		assert.strictEqual(to_pulse_balance_level(bands, SAMPLE_RATE, 0), 1);
		assert_close(to_pulse_balance_level(bands, SAMPLE_RATE, 0.5), Math.sqrt(full));
		assert_close(to_pulse_balance_level(bands, SAMPLE_RATE), full ** PULSE_LOUDNESS_BALANCE);
	});

	test('all the way makes a sound as loud as the default tone', () => {
		const bands = to_train_bands('click');
		const full = to_pulse_balance_level(bands, SAMPLE_RATE, 1);
		assert_close(
			to_pulse_loudness_gain(
				bands.map((v) => v * full * full),
				to_tone_bands()
			),
			1,
			1e-3
		);
	});
});

describe('create_pulse_balanced_train_loop', () => {
	test('is the train loop turned down by its balance level', () => {
		const params = { rate: 40, pitch: 69, width: 1, waveform: 'sine' } as const;
		const loop = create_pulse_train_loop('click', SAMPLE_RATE, params);
		const level = to_pulse_balance_level(to_pulse_bands(loop, SAMPLE_RATE, false), SAMPLE_RATE);
		assert.ok(level < 1);
		assert.deepEqual(
			create_pulse_balanced_train_loop('click', SAMPLE_RATE, params),
			loop.map((v) => v * level)
		);
	});
});
