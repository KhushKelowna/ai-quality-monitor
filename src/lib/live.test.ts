import { describe, expect, it } from "vitest";
import { liveStatus, withDay, type LiveDay } from "./live.ts";

const limits = { usual: 0.02, problem: 0.12, limit: 3 };
const day = (date: string, wrong: number): LiveDay => ({ date, results: Array.from({ length: 8 }, (_, i) => ({ question: `P0${i + 1}`, reply: "x", right: i >= wrong })) });

describe("live check", () => {
  it("REQ-LIVE-002: watches quietly while answers are right", () => {
    expect(liveStatus([day("2027-01-01", 0), day("2027-01-02", 0)], limits, "2027-01-02")).toMatchObject({ state: "watching", level: 0, opened: false });
  });
  it("REQ-LIVE-002: raises one alert, and names the day the trouble began", () => {
    const days = [day("2027-01-01", 0), day("2027-01-02", 2)];
    expect(liveStatus(days, limits, "2027-01-02")).toMatchObject({ state: "alert", since: "2027-01-02", opened: true });
    expect(liveStatus([...days, day("2027-01-03", 2)], limits, "2027-01-03")).toMatchObject({ state: "alert", opened: false });
  });
  it("REQ-LIVE-002: ends the alert after enough right answers", () => {
    const days = [day("2027-01-01", 2), ...["02", "03", "04", "05"].map((date) => day(`2027-01-${date}`, 0))];
    expect(liveStatus(days, limits, "2027-01-05").state).toBe("watching");
  });
  it("REQ-LIVE-003: never takes missing results for good news", () => {
    const failed = (date: string): LiveDay => ({ date, results: [], error: "limit" });
    expect(liveStatus([day("2027-01-01", 0), failed("2027-01-05")], limits, "2027-01-05").state).toBe("no-data");
    expect(liveStatus([], limits, "2027-01-05").state).toBe("no-data");
    expect(liveStatus([day("2027-01-02", 0), failed("2027-01-03")], limits, "2027-01-05").state).toBe("watching");
  });
  it("REQ-LIVE-001: keeps one result a day", () => {
    expect(withDay([day("2027-01-01", 0)], day("2027-01-01", 2))).toHaveLength(1);
  });
});
