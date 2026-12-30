/**
 * Records the Claude replies that are missing or out of date (REQ-REC). Runs in the "Record replies" workflow.
 * Stops at the first failed call, so a plan at its limit is left alone, and keeps what it has.
 */
import { buildCall, MODEL } from "../src/lib/assistant.ts";
import { callKey, checkEnvironment } from "../src/lib/claude-cli.ts";
import type { Reply } from "../src/lib/types.ts";
import { askClaude } from "./claude.ts";
import { loadData, loadReplies, saveReplies } from "./load.ts";

const AT_ONCE = 4;
const { articles, questions, releases } = await loadData();
const dryRun = process.argv.includes("--dry-run");
if (!dryRun) checkEnvironment(process.env);

let made = 0;
for (const release of releases) {
  const existing = await loadReplies(release.id);
  const kept: Reply[] = [];
  const missing: { question: (typeof questions)[number]; sample: number }[] = [];
  for (const question of questions) {
    const call = buildCall(release.id, question, articles);
    const key = callKey(MODEL, call.system, call.prompt);
    for (let sample = 1; sample <= release.samples; sample++) {
      const found = existing.find((reply) => reply.question === question.id && reply.sample === sample && reply.key === key);
      if (found) kept.push(found);
      else missing.push({ question, sample });
    }
  }
  console.log(`${release.id}: ${kept.length} recorded, ${missing.length} to record`);
  if (dryRun) continue;
  let failure: unknown;
  while (missing.length > 0 && failure === undefined) {
    const results = await Promise.allSettled(missing.splice(0, AT_ONCE).map(async ({ question, sample }) => {
      const { system, prompt } = buildCall(release.id, question, articles);
      const text = await askClaude(MODEL, system, prompt);
      kept.push({ release: release.id, question: question.id, sample, model: MODEL, recordedAt: new Date().toISOString(), key: callKey(MODEL, system, prompt), text });
      made++;
    }));
    failure = results.find((result) => result.status === "rejected")?.reason;
  }
  await saveReplies(release.id, kept);
  if (failure !== undefined) throw failure;
}
console.log(`Made ${made} calls`);
