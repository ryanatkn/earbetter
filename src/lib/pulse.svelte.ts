import * as s from '@fuzdev/fuz_schema/schema.ts';

import type { GetAudioContext } from './audio_context.ts';
import { DEFAULT_VOLUME, type Volume } from './audio_helpers.ts';
import {
	DEFAULT_PULSE_DEPTH,
	DEFAULT_PULSE_DUTY,
	DEFAULT_PULSE_MELODY,
	DEFAULT_PULSE_PITCH,
	DEFAULT_PULSE_RATE,
	DEFAULT_PULSE_SHARPNESS,
	DEFAULT_PULSE_SOUND,
	DEFAULT_PULSE_WAVEFORM,
	DEFAULT_PULSE_WIDTHS,
	pulse_sound_is_train,
	pulse_sound_plays_melody,
	to_pulse_width_range,
	PulseDepth,
	PulseDuty,
	PulseMelody,
	PulsePitch,
	PulseRate,
	PulseSharpness,
	PulseSound,
	PulseWaveform,
	PulseWidth,
	type PulseWidthRange
} from './pulse.ts';
import { start_pulse, type PulseVoice } from './pulse_audio.ts';
import { load_from_storage, set_in_storage } from './storage.ts';

// strips unknown keys because it's persisted across versions
export const PulseData = s.strip_object({
	rate: s.with_default(PulseRate, DEFAULT_PULSE_RATE),
	sound: s.with_default(PulseSound, DEFAULT_PULSE_SOUND),
	pitch: s.with_default(PulsePitch, DEFAULT_PULSE_PITCH),
	// each train sound keeps its own width, see `DEFAULT_PULSE_WIDTHS`
	click_width: s.with_default(PulseWidth, DEFAULT_PULSE_WIDTHS.click),
	soft_click_width: s.with_default(PulseWidth, DEFAULT_PULSE_WIDTHS.soft_click),
	pip_width: s.with_default(PulseWidth, DEFAULT_PULSE_WIDTHS.pip),
	duty: s.with_default(PulseDuty, DEFAULT_PULSE_DUTY),
	depth: s.with_default(PulseDepth, DEFAULT_PULSE_DEPTH),
	sharpness: s.with_default(PulseSharpness, DEFAULT_PULSE_SHARPNESS),
	waveform: s.with_default(PulseWaveform, DEFAULT_PULSE_WAVEFORM),
	melody: s.with_default(PulseMelody, DEFAULT_PULSE_MELODY)
});
export type PulseData = s.Infer<typeof PulseData>;

export interface PulseOptions {
	/**
	 * The `localStorage` key for the `PulseData`,
	 * and with `_restore` appended, for the settings `restore` brings back.
	 */
	storage_key?: string;
}

/**
 * A continuous pulse of sound with an adjustable rate.
 *
 * Like `App`, persistence is save-on-write and changes are pushed to the playing sound
 * by the setters, so this owns no effects and needs no teardown beyond `stop`.
 */
export class Pulse {
	readonly storage_key: string;
	readonly restore_storage_key: string;
	readonly get_audio_context: GetAudioContext;

	#data: PulseData = $state.raw()!;
	get data(): PulseData {
		return this.#data;
	}
	set data(value: PulseData) {
		this.#data = value;
		if (this.#restorable) this.#set_restorable(null);
		set_in_storage(this.storage_key, value);
	}

	/**
	 * The settings from before the last `reset`, until a setting changes,
	 * persisted at `restore_storage_key`.
	 */
	#restorable: PulseData | null = $state.raw(null);
	get restorable(): boolean {
		return this.#restorable !== null;
	}
	#set_restorable(value: PulseData | null): void {
		this.#restorable = value;
		set_in_storage(this.restore_storage_key, value ?? undefined);
	}

	get rate(): PulseRate {
		return this.data.rate;
	}
	/**
	 * Ignores values that aren't a valid `PulseRate`,
	 * like the `null` of a cleared number input or a typed value that's out of range.
	 */
	set rate(value: PulseRate) {
		const parsed = this.#assign('rate', PulseRate, value);
		if (parsed !== null) this.#voice?.set_rate(parsed);
	}

	get sound(): PulseSound {
		return this.data.sound;
	}
	/**
	 * Ignores values that aren't a valid `PulseSound`, like the setter of `rate`.
	 */
	set sound(value: PulseSound) {
		// each sound builds its own audio graph, so the change can't be pushed to the voice
		this.#replay_assign('sound', PulseSound, value);
	}

	get pitch(): PulsePitch {
		return this.data.pitch;
	}
	/**
	 * Ignores values that aren't a valid `PulsePitch`, like the setter of `rate`.
	 */
	set pitch(value: PulsePitch) {
		const parsed = this.#assign('pitch', PulsePitch, value);
		if (parsed !== null) this.#voice?.set_pitch(parsed);
	}

	/**
	 * The width of the current sound, which each train sound keeps its own of,
	 * or `null` for the sounds that aren't a train, see `pulse_sound_is_train`.
	 */
	get width(): PulseWidth | null {
		const { sound } = this.data;
		return pulse_sound_is_train(sound) ? this.data[`${sound}_width`] : null;
	}
	/**
	 * Sets the width of the current sound, ignoring it for a sound that isn't a train
	 * and ignoring values that aren't a valid `PulseWidth`, like the setter of `rate`.
	 */
	set width(value: PulseWidth | null) {
		const { sound } = this.data;
		if (!pulse_sound_is_train(sound)) return;
		const parsed = this.#assign(`${sound}_width`, PulseWidth, value);
		if (parsed !== null) this.#voice?.set_width(parsed);
	}

	/**
	 * The widths that change how the current sound sounds at the current rate,
	 * or `null` for the sounds that aren't a train.
	 */
	get width_range(): PulseWidthRange | null {
		const { sound, rate } = this.data;
		return pulse_sound_is_train(sound) ? to_pulse_width_range(sound, rate) : null;
	}

	/**
	 * The width of `gated_tone`, as a share of each period.
	 */
	get duty(): PulseDuty {
		return this.data.duty;
	}
	/**
	 * Ignores values that aren't a valid `PulseDuty`, like the setter of `rate`.
	 */
	set duty(value: PulseDuty) {
		const parsed = this.#assign('duty', PulseDuty, value);
		if (parsed !== null) this.#voice?.set_duty(parsed);
	}

	get depth(): PulseDepth {
		return this.data.depth;
	}
	/**
	 * Ignores values that aren't a valid `PulseDepth`, like the setter of `rate`.
	 */
	set depth(value: PulseDepth) {
		const parsed = this.#assign('depth', PulseDepth, value);
		if (parsed !== null) this.#voice?.set_depth(parsed);
	}

	get sharpness(): PulseSharpness {
		return this.data.sharpness;
	}
	/**
	 * Ignores values that aren't a valid `PulseSharpness`, like the setter of `rate`.
	 */
	set sharpness(value: PulseSharpness) {
		const parsed = this.#assign('sharpness', PulseSharpness, value);
		if (parsed !== null) this.#voice?.set_sharpness(parsed);
	}

	get waveform(): PulseWaveform {
		return this.data.waveform;
	}
	/**
	 * Ignores values that aren't a valid `PulseWaveform`, like the setter of `rate`.
	 */
	set waveform(value: PulseWaveform) {
		const parsed = this.#assign('waveform', PulseWaveform, value);
		if (parsed !== null) this.#voice?.set_waveform(parsed);
	}

	get melody(): PulseMelody {
		return this.data.melody;
	}
	/**
	 * Ignores values that aren't a valid `PulseMelody`, like the setter of `rate`.
	 */
	set melody(value: PulseMelody) {
		// a melody is scheduled from the start of a pulse, so the change can't be pushed to the voice
		this.#replay_assign('melody', PulseMelody, value);
	}

	/**
	 * Parses `value` and saves it at `key` if it's valid and changed.
	 * @returns the parsed value if it was saved, otherwise `null`
	 */
	#assign<K extends keyof PulseData>(
		key: K,
		schema: s.Schema<PulseData[K]>,
		value: unknown
	): PulseData[K] | null {
		const parsed = this.#parse_change(key, schema, value);
		if (parsed !== null) this.data = { ...this.data, [key]: parsed };
		return parsed;
	}

	/**
	 * Like `#assign` for a setting the playing voice can't take,
	 * so a change restarts it, see `#replay`.
	 */
	#replay_assign<K extends keyof PulseData>(
		key: K,
		schema: s.Schema<PulseData[K]>,
		value: unknown
	): void {
		const parsed = this.#parse_change(key, schema, value);
		if (parsed === null) return;
		this.#replay(() => {
			this.data = { ...this.data, [key]: parsed };
		});
	}

	/**
	 * @returns `value` parsed if it's valid and differs from the setting at `key`, otherwise `null`
	 */
	#parse_change<K extends keyof PulseData>(
		key: K,
		schema: s.Schema<PulseData[K]>,
		value: unknown
	): PulseData[K] | null {
		const parsed = s.parse(schema, value);
		return parsed.ok && parsed.value !== this.data[key] ? parsed.value : null;
	}

	// a plain field, not state, because nothing renders from it
	#volume: Volume = DEFAULT_VOLUME;
	get volume(): Volume {
		return this.#volume;
	}
	/**
	 * The volume belongs to whoever owns this, like the `App` and its site-wide volume,
	 * and the owner keeps this in sync.
	 */
	set volume(volume: Volume) {
		this.#volume = volume;
		this.#voice?.set_volume(volume);
	}

	#voice: PulseVoice | null = $state.raw(null);
	get playing(): boolean {
		return this.#voice !== null;
	}

	constructor(get_audio_context: GetAudioContext, options?: PulseOptions) {
		this.get_audio_context = get_audio_context;
		this.storage_key = options?.storage_key ?? 'pulse';
		this.restore_storage_key = `${this.storage_key}_restore`;
		// loading assigns the private field, so it doesn't write back what it just read
		this.#data = load_from_storage(
			this.storage_key,
			() => s.parse_or_throw(PulseData, {}),
			(v) => s.parse_or_throw(PulseData, v)
		);
		this.#restorable = load_from_storage<PulseData | null>(this.restore_storage_key, null, (v) =>
			s.parse_or_throw(PulseData, v)
		);
	}

	toJSON(): PulseData {
		return this.data;
	}

	/**
	 * This should be called during a user input action like a click,
	 * like everything that first touches the `AudioContext`.
	 */
	start = (): void => {
		if (this.#voice) return;
		this.#voice = start_pulse(this.get_audio_context(), {
			sound: this.sound,
			rate: this.rate,
			pitch: this.pitch,
			width: this.width ?? undefined,
			duty: this.duty,
			depth: this.depth,
			sharpness: this.sharpness,
			waveform: this.waveform,
			melody: pulse_sound_plays_melody(this.sound, this.melody),
			volume: this.#volume
		});
	};

	stop = (): void => {
		if (!this.#voice) return;
		this.#voice.stop();
		this.#voice = null;
	};

	/**
	 * Returns every setting to its default, keeping the volume, which belongs to the owner.
	 * Clears the stored data instead of storing the defaults, so later defaults apply.
	 * The settings it replaced can be brought back with `restore`
	 * until a setting changes.
	 * A playing pulse keeps playing with the defaults.
	 */
	reset = (): void => {
		// a second reset with nothing changed keeps what the first could restore
		const restorable = this.#restorable ?? this.#data;
		this.#replay(() => {
			this.#data = s.parse_or_throw(PulseData, {});
			set_in_storage(this.storage_key, undefined);
		});
		this.#set_restorable(restorable);
	};

	/**
	 * Brings back the settings from before the last `reset`, if no setting has changed since.
	 * A playing pulse keeps playing with them.
	 */
	restore = (): void => {
		const restorable = this.#restorable;
		if (!restorable) return;
		this.#replay(() => {
			this.data = restorable;
		});
	};

	/**
	 * Calls `change` with the pulse stopped, restarting it after if it was playing,
	 * for changes to many settings at once.
	 */
	#replay(change: () => void): void {
		const playing = this.playing;
		this.stop();
		change();
		if (playing) this.start();
	}

	toggle = (): void => {
		if (this.#voice) {
			this.stop();
		} else {
			this.start();
		}
	};
}
