import { describe, expect, it } from "vitest";
import { calibrate, random, usualRate, Watcher } from "./detector.ts";

describe("watcher", () => {
  const limits = { usual: 0.05, problem: 0.2, limit: 3 };
  it("REQ-DET-001: stays at zero without warning signs, and goes off after a run of them", () => {
    const watcher = new Watcher(limits);
    for (let at = 1; at <= 100; at++) expect(watcher.add(false, at)).toBe(false);
    expect(watcher.score).toBe(0);
    expect(watcher.add(true, 101)).toBe(false);
    expect(watcher.add(true, 102)).toBe(false);
    expect(watcher.add(true, 103)).toBe(true);
  });
  it("REQ-DET-003: says when the trouble began", () => {
    const watcher = new Watcher(limits);
    watcher.add(true, 1);
    for (let at = 2; at < 30; at++) watcher.add(false, at);
    expect(watcher.since).toBeNull();
    for (const at of [30, 31, 32]) watcher.add(true, at);
    expect(watcher.since).toBe(30);
  });
  it("REQ-DET-001: comes down again once things are fixed", () => {
    const watcher = new Watcher(limits);
    for (let at = 0; at < 500; at++) watcher.add(true, at);
    for (let at = 0; at < 25; at++) watcher.add(false, at);
    expect(watcher.score).toBe(0);
  });
});

describe("limits", () => {
  it("REQ-DET-002: allows for a small sample that looks better than the assistant is", () => {
    // 1 - 0.05^(1/60), and the exact upper limits for 3 in 60.
    expect(usualRate(0, 60)).toBeCloseTo(0.0487, 3);
    expect(usualRate(3, 60)).toBeCloseTo(0.1239, 3);
    expect(usualRate(0, 600)).toBeLessThan(usualRate(0, 60));
  });
  it.each([0.01, 0.1, 0.3])("REQ-DET-004: keeps false alarms near 1 in 100 at a usual rate of %d", (usual) => {
    const limits = calibrate(usual, 500, 0.01);
    const next = random(99);
    let alarms = 0;
    for (let stretch = 0; stretch < 2000; stretch++) {
      const watcher = new Watcher(limits);
      for (let at = 0; at < 500; at++) if (watcher.add(next() < usual, at)) { alarms++; break; }
    }
    expect(alarms / 2000).toBeLessThan(0.02);
  });
  it("REQ-SIM-003: gives the same limits every time", () => {
    expect(calibrate(0.1, 200, 0.01, 300)).toEqual(calibrate(0.1, 200, 0.01, 300));
  });
});
