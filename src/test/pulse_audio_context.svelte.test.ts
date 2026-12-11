import { test, assert, vi } from 'vitest';

import { PULSE_STOP_DURATION } from '#lib/pulse_audio.ts';
import {
	PULSE_CLOSE_MARGIN,
	PulseAudioContext,
	type PulseAudioContextDeps
} from '#lib/pulse_audio_context.svelte.ts';
import { assert_close } from './pulse_test_helpers.ts';

interface FakeContext {
	baseLatency: number;
	outputLatency: number;
	suspend: ReturnType<typeof vi.fn>;
	resume: ReturnType<typeof vi.fn>;
	close: ReturnType<typeof vi.fn>;
}

const create_fake_context = (latency = 0): FakeContext => ({
	baseLatency: latency,
	outputLatency: latency,
	suspend: vi.fn(async () => {}),
	resume: vi.fn(async () => {}),
	close: vi.fn(async () => {})
});

const create_deps = () => {
	const shared = create_fake_context();
	const own = create_fake_context(0.05);
	const timeouts: Array<{ callback: () => void; ms: number }> = [];
	const deps = {
		get_shared_audio_context: () => shared as unknown as AudioContext,
		create_audio_context: vi.fn((_options: AudioContextOptions) => own as unknown as AudioContext),
		set_timeout: (callback: () => void, ms: number) => {
			timeouts.push({ callback, ms });
		}
	} satisfies PulseAudioContextDeps;
	return { deps, shared, own, timeouts };
};

test('creates its own context with playback latency on the first get only', () => {
	const { deps, own } = create_deps();
	const pulse_ac = new PulseAudioContext(deps);
	assert.strictEqual(pulse_ac.audio_context, null);
	assert.strictEqual(pulse_ac.get(), own as unknown as AudioContext);
	assert.strictEqual(pulse_ac.get(), own as unknown as AudioContext);
	assert.strictEqual(pulse_ac.audio_context, own as unknown as AudioContext);
	assert.deepEqual(deps.create_audio_context.mock.calls, [[{ latencyHint: 'playback' }]]);
});

test('suspends the shared context while in use and resumes it on close', () => {
	const { deps, shared } = create_deps();
	const pulse_ac = new PulseAudioContext(deps);
	pulse_ac.get();
	assert.strictEqual(shared.suspend.mock.calls.length, 1);
	assert.strictEqual(shared.resume.mock.calls.length, 0);
	pulse_ac.close();
	assert.strictEqual(shared.resume.mock.calls.length, 1);
});

test('closes its own context once a stop has faded out past the latency', () => {
	const { deps, own, timeouts } = create_deps();
	const pulse_ac = new PulseAudioContext(deps);
	pulse_ac.get();
	pulse_ac.close();
	assert.strictEqual(timeouts.length, 1);
	assert_close(timeouts[0]!.ms, (PULSE_STOP_DURATION + 0.1 + PULSE_CLOSE_MARGIN) * 1000);
	assert.strictEqual(own.close.mock.calls.length, 0);
	timeouts[0]!.callback();
	assert.strictEqual(own.close.mock.calls.length, 1);
});

test('a close before any get touches nothing', () => {
	const { deps, shared, timeouts } = create_deps();
	new PulseAudioContext(deps).close();
	assert.strictEqual(shared.resume.mock.calls.length, 0);
	assert.strictEqual(timeouts.length, 0);
});
