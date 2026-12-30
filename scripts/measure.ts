/** Prints how fast the monitor notices each release, and every reply it is based on with --replies. */
import { SIGNALS } from "../src/lib/checks.ts";
import { results } from "./results.ts";

const { caughtWithoutTests, settings, pools, everyHealthy, rows } = await results();
console.log(`Usual length: ${settings.length.min} to ${settings.length.max} words`);
for (const signal of SIGNALS) {
  const { usual, problem, limit } = settings.limits[signal];
  console.log(`${signal.padEnd(8)} usual ${(usual * 100).toFixed(1)}%  problem ${(problem * 100).toFixed(1)}%  limit ${limit.toFixed(2)}`);
}
for (const row of rows) console.log(`${row.id.padEnd(18)} alerts ${row.caught}/${row.runs}  delay ${row.delay ?? "-"}  bad before ${row.bad ?? "-"}  bad share ${(row.badShare * 100).toFixed(0)}%  first ${JSON.stringify(row.first)}`);
console.log("Caught without test questions:", caughtWithoutTests);
if (process.argv.includes("--replies")) {
  for (const [release, pool] of Object.entries({ ...pools, healthy: everyHealthy })) {
    for (const item of pool) console.log([release, item.question.id, item.reply.sample, item.grade, Object.entries(item.signs).filter(([, sign]) => sign).map(([signal]) => signal).join("+") || "-", item.question.text, item.reply.text.replace(/\s+/g, " ")].join(" | "));
  }
}
