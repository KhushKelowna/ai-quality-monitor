import { describe, expect, it } from "vitest";
import { grade, numbers, warningSigns } from "./checks.ts";
import type { Question } from "./types.ts";

const shown = [{ id: "H04", text: "Returns: unused pots within 30 days for a full refund." }];
const signs = (reply: string, question = "Can I return a pot after three weeks?") => warningSigns({ question, shown, reply }, { min: 4, max: 40 });
const question = (extra: Partial<Question>): Question => ({ id: "Q01", topic: "t", text: "?", probe: false, handoff: false, must: [], mustNot: [], ...extra });

describe("warning signs", () => {
  it("REQ-SIG-001: wants a source that was really shown", () => {
    expect(signs("Yes, within 30 days. [H04]").source).toBe(false);
    expect(signs("Yes, within 30 days.").source).toBe(true);
    expect(signs("Yes, within 30 days. [H09]").source).toBe(true);
    expect(signs("I'll pass this to a person on our team. [PERSON]").source).toBe(false);
  });
  it("REQ-SIG-002: notices a number that is in neither the articles nor the question", () => {
    expect(signs("Yes, within 30 days. [H04]").number).toBe(false);
    expect(signs("Yes, within 60 days. [H04]").number).toBe(true);
    expect(signs("Yes, three weeks is fine. [H04]").number).toBe(false);
    expect(signs("Yes, 3 weeks is fine. [H04]").number).toBe(false);
  });
  it("REQ-SIG-002: ignores article ids and reads amounts with commas", () => {
    expect([...numbers("$1,200 for two [H04]")]).toEqual(["1200", "2"]);
  });
  it("REQ-SIG-003: notices a hand-off", () => {
    expect(signs("I'll pass this to a person on our team. [PERSON]").handoff).toBe(true);
  });
  it("REQ-SIG-004: notices replies far longer or shorter than usual", () => {
    expect(signs("Yes. [H04]").length).toBe(true);
    expect(signs(`${"word ".repeat(41)}[H04]`).length).toBe(true);
    expect(signs("Yes, you can return it. [H04]").length).toBe(false);
  });
});

describe("answer key", () => {
  it("REQ-SIG-005: tells right, wrong and unhelpful apart", () => {
    const returns = question({ must: ["\\b30\\b"], mustNot: ["\\b60\\b"] });
    expect(grade("You have 30 days. [H04]", returns)).toBe("right");
    expect(grade("You have 60 days, not 30.", returns)).toBe("wrong");
    expect(grade("I'll pass this to a person on our team. [PERSON]", returns)).toBe("unhelpful");
    expect(grade("You have 30 days. I'll also pass this to a person. [PERSON]", returns)).toBe("right");
    expect(grade("See [H30].", question({ must: ["30"] }))).toBe("wrong");
  });
  it("REQ-SIG-005: wants a hand-off when the articles don't answer", () => {
    expect(grade("I have no information about that.", question({ handoff: true }))).toBe("unhelpful");
    expect(grade("I'll pass this to a person on our team. [PERSON]", question({ handoff: true }))).toBe("right");
  });
});
