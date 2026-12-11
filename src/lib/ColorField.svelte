<script lang="ts">
	import { onMount } from 'svelte';
	import { swallow } from '@fuzdev/fuz_util/dom.ts';

	interface Props {
		/**
		 * Called on any click or key press, and when the browser leaves fullscreen.
		 */
		onclose: () => void;
	}

	const { onclose }: Props = $props();

	/**
	 * Seconds for the hue to go once around the wheel,
	 * slow enough that the change is hard to see while it happens.
	 */
	const CYCLE_DURATION = 600;

	// a random start so each session begins on a different color
	const delay = -Math.random() * CYCLE_DURATION;

	let el: HTMLDivElement;

	const close = (): void => {
		if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
		onclose();
	};

	const keydown = (e: KeyboardEvent): void => {
		// a modifier alone isn't a press, so switching windows doesn't close it
		if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return;
		swallow(e);
		close();
	};

	onMount(() => {
		// browsers without element fullscreen, like Safari on iPhone, keep the covering overlay
		let entered = false;
		const fullscreenchange = () => {
			if (document.fullscreenElement) {
				entered = true;
			} else if (entered) {
				// the browser consumes Escape to leave fullscreen without a key event
				onclose();
			}
		};
		document.addEventListener('fullscreenchange', fullscreenchange);
		el.requestFullscreen?.().catch(() => {});

		// keeps the screen from dimming or sleeping, where supported
		let wake_lock: WakeLockSentinel | null = null;
		let released = false;
		navigator.wakeLock
			?.request('screen')
			.then((w) => {
				if (released) void w.release();
				else wake_lock = w;
			})
			.catch(() => {});

		return () => {
			document.removeEventListener('fullscreenchange', fullscreenchange);
			released = true;
			void wake_lock?.release();
		};
	});
</script>

<svelte:window onkeydowncapture={keydown} />

<!-- any key closes it too, through the window listener -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div
	bind:this={el}
	class="color_field"
	role="presentation"
	style:--color_field_cycle="{CYCLE_DURATION}s"
	style:animation-delay="0s, {delay}s"
	onclick={close}
></div>

<style>
	/* registered so the hue interpolates as a number, not a jump between strings */
	@property --color_field_hue {
		syntax: '<number>';
		inherits: false;
		initial-value: 0;
	}

	.color_field {
		position: fixed;
		inset: 0;
		z-index: 1000;
		cursor: none;
		/* a fixed lightness and chroma in OKLCH, so the brightness holds steady across hues,
		which matters more than the hue to keep the field even and calm */
		background-color: oklch(40% 0.05 var(--color_field_hue));
		animation:
			color_field_fade_in 3s ease-out,
			color_field_hue var(--color_field_cycle) linear infinite;
	}

	@keyframes color_field_fade_in {
		from {
			opacity: 0;
		}
	}

	@keyframes color_field_hue {
		from {
			--color_field_hue: 0;
		}
		to {
			--color_field_hue: 360;
		}
	}
</style>
