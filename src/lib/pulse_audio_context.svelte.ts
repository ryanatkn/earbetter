import type { GetAudioContext } from './audio_context.ts';
import { PULSE_STOP_DURATION } from './pulse_audio.ts';

/**
 * Extra seconds before closing the context, for timer and clock jitter.
 */
export const PULSE_CLOSE_MARGIN = 0.1;

export interface PulseAudioContextDeps {
	/**
	 * The site-wide context, suspended while the pulse's own is in use.
	 */
	get_shared_audio_context: GetAudioContext;
	create_audio_context: (options: AudioContextOptions) => AudioContext;
	set_timeout: (callback: () => void, ms: number) => unknown;
}

/**
 * The pulse's own `AudioContext`, apart from the shared one, because the pulse plays for minutes
 * with nothing to respond to, so it trades the shared context's low latency for bigger buffers,
 * which run dry far less often on a busy or weak device, heard as skips.
 */
export class PulseAudioContext {
	readonly #deps: PulseAudioContextDeps;

	/**
	 * State for the readout, which reports on it. `null` until the first `get`.
	 */
	#audio_context: AudioContext | null = $state.raw(null);
	get audio_context(): AudioContext | null {
		return this.#audio_context;
	}

	#shared_suspended = false;

	constructor(deps: PulseAudioContextDeps) {
		this.#deps = deps;
	}

	/**
	 * Returns the context, creating it on the first call,
	 * which should be during a user input action like a click,
	 * like everything that first touches an `AudioContext`.
	 */
	get: GetAudioContext = () => {
		if (this.#audio_context) return this.#audio_context;
		const ac = this.#deps.create_audio_context({ latencyHint: 'playback' });
		this.#audio_context = ac;
		// idle but running, the shared context would keep rendering silence beside the pulse,
		// and nothing that uses this plays through it
		void this.#deps.get_shared_audio_context().suspend();
		this.#shared_suspended = true;
		return ac;
	};

	/**
	 * Resumes the shared context and closes this one once a stopped pulse has faded out,
	 * so it should be called after stopping the pulse.
	 */
	close = (): void => {
		if (this.#shared_suspended) {
			this.#shared_suspended = false;
			void this.#deps.get_shared_audio_context().resume();
		}
		const ac = this.#audio_context;
		if (!ac) return;
		// the fade has to reach the speaker before closing cuts it,
		// and the big buffers this context asked for delay it on the way there
		const latency = (ac.baseLatency || 0) + (ac.outputLatency || 0);
		this.#deps.set_timeout(
			() => void ac.close(),
			(PULSE_STOP_DURATION + latency + PULSE_CLOSE_MARGIN) * 1000
		);
	};
}
