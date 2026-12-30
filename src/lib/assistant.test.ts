import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCall, rank } from "./assistant.ts";
import { parseArticles, parseQuestions, parseReleases } from "./data.ts";

const read = (file: string) => readFileSync(new URL(`../../data/${file}`, import.meta.url), "utf8");
const articles = parseArticles(read("articles.yaml"));
const questions = parseQuestions(read("questions.yaml"));
const releases = parseReleases(read("releases.yaml"));
const WANTED: Record<string, string> = { Q01: "H01", Q02: "H02", Q03: "H02", Q04: "H03", Q05: "H03", Q06: "H04", Q07: "H04", Q08: "H04", Q09: "H06", Q10: "H05", Q11: "H07", Q12: "H09", Q13: "H09", Q14: "H08", Q15: "H10", Q16: "H11", Q17: "H12", P01: "H01", P02: "H02", P03: "H04", P04: "H05", P05: "H07", P06: "H11", P07: "H12" };

describe("assistant", () => {
  it.each(Object.entries(WANTED))("REQ-AST-002: finds the article that answers %s", (id, wanted) => {
    const question = questions.find((candidate) => candidate.id === id);
    expect(rank(question?.text ?? "", articles).slice(0, 3).map((article) => article.id)).toContain(wanted);
  });
  it("REQ-AST-003: every other release changes what Claude is given", () => {
    for (const release of releases.filter(({ id }) => id !== "healthy")) {
      const changed = questions.filter((question) => {
        const [a, b] = [buildCall("healthy", question, articles), buildCall(release.id, question, articles)];
        return a.system !== b.system || a.prompt !== b.prompt;
      });
      expect(changed.length, release.id).toBeGreaterThan(questions.length / 2);
    }
  });
  it("REQ-AST-004: never shows Claude the search keywords or old text of a healthy release", () => {
    const { prompt } = buildCall("healthy", questions[0] ?? expect.fail(), articles);
    expect(prompt).not.toContain("5 to 8");
    expect(prompt).not.toContain("get here with normal shipping arrive");
  });
});
