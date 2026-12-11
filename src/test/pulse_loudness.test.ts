import { describe, test, assert } from 'vitest';

import {
	PULSE_BAND_COUNT,
	to_pulse_bands,
	to_pulse_loudness,
	to_pulse_loudness_gain
} from '#lib/pulse_loudness.ts';
import { assert_close } from './pulse_test_helpers.ts';

const SAMPLE_RATE = 48000;

const to_decibels = (gain: number): number => 20 * Math.log10(gain);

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
