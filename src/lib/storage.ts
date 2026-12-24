import { BROWSER } from 'esm-env';

// TODO upstream to belt?

/**
 * Loads `key` and falls back to `default_value`.
 * If the stored value isn't valid JSON or `parse` throws, it returns the default and removes the `key`,
 * unless `on_invalid` takes over.
 * @param key - The `localStorage` key.
 * @param default_value - Can be a lazily called function to avoid waste.
 * @param parse
 * @param on_invalid - Called with the stored text when it can't be parsed, in place of removing the `key`.
 */
export const load_from_storage = <T>(
	key: string,
	default_value: T | (() => T),
	parse: (value: unknown) => T,
	on_invalid?: (stored: string) => void
): T => {
	const fn = typeof default_value === 'function';
	if (!BROWSER) return fn ? (default_value as any)() : default_value;
	const stored = localStorage.getItem(key);
	if (!stored) return fn ? (default_value as any)() : default_value;
	try {
		return parse(JSON.parse(stored));
	} catch (_err) {
		if (on_invalid) on_invalid(stored);
		else localStorage.removeItem(key);
		return fn ? (default_value as any)() : default_value;
	}
};

/**
 * Sets `value` at `key`.
 * Importantly, if `value` is `undefined` the `key` is removed,
 * but a `value` of `null` is stored.
 * A write that fails, like when storage is full, is logged and leaves the old value.
 * @param key
 * @param value
 */
export const set_in_storage = (key: string, value: any): void => {
	if (!BROWSER) return;
	if (value === undefined) {
		localStorage.removeItem(key);
	} else {
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch (err) {
			// eslint-disable-next-line no-console
			console.error(`failed to save ${key}`, err);
		}
	}
};

/**
 * Returns every key in storage, or none outside the browser.
 */
export const get_storage_keys = (): Array<string> => {
	if (!BROWSER) return [];
	const keys: Array<string> = [];
	for (let i = 0; i < localStorage.length; i++) {
		const key = localStorage.key(i);
		if (key !== null) keys.push(key);
	}
	return keys;
};
