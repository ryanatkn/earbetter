<script lang="ts">
	import { clamp, round } from '@fuzdev/fuz_util/maths.ts';

	import {
		PULSE_DUTY_MAX,
		PULSE_DUTY_MIN,
		PULSE_WIDTH_MAX,
		PULSE_WIDTH_MIN,
		from_pulse_width_position,
		to_pulse_width_position,
		type PulseDuty,
		type PulseSound,
		type PulseWidth,
		type PulseWidthRange
	} from './pulse.ts';

	interface Props {
		/**
		 * Picks the control: `gated_tone` sets its `duty`, the train sounds their `width`,
		 * and the rest have no width so the control is disabled.
		 */
		sound: PulseSound;
		/**
		 * The width of the current train sound, `null` for the other sounds.
		 */
		width: PulseWidth | null;
		/**
		 * The widths that change the sound, which follow the sound and rate,
		 * so the slider spends none of its travel where nothing changes.
		 * `null` for the sounds with no width.
		 */
		range: PulseWidthRange | null;
		duty: PulseDuty;
	}

	// TODO @many event callback or $bindable
	let { sound, width = $bindable(), range, duty = $bindable() }: Props = $props();

	const gated = $derived(sound === 'gated_tone');
	const disabled = $derived(!gated && (width === null || range === null));

	const min = $derived(range?.min ?? PULSE_WIDTH_MIN);
	const max = $derived(range?.max ?? PULSE_WIDTH_MAX);
	const slider_range = $derived(range ?? { min, max, mirrored: false });

	// shows the width the sound plays at, which differs from the stored one
	// when the rate has moved the range past it, and the stored one returns when it moves back
	const shown_width = $derived(width === null ? null : clamp(width, min, max));
</script>

<label class="text-align:center" class:disabled>
	{#if gated}
		<div class="title" title="the share of each pulse the tone is on">width (%)</div>
		<div class="row">
			<input
				type="number"
				bind:value={() => round(duty * 100, 0), (v) => (duty = v / 100)}
				step={1}
				min={PULSE_DUTY_MIN * 100}
				max={PULSE_DUTY_MAX * 100}
			/>
			<input
				type="range"
				bind:value={() => round(duty * 100, 0), (v) => (duty = v / 100)}
				step={1}
				min={PULSE_DUTY_MIN * 100}
				max={PULSE_DUTY_MAX * 100}
			/>
		</div>
	{:else}
		<div class="title" title="the length of each pulse">width (ms)</div>
		<div class="row">
			<input
				type="number"
				bind:value={() => shown_width, (v) => (width = v)}
				step="any"
				{min}
				{max}
				{disabled}
			/>
			<input
				type="range"
				bind:value={
					() => to_pulse_width_position(shown_width ?? min, slider_range),
					(v) => (width = from_pulse_width_position(v, slider_range))
				}
				step={0.001}
				min={0}
				max={1}
				{disabled}
			/>
		</div>
	{/if}
</label>

<style>
	/* TODO @many same as `VolumeControl`, extract or use a token */
	input[type='number'] {
		width: 75px;
		max-width: 75px;
	}
</style>
