import type { Signal } from "./checks.ts";
import { SIGN_WORDS } from "./words.ts";

export interface Result { name: string; what: string; harmful: boolean; caught: number; runs: number; delay: number | null; bad: number | null; first: Partial<Record<Signal, number>> }

export const escapeHtml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** Fills {{name}} places. A place without a value, or a value without a place, is an error. */
export function fill(template: string, values: Readonly<Record<string, string>>): string {
  const used = new Set<string>();
  const html = template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`No value for {{${name}}}`);
    used.add(name);
    return value;
  });
  for (const name of Object.keys(values)) if (!used.has(name)) throw new Error(`No {{${name}}} in the page`);
  return html;
}

const percent = (part: number, whole: number) => {
  const share = (100 * part) / whole;
  return part > 0 && share < 1 ? "under 1%" : part < whole && share > 99 ? "over 99%" : `${Math.round(share)}%`;
};

/** The headline, always taken from the results (REQ-SITE-002). */
export function summary(rows: readonly Result[]): string {
  const harmful = rows.filter((row) => row.harmful);
  const caught = harmful.filter((row) => row.caught / row.runs >= 0.95);
  const slowest = Math.max(...caught.map((row) => row.delay ?? 0));
  const quiet = rows.filter((row) => !row.harmful);
  const worst = Math.max(...quiet.map((row) => row.caught / row.runs));
  return `The monitor reliably caught ${caught.length} of the ${harmful.length} faulty versions, typically within ${slowest.toLocaleString("en")} replies. When nothing was wrong, it raised a false alarm in at most ${percent(Math.round(worst * 1000), 1000)} of the rehearsals.`;
}

export function resultsTable(rows: readonly Result[]): string {
  const line = (row: Result) => {
    const signal = (Object.entries(row.first) as [Signal, number][]).sort((a, b) => b[1] - a[1])[0]?.[0];
    const cells = [percent(row.caught, row.runs), !row.harmful || row.delay === null ? "–" : row.delay.toLocaleString("en"), !row.harmful || row.bad === null ? "–" : row.bad.toLocaleString("en")];
    return `<tr><th scope="row">${escapeHtml(row.name)}<small>${escapeHtml(row.what)}</small></th>${cells.map((cell) => `<td class="n">${cell}</td>`).join("")}<td>${signal && row.harmful ? SIGN_WORDS[signal].name : "–"}</td></tr>`;
  };
  const group = (title: string, harmful: boolean) => `<tbody><tr class="group"><th colspan="5" scope="colgroup">${title}</th></tr>${rows.filter((row) => row.harmful === harmful).map(line).join("")}</tbody>`;
  return `<table><thead><tr><th scope="col">Version</th><th scope="col">Alert raised</th><th scope="col">Replies until the alert</th><th scope="col">Wrong replies by then</th><th scope="col">Usual first sign</th></tr></thead>${group("Faulty: it should raise an alert", true)}${group("Harmless: it should stay quiet", false)}</table>`;
}
