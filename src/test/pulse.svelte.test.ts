import * as s from '@fuzdev/fuz_schema/schema.ts';
import { test, assert, vi, beforeEach, afterEach } from 'vitest';

import { SMOOTH_GAIN_TIME_CONSTANT, volume_to_gain } from '#lib/audio_helpers.ts';
import {
	DEFAULT_PULSE_PITCH,
	DEFAULT_PULSE_RATE,
	DEFAULT_PULSE_SOUND,
	DEFAULT_PULSE_WIDTHS
} from '#lib/pulse.ts';
import {
	create_pulse_gate_shape,
	create_pulse_balanced_train_loop,
	create_pulse_train_samples,
	to_pulse_gate_level
} from '#lib/pulse_render.ts';
import { Pulse, PulseData } from '#lib/pulse.svelte.ts';
import { create_memory_storage } from './test_helpers.ts';
import { create_fake_pulse_audio, type FakePulseAudio } from './pulse_test_helpers.ts';

const TEST_STORAGE_KEY = 'pulse';

beforeEach(() => {
	vi.stubGlobal('localStorage', create_memory_storage());
});
afterEach(() => {
	vi.unstubAllGlobals();
});

const create_pulse = (audio: FakePulseAudio = create_fake_pulse_audio()): Pulse =>
	new Pulse(() => audio.ac, { storage_key: TEST_STORAGE_KEY });

const DEFAULT_DATA: PulseData = s.parse_or_throw(PulseData, {});

const read_stored = (): any => {
	const value = localStorage.getItem(TEST_STORAGE_KEY);
	return value === null ? null : JSON.parse(value);
};

test('starts with the defaults and writes nothing', () => {
	const pulse = create_pulse();
	assert.strictEqual(pulse.rate, DEFAULT_PULSE_RATE);
	assert.strictEqual(pulse.sound, DEFAULT_PULSE_SOUND);
	assert.ok(!pulse.playing);
	assert.strictEqual(read_stored(), null);
});

test('loads stored data, filling defaults and stripping unknown keys', () => {
	localStorage.setItem(TEST_STORAGE_KEY, JSON.stringify({ rate: 12, removed_setting: true }));
	const pulse = create_pulse();
	assert.deepEqual(pulse.toJSON(), { ...DEFAULT_DATA, rate: 12 });
});

test('falls back to the defaults when stored data is invalid', () => {
	localStorage.setItem(TEST_STORAGE_KEY, JSON.stringify({ rate: 5000 }));
	const pulse = create_pulse();
	assert.strictEqual(pulse.rate, DEFAULT_PULSE_RATE);
});

test('saves the rate, sound, and pitch on write', () => {
	const pulse = create_pulse();
	pulse.rate = 10;
	assert.deepEqual(read_stored(), { ...DEFAULT_DATA, rate: 10 });
	pulse.sound = 'tone';
	pulse.pitch = 57;
	assert.deepEqual(read_stored(), { ...DEFAULT_DATA, rate: 10, sound: 'tone', pitch: 57 });
});

test('ignores an invalid pitch', () => {
	const pulse = create_pulse();
	pulse.pitch = 500;
	pulse.pitch = 60.5;
	pulse.pitch = null as any; // a cleared number input
	assert.strictEqual(pulse.pitch, DEFAULT_PULSE_PITCH);
	assert.strictEqual(read_stored(), null);
});

test('changing the pitch while playing adjusts the sound without restarting', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.sound = 'tone';
	pulse.start();
	pulse.pitch = 57;
	assert.ok(pulse.playing);
	assert.strictEqual(audio.oscillators.length, 2);
	assert.strictEqual(audio.oscillators[0]!.frequency.setTargetAtTime.mock.calls[0]![0], 220);
});

test('ignores an invalid rate', () => {
	const pulse = create_pulse();
	pulse.rate = 5000;
	pulse.rate = 0;
	pulse.rate = null as any; // a cleared number input
	assert.strictEqual(pulse.rate, DEFAULT_PULSE_RATE);
	assert.strictEqual(read_stored(), null);
});

test('start and stop toggle playing', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.start();
	assert.ok(pulse.playing);
	assert.strictEqual(audio.buffer_sources.length, 1);
	pulse.start(); // already playing
	assert.strictEqual(audio.buffer_sources.length, 1);
	pulse.stop();
	assert.ok(!pulse.playing);
	assert.strictEqual(audio.buffer_sources[0]!.stop.mock.calls.length, 1);
	pulse.stop(); // already stopped
	assert.strictEqual(audio.buffer_sources[0]!.stop.mock.calls.length, 1);
});

test('toggle starts and then stops', () => {
	const pulse = create_pulse();
	pulse.toggle();
	assert.ok(pulse.playing);
	pulse.toggle();
	assert.ok(!pulse.playing);
});

test('does not touch the audio context until started', () => {
	const get_audio_context = vi.fn(() => create_fake_pulse_audio().ac);
	const pulse = new Pulse(get_audio_context, { storage_key: TEST_STORAGE_KEY });
	pulse.rate = 10;
	pulse.sound = 'tone';
	pulse.volume = 0.2;
	pulse.stop();
	assert.strictEqual(get_audio_context.mock.calls.length, 0);
	pulse.start();
	assert.strictEqual(get_audio_context.mock.calls.length, 1);
});

test('starts with the current rate, sound, and volume', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.rate = 8;
	pulse.sound = 'tone';
	pulse.pitch = 57;
	pulse.volume = 0.2;
	pulse.start();
	assert.deepEqual(audio.oscillators[0]!.frequency.setValueAtTime.mock.calls, [[220, 0]]);
	assert.deepEqual(audio.oscillators[1]!.frequency.setValueAtTime.mock.calls, [[8, 0]]);
	assert.deepEqual(audio.gains[0]!.gain.setTargetAtTime.mock.calls, [
		[volume_to_gain(0.2), 0, SMOOTH_GAIN_TIME_CONSTANT]
	]);
});

test('changing the rate while playing adjusts the sound without restarting', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.sound = 'tone';
	pulse.start();
	pulse.rate = 8;
	assert.ok(pulse.playing);
	assert.strictEqual(audio.oscillators.length, 2);
	assert.strictEqual(audio.oscillators[1]!.frequency.setTargetAtTime.mock.calls[0]![0], 8);
});

test('changing the sound while playing restarts with the new sound', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.start();
	pulse.sound = 'tone';
	assert.ok(pulse.playing);
	assert.strictEqual(audio.buffer_sources[0]!.stop.mock.calls.length, 1);
	assert.strictEqual(audio.oscillators.length, 2);
});

test('changing the sound while stopped stays stopped', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.sound = 'tone';
	assert.ok(!pulse.playing);
	assert.strictEqual(audio.oscillators.length, 0);
});

test('changing the volume while playing retargets the output', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.start();
	pulse.volume = 0.9;
	assert.strictEqual(pulse.volume, 0.9);
	assert.strictEqual(
		audio.gains[0]!.gain.setTargetAtTime.mock.calls.at(-1)![0],
		volume_to_gain(0.9)
	);
});

test('each train sound keeps its own width', () => {
	const pulse = create_pulse();
	assert.strictEqual(pulse.width, DEFAULT_PULSE_WIDTHS.click);
	pulse.width = 3;
	pulse.sound = 'pip';
	assert.strictEqual(pulse.width, DEFAULT_PULSE_WIDTHS.pip);
	pulse.width = 20;
	pulse.sound = 'click';
	assert.strictEqual(pulse.width, 3);
	assert.deepEqual(read_stored(), { ...DEFAULT_DATA, click_width: 3, pip_width: 20 });
});

test('the sounds that are not a train have no width and ignore setting it', () => {
	const pulse = create_pulse();
	pulse.sound = 'gated_tone';
	assert.strictEqual(pulse.width, null);
	pulse.width = 3;
	assert.deepEqual(read_stored(), { ...DEFAULT_DATA, sound: 'gated_tone' });
});

test('ignores an invalid width, duty, depth, and waveform', () => {
	const pulse = create_pulse();
	pulse.width = 0;
	pulse.width = null; // a cleared number input
	pulse.duty = 1;
	pulse.depth = 1.5;
	pulse.waveform = 'buzz' as any;
	assert.deepEqual(pulse.toJSON(), DEFAULT_DATA);
	assert.strictEqual(read_stored(), null);
});

test('saves the duty, depth, and waveform', () => {
	const pulse = create_pulse();
	pulse.duty = 0.25;
	pulse.depth = 0.5;
	pulse.waveform = 'square';
	assert.deepEqual(read_stored(), { ...DEFAULT_DATA, duty: 0.25, depth: 0.5, waveform: 'square' });
});

test('saves the sharpness and ignores an invalid one', () => {
	const pulse = create_pulse();
	pulse.sharpness = 2;
	assert.strictEqual(read_stored(), null);
	pulse.sharpness = 0.25;
	assert.deepEqual(read_stored(), { ...DEFAULT_DATA, sharpness: 0.25 });
});

test('changing the sharpness while playing adjusts the sound without restarting', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.sound = 'tone';
	pulse.start();
	pulse.sharpness = 1;
	assert.ok(pulse.playing);
	assert.strictEqual(audio.oscillators.length, 2);
	assert.strictEqual(audio.oscillators[1]!.setPeriodicWave.mock.calls.length, 2);
});

test('starts with the width of the current sound', () => {
	const audio = create_fake_pulse_audio(48000);
	const pulse = create_pulse(audio);
	pulse.width = 2;
	pulse.start();
	assert.deepEqual(
		audio.buffer_sources[0]!.buffer!.samples,
		create_pulse_balanced_train_loop('click', 48000, {
			rate: DEFAULT_PULSE_RATE,
			pitch: DEFAULT_PULSE_PITCH,
			width: 2,
			waveform: 'sine'
		})
	);
});

test('starts with the duty, depth, and waveform', () => {
	const audio = create_fake_pulse_audio(48000);
	const pulse = create_pulse(audio);
	pulse.sound = 'gated_tone';
	pulse.duty = 0.25;
	pulse.depth = 0.5;
	pulse.waveform = 'triangle';
	pulse.start();
	assert.strictEqual(audio.oscillators[0]!.type, 'triangle');
	assert.deepEqual(
		audio.buffer_sources[0]!.buffer!.samples,
		create_pulse_train_samples(
			48000,
			DEFAULT_PULSE_RATE,
			create_pulse_gate_shape(48000, DEFAULT_PULSE_RATE, 0.25)
		)
	);
	const swing = audio.gains[3]!;
	// half the tone level, turned up to the loudness of the reference duty
	assert.strictEqual(
		swing.gain.setValueAtTime.mock.calls[0]![0],
		0.25 * to_pulse_gate_level(48000, DEFAULT_PULSE_RATE, 0.25, 0.5)
	);
});

test('changing the width while playing swaps the sound without restarting', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.start();
	pulse.width = 4;
	assert.ok(pulse.playing);
	assert.strictEqual(audio.buffer_sources.length, 2);
	assert.strictEqual(audio.buffer_sources[0]!.stop.mock.calls.length, 1);
});

test('changing the depth and waveform while playing adjusts the sound without restarting', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.sound = 'tone';
	pulse.start();
	pulse.depth = 0.5;
	pulse.waveform = 'square';
	assert.ok(pulse.playing);
	assert.strictEqual(audio.oscillators.length, 2);
	assert.strictEqual(audio.oscillators[0]!.type, 'square');
	assert.strictEqual(audio.gains[3]!.gain.setTargetAtTime.mock.calls.length, 1);
});

test('width_range follows the sound and rate', () => {
	const pulse = create_pulse();
	pulse.rate = 40;
	assert.strictEqual(pulse.width_range?.max, 24.98);
	pulse.sound = 'pip';
	assert.strictEqual(pulse.width_range?.max, 25);
	pulse.rate = 20;
	assert.strictEqual(pulse.width_range?.max, 50);
	pulse.sound = 'tone';
	assert.strictEqual(pulse.width_range, null);
});

test('reset returns the settings to their defaults and clears the stored data', () => {
	const pulse = create_pulse();
	pulse.rate = 10;
	pulse.width = 3;
	pulse.sound = 'tone';
	pulse.depth = 0.5;
	pulse.volume = 0.2;
	pulse.reset();
	assert.deepEqual(pulse.toJSON(), DEFAULT_DATA);
	assert.strictEqual(pulse.volume, 0.2);
	assert.strictEqual(read_stored(), null);
	assert.ok(!pulse.playing);
});

test('reset while playing keeps playing with the defaults', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.sound = 'tone';
	pulse.start();
	pulse.reset();
	assert.ok(pulse.playing);
	assert.strictEqual(audio.oscillators[0]!.stop.mock.calls.length, 1);
	assert.strictEqual(audio.buffer_sources.length, 1); // restarted as the default click
});

test('restore brings back the settings from before the reset', () => {
	const pulse = create_pulse();
	pulse.rate = 10;
	pulse.sound = 'tone';
	const before = pulse.toJSON();
	assert.ok(!pulse.restorable);
	pulse.reset();
	assert.ok(pulse.restorable);
	pulse.restore();
	assert.ok(!pulse.restorable);
	assert.deepEqual(pulse.toJSON(), before);
	assert.deepEqual(read_stored(), before);
});

test('changing a setting after a reset drops what it could restore', () => {
	const pulse = create_pulse();
	pulse.rate = 10;
	pulse.reset();
	pulse.depth = 0.5;
	assert.ok(!pulse.restorable);
	pulse.restore();
	assert.strictEqual(pulse.rate, DEFAULT_PULSE_RATE);
	assert.strictEqual(pulse.depth, 0.5);
});

test('a change that sets a setting to its current value keeps the restore', () => {
	const pulse = create_pulse();
	pulse.rate = 10;
	pulse.reset();
	pulse.rate = DEFAULT_PULSE_RATE;
	pulse.sound = DEFAULT_PULSE_SOUND;
	assert.ok(pulse.restorable);
});

test('restore while playing keeps playing with the restored settings', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.sound = 'tone';
	pulse.reset();
	pulse.start();
	assert.strictEqual(audio.oscillators.length, 0); // the default click
	pulse.restore();
	assert.ok(pulse.playing);
	assert.strictEqual(pulse.sound, 'tone');
	assert.strictEqual(audio.buffer_sources[0]!.stop.mock.calls.length, 1);
	assert.ok(audio.oscillators.length > 0); // restarted as the tone
});

const read_stored_restore = (): any => {
	const value = localStorage.getItem(`${TEST_STORAGE_KEY}_restore`);
	return value === null ? null : JSON.parse(value);
};

test('the restore survives a reload until a setting changes', () => {
	const pulse = create_pulse();
	pulse.rate = 10;
	const before = pulse.toJSON();
	pulse.reset();
	assert.deepEqual(read_stored_restore(), before);
	const reloaded = create_pulse();
	assert.ok(reloaded.restorable);
	reloaded.depth = 0.5;
	assert.strictEqual(read_stored_restore(), null);
	assert.ok(!create_pulse().restorable);
});

test('restoring clears the stored restore', () => {
	const pulse = create_pulse();
	pulse.rate = 10;
	pulse.reset();
	create_pulse().restore();
	assert.strictEqual(read_stored_restore(), null);
	assert.strictEqual(create_pulse().rate, 10);
});

test('a second reset keeps what the first could restore', () => {
	const pulse = create_pulse();
	pulse.rate = 10;
	pulse.reset();
	pulse.reset();
	pulse.restore();
	assert.strictEqual(pulse.rate, 10);
});

test('a malformed stored restore is dropped', () => {
	localStorage.setItem(`${TEST_STORAGE_KEY}_restore`, '"not settings"');
	assert.ok(!create_pulse().restorable);
	assert.strictEqual(read_stored_restore(), null);
});

test('the melody persists and defaults to none', () => {
	const pulse = create_pulse();
	assert.strictEqual(pulse.melody, 'none');
	pulse.melody = 'wander';
	assert.strictEqual(read_stored().melody, 'wander');
	assert.strictEqual(create_pulse().melody, 'wander');
});

test('the melody ignores values that are not a melody', () => {
	const pulse = create_pulse();
	pulse.melody = 'tune' as any;
	assert.strictEqual(pulse.melody, 'none');
	assert.strictEqual(read_stored(), null);
});

test('the sound ignores values that are not a sound and keeps playing', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.start();
	const sources = audio.buffer_sources.length;
	pulse.sound = 'hum' as any;
	assert.strictEqual(pulse.sound, DEFAULT_PULSE_SOUND);
	assert.strictEqual(read_stored(), null);
	assert.strictEqual(audio.buffer_sources.length, sources);
	assert.strictEqual(audio.buffer_sources[0]!.stop.mock.calls.length, 0);
});

test('changing the melody restarts a playing pulse with it', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.sound = 'tone';
	pulse.start();
	assert.strictEqual(audio.constant_sources.length, 0);
	pulse.melody = 'wander';
	assert.ok(pulse.playing);
	// the first voice stopped and a second started, wandering its carrier
	assert.strictEqual(audio.oscillators[0]!.stop.mock.calls.length, 1);
	assert.strictEqual(audio.constant_sources.length, 1);
	assert.ok(audio.oscillators[2]!.detune.setTargetAtTime.mock.calls.length > 0);
});

test('a sound with no pitch plays without the melody', () => {
	const audio = create_fake_pulse_audio();
	const pulse = create_pulse(audio);
	pulse.melody = 'wander';
	pulse.start();
	assert.strictEqual(pulse.sound, 'click');
	assert.strictEqual(audio.constant_sources.length, 0);
	assert.strictEqual(audio.buffer_sources.length, 1);
});
