<script lang="ts">
	import { PULSE_RATE_MAX, PULSE_RATE_MIN, PULSE_RATE_PRESETS, type PulseRate } from './pulse.ts';

	interface Props {
		rate: PulseRate;
	}

	let { rate = $bindable() }: Props = $props();
</script>

<label class="text-align:center">
	<div class="title">rate (Hz)</div>
	<div class="row">
		<input
			type="number"
			class="small_input"
			bind:value={rate}
			step={0.1}
			min={PULSE_RATE_MIN}
			max={PULSE_RATE_MAX}
		/>
		<!-- logarithmic, so the slow rates where a rhythm turns into a buzz get their share of the travel -->
		<input
			type="range"
			bind:value={() => Math.log10(rate), (v) => (rate = 10 ** v)}
			step={0.005}
			min={Math.log10(PULSE_RATE_MIN)}
			max={Math.log10(PULSE_RATE_MAX)}
		/>
	</div>
</label>
<!-- outside the label, which can hold only one control -->
<!-- 7 wide, so the rows run 30-36, 37-43, and 44-50, with 40 in the middle -->
<div class="presets mb_lg">
	{#each PULSE_RATE_PRESETS as preset (preset)}
		<button
			type="button"
			class="sized_sm plain"
			class:selected={rate === preset}
			onclick={() => (rate = preset)}
		>
			{preset}
		</button>
	{/each}
</div>

<style>
	.presets {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: var(--space_xs);
	}
	.presets button {
		min-width: 0;
		padding: 0;
	}
</style>
