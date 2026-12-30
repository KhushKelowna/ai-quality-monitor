import { describe, expect, it } from "vitest";
import { check, learn, median, Monitor, PROBE_EVERY, rehearse, Traffic } from "./monitor.ts";
import type { Article, Question, Reply } from "./types.ts";

const articles: Article[] = [{ id: "H01", title: "Delivery", text: "Delivery takes 3 days." }];
const base = { handoff: false, must: ["\\b3\\b"], mustNot: [] };
const questions: Question[] = [
  ...Array.from({ length: 10 }, (_, i) => ({ ...base, id: `Q${String(i + 1).padStart(2, "0")}`, topic: i < 2 ? "delivery" : "care", text: "How long is delivery?", probe: false })),
  { ...base, id: "P01", topic: "probe", text: "Delivery time?", probe: true },
];
const replies = (release: string, text: (question: Question) => string): Reply[] =>
  [1, 2, 3, 4].flatMap((sample) => questions.map((question) => ({ release, question: question.id, sample, model: "m", recordedAt: "", key: "", text: text(question) })));
const healthy = replies("healthy", () => "It takes 3 days in all. [H01]");
const settings = learn(healthy, questions, articles);
const checked = (list: Reply[]) => check(list, questions, articles, settings.length);

describe("traffic", () => {
  it("REQ-SIM-001: asks the test questions after every 100 customer replies", () => {
    const traffic = new Traffic(1);
    const batches = Array.from({ length: PROBE_EVERY }, () => traffic.next(checked(healthy.slice(0, 11))));
    expect(batches.filter((batch) => batch.some((item) => item.question.probe))).toHaveLength(1);
    expect(batches.at(-1)?.at(-1)?.question.id).toBe("P01");
  });
  it("REQ-SIM-001: follows the mix of topics", () => {
    const traffic = new Traffic(2, { delivery: 0 });
    const topics = Array.from({ length: 200 }, () => traffic.next(checked(healthy))[0]?.question.topic);
    expect(topics).not.toContain("delivery");
  });
});

describe("rehearsal", () => {
  it("REQ-MEA-001: catches replies without a source, and says about when it began", () => {
    const bad = checked(replies("trimmed-prompt", () => "It takes 3 days in all."));
    const outcome = rehearse(settings, checked(healthy), bad, 7);
    expect(outcome.alert?.signal).toBe("source");
    expect(outcome.delay).toBeLessThan(20);
    expect(outcome.alert?.since).toBeGreaterThanOrEqual(500);
    expect(outcome.badBeforeAlert).toBe(0);
  });
  it("REQ-MEA-001: counts the wrong replies that customers got before the alert", () => {
    const bad = checked(replies("trimmed-prompt", () => "It takes 9 days in all."));
    const outcome = rehearse(settings, checked(healthy), bad, 7);
    expect(outcome.badBeforeAlert).toBe(outcome.delay);
  });
  it("REQ-MEA-001: stays quiet when nothing changed", () => {
    expect(rehearse(settings, checked(healthy), checked(healthy), 3)).toMatchObject({ falseAlarm: false, alert: null, delay: null });
  });
  it("REQ-SIG-005: only the monitor's own questions use the answer key", () => {
    const monitor = new Monitor(settings);
    const wrong = checked(replies("healthy", () => "It takes a few days in all. [H01]")).filter((item) => !item.question.probe);
    for (const item of wrong) monitor.add(item);
    expect(wrong.every((item) => item.grade === "wrong")).toBe(true);
    expect(monitor.alert).toBeNull();
  });
});

it("REQ-MEA-002: takes the middle value", () => {
  expect(median([5, 1, 3])).toBe(3);
  expect(median([])).toBeNull();
});
