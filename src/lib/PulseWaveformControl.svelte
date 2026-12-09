<script lang="ts">
	import { pulse_waveforms, type PulseWaveform } from './pulse.ts';

	interface Props {
		waveform: PulseWaveform;
		/**
		 * For when the waveform has no effect, like with a sound that isn't made from a tone.
		 */
		disabled?: boolean;
	}

	// TODO @many event callback or $bindable
	let { waveform = $bindable(), disabled = false }: Props = $props();
</script>

<label class="text-align:center" class:disabled>
	<div class="title">waveform</div>
	<select bind:value={waveform} {disabled}>
		{#each pulse_waveforms as v (v)}
			<option value={v}>{v}</option>
		{/each}
	</select>
</label>
