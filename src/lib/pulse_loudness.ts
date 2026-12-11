/**
 * A bell-shaped window that eases from silence up to full and back over `length` samples.
 */
export const to_hann = (i: number, length: number): number =>
	0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / length);

/**
 * The corner frequencies of A-weighting in Hz, from IEC 61672.
 * Its analog form is a highpass section at each of the first four and a lowpass at each of the last two.
 */
const A_WEIGHTING_HIGHPASS_FREQUENCIES = [20.598997, 20.598997, 107.65265, 737.86223];

const A_WEIGHTING_LOWPASS_FREQUENCIES = [12194.217, 12194.217];

/**
 * Runs one first-order section over `signal` in place.
 * The coefficients come from the analog section by the bilinear transform,
 * which bends the highest corner a little toward the Nyquist frequency, a small error at the top
 * of hearing that's the same for every loop being compared.
 */
const filter_first_order = (
	signal: Float64Array,
	sample_rate: number,
	frequency: number,
	highpass: boolean
): void => {
	const k = 2 * sample_rate;
	const w = 2 * Math.PI * frequency;
	const b0 = highpass ? k / (k + w) : 1 / (k + w);
	const b1 = highpass ? -b0 : b0;
	const a1 = (w - k) / (k + w);
	let x_previous = 0;
	let y_previous = 0;
	for (let i = 0; i < signal.length; i++) {
		const x = signal[i]!;
		const y = b0 * x + b1 * x_previous - a1 * y_previous;
		x_previous = x;
		y_previous = y;
		signal[i] = y;
	}
};

/**
 * The power of a loop as it's heard, weighted by A-weighting,
 * which follows how much less sensitive hearing is to low and very high frequencies.
 * Small speakers roll off the lows too, so it's close to what they play as well.
 * The weighting's gain isn't normalized, so it's only for comparing loops.
 * @param samples - one loop, measured as it repeats
 * @param sample_rate
 */
export const to_pulse_loudness = (samples: Float32Array, sample_rate: number): number => {
	// twice around the loop, measuring the second time after the filters have settled
	const signal = new Float64Array(samples.length * 2);
	signal.set(samples);
	signal.set(samples, samples.length);
	for (const f of A_WEIGHTING_HIGHPASS_FREQUENCIES) {
		filter_first_order(signal, sample_rate, f, true);
	}
	for (const f of A_WEIGHTING_LOWPASS_FREQUENCIES) {
		filter_first_order(signal, sample_rate, f, false);
	}
	let sum = 0;
	for (let i = samples.length; i < signal.length; i++) sum += signal[i]! ** 2;
	return sum / samples.length;
};

/**
 * Computes the discrete Fourier transform of a signal in place.
 * @param real - a power of two long
 * @param imag - as long as `real`
 * @mutates real - replaced by the real parts of the transform
 * @mutates imag - replaced by the imaginary parts of the transform
 */
export const transform_fourier = (real: Float64Array, imag: Float64Array): void => {
	const n = real.length;
	for (let i = 1, j = 0; i < n; i++) {
		let bit = n >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i < j) {
			const r = real[i]!;
			real[i] = real[j]!;
			real[j] = r;
			const m = imag[i]!;
			imag[i] = imag[j]!;
			imag[j] = m;
		}
	}
	for (let size = 2; size <= n; size <<= 1) {
		const half = size >> 1;
		const angle = (-2 * Math.PI) / size;
		const step_r = Math.cos(angle);
		const step_i = Math.sin(angle);
		for (let start = 0; start < n; start += size) {
			let w_r = 1;
			let w_i = 0;
			for (let k = 0; k < half; k++) {
				const a = start + k;
				const b = a + half;
				const x_r = real[b]! * w_r - imag[b]! * w_i;
				const x_i = real[b]! * w_i + imag[b]! * w_r;
				real[b] = real[a]! - x_r;
				imag[b] = imag[a]! - x_i;
				real[a]! += x_r;
				imag[a]! += x_i;
				const next_r = w_r * step_r - w_i * step_i;
				w_i = w_r * step_i + w_i * step_r;
				w_r = next_r;
			}
		}
	}
};

/**
 * The power gain of A-weighting at `frequency`, from IEC 61672, which is `1` at 1 kHz.
 */
const to_a_weighting = (frequency: number): number => {
	const f2 = frequency * frequency;
	const [f1, , f3, f4] = A_WEIGHTING_HIGHPASS_FREQUENCIES as [number, number, number, number];
	const f5 = A_WEIGHTING_LOWPASS_FREQUENCIES[0]!;
	const gain =
		(1.2589 * f5 ** 2 * f2 * f2) /
		((f2 + f1 ** 2) * Math.sqrt((f2 + f3 ** 2) * (f2 + f4 ** 2)) * (f2 + f5 ** 2));
	return gain * gain;
};

/**
 * The lowest and highest frequencies `to_pulse_bands` measures, in Hz.
 */
const PULSE_BANDS_FREQUENCY_MIN = 20;

const PULSE_BANDS_FREQUENCY_MAX = 16000;

/**
 * Converts a frequency to its place along the ear's frequency scale, in equivalent rectangular
 * bandwidths, each about the width of one of the ear's own filters (Glasberg and Moore, 1990).
 */
const to_band_position = (frequency: number): number =>
	21.4 * Math.log10((4.37 * frequency) / 1000 + 1);

/**
 * How many bands `to_pulse_bands` returns, each one of the ear's filters wide.
 */
export const PULSE_BAND_COUNT = Math.ceil(to_band_position(PULSE_BANDS_FREQUENCY_MAX));

/**
 * How far a band's power falls off into each band below it and above it, in dB,
 * a crude stand-in for how a sound excites the ear's filters beside its own.
 * Fit with `PULSE_BAND_EXPONENT` and `PULSE_BAND_FLOOR`, see `to_pulse_loudness_gain`.
 */
const PULSE_BAND_SPREAD_DOWN = 15;

const PULSE_BAND_SPREAD_UP = 5;

/**
 * The power of a sound in each of the ear's frequency bands, A-weighted
 * and spread into the neighboring bands, for comparing with `to_pulse_loudness_gain`.
 * @param samples - one loop of a looping sound, or a stretch of one that isn't a loop
 * @param sample_rate
 * @param windowed - `false` for a loop, which is measured whole as it repeats,
 * and `true` for a stretch, which is faded at its ends so they don't read as clicks
 * @returns the bands from low to high, `PULSE_BAND_COUNT` of them
 */
export const to_pulse_bands = (
	samples: Float32Array,
	sample_rate: number,
	windowed: boolean
): Float64Array => {
	let size = 1;
	while (size < samples.length) size <<= 1;
	// a stretch is cut to a power of two so its window covers all that's measured
	if (windowed && size > samples.length) size >>= 1;
	const length = Math.min(size, samples.length);
	const real = new Float64Array(size);
	const imag = new Float64Array(size);
	let weight = length;
	if (windowed) {
		weight = 0;
		for (let i = 0; i < length; i++) {
			const w = to_hann(i, length);
			real[i] = samples[i]! * w;
			weight += w * w;
		}
	} else {
		real.set(samples.subarray(0, length));
	}
	transform_fourier(real, imag);
	const raw = new Float64Array(PULSE_BAND_COUNT);
	const scale = 2 / (size * weight);
	for (let k = 1; k < size / 2; k++) {
		const frequency = (k * sample_rate) / size;
		if (frequency < PULSE_BANDS_FREQUENCY_MIN) continue;
		if (frequency >= PULSE_BANDS_FREQUENCY_MAX) break;
		raw[Math.floor(to_band_position(frequency))]! +=
			(real[k]! ** 2 + imag[k]! ** 2) * scale * to_a_weighting(frequency);
	}
	const bands = new Float64Array(PULSE_BAND_COUNT);
	for (let i = 0; i < PULSE_BAND_COUNT; i++) {
		const power = raw[i]!;
		if (power === 0) continue;
		for (let j = 0; j < PULSE_BAND_COUNT; j++) {
			const falloff = j < i ? PULSE_BAND_SPREAD_DOWN * (i - j) : PULSE_BAND_SPREAD_UP * (j - i);
			bands[j]! += power * 10 ** (-falloff / 10);
		}
	}
	return bands;
};

/**
 * How much a band's loudness grows with its power, the compression of hearing:
 * doubling a band's power adds far less loudness than a second band of the same power.
 */
const PULSE_BAND_EXPONENT = 0.23;

/**
 * The power below which a band adds no loudness, relative to the total power of the reference,
 * which stands in for the quietest sound heard at a moderate listening level.
 */
const PULSE_BAND_FLOOR = 1e-6;

const to_bands_loudness = (bands: Float64Array, gain: number, floor: number): number => {
	const floor_loudness = floor ** PULSE_BAND_EXPONENT;
	let sum = 0;
	for (const power of bands) sum += (gain * power + floor) ** PULSE_BAND_EXPONENT - floor_loudness;
	return sum;
};

/**
 * The gain that makes a sound about as loud as `reference`, as an estimate of how it's heard.
 *
 * Power alone misses how loud short pulses are: a sound spread across many of the ear's
 * frequency bands is louder than one with the same power in a single band, because each band's
 * loudness is compressed. This sums the compressed bands, a simplified stationary loudness model.
 * Its three constants are fit to the three sounds matched by ear in Nagatani, Chikamori,
 * and Aiba (2025), which it reproduces to within about 2 dB, see `docs/pulse-research-sound.md`.
 * Three sounds can't confirm three constants, so it's a rough guide and not a measurement,
 * and it ignores how hearing follows a sound over time.
 * @param bands - the sound, from `to_pulse_bands`
 * @param reference - the sound to match, from `to_pulse_bands`
 * @returns the gain for the sound's samples, `1` for a silent sound
 */
export const to_pulse_loudness_gain = (bands: Float64Array, reference: Float64Array): number => {
	let total = 0;
	for (const power of reference) total += power;
	const floor = PULSE_BAND_FLOOR * total;
	const target = to_bands_loudness(reference, 1, floor);
	if (!(to_bands_loudness(bands, 1, floor) > 0) || !(target > 0)) return 1;
	// loudness only grows with gain, so the match is found by halving a range of gains in dB
	let low = -80;
	let high = 80;
	for (let i = 0; i < 40; i++) {
		const middle = (low + high) / 2;
		if (to_bands_loudness(bands, 10 ** (middle / 10), floor) > target) high = middle;
		else low = middle;
	}
	return 10 ** ((low + high) / 40);
};
