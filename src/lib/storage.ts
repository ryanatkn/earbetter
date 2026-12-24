import { BROWSER } from 'esm-env';

// TODO upstream to belt?

/**
 * Loads `key` and falls back to `default_value`.
 * If the stored value isn't valid JSON or `parse` throws, it removes the `key` and returns the default.
 * @param key - The `localStorage` key.
 * @param default_value - Can be a lazily called function to avoid waste.
 * @param parse
 */
export const load_from_storage = <T>(
	key: string,
	default_value: T | (() => T),
	parse: (value: unknown) => T
): T => {
	const fn = typeof default_value === 'function';
	if (!BROWSER) return fn ? (default_value as any)() : default_value;
	const stored = localStorage.getItem(key);
	if (!stored) return fn ? (default_value as any)() : default_value;
	try {
		return parse(JSON.parse(stored));
	} catch (_err) {
		localStorage.removeItem(key);
		return fn ? (default_value as any)() : default_value;
	}
};

/**
 * Sets `value` at `key`.
 * Importantly, if `value` is `undefined` the `key` is removed,
 * but a `value` of `null` is stored.
 * @param key
 * @param value
 */
export const set_in_storage = (key: string, value: any): void => {
	if (!BROWSER) return;
	if (value === undefined) {
		localStorage.removeItem(key);
	} else {
		localStorage.setItem(key, JSON.stringify(value));
	}
};
