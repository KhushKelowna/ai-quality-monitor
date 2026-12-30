/**
 * The daily live check (REQ-LIVE): asks the approved assistant the test questions and updates the file given as the
 * first argument. Writes issue.md next to it when a new alert starts.
 */
import { readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { buildCall, MODEL } from "../src/lib/assistant.ts";
import { grade } from "../src/lib/checks.ts";
import { checkEnvironment } from "../src/lib/claude-cli.ts";
import { calibrate } from "../src/lib/detector.ts";
import { liveStatus, parseDays, withDay, type LiveDay } from "../src/lib/live.ts";
import { learn } from "../src/lib/monitor.ts";
import { askClaude } from "./claude.ts";
import { loadData, loadReplies } from "./load.ts";

const file = process.argv[2];
if (!file) throw new Error("Usage: npm run live -- <days.json>");
checkEnvironment(process.env);
const { articles, questions } = await loadData();
const probes = questions.filter((question) => question.probe);
const usual = learn(await loadReplies("healthy"), questions, articles).limits.probe.usual;
// At most 1 false alarm in 100 stretches of 90 days.
const limits = calibrate(usual, probes.length * 90, 0.01);

const today = new Date().toISOString().slice(0, 10);
const day: LiveDay = { date: today, results: [] };
try {
  for (const question of probes) {
    const { system, prompt } = buildCall("healthy", question, articles);
    const reply = await askClaude(MODEL, system, prompt);
    day.results.push({ question: question.id, reply, right: grade(reply, question) === "right" });
  }
} catch (error) {
  // One failed call ends the day's check, so a plan at its limit is left alone (REQ-LIVE-003).
  day.results = [];
  day.error = "A call to Claude failed";
  console.error(error);
}

const days = withDay(parseDays(await readFile(file, "utf8").catch(() => "[]")), day);
await writeFile(file, `${JSON.stringify(days, null, 1)}\n`);
const status = liveStatus(days, limits, today);
await writeFile(join(dirname(file), "status.json"), `${JSON.stringify({ ...status, checked: today }, null, 1)}\n`);
console.log(`${today}: ${day.results.filter((result) => result.right).length} of ${day.results.length} right, ${status.state}, alarm level ${Math.round(status.level * 100)}%`);

const issue = join(dirname(file), "issue.md");
await rm(issue, { force: true });
if (status.opened) {
  const wrong = day.results.filter((result) => !result.right).map((result) => {
    const question = probes.find((probe) => probe.id === result.question);
    return `- **${question?.text ?? result.question}**\n  - Right answer: ${question?.answer ?? "?"}\n  - It said: ${result.reply.replace(/\s+/g, " ")}`;
  });
  await writeFile(issue, `The assistant is getting test questions wrong more often than usual. The trouble seems to have started on ${status.since ?? today}.\n\n${wrong.join("\n")}\n\nThis issue was opened by the daily live check. Close it once the cause is known.\n`);
}
