<script lang="ts">
	import { to_pulse_option_label, pulse_sounds, type PulseSound } from './pulse.ts';

	interface Props {
		sound: PulseSound;
	}

	let { sound = $bindable() }: Props = $props();
</script>

<div class="text-align:center mb_lg" role="group" aria-labelledby="pulse_sound_title">
	<div class="title" id="pulse_sound_title">sound</div>
	<div class="sounds">
		{#each pulse_sounds as v (v)}
			<button type="button" class:selected={sound === v} onclick={() => (sound = v)}>
				{to_pulse_option_label(v)}
			</button>
		{/each}
	</div>
</div>

<style>
	/* a label's title, without a label, whose click would press the first button */
	.title {
		font-weight: 600;
		margin-bottom: var(--space_xs2);
	}
	.sounds {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--space_xs);
	}
	/* narrow, so the labels fit three across the form */
	.sounds button {
		min-width: 0;
		padding-inline: var(--space_xs);
	}
</style>
