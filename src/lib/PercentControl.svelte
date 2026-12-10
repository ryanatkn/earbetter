<script lang="ts">
	import { round } from '@fuzdev/fuz_util/maths.ts';

	interface Props {
		/**
		 * A share from `min` to `max`, shown as a whole percent.
		 */
		value: number;
		label: string;
		/**
		 * Shown on hover over the label, to say what the value does.
		 */
		title?: string;
		min?: number;
		max?: number;
		/**
		 * For when the value has no effect.
		 */
		disabled?: boolean;
	}

	let { value = $bindable(), label, title, min = 0, max = 1, disabled = false }: Props = $props();
</script>

<label class="text-align:center" class:disabled>
	<div class="title" {title}>{label} (%)</div>
	<div class="row">
		<input
			type="number"
			class="small_input"
			bind:value={() => round(value * 100, 0), (v) => (value = v / 100)}
			step={1}
			min={min * 100}
			max={max * 100}
			{disabled}
		/>
		<input
			type="range"
			bind:value={() => round(value * 100, 0), (v) => (value = v / 100)}
			step={1}
			min={min * 100}
			max={max * 100}
			{disabled}
		/>
	</div>
</label>
