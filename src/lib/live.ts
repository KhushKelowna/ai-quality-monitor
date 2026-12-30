import { z } from "zod";
import { Watcher, type Limits } from "./detector.ts";

/** One day of the live check. A day whose calls failed has an error and no results (REQ-LIVE-003). */
const Day = z.strictObject({
  date: z.iso.date(),
  results: z.array(z.strictObject({ question: z.string(), reply: z.string(), right: z.boolean() })),
  error: z.string().optional(),
});
export type LiveDay = z.infer<typeof Day>;
export const parseDays = (source: string): LiveDay[] => z.array(Day).parse(JSON.parse(source));

export type LiveState = "watching" | "alert" | "no-data";
export interface LiveStatus { state: LiveState; level: number; since: string | null; lastGood: string | null; opened: boolean }

const dayNumber = (date: string) => Math.floor(Date.parse(date) / 86_400_000);

/**
 * The live state after these days (REQ-LIVE-002). An alert ends when right answers have brought the score back to zero.
 * More than 3 days without results is "no-data", never "all is well" (REQ-LIVE-003).
 */
export function liveStatus(days: readonly LiveDay[], limits: Limits, today: string): LiveStatus {
  const watcher = new Watcher(limits);
  let alerting = false;
  let opened = false;
  let since: string | null = null;
  for (const [index, day] of days.entries()) {
    opened = false;
    for (const result of day.results) {
      if (watcher.add(!result.right, index) && !alerting) {
        alerting = opened = true;
        since = days[watcher.since ?? index]?.date ?? day.date;
      }
      if (watcher.score === 0) { alerting = false; since = null; }
    }
  }
  const lastGood = days.filter((day) => day.results.length > 0).at(-1)?.date ?? null;
  const stale = lastGood === null || dayNumber(today) - dayNumber(lastGood) > 3;
  return { state: alerting ? "alert" : stale ? "no-data" : "watching", level: watcher.score / limits.limit, since, lastGood, opened };
}

/** Adds today's result. A second run on the same day replaces the first. */
export function withDay(days: readonly LiveDay[], day: LiveDay): LiveDay[] {
  return [...days.filter((other) => other.date !== day.date), day].sort((a, b) => a.date.localeCompare(b.date));
}
