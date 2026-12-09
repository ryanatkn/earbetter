<script lang="ts">
	import { round } from '@fuzdev/fuz_util/maths.ts';

	import type { PulseSharpness } from './pulse.ts';

	interface Props {
		sharpness: PulseSharpness;
		/**
		 * For when the sharpness has no effect, like with a sound whose loudness doesn't swell.
		 */
		disabled?: boolean;
	}

	// TODO @many event callback or $bindable
	let { sharpness = $bindable(), disabled = false }: Props = $props();
</script>

<label class="text-align:center" class:disabled>
	<div class="title" title="how narrow each swell of loudness is">sharpness (%)</div>
	<div class="row">
		<input
			type="number"
			bind:value={() => round(sharpness * 100, 0), (v) => (sharpness = v / 100)}
			step={1}
			min={0}
			max={100}
			{disabled}
		/>
		<input
			type="range"
			bind:value={() => round(sharpness * 100, 0), (v) => (sharpness = v / 100)}
			step={1}
			min={0}
			max={100}
			{disabled}
		/>
	</div>
</label>

<style>
	/* TODO @many same as `VolumeControl`, extract or use a token */
	input[type='number'] {
		width: 75px;
		max-width: 75px;
	}
</style>
