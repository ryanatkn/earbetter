import * as s from '@fuzdev/fuz_schema/schema.ts';
import { describe, test, assert } from 'vitest';

import {
	from_pulse_width_position,
	PULSE_PITCH_MAX,
	PULSE_PITCH_MIN,
	PULSE_RATE_MAX,
	PULSE_RATE_MIN,
	PULSE_SOFT_CLICK_WIDTH_MAX,
	pulse_sound_has_depth,
	pulse_sound_has_sharpness,
	pulse_sound_is_pitched,
	pulse_sound_is_train,
	pulse_sounds,
	PULSE_WIDTH_MAX,
	PULSE_WIDTH_MIN,
	PulseDepth,
	PulseDuty,
	PulsePitch,
	PulseRate,
	PulseSharpness,
	PulseSound,
	PulseWidth,
	to_pulse_option_label,
	to_pulse_width_position,
	to_pulse_width_range
} from '#lib/pulse.ts';
import { assert_close } from './pulse_test_helpers.ts';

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

test('to_pulse_option_label spaces out underscores', () => {
	assert.strictEqual(to_pulse_option_label('soft_click'), 'soft click');
	assert.strictEqual(to_pulse_option_label('sine'), 'sine');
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
