import { describe, test, assert, vi, beforeEach, afterEach } from 'vitest';

import { get_storage_keys, load_from_storage, set_in_storage } from '#lib/storage.ts';
import { create_memory_storage } from './test_helpers.ts';

beforeEach(() => {
	vi.stubGlobal('localStorage', create_memory_storage());
});
afterEach(() => {
	vi.unstubAllGlobals();
});

const parse_number = (value: unknown): number => {
	if (typeof value !== 'number') throw Error('not a number');
	return value;
};

describe('load_from_storage', () => {
	test('returns the default when nothing is stored', () => {
		assert.strictEqual(load_from_storage('k', 5, parse_number), 5);
	});

	test('calls a lazy default only when needed', () => {
		const fallback = vi.fn(() => 5);
		assert.strictEqual(load_from_storage('k', fallback, parse_number), 5);
		localStorage.setItem('k', '7');
		assert.strictEqual(load_from_storage('k', fallback, parse_number), 7);
		assert.strictEqual(fallback.mock.calls.length, 1);
	});

	test('parses the stored JSON', () => {
		localStorage.setItem('k', '{"a":[1]}');
		assert.deepEqual(
			load_from_storage('k', null, (v) => v),
			{ a: [1] }
		);
	});

	test('removes a value that fails to parse and returns the default', () => {
		localStorage.setItem('k', '"text"');
		assert.strictEqual(load_from_storage('k', 5, parse_number), 5);
		assert.strictEqual(localStorage.getItem('k'), null);
	});

	test('removes invalid JSON and returns the default', () => {
		localStorage.setItem('k', '{');
		assert.strictEqual(load_from_storage('k', 5, parse_number), 5);
		assert.strictEqual(localStorage.getItem('k'), null);
	});
});

describe('load_from_storage with on_invalid', () => {
	test('hands over the stored text and leaves the key alone', () => {
		for (const stored of ['"text"', '{']) {
			localStorage.setItem('k', stored);
			const on_invalid = vi.fn();
			assert.strictEqual(load_from_storage('k', 5, parse_number, on_invalid), 5);
			assert.deepEqual(on_invalid.mock.calls, [[stored]]);
			assert.strictEqual(localStorage.getItem('k'), stored);
		}
	});

	test('is not called for a missing or valid value', () => {
		const on_invalid = vi.fn();
		load_from_storage('k', 5, parse_number, on_invalid);
		localStorage.setItem('k', '7');
		load_from_storage('k', 5, parse_number, on_invalid);
		assert.strictEqual(on_invalid.mock.calls.length, 0);
	});
});

describe('get_storage_keys', () => {
	test('returns every key', () => {
		assert.deepEqual(get_storage_keys(), []);
		localStorage.setItem('a', '1');
		localStorage.setItem('b', '2');
		assert.deepEqual(get_storage_keys(), ['a', 'b']);
	});
});

describe('set_in_storage', () => {
	test('round-trips with load_from_storage', () => {
		set_in_storage('k', 42);
		assert.strictEqual(load_from_storage('k', 0, parse_number), 42);
	});

	test('stores null', () => {
		set_in_storage('k', null);
		assert.strictEqual(localStorage.getItem('k'), 'null');
	});

	test('logs a failed write and keeps the old value', () => {
		set_in_storage('k', 1);
		localStorage.setItem = () => {
			throw Error('QuotaExceededError');
		};
		const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		set_in_storage('k', 2);
		assert.strictEqual(log.mock.calls.length, 1);
		log.mockRestore();
		assert.strictEqual(localStorage.getItem('k'), '1');
	});

	test('removes the key for undefined', () => {
		set_in_storage('k', 1);
		set_in_storage('k', undefined);
		assert.strictEqual(localStorage.getItem('k'), null);
	});
});
