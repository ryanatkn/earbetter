<script lang="ts">
	import { to_pulse_option_label, pulse_sounds, type PulseSound } from './pulse.ts';

	interface Props {
		sound: PulseSound;
	}

	let { sound = $bindable() }: Props = $props();
</script>

<label class="text-align:center">
	<div class="title">sound</div>
	<select bind:value={sound}>
		{#each pulse_sounds as v (v)}
			<option value={v}>{to_pulse_option_label(v)}</option>
		{/each}
	</select>
</label>
