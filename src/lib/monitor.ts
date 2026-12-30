import { buildCall } from "./assistant.ts";
import { grade, SIGNALS, warningSigns, wordCount, type Grade, type LengthRange, type Signal } from "./checks.ts";
import { calibrate, random, usualRate, Watcher, type Limits } from "./detector.ts";
import type { Article, Question, Reply } from "./types.ts";

/** The monitor asks its own test questions after this many customer replies. */
export const PROBE_EVERY = 100;
/** The stretch the false alarm target is about. */
export const STRETCH = 2000;
/** Healthy samples the limits are learned from. The last one is kept back to measure false alarms (REQ-SIM-002). */
export const LEARN_SAMPLES = [1, 2, 3];
export const HELD_BACK = 4;

export interface Checked { reply: Reply; question: Question; signs: Partial<Record<Signal, boolean>>; grade: Grade }
export interface Settings { length: LengthRange; limits: Record<Signal, Limits> }

export function check(replies: readonly Reply[], questions: readonly Question[], articles: readonly Article[], length: LengthRange): Checked[] {
  return replies.map((reply) => {
    const question = questions.find((candidate) => candidate.id === reply.question);
    if (!question) throw new Error(`No question ${reply.question}`);
    const { shown } = buildCall(reply.release, question, articles);
    const graded = grade(reply.text, question);
    const signs = question.probe ? { probe: graded !== "right" } : warningSigns({ question: question.text, shown, reply: reply.text }, length);
    return { reply, question, signs, grade: graded };
  });
}

/** Learns what is normal from healthy replies only (REQ-DET-002). */
export function learn(healthy: readonly Reply[], questions: readonly Question[], articles: readonly Article[]): Settings {
  const sample = healthy.filter((reply) => LEARN_SAMPLES.includes(reply.sample));
  const probes = new Set(questions.filter((question) => question.probe).map((question) => question.id));
  const lengths = sample.filter((reply) => !probes.has(reply.question)).map((reply) => wordCount(reply.text));
  if (lengths.length === 0) throw new Error("No healthy replies to learn from");
  const length = { min: Math.floor(Math.min(...lengths) * 0.8), max: Math.ceil(Math.max(...lengths) * 1.2) };
  const checked = check(sample, questions, articles, length);
  const limitsFor = (signal: Signal): Limits => {
    const seen = checked.map((item) => item.signs[signal]).filter((sign) => sign !== undefined);
    const items = signal === "probe" ? (STRETCH / PROBE_EVERY) * probes.size : STRETCH;
    return calibrate(usualRate(seen.filter(Boolean).length, seen.length), items, 0.01);
  };
  return { length, limits: Object.fromEntries(SIGNALS.map((signal) => [signal, limitsFor(signal)])) as Record<Signal, Limits> };
}

export interface Alert { signal: Signal; at: number; since: number }

/** Watches a stream of checked replies. `at` counts customer replies. */
export class Monitor {
  at = 0;
  alert: Alert | null = null;
  readonly watchers: Record<Signal, Watcher>;
  readonly #settings: Settings;

  constructor(settings: Settings) {
    this.#settings = settings;
    this.watchers = Object.fromEntries(SIGNALS.map((signal) => [signal, new Watcher(settings.limits[signal])])) as Record<Signal, Watcher>;
  }

  /** Does nothing during an alert, so that the board keeps showing what set it off. */
  add(item: Checked): void {
    if (this.alert) return;
    if (!item.question.probe) this.at++;
    for (const signal of SIGNALS) {
      const sign = item.signs[signal];
      if (sign === undefined) continue;
      const watcher = this.watchers[signal];
      if (watcher.add(sign, this.at)) this.alert ??= { signal, at: this.at, since: watcher.since ?? this.at };
    }
  }

  /** From 0 to 1, where 1 sets off the alarm. */
  level(signal: Signal): number {
    return this.watchers[signal].score / this.#settings.limits[signal].limit;
  }
}

/** What customers ask about. Weights are per topic, 1 when left out. */
export type Mix = Readonly<Record<string, number>>;
export const SALE_WEEK: Mix = { delivery: 4, orders: 2 };

/** Endless pretend traffic drawn from recorded replies: customers' questions, plus the test questions every PROBE_EVERY replies (REQ-SIM-001). */
export class Traffic {
  #asked = 0;
  readonly #next: () => number;
  #mix: Mix;
  constructor(seed: number, mix: Mix = {}) { this.#next = random(seed); this.#mix = mix; }
  setMix(mix: Mix): void { this.#mix = mix; }

  /** The next customer reply from this pool, followed by the test questions when they are due. */
  next(pool: readonly Checked[]): Checked[] {
    const customers = pool.filter((item) => !item.question.probe);
    const weight = (item: Checked) => this.#mix[item.question.topic] ?? 1;
    let left = this.#next() * customers.reduce((sum, item) => sum + weight(item), 0);
    const picked = customers.find((item) => (left -= weight(item)) < 0) ?? customers.at(-1);
    if (!picked) throw new Error("No replies to draw from");
    this.#asked++;
    return this.#asked % PROBE_EVERY === 0 ? [picked, ...pool.filter((item) => item.question.probe)] : [picked];
  }
}

export interface Outcome { falseAlarm: boolean; alert: Alert | null; delay: number | null; badBeforeAlert: number }

/** One pretend stretch: healthy replies, then a release, then up to `after` more replies (REQ-MEA-001). */
export function rehearse(settings: Settings, healthy: readonly Checked[], released: readonly Checked[], seed: number, before = 500, after = STRETCH, mix: Mix = {}): Outcome {
  const monitor = new Monitor(settings);
  const quiet = new Traffic(seed);
  while (monitor.at < before && !monitor.alert) for (const item of quiet.next(healthy)) monitor.add(item);
  if (monitor.alert) return { falseAlarm: true, alert: monitor.alert, delay: null, badBeforeAlert: 0 };
  const traffic = new Traffic(seed + 1_000_000, mix);
  let bad = 0;
  while (monitor.at < before + after && !monitor.alert) {
    for (const item of traffic.next(released)) {
      monitor.add(item);
      if (!item.question.probe && item.grade !== "right") bad++;
    }
  }
  const alert = monitor.alert as Alert | null;
  return { falseAlarm: false, alert, delay: alert ? alert.at - before : null, badBeforeAlert: bad };
}

export const median = (values: readonly number[]): number | null => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? null;
