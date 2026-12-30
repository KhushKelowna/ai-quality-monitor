/** Rehearses every release many times against recorded replies (REQ-MEA). Shared by `measure` and the page. */
import { buildCall, MODEL } from "../src/lib/assistant.ts";
import { callKey } from "../src/lib/claude-cli.ts";
import { SIGNALS, type Signal } from "../src/lib/checks.ts";
import { check, HELD_BACK, learn, median, rehearse, SALE_WEEK, type Checked, type Mix } from "../src/lib/monitor.ts";
import { loadData, loadReplies } from "./load.ts";

export const RUNS = 300;

export interface Row { id: string; name: string; what: string; harmful: boolean; caught: number; runs: number; delay: number | null; bad: number | null; badShare: number; first: Partial<Record<Signal, number>> }

export async function results() {
  const { articles, questions, releases } = await loadData();
  const pools: Record<string, Checked[]> = {};
  const all = Object.fromEntries(await Promise.all(releases.map(async (release) => [release.id, await loadReplies(release.id)] as const)));
  for (const release of releases) {
    // Every reply must come from exactly the call that this version of the code would make (REQ-REC-001).
    for (const question of questions) {
      const call = buildCall(release.id, question, articles);
      const key = callKey(MODEL, call.system, call.prompt);
      const found = (all[release.id] ?? []).filter((reply) => reply.question === question.id && reply.key === key).length;
      if (found !== release.samples) throw new Error(`${release.id} ${question.id}: ${found} of ${release.samples} replies recorded. Label the pull request "record".`);
    }
  }
  const settings = learn(all["healthy"] ?? [], questions, articles);
  for (const release of releases) pools[release.id] = check(all[release.id] ?? [], questions, articles, settings.length);
  const everyHealthy = pools["healthy"] ?? [];
  const healthy = everyHealthy.filter((item) => item.reply.sample === HELD_BACK);

  const measure = (id: string, name: string, what: string, harmful: boolean, pool: Checked[], mix: Mix = {}): Row => {
    const outcomes = Array.from({ length: RUNS }, (_, seed) => rehearse(settings, healthy, pool, seed + 1, 500, undefined, mix)).filter((outcome) => !outcome.falseAlarm);
    const alerts = outcomes.filter((outcome) => outcome.alert);
    const customers = pool.filter((item) => !item.question.probe);
    return {
      id, name, what, harmful, runs: outcomes.length, caught: alerts.length,
      delay: median(alerts.map((outcome) => outcome.delay ?? 0)),
      bad: median(alerts.map((outcome) => outcome.badBeforeAlert)),
      badShare: customers.filter((item) => item.grade !== "right").length / customers.length,
      first: Object.fromEntries(SIGNALS.map((signal) => [signal, alerts.filter((outcome) => outcome.alert?.signal === signal).length] as const).filter(([, count]) => count > 0)),
    };
  };
  const rows = [
    ...releases.filter((release) => release.id !== "healthy").map((release) => measure(release.id, release.name, release.what, release.harmful, pools[release.id] ?? [])),
    measure("sale-week", "A sale week", "Nothing changes in the assistant. Customers ask about delivery four times as often.", false, healthy, SALE_WEEK),
    measure("healthy", "No change", "The approved version carries on.", false, healthy),
  ];
  // The same releases, watched without the monitor's own test questions (REQ-MEA-003).
  const withoutTests = (pool: Checked[]) => pool.map((item) => (item.question.probe ? { ...item, signs: {} } : item));
  const caughtWithoutTests = Object.fromEntries(releases.filter((release) => release.harmful).map((release) => {
    const outcomes = Array.from({ length: RUNS }, (_, seed) => rehearse(settings, withoutTests(healthy), withoutTests(pools[release.id] ?? []), seed + 1)).filter((outcome) => !outcome.falseAlarm);
    return [release.id, outcomes.filter((outcome) => outcome.alert).length] as const;
  }));
  return { caughtWithoutTests, settings, pools: { ...pools, healthy }, everyHealthy, rows, questions };
}
