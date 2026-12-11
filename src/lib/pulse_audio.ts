import { noop } from '@fuzdev/fuz_util/function.ts';
import { clamp } from '@fuzdev/fuz_util/maths.ts';

import {
	DEFAULT_VOLUME,
	SMOOTH_GAIN_TIME_CONSTANT,
	volume_to_gain,
	type Volume
} from './audio_helpers.ts';
import { midi_to_freq, type Semitones } from './music.ts';
import type { StopPlaying } from './play_note.ts';
import {
	PulseRate,
	PulseSound,
	type PulseTrainSound,
	type PulseModulatedSound,
	pulse_sound_is_train,
	pulse_sound_is_pitched,
	PulseWidth,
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
	PULSE_MELODY_INTERVALS,
	to_pulse_melody_note_pulses,
	create_pulse_melody_walk
} from './pulse.ts';
import {
	to_pulse_swell_wave,
	to_pulse_swell_level,
	PULSE_WAVEFORM_LEVELS,
	create_pulse_gate_shape,
	create_pulse_train_samples,
	create_pulse_noise_samples,
	type PulseTrainParams,
	type PulseModulatedParams,
	create_pulse_balanced_train_loop,
	create_pulse_raw_train_loop,
	create_pulse_modulated_samples,
	scale_samples,
	to_pulse_balanced_train_level,
	to_pulse_train_reference_loudness,
	to_pulse_gate_level,
	to_pulse_swell_power,
	to_pulse_balance_level,
	PULSE_TONE_LEVEL
} from './pulse_render.ts';
import { to_pulse_bands } from './pulse_loudness.ts';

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
	/**
	 * Whether the pitch wanders as a melody instead of holding,
	 * used by only the sounds that have a pitch, see `pulse_sound_is_pitched`.
	 * It can't change while playing, so a change means starting a new pulse.
	 */
	melody?: boolean;
	volume?: Volume;
	/**
	 * The source of the randomness of the `noise` sound and of a melody.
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

	const melody = options.melody === true && pulse_sound_is_pitched(sound);
	let source: PulseSource;
	if (pulse_sound_is_train(sound)) {
		const params = {
			rate,
			pitch,
			width: options.width ?? DEFAULT_PULSE_WIDTHS[sound],
			waveform
		};
		source =
			melody && sound === 'pip'
				? start_melody_train_source(ac, output, sound, params, random)
				: start_train_source(ac, output, sound, params);
	} else {
		source = start_modulated_source(
			ac,
			output,
			sound,
			{ rate, pitch, duty, depth, sharpness, waveform },
			random,
			melody
		);
	}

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
 * The time to start a loop at: on a sample, `to_pulse_loop_lookahead` from now.
 */
const to_start_time = (ac: AudioContext): number =>
	to_sample_time(ac.currentTime + to_pulse_loop_lookahead(ac), ac.sampleRate);

/**
 * Starts a silent source that ends at `end` on the audio clock, for its `onended`,
 * an event of the audio clock and not a timer.
 * @param destination - where it connects, so the context runs it
 */
const start_silent_source = (
	ac: AudioContext,
	destination: AudioNode,
	end: number
): ConstantSourceNode => {
	const node = ac.createConstantSource();
	node.offset.setValueAtTime(0, ac.currentTime);
	node.connect(destination);
	node.start();
	node.stop(end);
	return node;
};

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
 * Fades `next` in from silence and `previous` out from wherever it is, both from `time`.
 * @returns when `previous` has faded out, to stop what it plays
 */
const crossfade = (previous: GainNode, next: GainNode, time: number): number => {
	next.gain.setValueAtTime(0, time);
	next.gain.setTargetAtTime(1, time, PULSE_SWAP_FADE_TIME_CONSTANT);
	// glides from wherever it is, so one swapped out while still fading in doesn't jump
	previous.gain.setTargetAtTime(0, time, PULSE_SWAP_FADE_TIME_CONSTANT);
	return time + PULSE_SWAP_FADE_TIME_CONSTANT * PULSE_SWAP_FADE_LENGTH;
};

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
	let playing = play(render(), to_start_time(ac), 0);
	return {
		swap: () => {
			const loop = render();
			// read after rendering, so the time doesn't fall behind the clock while it renders
			const time = to_start_time(ac);
			const previous = playing;
			const position = (previous.offset + time - previous.time) % previous.duration;
			const phase = (position * previous.rate) % 1;
			playing = play(loop, time, to_sample_time(phase / loop.rate, ac.sampleRate));
			previous.node.stop(crossfade(previous.fade, playing.fade, time));
			previous.node.onended = () => previous.fade.disconnect();
		},
		stop: (time) => stop_node(playing.node, time)
	};
};

/**
 * Creates a `get_reference_loudness` for the train loops of `sound` that keeps the loudness
 * until a setting it depends on changes, so it outlives width changes,
 * which are what a width slider sends.
 * @param get_params - the settings the loops are rendering with
 */
const create_reference_loudness_cache = (
	sound: PulseTrainSound,
	sample_rate: number,
	get_params: () => PulseTrainParams
): (() => number) => {
	let reference: { key: string; loudness: number } | null = null;
	return () => {
		const params = get_params();
		const key = `${params.rate} ${params.pitch} ${params.waveform}`;
		if (reference?.key !== key) {
			reference = {
				key,
				loudness: to_pulse_train_reference_loudness(sound, sample_rate, params)
			};
		}
		return reference.loudness;
	};
};

const start_train_source = (
	ac: AudioContext,
	output: AudioNode,
	sound: PulseTrainSound,
	initial_params: PulseTrainParams
): PulseSource => {
	let params = initial_params;
	const get_reference_loudness = create_reference_loudness_cache(
		sound,
		ac.sampleRate,
		() => params
	);
	const loop = start_swappable_loop(ac, output, () => ({
		samples: create_pulse_balanced_train_loop(sound, ac.sampleRate, params, get_reference_loudness),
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
 * How many notes of a melody are scheduled at a time, see `start_melody_clock`.
 */
export const PULSE_MELODY_CHUNK_LENGTH = 16;

/**
 * The time constant of the glide from one note of a melody to the next, in seconds,
 * for the sounds whose tone plays on between pulses, where a jump could be heard as a blip.
 */
export const PULSE_MELODY_GLIDE_TIME_CONSTANT = 0.008;

interface MelodyClock {
	/**
	 * Stops scheduling more of the melody.
	 */
	cancel: () => void;
}

/**
 * Schedules a melody without end, a chunk of notes at a time and always a chunk ahead.
 * Each chunk is scheduled when a silent source ends with the chunk two before it,
 * an event of the audio clock and not a timer, so it keeps up in a background tab.
 * @param ac
 * @param destination - where the silent sources connect, so the context runs them
 * @param schedule_chunk - schedules the next chunk, returning when it ends on the audio clock
 */
const start_melody_clock = (
	ac: AudioContext,
	destination: AudioNode,
	schedule_chunk: () => number
): MelodyClock => {
	let cancelled = false;
	const first_end = schedule_chunk();
	let ahead_end = schedule_chunk();
	const wait = (end: number): void => {
		const node = start_silent_source(ac, destination, end);
		node.onended = () => {
			node.disconnect();
			if (cancelled) return;
			const next_end = ahead_end;
			ahead_end = schedule_chunk();
			wait(next_end);
		};
	};
	wait(first_end);
	return {
		cancel: () => {
			cancelled = true;
		}
	};
};

/**
 * Plays a `pip` whose pitch wanders as a melody. A pip's pitch is rendered into its loop,
 * so each note plays the loop of its pitch for a whole number of pulses,
 * starting and stopping in the quiet between pips, and the pulses never break step.
 * The notes share one level, the one at the `PulsePitch`, like an instrument's.
 *
 * A setting change starts the melody's schedule over from the note that's playing,
 * crossfading like `start_swappable_loop` does.
 */
const start_melody_train_source = (
	ac: AudioContext,
	output: AudioNode,
	sound: 'pip',
	initial_params: PulseTrainParams,
	random: () => number
): PulseSource => {
	interface Note {
		/**
		 * The pulses it spans, from `start` up to `end`, counted from the schedule's first.
		 */
		start: number;
		end: number;
		/**
		 * Where it is in `PULSE_MELODY_INTERVALS`.
		 */
		index: number;
	}
	interface Schedule {
		fade: GainNode;
		clock: MelodyClock;
		/**
		 * The notes that haven't ended, each with when it stops on the audio clock, in seconds.
		 */
		nodes: Map<AudioBufferSourceNode, number>;
		notes: Array<Note>;
		/**
		 * How many pulses a loop holds and how many samples long it is.
		 */
		periods: number;
		length: number;
		/**
		 * The sample on the audio clock where the schedule's first pulse begins.
		 */
		origin: number;
		cancelled: boolean;
	}
	const sample_rate = ac.sampleRate;
	const walk = create_pulse_melody_walk(random);
	let params = initial_params;
	const get_reference_loudness = create_reference_loudness_cache(sound, sample_rate, () => params);

	/**
	 * @param time - when to start on the audio clock, in seconds, on a sample
	 * @param phase - how far into a pulse to start, from 0 to 1
	 * @param resumed - the note to start with and how many pulses of it are left,
	 * or `null` to start with the walk's next
	 */
	const start_schedule = (
		time: number,
		phase: number,
		resumed: { index: number; pulses: number } | null
	): Schedule => {
		const { rate } = params;
		// every note takes the level of the loop at the `PulsePitch`
		const base = create_pulse_raw_train_loop(sound, sample_rate, params);
		const level = to_pulse_balanced_train_level(
			base,
			sound,
			sample_rate,
			params,
			get_reference_loudness
		);
		const buffers: Map<Semitones, AudioBuffer> = new Map();
		const to_buffer = (interval: Semitones): AudioBuffer => {
			let buffer = buffers.get(interval);
			if (!buffer) {
				const samples = create_pulse_raw_train_loop(sound, sample_rate, {
					...params,
					pitch: params.pitch + interval
				});
				scale_samples(samples, level);
				buffer = ac.createBuffer(1, samples.length, sample_rate);
				buffer.copyToChannel(samples, 0);
				buffers.set(interval, buffer);
			}
			return buffer;
		};
		const periods = Math.max(1, Math.round(rate));
		const length = base.length;
		// where a pulse begins in samples from the first, placed like `create_pulse_train_samples` does
		const to_position = (pulse: number): number =>
			Math.floor(pulse / periods) * length + Math.round(((pulse % periods) * sample_rate) / rate);
		const start_sample = Math.round(time * sample_rate);
		const origin = start_sample - Math.round((phase * sample_rate) / rate);
		const fade = ac.createGain();
		fade.connect(output);
		const nodes: Map<AudioBufferSourceNode, number> = new Map();
		const notes: Array<Note> = [];
		const note_pulses = to_pulse_melody_note_pulses(rate);
		let pulse = 0;
		let first = true;
		const schedule_chunk = (): number => {
			if (!first) {
				// a chunk scheduled late skips ahead to the pulse that's next, keeping step
				const now = ((ac.currentTime * sample_rate - origin) / length) * periods;
				pulse = Math.max(pulse, Math.ceil(now) + 1);
			}
			for (let i = 0; i < PULSE_MELODY_CHUNK_LENGTH; i++) {
				let interval: Semitones;
				let pulses = note_pulses;
				if (first && resumed) {
					walk.index = resumed.index;
					interval = PULSE_MELODY_INTERVALS[resumed.index]!;
					pulses = resumed.pulses;
				} else {
					interval = walk.next();
				}
				const position = to_position(pulse);
				const start = first ? start_sample : origin + position;
				const offset = first ? start_sample - origin : position % length;
				const node = ac.createBufferSource();
				node.buffer = to_buffer(interval);
				node.loop = true;
				node.connect(fade);
				const end = (origin + to_position(pulse + pulses)) / sample_rate;
				node.start(start / sample_rate, offset / sample_rate);
				node.stop(end);
				node.onended = () => {
					node.disconnect();
					nodes.delete(node);
					if (schedule.cancelled && nodes.size === 0) fade.disconnect();
				};
				nodes.set(node, end);
				notes.push({ start: pulse, end: pulse + pulses, index: walk.index });
				pulse += pulses;
				first = false;
			}
			// the notes still to play are all a new schedule needs to find the one that's playing
			notes.splice(0, Math.max(0, notes.length - PULSE_MELODY_CHUNK_LENGTH * 3));
			return (origin + to_position(pulse)) / sample_rate;
		};
		const schedule: Schedule = {
			fade,
			clock: start_melody_clock(ac, fade, schedule_chunk),
			nodes,
			notes,
			periods,
			length,
			origin,
			cancelled: false
		};
		return schedule;
	};

	let playing = start_schedule(to_start_time(ac), 0, null);

	const cancel = (schedule: Schedule, time: number): void => {
		schedule.cancelled = true;
		schedule.clock.cancel();
		// a note that hasn't started is stopped before it does, so it never plays,
		// and one that ends sooner keeps its end, so it doesn't play on over the next
		for (const [node, end] of schedule.nodes) {
			if (end > time) node.stop(time);
		}
	};

	const update = (changes: Partial<PulseTrainParams>): void => {
		params = { ...params, ...changes };
		const previous = playing;
		const time = to_start_time(ac);
		const position = ((time * sample_rate - previous.origin) / previous.length) * previous.periods;
		const pulse = Math.max(0, Math.floor(position + 1e-6));
		const phase = clamp(position - pulse, 0, 1);
		const note = previous.notes.find((n) => pulse >= n.start && pulse < n.end);
		playing = start_schedule(
			time,
			phase,
			note ? { index: note.index, pulses: note.end - pulse } : null
		);
		cancel(previous, crossfade(previous.fade, playing.fade, time));
	};
	return {
		set_rate: (rate) => update({ rate }),
		set_pitch: (pitch) => update({ pitch }),
		set_width: (width) => update({ width }),
		set_duty: noop,
		set_depth: noop,
		set_sharpness: noop,
		set_waveform: (waveform) => update({ waveform }),
		stop: (time) => {
			cancel(playing, time);
			// the notes end at different times, so a silent source marks the end of the sound
			return start_silent_source(ac, playing.fade, time);
		}
	};
};

/**
 * The level of the `noise` sound's carrier, which peaks at full scale.
 */
const PULSE_NOISE_LEVEL = 1;

const start_modulated_source = (
	ac: AudioContext,
	output: AudioNode,
	sound: PulseModulatedSound,
	initial_params: PulseModulatedParams,
	random: () => number,
	melody: boolean
): PulseSource => {
	let params = initial_params;
	// the carrier passes through `envelope`, whose gain the modulator moves between a floor and `level`
	const envelope = ac.createGain();
	const level = sound === 'noise' ? PULSE_NOISE_LEVEL : PULSE_TONE_LEVEL;
	const noise = sound === 'noise' ? create_pulse_noise_samples(ac.sampleRate, random) : null;
	const carrier = noise
		? start_noise_carrier(ac, envelope, noise)
		: start_tone_carrier(
				ac,
				envelope,
				params.pitch,
				params.waveform,
				melody ? { random, get_rate: () => params.rate } : null
			);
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
	// balances the loudness against the other sounds, after the envelope so its numbers stay its own
	const balance = ac.createGain();
	envelope.connect(balance);
	balance.connect(output);
	// modulating noise barely moves its spectrum, so its bands are measured once and scaled
	const noise_bands = noise && to_pulse_bands(noise, ac.sampleRate, true);
	const to_bands = (): Float64Array => {
		if (sound !== 'noise') {
			return to_pulse_bands(
				create_pulse_modulated_samples(sound, ac.sampleRate, params),
				ac.sampleRate,
				true
			);
		}
		const wave = to_pulse_swell_wave(params.sharpness);
		const power =
			(level * to_pulse_swell_level(wave, params.depth)) ** 2 *
			to_pulse_swell_power(wave, params.depth);
		return noise_bands!.map((v) => v * power);
	};
	const update_balance = (smooth: boolean): void => {
		const value = to_pulse_balance_level(to_bands(), ac.sampleRate);
		if (smooth) {
			balance.gain.setTargetAtTime(value, ac.currentTime, SMOOTH_GAIN_TIME_CONSTANT);
		} else {
			balance.gain.setValueAtTime(value, ac.currentTime);
		}
	};
	update_balance(false);
	const update = (changes: Partial<PulseModulatedParams>, affects_sound = true): void => {
		params = { ...params, ...changes };
		if (affects_sound) update_balance(true);
	};
	const pitched = pulse_sound_is_pitched(sound);
	return {
		set_rate: (rate) => {
			modulator.set_rate(rate);
			update({ rate });
		},
		set_pitch: (pitch) => {
			carrier.set_pitch(pitch);
			update({ pitch }, pitched);
		},
		set_width: noop,
		set_duty: (duty) => {
			modulator.set_duty(duty);
			update({ duty }, sound === 'gated_tone');
		},
		set_depth: (depth) => {
			modulator.set_depth(depth);
			update({ depth });
		},
		set_sharpness: (sharpness) => {
			modulator.set_sharpness(sharpness);
			update({ sharpness }, sound !== 'gated_tone');
		},
		set_waveform: (waveform) => {
			carrier.set_waveform(waveform);
			update({ waveform }, pitched);
		},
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

/**
 * @param melody - what a melody needs to wander the pitch, or `null` to hold it
 */
const start_tone_carrier = (
	ac: AudioContext,
	destination: AudioNode,
	pitch: PulsePitch,
	waveform: PulseWaveform,
	melody: { random: () => number; get_rate: () => PulseRate } | null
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
	// a melody moves `detune` and leaves `frequency` to the pitch, so the pitch transposes it
	let clock: MelodyClock | null = null;
	if (melody) {
		const walk = create_pulse_melody_walk(melody.random);
		let time = ac.currentTime;
		clock = start_melody_clock(ac, destination, () => {
			// a chunk scheduled late starts now instead of in the past
			time = Math.max(time, ac.currentTime);
			const rate = melody.get_rate();
			const duration = to_pulse_melody_note_pulses(rate) / rate;
			for (let i = 0; i < PULSE_MELODY_CHUNK_LENGTH; i++) {
				oscillator.detune.setTargetAtTime(
					walk.next() * 100,
					time,
					PULSE_MELODY_GLIDE_TIME_CONSTANT
				);
				time += duration;
			}
			return time;
		});
	}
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
		stop: (time) => {
			clock?.cancel();
			return stop_node(oscillator, time);
		}
	};
};

const start_noise_carrier = (
	ac: AudioContext,
	destination: AudioNode,
	samples: Float32Array<ArrayBuffer>
): PulseCarrier => {
	const node = start_loop(ac, destination, samples, ac.currentTime);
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
	let wave = to_pulse_swell_wave(initial_sharpness);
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
			wave = to_pulse_swell_wave(sharpness);
			set_wave();
			update_level(true);
		},
		stop: (time) => stop_node(oscillator, time)
	};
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
