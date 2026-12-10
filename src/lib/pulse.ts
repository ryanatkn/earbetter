import * as s from '@fuzdev/fuz_schema/schema.ts';
import { clamp, round } from '@fuzdev/fuz_util/maths.ts';

export const PULSE_RATE_MIN = 1;

export const PULSE_RATE_MAX = 120;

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

export const PULSE_RATE_PRESET_MIN = 30;

export const PULSE_RATE_PRESET_MAX = 50;

/**
 * The rates offered at a click, every whole number from `PULSE_RATE_PRESET_MIN`
 * to `PULSE_RATE_PRESET_MAX`, around `DEFAULT_PULSE_RATE`.
 * Where a listener's response peaks varies from person to person around 40 Hz.
 */
export const PULSE_RATE_PRESETS: ReadonlyArray<PulseRate> = Array.from(
	{ length: PULSE_RATE_PRESET_MAX - PULSE_RATE_PRESET_MIN + 1 },
	(_, i) => PULSE_RATE_PRESET_MIN + i
);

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
 * The shape of the tone's wave for the pitched sounds, see `pulse_sound_is_pitched`.
 * The names match `OscillatorType`.
 */
export const pulse_waveforms = ['sine', 'triangle', 'square', 'sawtooth'] as const;

export const PulseWaveform = s.one_of(pulse_waveforms);

export type PulseWaveform = s.Infer<typeof PulseWaveform>;

export const DEFAULT_PULSE_WAVEFORM: PulseWaveform = 'sine';

/**
 * The text a button shows for a `PulseSound` or `PulseWaveform`.
 */
export const to_pulse_option_label = (value: PulseSound | PulseWaveform): string =>
	value.replaceAll('_', ' ');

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
