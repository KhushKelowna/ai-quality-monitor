/** Seeded random numbers, so that every run can be repeated (REQ-SIM-003). */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** How often a warning sign shows up normally, how often would be a problem, and where the alarm goes off. */
export interface Limits { usual: number; problem: number; limit: number }

/**
 * Adds up evidence that a warning sign has become more common (a CUSUM chart, REQ-DET-001). Each reply with the
 * sign pushes the score up, each reply without it lets the score fall, never below zero.
 */
export class Watcher {
  score = 0;
  /** The first item since the score last stood at zero, which estimates when the trouble began (REQ-DET-003). */
  since: number | null = null;
  readonly #limits: Limits;
  readonly #up: number;
  readonly #down: number;

  constructor(limits: Limits) {
    this.#limits = limits;
    this.#up = Math.log(limits.problem / limits.usual);
    this.#down = Math.log((1 - limits.problem) / (1 - limits.usual));
  }

  /** Returns true while the score is at the limit. The score stops there, so that it can fall again once things are fixed. */
  add(sign: boolean, at: number): boolean {
    this.score = Math.min(this.#limits.limit, Math.max(0, this.score + (sign ? this.#up : this.#down)));
    if (this.score === 0) this.since = null;
    else this.since ??= at;
    return this.score >= this.#limits.limit;
  }
}

/**
 * The highest usual rate that still fits a healthy sample: at any higher rate, a sample with so few sightings would come
 * up less than 1 time in 20. A small sample can look better than the assistant really is, so its plain average would
 * set off false alarms (REQ-DET-002).
 */
export function usualRate(seen: number, total: number): number {
  if (seen >= total) return 0.95;
  const chanceOfSoFew = (rate: number) => {
    let term = (1 - rate) ** total;
    let sum = term;
    for (let count = 1; count <= seen; count++) {
      term *= ((total - count + 1) / count) * (rate / (1 - rate));
      sum += term;
    }
    return sum;
  };
  let [low, high] = [seen / total, 0.95];
  for (let step = 0; step < 50; step++) {
    const middle = (low + high) / 2;
    if (chanceOfSoFew(middle) > 0.05) low = middle;
    else high = middle;
  }
  return high;
}

/** A problem is 10 more in 100 than usual, or twice the usual rate, whichever is more (REQ-DET-002). */
export function problemRate(usual: number): number {
  return Math.min(0.95, Math.max(usual + 0.1, usual * 2));
}

/** The lowest limit at which at most `falseAlarms` of the healthy stretches of `length` items set off the alarm (REQ-DET-004). */
export function calibrate(usual: number, length: number, falseAlarms: number, stretches = 2000, seed = 1): Limits {
  const problem = problemRate(usual);
  const next = random(seed);
  const peaks: number[] = [];
  for (let stretch = 0; stretch < stretches; stretch++) {
    const watcher = new Watcher({ usual, problem, limit: Infinity });
    let peak = 0;
    for (let item = 0; item < length; item++) {
      watcher.add(next() < usual, item);
      peak = Math.max(peak, watcher.score);
    }
    peaks.push(peak);
  }
  peaks.sort((a, b) => b - a);
  return { usual, problem, limit: (peaks[Math.floor(stretches * falseAlarms)] ?? 0) + 1e-6 };
}
