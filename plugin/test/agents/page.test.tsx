// @vitest-environment jsdom
// The Agents page: the plugin's first page where bb's own thread list stays (the release's default). ONE page of
// the agents and the automations together: a summary line, what needs you, who works, what is not right (one
// sentence and one act each), the automations as one list, the recent runs and who is idle.
import { afterEach, beforeEach, expect, test } from "vitest";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { ownThreadListWhenUnset } from "../../app/mode";
import { showEveryPageWhenUnset } from "../../app/workspace/pages";
import { fixtureAgents } from "../helpers/fixtures";
import { handlers, loadApp, resetApp, sidebarThreads } from "../helpers/render";
import type { Contract, Handlers } from "../helpers/render";
import { AT, OATS } from "../automations/handlers";
import { reports, schedules, triggers } from "../automations/fixtures";
import type { AutomationList, RunReport } from "../../contract/automations";
import type { Agent } from "../../model/types";

beforeEach(() => {
  ownThreadListWhenUnset(false);
  showEveryPageWhenUnset(false);
  localStorage.clear();
});
afterEach(() => {
  resetApp();
  localStorage.clear();
  ownThreadListWhenUnset(true);
  showEveryPageWhenUnset(true);
});

/** bb lists nothing pending: the cards show the kernel's claims. */
const NO_INTERACTIONS = { threads: { interactions: { list: async () => [] as never } } };
const answer = ({ schedule = schedules(), trigger = triggers(), runs = reports() as RunReport[] | null }: { schedule?: AutomationList; trigger?: AutomationList; runs?: RunReport[] | null } = {}) => () => ({ at: AT, hostId: "host_checks", oats: OATS, schedule: { ok: true as const, list: schedule }, trigger: { ok: true as const, list: trigger }, reports: runs === null ? null : { ok: true as const, runs } });

async function page({ over = {}, agents, settings, panel = "oats", subPath = "" }: { over?: Partial<Handlers>; agents?: Agent[]; settings?: Record<string, string | number | boolean>; panel?: string; subPath?: string } = {}) {
  const app = await loadApp();
  const entry = app.navPanels.find((candidate) => candidate.id === panel)!;
  return renderSlot<{ subPath: string }, Contract>(entry, { subPath }, { rpc: handlers({ automations: answer(), ...over }, agents), sidebarThreads: sidebarThreads(), sdk: NO_INTERACTIONS, ...(settings === undefined ? {} : { settings }) });
}
const tabs = (container: HTMLElement) => Array.from(container.querySelector('[role="tablist"]')!.querySelectorAll('[role="tab"]')).map((tab) => `${tab.textContent!.replace(/\d+$/, "")}:${tab.getAttribute("aria-selected")}`);
/** A section's heading; one that folds has its arrow before the words. */
const heading = (section: HTMLElement) => section.querySelector("h2")!.textContent!.replace(/^[▸▾]/, "");
/** Opens a section that is folded to its heading (Recent runs, Idle). */
const unfold = (slot: { getByTestId(id: string): HTMLElement }, id: string) => fireEvent.click(slot.getByTestId(`${id}-toggle`));
const texts = (within_: HTMLElement, id: string) => Array.from(within_.querySelectorAll(`[data-testid="${id}"]`)).map((element) => element.textContent);
const SECTIONS = ["oats-agents-head", "oats-agents-needs", "oats-agents-working", "oats-agents-problems", "oats-agents-automations", "oats-agents-runs", "oats-agents-idle"];

test("the entry opens ONE page, Agents, under a strip with no Automations tab; its sections in their order, what needs you first", async () => {
  const slot = await page();
  await slot.findByTestId("oats-agents-automations");
  expect(tabs(slot.container)).toEqual(["Agents:true", "Souls:false", "Capabilities:false", "Teams:false", "Machines:false"]);
  expect(slot.queryByTestId("oats-tab-automations")).toBeNull();
  expect(slot.queryByTestId("oats-home-page")).toBeNull();
  const order = SECTIONS.map((id) => slot.getByTestId(id));
  for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(SECTIONS.slice(1).map((id) => heading(slot.getByTestId(id)))).toEqual(["Needs you3", "Working3", "Problems5", "Automations18", "Recent runs9", "Idle2"]);
  expect(slot.getByTestId("oats-agents-summary").textContent).toBe("3 agents work · 3 need you · 5 problems");
  expect(slot.getByTestId("oats-agents-new-agent").textContent).toBe("New agent");
  // No box in a box, no tabs inside the page, no header row of a table.
  const body = slot.getByTestId("oats-agents-page");
  expect(body.querySelectorAll('[role="tablist"]')).toHaveLength(1);
  expect(body.querySelectorAll("table, th, [role='switch']")).toHaveLength(0);
});

test("what needs you is answered in place: the question and a reply box on the page", async () => {
  const slot = await page();
  const needs = await slot.findByTestId("oats-agents-needs");
  const cards = within(needs).getAllByTestId("oats-needs-card");
  expect(cards).toHaveLength(3);
  expect(within(cards[0]!).getByTestId("oats-needs-name").textContent).toBe("Release 070 maintainer");
  expect(within(cards[0]!).getByTestId("oats-needs-question").textContent).toBe("Green light at 9f2e1c? Second reader done.");
  // A hairline row, not a box: the reply opens in place on "Answer".
  expect(cards[0]!.hasAttribute("data-row")).toBe(true);
  expect(within(cards[0]!).queryByTestId("oats-reply-text")).toBeNull();
  fireEvent.click(within(cards[0]!).getByTestId("oats-needs-answer"));
  expect(within(cards[0]!).getByTestId("oats-reply-text")).toBeTruthy();
});

test("an agent's row is its name as words and its soul as words: no id, no machine", async () => {
  const slot = await page();
  const working = await slot.findByTestId("oats-agents-working");
  expect(texts(working, "oats-agents-name")).toEqual(["Redesign ui lead", "Desktop mockups developer", "Kernel fix developer"]);
  expect(texts(working, "oats-agents-facts")).toEqual(["Oats product expert", "Oats desktop developer", "Oats developer"]);
  // Idle is folded to its heading until it is pressed.
  expect(texts(slot.getByTestId("oats-agents-idle"), "oats-agents-idle-row")).toEqual([]);
  unfold(slot, "oats-agents-idle");
  expect(texts(slot.getByTestId("oats-agents-idle"), "oats-agents-idle-row")).toEqual(["Harvest knowledge helperKnowledge harvester", "Weekly digest helperOats expert · Stopped"]);
});

test("the automations are ONE list, schedules and triggers together, what is not right first; a row says when in words, for whom and how the last run ended", async () => {
  const slot = await page();
  const list = await slot.findByTestId("oats-agents-automations");
  let rows = within(list).getAllByTestId("oats-agents-automation");
  expect(rows).toHaveLength(8); // every one that failed, needs you or runs (8 of the 18), the rest behind "Show all 18"
  expect(rows.every((each) => ["failed", "needs-you", "running"].includes(each.dataset.state!))).toBe(true);
  const rank: Record<string, number> = { failed: 0, "needs-you": 1, running: 2, on: 3, elsewhere: 4, off: 5 };
  const ranks = rows.map((row) => rank[row.dataset.state!]!);
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  const row = (id: string) => rows.find((each) => each.dataset.id === id)!;
  const said = (id: string) => ["open", "when", "for", "last"].map((part) => within(row(id)).getByTestId(`oats-agents-automation-${part}`).textContent);
  expect(said("local/daily-review")).toEqual(["Daily review", "Weekdays 09:00", "Marta", "Needs you"]);
  expect(said("local/hourly-check").slice(0, 3)).toEqual(["Hourly check", "Every hour", "—"]);
  expect(said("local/hourly-check")[3]).toMatch(/ · Did not start$/);
  // The rest of the list is one press away.
  fireEvent.click(within(list).getByTestId("oats-agents-automations-all"));
  rows = within(list).getAllByTestId("oats-agents-automation");
  expect(rows).toHaveLength(18);
  expect(rows.map((each) => rank[each.dataset.state!]!)).toEqual(rows.map((each) => rank[each.dataset.state!]!).sort((x, y) => x - y));
  expect(said("oats-real/nightly-digest")[3]).toMatch(/ · Done$/);
  expect(within(row("oats-real/nightly-digest")).getByTestId("oats-agents-automation-what").textContent).toBe("Write the nightly digest of what the team shipped");
  // No cron text, no id and no chip of a machine's state anywhere in the list.
  expect(list.textContent).not.toMatch(/\d+ \d+ \* \*|\*\/\d+|local\/|oats-real\/|Scheduler|Not trusted here|Off here|Needs attention/);
  // ONE menu a row: Open, Run now, Turn off (or Turn on).
  fireEvent.click(within(row("oats-real/nightly-digest")).getByRole("button", { name: "Actions for Nightly digest" }));
  const items = within(row("oats-real/nightly-digest")).getAllByRole("menuitem").map((item) => item.textContent);
  expect(items).toEqual(["Open", "Run now", "Turn off"]);
  expect(within(list).getAllByTestId("oats-agents-automation").filter((each) => each.dataset.state === "off").map((each) => within(each).getByTestId("oats-agents-automation-last").textContent)).toContain("Off");
});

test("a row's name opens the automation's own page, which keeps the strip with Agents selected and goes back to this page", async () => {
  const slot = await page();
  const list = await slot.findByTestId("oats-agents-automations");
  fireEvent.click(within(within(list).getAllByTestId("oats-agents-automation").find((row) => row.dataset.id === "local/daily-review")!).getByTestId("oats-agents-automation-open"));
  const call = slot.inspection.navigateCalls.at(-1) as unknown as { method: string; path: string; options: { subPath: string } };
  expect([call.method, call.path]).toEqual(["toPluginPanel", "automations"]);
  expect(call.options).toEqual({ subPath: "schedules/local/daily-review" });
  slot.unmount();
  resetApp();
  const detail = await page({ panel: "automations", subPath: call.options.subPath });
  await detail.findByTestId("oats-automations-page");
  await waitFor(() => expect(tabs(detail.container)).toEqual(["Agents:true", "Souls:false", "Capabilities:false", "Teams:false", "Machines:false"]));
  detail.unmount();
  resetApp();
  // The automations' route with no row is this page: there is no second list.
  const bare = await page({ panel: "automations" });
  await bare.findByTestId("oats-agents-page");
  expect(bare.queryByTestId("oats-automations-page")).toBeNull();
});

test("a problem is ONE sentence with ONE act: what does not run and why, what ended badly, what did not start", async () => {
  const slot = await page();
  const problems = await slot.findByTestId("oats-agents-problems");
  expect(texts(problems, "oats-problem-sentence")).toEqual([
    "Legacy herdr does not run: its definition is not valid",
    "Reconcile does not run: this machine is signed in to GitHub as another account",
    "Release check does not run: this machine does not trust it yet",
    "Harvest closed does not run: its definition is not valid",
    "Hourly check did not start",
  ]);
  for (const problem of within(problems).getAllByTestId("oats-problem")) expect(problem.querySelectorAll("button")).toHaveLength(1);
  expect(within(problems).getByTestId("oats-problem-again").textContent).toBe("Run again");
  // The second line is one line: the whole of a long reason is its title.
  const detail = within(problems).getByTestId("oats-problem-detail");
  expect(detail.className).toContain("truncate");
  expect(detail.getAttribute("title")).toBe(detail.textContent);
});

test("a scheduler that is off is the first problem, one sentence and its act, and no chip", async () => {
  const slot = await page({ over: { automations: answer({ schedule: schedules("schedule-list-scheduler-off.json") }) } });
  const problems = await slot.findByTestId("oats-agents-problems");
  const first = within(problems).getAllByTestId("oats-problem")[0]!;
  expect(within(first).getByTestId("oats-problem-sentence").textContent).toBe("Nothing scheduled runs: the scheduler is off on this machine");
  expect(first.querySelectorAll("button")).toHaveLength(1);
  expect(slot.queryByTestId("oats-scheduler-chip")).toBeNull();
});

test("an agent that was lost with a question open is a problem that says so, with the question and Start…; it is not counted as working or idle", async () => {
  const agents = fixtureAgents().map((agent) => (agent.instance === "weekly-digest-helper" ? { ...agent, sessionEnd: "lost" } : agent));
  const waiting: RunReport = { runId: "run-lost", automation: null, owner: "Joan Reyero", instance: "weekly-digest-helper", startedAt: "2026-11-21T19:00:00.000Z", endedAt: null, outcome: null, summary: null, waiting: { since: "2026-11-21T19:10:00.000Z", text: "Is the desk working for you in bb?" } };
  const slot = await page({ agents, over: { automations: answer({ runs: [waiting] }) } });
  const problems = await slot.findByTestId("oats-agents-problems");
  const lost = within(problems).getAllByTestId("oats-problem").find((problem) => problem.textContent!.includes("Weekly digest helper"))!;
  expect(within(lost).getByTestId("oats-problem-sentence").textContent).toBe("Weekly digest helper was lost while it waited for an answerfor Joan Reyero");
  expect(within(lost).getByTestId("oats-problem-detail").textContent).toBe("Is the desk working for you in bb?");
  expect(lost.querySelectorAll("button")).toHaveLength(1);
  unfold(slot, "oats-agents-idle");
  expect(texts(slot.getByTestId("oats-agents-idle"), "oats-agents-name")).toEqual(["Harvest knowledge helper"]);
});

test("the recent runs are the newest eight, each: what ran, for whom, what it said, when and how it ended", async () => {
  const slot = await page();
  const runs = await slot.findByTestId("oats-agents-runs");
  // Folded to its heading until it is pressed; the choice is kept for the window's next load.
  expect(within(runs).queryAllByTestId("oats-agents-run")).toHaveLength(0);
  unfold(slot, "oats-agents-runs");
  expect(localStorage.getItem("oats.agents.open.runs")).toBe("true");
  const rows = within(runs).getAllByTestId("oats-agents-run");
  expect(rows).toHaveLength(8);
  expect(within(rows[0]!).getByTestId("oats-agents-run-what").textContent).toBe("Pr triage");
  expect(within(rows[0]!).getByTestId("oats-agents-run-for").textContent).toBe("for Ana");
  expect(within(rows[0]!).getByTestId("oats-agents-run-said").textContent).toBe("Reading the pull request.");
  expect(within(rows[0]!).getByTestId("oats-agents-run-facts").textContent).toMatch(/ · Running$/);
  expect(texts(runs, "oats-agents-run-facts").map((fact) => fact!.split(" · ")[1])).toEqual(["Running", "Needs you", "Done", "Ended without a report", "Blocked", "Done", "Failed", "Done"]);
  fireEvent.click(within(runs).getByTestId("oats-agents-runs-all"));
  expect(within(runs).getAllByTestId("oats-agents-run")).toHaveLength(9);
});

test("with no capability that reports runs there is no Recent runs, and a row's last run is the kernel's own word", async () => {
  const slot = await page({ over: { automations: answer({ runs: null }) } });
  const list = await slot.findByTestId("oats-agents-automations");
  expect(slot.queryByTestId("oats-agents-runs")).toBeNull();
  fireEvent.click(within(list).getByTestId("oats-agents-automations-all"));
  const digest = within(list).getAllByTestId("oats-agents-automation").find((row) => row.dataset.id === "oats-real/nightly-digest")!;
  expect(within(digest).getByTestId("oats-agents-automation-for").textContent).toBe("—");
});

test("the setting `pages` still decides: without `automations` the page is the agents alone, without `home` the automations alone", async () => {
  const agentsOnly = await page({ settings: { pages: "home, souls" } });
  await agentsOnly.findByTestId("oats-agents-working");
  expect(tabs(agentsOnly.container)).toEqual(["Agents:true", "Souls:false"]);
  expect(agentsOnly.inspection.rpcCalls.some((call) => call.method === "automations")).toBe(false);
  for (const id of ["oats-agents-automations", "oats-agents-runs"]) expect(agentsOnly.queryByTestId(id)).toBeNull();
  expect(agentsOnly.getByTestId("oats-agents-summary").textContent).toBe("3 agents work · 3 need you");
  agentsOnly.unmount();
  resetApp();
  const automationsOnly = await page({ settings: { pages: "automations, teams" } });
  await automationsOnly.findByTestId("oats-agents-automations");
  expect(tabs(automationsOnly.container)).toEqual(["Agents:true", "Teams:false"]);
  for (const id of ["oats-agents-needs", "oats-agents-working", "oats-agents-idle", "oats-agents-new-agent"]) expect(automationsOnly.queryByTestId(id)).toBeNull();
  automationsOnly.unmount();
  resetApp();
  const neither = await page({ settings: { pages: "teams, machines" } });
  await neither.findByTestId("oats-teams-page");
  expect(tabs(neither.container)).toEqual(["Teams:true", "Machines:false"]);
});

test("automations that cannot be read are one line and Retry; the agents stay", async () => {
  let fail = true;
  const good = answer();
  const slot = await page({ over: { automations: () => { if (fail) throw new Error("the host did not answer"); return good(); } } });
  const failed = await slot.findByTestId("oats-agents-automations-failed");
  expect(failed.textContent).toContain("Automations could not be read");
  expect(slot.getByTestId("oats-agents-working")).toBeTruthy();
  expect(slot.queryByTestId("oats-agents-automations")).toBeNull();
  fail = false;
  fireEvent.click(slot.getByTestId("oats-agents-automations-retry"));
  await slot.findByTestId("oats-agents-automations");
  expect(slot.queryByTestId("oats-agents-automations-failed")).toBeNull();
});

test("a workspace with nothing says so in two short lines and offers New agent", async () => {
  const slot = await page({ agents: [], over: { automations: answer({ schedule: schedules("schedule-list-empty.json"), trigger: triggers("trigger-list-empty.json"), runs: [] }) } });
  await waitFor(() => expect(slot.getByTestId("oats-agents-page").textContent).toContain("No automation yet."));
  expect(slot.getByTestId("oats-agents-summary").textContent).toBe("Nothing is running");
  expect(slot.getByTestId("oats-agents-page").textContent).toContain("No agents yet.");
  for (const id of ["oats-agents-needs", "oats-agents-working", "oats-agents-problems", "oats-agents-runs", "oats-agents-idle"]) expect(slot.queryByTestId(id)).toBeNull();
});

test("sixty agents and thirty-seven automations stay one readable page: every list capped, the count in its heading, search over the automations", async () => {
  const base = fixtureAgents();
  const agents: Agent[] = Array.from({ length: 60 }, (_, index) => ({ ...base[index % base.length]!, instance: `${base[index % base.length]!.instance}-${index + 1}` }));
  const schedule = schedules();
  const many: AutomationList = { ...schedule, rows: Array.from({ length: 37 }, (_, index) => ({ ...schedule.rows[index % schedule.rows.length]!, id: `local/job-${index + 1}`, name: `job-${index + 1}` })) };
  const slot = await page({ agents, over: { automations: answer({ schedule: many, trigger: triggers("trigger-list-empty.json"), runs: [] }) } });
  const list = await slot.findByTestId("oats-agents-automations");
  expect(heading(list)).toBe("Automations37");
  // What failed, needs you or runs is never hidden (18 of these 37); the rest is behind "Show all 37".
  expect(within(list).getAllByTestId("oats-agents-automation")).toHaveLength(18);
  expect(within(list).queryByTestId("oats-search")).toBeNull();
  expect(within(list).getByTestId("oats-agents-automations-all").textContent).toBe("Show all 37");
  const shown = (id: string, row: string) => within(slot.getByTestId(id)).queryAllByTestId(row).length;
  expect(shown("oats-agents-working", "oats-agents-working-row")).toBeLessThanOrEqual(6);
  expect(shown("oats-agents-idle", "oats-agents-idle-row")).toBeLessThanOrEqual(4);
  expect(within(slot.getByTestId("oats-agents-problems")).getAllByTestId("oats-problem").length).toBeLessThanOrEqual(6);
  expect(within(slot.getByTestId("oats-agents-needs")).getAllByTestId("oats-needs-card").length).toBeLessThanOrEqual(6);
  // Search is over the whole list: it comes with "Show all", and narrows the list by a row's words.
  fireEvent.click(within(list).getByTestId("oats-agents-automations-all"));
  const search = within(list).getByTestId("oats-search").querySelector("input") ?? (within(list).getByTestId("oats-search") as HTMLInputElement);
  fireEvent.change(search, { target: { value: "job 37" } });
  await waitFor(() => expect(within(list).getAllByTestId("oats-agents-automation").map((row) => row.dataset.id)).toEqual(["local/job-37"]));
});

test("the setting `sample` draws built-in sample data under one line that says so; nothing is read from the machine and nothing acts", async () => {
  const slot = await page({ settings: { sample: true } });
  expect((await slot.findByTestId("oats-agents-sample")).textContent).toBe("Sample data");
  // The same sections by the same rules, with more on them than a new deployment has.
  expect(heading(slot.getByTestId("oats-agents-needs"))).toMatch(/^Needs you\d+$/);
  expect(heading(slot.getByTestId("oats-agents-automations"))).toBe("Automations24");
  expect(heading(slot.getByTestId("oats-agents-runs"))).toBe("Recent runs30");
  expect(slot.inspection.rpcCalls.filter((call) => ["automations", "snapshot", "souls", "capabilities", "teams"].includes(call.method))).toEqual([]);
  // Every button of the page's own is off: the sample is to read.
  const buttons = Array.from(slot.getByTestId("oats-agents-page").querySelectorAll<HTMLButtonElement>("button")).filter((button) => !button.dataset.testid?.endsWith("-toggle") && !button.dataset.testid?.endsWith("-all") && button.getAttribute("role") !== "tab" && button.dataset.testid !== "oats-needs-answer" && button.getAttribute("aria-haspopup") === null);
  expect(buttons.filter((button) => !button.disabled).map((button) => button.dataset.testid)).toEqual([]);
});

test("an automation that is off and could not run here anyway says why on its second line, and is no problem", async () => {
  const schedule = schedules();
  const off = { ...schedule.rows.find((row) => row.reason === "untrusted")!, id: "local/weekly-churn-brief", name: "weekly-churn-brief", enabled: false, enabledHere: false };
  const slot = await page({ over: { automations: answer({ schedule: { ...schedule, rows: [...schedule.rows, off] } }) } });
  const list = await slot.findByTestId("oats-agents-automations");
  fireEvent.click(within(list).getByTestId("oats-agents-automations-all"));
  const row = within(list).getAllByTestId("oats-agents-automation").find((each) => each.dataset.id === "local/weekly-churn-brief")!;
  expect(row.dataset.state).toBe("off");
  expect(within(row).getByTestId("oats-agents-automation-note").textContent).toBe("Off · this machine does not trust it yet");
  expect(texts(slot.getByTestId("oats-agents-problems"), "oats-problem-sentence").filter((sentence) => sentence!.startsWith("Weekly churn brief"))).toEqual([]);
});
