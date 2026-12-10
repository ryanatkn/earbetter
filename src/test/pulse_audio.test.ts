import { create_random_alea } from '@fuzdev/fuz_util/random_alea.ts';
import { describe, test, assert } from 'vitest';

import { SMOOTH_GAIN_TIME_CONSTANT, volume_to_gain } from '#lib/audio_helpers.ts';
import { pulse_sounds, PulseSound } from '#lib/pulse.ts';
import {
	create_pulse_gate_shape,
	create_pulse_noise_samples,
	create_pulse_swell_wave,
	create_pulse_train_samples,
	PULSE_DUTY_LEVEL_REFERENCE,
	PULSE_WAVEFORM_LEVELS,
	to_pulse_gate_level,
	to_pulse_swell_level
} from '#lib/pulse_render.ts';
import {
	PULSE_LOOP_LOOKAHEAD,
	PULSE_SWAP_FADE_LENGTH,
	PULSE_SWAP_FADE_TIME_CONSTANT,
	PULSE_TONE_LEVEL,
	start_pulse
} from '#lib/pulse_audio.ts';
import { create_fake_pulse_audio, train_loop } from './pulse_test_helpers.ts';

/**
 * When a swap requested at `time` lets the new loop start and stops the old one.
 */
const to_swap_times = (time: number, sample_rate = 48000): { start: number; stop: number } => {
	const start = Math.round((time + PULSE_LOOP_LOOKAHEAD) * sample_rate) / sample_rate;
	return { start, stop: start + PULSE_SWAP_FADE_TIME_CONSTANT * PULSE_SWAP_FADE_LENGTH };
};

const audible_power_of = (samples: Float32Array): number => {
	const mean = samples.reduce((sum, v) => sum + v, 0) / samples.length;
	return samples.reduce((sum, v) => sum + (v - mean) ** 2, 0) / samples.length;
};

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
