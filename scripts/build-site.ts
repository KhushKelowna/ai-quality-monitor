/** Builds the page in site/ from the recorded replies (REQ-SITE). */
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";
import { SIGNALS } from "../src/lib/checks.ts";
import { escapeHtml, fill, resultsTable, summary } from "../src/lib/page.ts";
import { SIGN_WORDS } from "../src/lib/words.ts";
import { ROOT } from "./load.ts";
import { results, RUNS } from "./results.ts";

const { caughtWithoutTests, settings, pools, rows } = await results();
const web = join(ROOT, "web");
const site = join(ROOT, "site");
await rm(site, { recursive: true, force: true });
await mkdir(site);
for (const file of ["style.css", "schibsted-grotesk-latin-wght-normal.woff2", "OFL.txt"]) await cp(join(web, file), join(site, file));
await build({ entryPoints: [join(web, "app.ts")], outfile: join(site, "app.js"), bundle: true, minify: true, format: "esm", target: "es2022" });

const choices = rows.filter((row) => row.id !== "healthy").map(({ id, name, what, harmful }) => ({ id, name, what, harmful }));
const data = { settings, pools, choices, liveUrl: "https://raw.githubusercontent.com/KhushKelowna/ai-quality-monitor/live-data" };
const html = fill(await readFile(join(web, "index.html"), "utf8"), {
  choices: choices.map((choice, index) => `<label class="choice"><input type="radio" name="release" value="${choice.id}"${index === 0 ? " checked" : ""}><span>${escapeHtml(choice.name)}</span></label>`).join(""),
  summary: summary(rows),
  table: resultsTable(rows),
  runs: String(RUNS),
  findings: fill(await readFile(join(web, "findings.html"), "utf8"), { runs: String(RUNS), staleCaught: String(caughtWithoutTests["stale-articles"] ?? 0) }),
  signs: SIGNALS.map((signal) => `<div><dt>${SIGN_WORDS[signal].name}</dt><dd>${SIGN_WORDS[signal].means}</dd></div>`).join(""),
  // "<" is escaped so that no reply can close the script tag.
  data: JSON.stringify(data).replaceAll("<", "\\u003c"),
});
await writeFile(join(site, "index.html"), html);
console.log("Built site/index.html");
