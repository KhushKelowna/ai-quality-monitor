import { expect, it } from "vitest";
import { fill, resultsTable, summary, type Result } from "./page.ts";

const row = (extra: Partial<Result>): Result => ({ name: "A <b>", what: "w", harmful: true, caught: 300, runs: 300, delay: 40, bad: 5, first: { number: 200, probe: 100 }, ...extra });

it("REQ-SITE-002: takes the headline from the results", () => {
  const text = summary([row({}), row({ caught: 10, delay: 900 }), row({ harmful: false, caught: 3 })]);
  expect(text).toContain("caught 1 of the 2 faulty versions, typically within 40 replies");
  expect(text).toContain("at most 1%");
});
it("REQ-SITE-002: shows the most common first sign and escapes names", () => {
  const html = resultsTable([row({})]);
  expect(html).toContain("Unknown number");
  expect(html).toContain("A &lt;b&gt;");
});
it("REQ-SITE-001: refuses a missing or unused value", () => {
  expect(() => fill("{{a}}", {})).toThrow("No value");
  expect(() => fill("x", { a: "1" })).toThrow("No {{a}}");
});
