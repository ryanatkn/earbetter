<script lang="ts">
	import { to_pulse_option_label, pulse_waveforms, type PulseWaveform } from './pulse.ts';

	interface Props {
		waveform: PulseWaveform;
		/**
		 * For when the waveform has no effect, like with a sound that isn't made from a tone.
		 */
		disabled?: boolean;
	}

	let { waveform = $bindable(), disabled = false }: Props = $props();
</script>

<label class="text-align:center" class:disabled>
	<div class="title">waveform</div>
	<select bind:value={waveform} {disabled}>
		{#each pulse_waveforms as v (v)}
			<option value={v}>{to_pulse_option_label(v)}</option>
		{/each}
	</select>
</label>
