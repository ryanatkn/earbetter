<script lang="ts">
	import { onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	import { audio_context_context, create_audio_context } from '#lib/audio_context.ts';
	import {
		pulse_sound_has_depth,
		pulse_sound_has_sharpness,
		pulse_sound_is_pitched,
		pulse_melodies,
		pulse_sounds,
		pulse_waveforms,
		to_pulse_option_label
	} from '#lib/pulse.ts';
	import { PULSE_STOP_DURATION } from '#lib/pulse_audio.ts';
	import { Pulse } from '#lib/pulse.svelte.ts';
	import ChoiceControl from '#lib/ChoiceControl.svelte';
	import ColorField from '#lib/ColorField.svelte';
	import PercentControl from '#lib/PercentControl.svelte';
	import PulseAudioReadout from '#lib/PulseAudioReadout.svelte';
	import PulsePitchControl from '#lib/PulsePitchControl.svelte';
	import PulseRateControl from '#lib/PulseRateControl.svelte';
	import PulseWidthControl from '#lib/PulseWidthControl.svelte';
	import VolumeControl from '#lib/VolumeControl.svelte';
	import Header from '#routes/Header.svelte';
	import Footer from '#routes/Footer.svelte';
	import BackButton from '#routes/BackButton.svelte';
	import { app_context } from '#lib/earbetter/app.svelte.ts';

	const app = app_context.get();

	const get_shared_audio_context = audio_context_context.get();

	/**
	 * Extra seconds before closing the context, for timer and clock jitter.
	 */
	const CLOSE_MARGIN = 0.1;

	// The pulse gets its own context because it plays for minutes with nothing to respond to,
	// so it trades the shared context's low latency for bigger buffers,
	// which run dry far less often on a busy or weak device, heard as skips.
	// Created on the first play, during the click like every first touch of a context,
	// and state for the readout, which reports on it.
	let audio_context: AudioContext | null = $state.raw(null);
	let shared_suspended = false;

	let color_field_open = $state(false);

	const pulse = new Pulse(() => {
		if (audio_context) return audio_context;
		audio_context = create_audio_context({ latencyHint: 'playback' });
		// idle but running, the shared context would keep rendering silence beside the pulse,
		// and nothing on this page plays through it
		void get_shared_audio_context().suspend();
		shared_suspended = true;
		return audio_context;
	});

	// a genuine effect: the volume is the app's and changes from places this page doesn't see,
	// like the main menu and other tabs, and the playing sound is external to Svelte
	$effect(() => {
		pulse.volume = app.volume;
	});

	// the pulse belongs to this page, so it stops when navigating away,
	// and its context closes once the stop has faded out
	onDestroy(() => {
		pulse.stop();
		if (shared_suspended) void get_shared_audio_context().resume();
		const ac = audio_context;
		if (!ac) return;
		// the fade has to reach the speaker before closing cuts it,
		// and the big buffers this context asked for delay it on the way there
		const latency = (ac.baseLatency || 0) + (ac.outputLatency || 0);
		setTimeout(() => void ac.close(), (PULSE_STOP_DURATION + latency + CLOSE_MARGIN) * 1000);
	});
</script>

<svelte:head>
	<title>Earbetter: pulse</title>
</svelte:head>

<main>
	<BackButton onclick={() => goto(resolve('/'))} />
	<Header />
	<section class="mt_xl3 mb_md">
		<button type="button" class="big" onclick={pulse.toggle}>
			{pulse.playing ? 'stop pulse' : 'play pulse'}
		</button>
	</section>
	<p class="mb_xl3">
		<a href="https://github.com/ryanatkn/earbetter/blob/main/docs/pulse-research.md">
			the research behind the pulse
		</a>
	</p>
	<form class="width_atmost_sm panel p_md">
		<fieldset>
			<PulseRateControl bind:rate={pulse.rate} />
			<VolumeControl bind:volume={app.volume} />
			<ChoiceControl
				bind:value={pulse.sound}
				options={pulse_sounds}
				label="sound"
				to_option_label={to_pulse_option_label}
			/>
			<PulseWidthControl
				sound={pulse.sound}
				bind:width={pulse.width}
				range={pulse.width_range}
				bind:duty={pulse.duty}
			/>
			<PercentControl
				bind:value={pulse.depth}
				label="depth"
				title="how far the loudness dips each pulse"
				disabled={!pulse_sound_has_depth(pulse.sound)}
			/>
			<PercentControl
				bind:value={pulse.sharpness}
				label="sharpness"
				title="how narrow each swell of loudness is"
				disabled={!pulse_sound_has_sharpness(pulse.sound)}
			/>
			<ChoiceControl
				bind:value={pulse.waveform}
				options={pulse_waveforms}
				label="waveform"
				to_option_label={to_pulse_option_label}
				columns={2}
				disabled={!pulse_sound_is_pitched(pulse.sound)}
			/>
			<PulsePitchControl bind:pitch={pulse.pitch} disabled={!pulse_sound_is_pitched(pulse.sound)} />
			<ChoiceControl
				bind:value={pulse.melody}
				options={pulse_melodies}
				label="melody"
				columns={2}
				disabled={!pulse_sound_is_pitched(pulse.sound)}
			/>
		</fieldset>
		{#if pulse.restorable}
			<button type="button" class="width:100%" onclick={pulse.restore}>restore</button>
		{:else}
			<button type="button" class="width:100%" onclick={pulse.reset}>reset</button>
		{/if}
	</form>
	<PulseAudioReadout {audio_context} playing={pulse.playing} />
	<section class="mb_xl3">
		<button type="button" class="big" onclick={pulse.toggle}>
			{pulse.playing ? 'stop pulse' : 'play pulse'}
		</button>
	</section>
	<section class="mb_xl3">
		<button
			type="button"
			title="fill the screen with a slowly shifting color, closed by any click or key"
			onclick={() => (color_field_open = true)}
		>
			color field
		</button>
	</section>
	{#if color_field_open}
		<ColorField onclose={() => (color_field_open = false)} />
	{/if}
	<Footer />
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		align-items: center;
	}
</style>
