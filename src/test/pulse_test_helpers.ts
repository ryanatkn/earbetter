import { assert, vi, type Mock } from 'vitest';

import { DEFAULT_PULSE_PITCH, DEFAULT_PULSE_WIDTHS, type PulseTrainSound } from '#lib/pulse.ts';
import {
	create_pulse_balanced_train_loop,
	create_pulse_raw_train_loop,
	scale_samples,
	to_pulse_train_level,
	type PulseTrainParams
} from '#lib/pulse_render.ts';

export interface FakeParam {
	value: number;
	setValueAtTime: Mock<(value: number, time: number) => void>;
	setTargetAtTime: Mock<(target: number, time: number, time_constant: number) => void>;
}

export interface FakeNode {
	connect: Mock<(destination: unknown) => void>;
	disconnect: Mock<() => void>;
}

export interface FakeGain extends FakeNode {
	gain: FakeParam;
}

export interface FakeSource extends FakeNode {
	start: Mock<(time?: number, offset?: number) => void>;
	stop: Mock<(time?: number) => void>;
	onended: (() => void) | null;
}

export interface FakeOscillator extends FakeSource {
	type: OscillatorType;
	frequency: FakeParam;
	detune: FakeParam;
	/**
	 * Records the cosine terms of each wave it's given.
	 */
	setPeriodicWave: Mock<(wave: FakePeriodicWave) => void>;
}

export interface FakePeriodicWave {
	real: Float32Array;
	imag: Float32Array;
	constraints: PeriodicWaveConstraints | undefined;
}

export interface FakeBuffer {
	length: number;
	sampleRate: number;
	/**
	 * The samples last copied into the buffer.
	 */
	samples: Float32Array | null;
	copyToChannel: (samples: Float32Array, channel: number) => void;
}

export interface FakeBufferSource extends FakeSource {
	buffer: FakeBuffer | null;
	loop: boolean;
}

export interface FakeConstantSource extends FakeSource {
	offset: FakeParam;
}

export interface FakePulseAudio {
	ac: AudioContext;
	/**
	 * Advances the audio clock, which the fake otherwise leaves still.
	 */
	set_time: (time: number) => void;
	gains: Array<FakeGain>;
	oscillators: Array<FakeOscillator>;
	buffer_sources: Array<FakeBufferSource>;
	constant_sources: Array<FakeConstantSource>;
}

/**
 * Creates the slice of `AudioContext` that `start_pulse` touches,
 * recording every node it creates in order so tests can assert the graph and its scheduling.
 */
export const create_fake_pulse_audio = (sample_rate = 48000): FakePulseAudio => {
	const gains: Array<FakeGain> = [];
	const oscillators: Array<FakeOscillator> = [];
	const buffer_sources: Array<FakeBufferSource> = [];
	const constant_sources: Array<FakeConstantSource> = [];
	const create_param = (): FakeParam => ({
		value: 0,
		setValueAtTime: vi.fn(),
		setTargetAtTime: vi.fn()
	});
	const create_source = (): FakeSource => ({
		connect: vi.fn(),
		disconnect: vi.fn(),
		start: vi.fn(),
		stop: vi.fn(),
		onended: null
	});
	const ac = {
		currentTime: 0,
		sampleRate: sample_rate,
		destination: {},
		createGain: () => {
			const node: FakeGain = { gain: create_param(), connect: vi.fn(), disconnect: vi.fn() };
			gains.push(node);
			return node;
		},
		createOscillator: () => {
			const node: FakeOscillator = {
				...create_source(),
				type: 'sine',
				frequency: create_param(),
				detune: create_param(),
				setPeriodicWave: vi.fn()
			};
			oscillators.push(node);
			return node;
		},
		createPeriodicWave: (
			real: Float32Array,
			imag: Float32Array,
			constraints?: PeriodicWaveConstraints
		): FakePeriodicWave => ({ real, imag, constraints }),
		createBuffer: (_channels: number, length: number, sampleRate: number) => {
			const buffer: FakeBuffer = {
				length,
				sampleRate,
				samples: null,
				copyToChannel: (samples) => {
					buffer.samples = samples;
				}
			};
			return buffer;
		},
		createBufferSource: () => {
			const node: FakeBufferSource = { ...create_source(), buffer: null, loop: false };
			buffer_sources.push(node);
			return node;
		},
		createConstantSource: () => {
			const node: FakeConstantSource = { ...create_source(), offset: create_param() };
			constant_sources.push(node);
			return node;
		}
	};
	return {
		ac: ac as unknown as AudioContext,
		set_time: (time) => {
			ac.currentTime = time;
		},
		gains,
		oscillators,
		buffer_sources,
		constant_sources
	};
};

const to_train_params = (
	sound: PulseTrainSound,
	params: Partial<PulseTrainParams> & Pick<PulseTrainParams, 'rate'>
): PulseTrainParams => ({
	pitch: DEFAULT_PULSE_PITCH,
	width: DEFAULT_PULSE_WIDTHS[sound],
	waveform: 'sine',
	...params
});

/**
 * The loop of a train sound leveled for its width by `to_pulse_train_level`,
 * before it's balanced against the other sounds.
 */
export const train_loop = (
	sound: PulseTrainSound,
	sample_rate: number,
	params: Partial<PulseTrainParams> & Pick<PulseTrainParams, 'rate'>
): Float32Array => {
	const train_params = to_train_params(sound, params);
	const samples = create_pulse_raw_train_loop(sound, sample_rate, train_params);
	scale_samples(samples, to_pulse_train_level(samples, sound, sample_rate, train_params));
	return samples;
};

/**
 * The loop a playing train sound loops, balanced against the other sounds.
 */
export const played_train_loop = (
	sound: PulseTrainSound,
	sample_rate: number,
	params: Partial<PulseTrainParams> & Pick<PulseTrainParams, 'rate'>
): Float32Array =>
	create_pulse_balanced_train_loop(sound, sample_rate, to_train_params(sound, params));

export const assert_close = (actual: number, expected: number, tolerance = 1e-6): void => {
	assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be near ${expected}`);
};
