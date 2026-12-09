<script lang="ts">
	import { round } from '@fuzdev/fuz_util/maths.ts';

	import type { PulseDepth } from './pulse.ts';

	interface Props {
		depth: PulseDepth;
		/**
		 * For when the depth has no effect, like with a train of clicks.
		 */
		disabled?: boolean;
	}

	// TODO @many event callback or $bindable
	let { depth = $bindable(), disabled = false }: Props = $props();
</script>

<label class="text-align:center" class:disabled>
	<div class="title" title="how far the loudness dips each pulse">depth (%)</div>
	<div class="row">
		<input
			type="number"
			bind:value={() => round(depth * 100, 0), (v) => (depth = v / 100)}
			step={1}
			min={0}
			max={100}
			{disabled}
		/>
		<input
			type="range"
			bind:value={() => round(depth * 100, 0), (v) => (depth = v / 100)}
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
