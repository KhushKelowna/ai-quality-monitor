import { SIGNALS, type Signal } from "../src/lib/checks.ts";
import { Monitor, SALE_WEEK, Traffic, type Alert, type Checked, type Settings } from "../src/lib/monitor.ts";
import { SIGN_WORDS } from "../src/lib/words.ts";

interface Choice { id: string; name: string; what: string; harmful: boolean }
interface Data { settings: Settings; pools: Record<string, Checked[]>; choices: Choice[]; liveUrl: string }

const byId = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found;
};
function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

const data = JSON.parse(byId("data").textContent) as Data;
const WINDOW = 1200;
const QUIET_AFTER = 2000;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const tidy = (text: string) => text.replace(/\s+/g, " ");
const count = (value: number, one: string, many: string) => `${value.toLocaleString("en")} ${value === 1 ? one : many}`;

type Phase = "healthy" | "released" | "alert" | "quiet" | "fixed";
let phase: Phase = "healthy";
let monitor = new Monitor(data.settings);
let traffic = new Traffic(Math.floor(Math.random() * 1e9));
let releasedAt: number | null = null;
let fixedAt: number | null = null;
let released: Checked[] = [];
let wrong = 0;
let onScreen = true;
const levels: Record<Signal, number[]> = { source: [], number: [], handoff: [], length: [], probe: [] };

const go = byId("go") as HTMLButtonElement;
const chosen = (): Choice => {
  const id = document.querySelector<HTMLInputElement>("input[name=release]:checked")?.value;
  const choice = data.choices.find((candidate) => candidate.id === id) ?? data.choices[0];
  if (!choice) throw new Error("No versions to release");
  return choice;
};

const NS = "http://www.w3.org/2000/svg";
const shape = (tag: string, className: string) => { const element = document.createElementNS(NS, tag); element.setAttribute("class", className); return element; };
const meters = SIGNALS.map((signal) => {
  const box = make("div", "", "meter");
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${WINDOW} 100`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const [limit, base, mark, path] = [shape("line", "limit"), shape("line", "base"), shape("line", "mark"), shape("polyline", "path")] as const;
  for (const [line, y] of [[limit, 4], [base, 98]] as const) for (const [name, value] of [["x1", 0], ["x2", WINDOW], ["y1", y], ["y2", y]] as const) line.setAttribute(name, String(value));
  mark.setAttribute("y1", "0");
  mark.setAttribute("y2", "98");
  svg.append(base, limit, mark, path);
  const value = make("output", "0%");
  value.setAttribute("aria-live", "off");
  box.append(make("h3", SIGN_WORDS[signal].name), svg, value);
  byId("meters").append(box);
  // Hovering shows the level at that point.
  svg.addEventListener("pointermove", (event) => {
    const list = levels[signal];
    const start = Math.max(0, list.length - WINDOW);
    const rect = svg.getBoundingClientRect();
    const at = start + Math.round(((event.clientX - rect.left) / rect.width) * WINDOW);
    const level = list[at];
    svg.querySelector("title")?.remove();
    if (level === undefined) return;
    const title = document.createElementNS(NS, "title");
    title.textContent = `Reply ${(at + 1).toLocaleString("en")}: ${Math.round(level * 100)}% of the alarm limit`;
    svg.append(title);
  });
  return { signal, box, path, mark, value };
});

function draw(): void {
  for (const { signal, box, path, mark, value } of meters) {
    const list = levels[signal];
    const start = Math.max(0, list.length - WINDOW);
    path.setAttribute("points", list.slice(start).map((level, x) => `${x},${(98 - level * 94).toFixed(1)}`).join(" "));
    const x = releasedAt === null ? -10 : releasedAt - start;
    mark.setAttribute("x1", String(x));
    mark.setAttribute("x2", String(x));
    mark.setAttribute("visibility", x < 0 ? "hidden" : "visible");
    const level = list.at(-1) ?? 0;
    value.textContent = `${Math.round(level * 100)}%`;
    box.classList.toggle("on", level >= 1);
  }
}

const signNames = (item: Checked) => SIGNALS.filter((signal) => item.signs[signal]).map((signal) => SIGN_WORDS[signal].name).join(", ");
function card(item: Checked): HTMLLIElement {
  const li = document.createElement("li");
  li.append(make("b", item.question.text), document.createTextNode(tidy(item.reply.text)));
  return li;
}
let recent: Checked[] = [];
function showFeed(): void {
  byId("feed").replaceChildren(...recent.slice(-5).reverse().map((item) => {
    const li = card(item);
    const names = signNames(item);
    if (names) li.append(make("i", names));
    return li;
  }));
}

function say(): void {
  const total = `${count(monitor.at, "reply", "replies")} watched.`;
  const since = releasedAt === null ? "" : count(monitor.at - releasedAt, "reply", "replies");
  byId("state").textContent = {
    healthy: `The approved version is running. ${total}`,
    released: `“${chosen().name}” is out. ${since} since the release, no alert yet.`,
    alert: `Alert after ${since}.`,
    quiet: chosen().harmful ? `No alert in ${since}. The monitor missed this one.` : `No alert in ${since}. That is right: nothing got worse.`,
    fixed: `The approved version is back. ${total} The levels are falling.`,
  }[phase];
}

function showAlert(alert: Alert): void {
  const from = releasedAt ?? 0;
  const words = SIGN_WORDS[alert.signal];
  const box = byId("alert");
  const facts = make("ul", "", "facts");
  const fact = (value: string, text: string) => { const li = make("li"); li.append(make("strong", value), document.createTextNode(text)); facts.append(li); };
  fact((alert.at - from).toLocaleString("en"), "replies from release to alert");
  fact(wrong.toLocaleString("en"), "of those were wrong");
  const gap = alert.since - from;
  fact(gap <= 0 ? "At the release" : `${gap.toLocaleString("en")} later`, gap <= 0 ? "is when the monitor thinks it began" : "is when the monitor thinks it began, in replies");
  const proof = make("ul", "", "proof");
  const examples = [...new Map(released.filter((item) => item.signs[alert.signal]).map((item) => [item.question.id, item])).values()].slice(0, 3);
  for (const item of examples) {
    const li = card(item);
    if (item.question.probe && item.question.answer) li.append(make("i", `Right answer: ${item.question.answer}`));
    proof.append(li);
  }
  const back = make("button", "Go back to the approved version");
  back.addEventListener("click", rollBack);
  const harmless = chosen().harmful ? [] : [make("p", "This is a false alarm. Nothing got worse.")];
  box.replaceChildren(make("h2", `Alert: ${words.name.toLowerCase()}, too often`), ...harmless, make("p", words.look), facts, proof, back);
  box.hidden = false;
}

function rollBack(): void {
  phase = "fixed";
  fixedAt = monitor.at;
  monitor.alert = null;
  byId("alert").hidden = true;
  go.focus();
  refresh();
  if (still) run(3000);
}

function refresh(): void {
  go.disabled = phase === "released" || phase === "alert" || phase === "fixed";
  byId("what").textContent = chosen().what;
  say();
  draw();
  showFeed();
}

/** Watches a number of replies, or fewer when the phase ends. */
function run(replies: number): void {
  for (let done = 0; done < replies; done++) {
    if (phase === "alert" || phase === "quiet") break;
    const mix = phase === "released" && chosen().id === "sale-week" ? SALE_WEEK : {};
    traffic.setMix(mix);
    const items = traffic.next(phase === "released" ? released : (data.pools["healthy"] ?? []));
    for (const item of items) {
      monitor.add(item);
      if (item.question.probe) continue;
      recent.push(item);
      if (phase === "released" && item.grade === "wrong") wrong++;
    }
    for (const signal of SIGNALS) levels[signal].push(monitor.level(signal));
    if (monitor.alert) {
      if (phase === "released") { phase = "alert"; showAlert(monitor.alert); }
      else monitor.alert = null;
    } else if (phase === "released" && releasedAt !== null && monitor.at - releasedAt >= QUIET_AFTER) phase = "quiet";
    else if (phase === "fixed" && fixedAt !== null && monitor.at - fixedAt >= 100 && SIGNALS.every((signal) => monitor.level(signal) < 0.4)) { phase = "healthy"; releasedAt = null; }
  }
  recent = recent.slice(-5);
  refresh();
}

go.addEventListener("click", () => {
  // Each release starts from a calm board, so that it isn't blamed for what came before.
  monitor = new Monitor(data.settings);
  monitor.at = levels.source.length;
  traffic = new Traffic(Math.floor(Math.random() * 1e9));
  releasedAt = monitor.at;
  wrong = 0;
  released = data.pools[chosen().id] ?? data.pools["healthy"] ?? [];
  phase = "released";
  refresh();
  if (still) run(QUIET_AFTER);
});
byId("choices").addEventListener("change", () => {
  if (phase === "quiet") { phase = "healthy"; releasedAt = null; }
  refresh();
});

run(300);
new IntersectionObserver(([entry]) => { onScreen = entry?.isIntersecting ?? true; }).observe(byId("meters"));
if (!still) {
  setInterval(() => {
    // The healthy version doesn't need to run for ever.
    if (onScreen && !document.hidden && !(phase === "healthy" && monitor.at > 5000)) run(4);
  }, 100);
}

interface LiveFile { date: string; results: { right: boolean }[] }
async function live(): Promise<void> {
  const state = byId("livestate");
  const get = async <T>(file: string): Promise<T> => {
    const response = await fetch(`${data.liveUrl}/${file}`, { cache: "no-cache" });
    if (!response.ok) throw new Error(String(response.status));
    return (await response.json()) as T;
  };
  try {
    const [days, status] = await Promise.all([get<LiveFile[]>("days.json"), get<{ state: string; since: string | null; lastGood: string | null }>("status.json")]);
    const nice = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en", { month: "long", day: "numeric", timeZone: "UTC" });
    const age = status.lastGood === null ? Infinity : (Date.now() - Date.parse(status.lastGood)) / 86_400_000;
    const last = days.findLast((day) => day.results.length > 0);
    state.textContent =
      status.state === "alert" ? `Alert since ${nice(status.since ?? "")}: the assistant is getting test questions wrong.`
      : age > 4 || !last ? "Not enough results in the last few days to say whether the assistant is fine."
      : `${nice(last.date)}: ${last.results.filter((result) => result.right).length} of ${last.results.length} right. No alert.`;
    byId("days").replaceChildren(...days.slice(-30).map((day) => {
      const right = day.results.filter((result) => result.right).length;
      return make("li", `${nice(day.date)}: ${day.results.length === 0 ? "no result" : `${right} of ${day.results.length}`}`, right < day.results.length ? "bad" : "");
    }));
  } catch {
    state.textContent = "No live results yet.";
  }
}
void live();
