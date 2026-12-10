<script lang="ts">
	import { round } from '@fuzdev/fuz_util/maths.ts';

	interface Props {
		/**
		 * The context to report on, `null` until the first play creates it.
		 */
		audio_context: AudioContext | null;
		playing: boolean;
	}

	const { audio_context, playing }: Props = $props();

	/**
	 * The part of `AudioPlayoutStats` read here, which only Chromium has
	 * and the DOM types don't include yet, so the names are unchecked:
	 * a missing duration shows no duration instead of a wrong one.
	 * Chromium updates it about once a second.
	 */
	interface PlayoutStats {
		/**
		 * How many times the output ran dry and played filler, heard as a skip.
		 */
		readonly fallbackFramesEvents: number;
		/**
		 * The total length of the filler, in milliseconds.
		 */
		readonly fallbackFramesDuration?: number;
	}

	const to_playout_stats = (ac: AudioContext): PlayoutStats | null =>
		(ac as AudioContext & { playoutStats?: PlayoutStats }).playoutStats ?? null;

	/**
	 * How often the readout updates while playing, matching how often Chromium updates its stats.
	 */
	const READOUT_INTERVAL = 1000;

	/**
	 * In milliseconds, from the context's buffer to the speaker.
	 */
	let latency: number | null = $state(null);
	/**
	 * The seconds into the current play when each skip was noticed,
	 * or `null` when the browser doesn't report skips.
	 */
	let skip_times: Array<number> | null = $state.raw(null);
	let skip_count = $state(0);
	/**
	 * In milliseconds, `null` when the browser doesn't report it.
	 */
	let skipped_duration: number | null = $state(null);

	// a genuine effect: polls the audio context, which is external to Svelte, while playing,
	// and the values stay shown after stopping
	$effect(() => {
		const ac = audio_context;
		if (!ac || !playing) return;
		const initial_stats = to_playout_stats(ac);
		const started = ac.currentTime;
		const events_at_start = initial_stats?.fallbackFramesEvents ?? 0;
		const duration_at_start = initial_stats?.fallbackFramesDuration;
		let events = events_at_start;
		skip_times = initial_stats ? [] : null;
		skip_count = 0;
		skipped_duration = null;
		const read = (): void => {
			// `baseLatency` and `outputLatency` are missing in some browsers
			latency = ((ac.baseLatency || 0) + (ac.outputLatency || 0)) * 1000;
			// read each time instead of trusting the object to stay live
			const stats = to_playout_stats(ac);
			if (!stats) return;
			const e = stats.fallbackFramesEvents;
			if (e > events) {
				skip_times = [...(skip_times ?? []), ac.currentTime - started];
				events = e;
			}
			skip_count = e - events_at_start;
			const duration = stats.fallbackFramesDuration;
			skipped_duration =
				Number.isFinite(duration) && Number.isFinite(duration_at_start)
					? duration! - duration_at_start!
					: null;
		};
		read();
		const interval = setInterval(read, READOUT_INTERVAL);
		return () => clearInterval(interval);
	});
</script>

{#if audio_context}
	<p class="font_size_sm text_60 text-align:center">
		{audio_context.sampleRate} Hz
		{#if latency !== null}
			· {round(latency, 0)} ms latency
		{/if}
		·
		{#if skip_times === null}
			this browser doesn't report skips
		{:else if skip_count === 0}
			no skips
		{:else}
			{skip_count} {skip_count === 1 ? 'skip' : 'skips'}
			{#if skipped_duration !== null}({round(skipped_duration, 0)} ms){/if} at
			{skip_times.map((t) => `${round(t, 0)}s`).join(', ')}
		{/if}
	</p>
{/if}
