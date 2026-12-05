// @vitest-environment jsdom
// The Agents page: the plugin's first page where bb's own thread list stays (the release's default). ONE page of
// the agents and the automations together: four figures, what needs you, the agents (one in trouble says so on
// its own row), the automations as one list (each with its last runs), and the recent runs. Every row opens what
// it is about; what changes something is a plain button on the row. The setting `sample` draws a sample, the
// workspace's own where its capability answers one, whose rows open the sample's own views.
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
import type { AutomationList, RunReport, SampleSpec } from "../../contract/automations";
import { BUILT_IN } from "../../app/agents/sample";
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
const heading = (section: HTMLElement) => section.querySelector("h2")!.textContent!;
const texts = (within_: HTMLElement, id: string) => Array.from(within_.querySelectorAll(`[data-testid="${id}"]`)).map((element) => element.textContent);
const SECTIONS = ["oats-agents-head", "oats-agents-needs", "oats-agents-list", "oats-agents-automations", "oats-agents-runs"];
const figures = (slot: { getByTestId(id: string): HTMLElement }) => Array.from(slot.getByTestId("oats-agents-figures").children).map((cell) => [cell.querySelector("dt")!.textContent, within(cell as HTMLElement).getByTestId("oats-agents-figure-value").textContent, within(cell as HTMLElement).getByTestId("oats-agents-figure-detail").textContent]);
const lastNavigate = (slot: { inspection: { navigateCalls: unknown[] } }) => slot.inspection.navigateCalls.at(-1) as unknown as { method: string; path?: string; threadId?: string; options?: { subPath?: string } };

test("the entry opens ONE page, Agents: four figures, then what needs you, the agents, the automations and the recent runs; no Problems section", async () => {
  const slot = await page();
  await slot.findByTestId("oats-agents-automations");
  expect(tabs(slot.container)).toEqual(["Agents:true", "Souls:false", "Capabilities:false", "Teams:false", "Machines:false"]);
  expect(slot.queryByTestId("oats-tab-automations")).toBeNull();
  expect(slot.queryByTestId("oats-home-page")).toBeNull();
  const order = SECTIONS.map((id) => slot.getByTestId(id));
  for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(SECTIONS.slice(1).map((id) => heading(slot.getByTestId(id)))).toEqual(["Needs you3", "Agents5", "Automations18", "Recent runs9"]);
  expect(figures(slot)).toEqual([["Working", "3", "of 8 agents"], ["Need you", "3", expect.stringMatching(/^Longest wait \d+ d$/)], ["Runs today", "0", "0 in the last 7 days"], ["Failed", "6", "6 automations"]]);
  expect(slot.getByTestId("oats-agents-new-agent").textContent).toBe("New agent");
  const body = slot.getByTestId("oats-agents-page");
  // What is not right is on the row it is about: there is no section of problems, and no sentence-and-button row.
  expect(Array.from(body.querySelectorAll("h2")).map((each) => each.textContent!.replace(/\d+$/, ""))).toEqual(["Needs you", "Agents", "Automations", "Recent runs"]);
  expect(body.querySelectorAll('[data-testid="oats-agents-problems"], [data-testid^="oats-problem"]')).toHaveLength(0);
  // No box in a box, no tabs inside the page, no header row of a table, no menu, and no button that only leads somewhere.
  expect(body.querySelectorAll('[role="tablist"]')).toHaveLength(1);
  expect(body.querySelectorAll("table, th, [role='switch'], [aria-haspopup], [role='menu']")).toHaveLength(0);
  expect(Array.from(body.querySelectorAll("button")).filter((button) => button.textContent === "Open" || button.textContent === "⋯")).toEqual([]);
});

test("what needs you is answered in place: the question and a reply box on the page; the row itself opens the agent's thread", async () => {
  const slot = await page();
  const needs = await slot.findByTestId("oats-agents-needs");
  const cards = within(needs).getAllByTestId("oats-needs-card");
  expect(cards).toHaveLength(3);
  expect(within(cards[0]!).getByTestId("oats-needs-name").textContent).toBe("Release 070 maintainer");
  expect(within(cards[0]!).getByTestId("oats-needs-question").textContent).toBe("Green light at 9f2e1c? Second reader done.");
  expect(cards[0]!.hasAttribute("data-row")).toBe(true);
  expect(within(cards[0]!).queryByTestId("oats-reply-text")).toBeNull();
  // "Answer" is the row's own act: it opens the reply, and leads nowhere.
  fireEvent.click(within(cards[0]!).getByTestId("oats-needs-answer"));
  expect(within(cards[0]!).getByTestId("oats-reply-text")).toBeTruthy();
  expect(slot.inspection.navigateCalls).toEqual([]);
  // A press in the reply is the field's own; one on the row's text opens the agent's thread.
  fireEvent.click(within(cards[0]!).getByTestId("oats-reply-text"));
  expect(slot.inspection.navigateCalls).toEqual([]);
  fireEvent.click(within(cards[0]!).getByTestId("oats-needs-question"));
  expect(lastNavigate(slot).method).toBe("toThread");
  expect(cards.map((card) => within(card).queryByText("Open"))).toEqual([null, null, null]);
});

test("an agent's row is its name as words and its soul as words, and the WHOLE row opens the agent's messages; its name is the same link", async () => {
  const slot = await page();
  const list = await slot.findByTestId("oats-agents-list");
  expect(texts(list, "oats-agents-name")).toEqual(["Redesign ui lead", "Desktop mockups developer", "Kernel fix developer", "Harvest knowledge helper", "Weekly digest helper"]);
  expect(texts(list, "oats-agents-facts")).toEqual(["Oats product expert", "Oats desktop developer", "Oats developer", "Knowledge harvester · Idle", "Oats expert · Stopped"]);
  const rows = within(list).getAllByTestId("oats-agents-agent");
  expect(rows.every((row) => row.hasAttribute("data-opens"))).toBe(true);
  fireEvent.click(within(rows[0]!).getByTestId("oats-agents-facts"));
  expect(lastNavigate(slot)).toMatchObject({ method: "toThread", threadId: "thr_redesign" });
  const name = within(rows[1]!).getByTestId("oats-agents-name");
  expect(["A", "BUTTON"]).toContain(name.tagName);
  fireEvent.click(name);
  expect(slot.inspection.navigateCalls).toHaveLength(2); // the name's press is its own: the row does not open a second time
});

test("an agent in trouble says so on ITS OWN row, first in the agents' list, with Start where that is the way on; the Failed figure counts it", async () => {
  const agents = fixtureAgents().map((agent) => (agent.instance === "weekly-digest-helper" ? { ...agent, sessionEnd: "lost" } : agent));
  const waiting: RunReport = { runId: "run-lost", automation: null, owner: "Joan Reyero", instance: "weekly-digest-helper", startedAt: "2026-11-21T19:00:00.000Z", endedAt: null, outcome: null, summary: null, waiting: { since: "2026-11-21T19:10:00.000Z", text: "Is the desk working for you in bb?" } };
  const slot = await page({ agents, over: { automations: answer({ runs: [waiting] }) } });
  const list = await slot.findByTestId("oats-agents-list");
  const lost = within(list).getAllByTestId("oats-agents-agent")[0]!;
  expect(lost.dataset.trouble).toBe("lost");
  expect(within(lost).getByTestId("oats-agents-name").textContent).toBe("Weekly digest helper");
  expect(within(lost).getByTestId("oats-agents-for").textContent).toBe("for Joan Reyero");
  expect(within(lost).getByTestId("oats-agents-reason").textContent).toBe("Lost while it waited for an answer: Is the desk working for you in bb?");
  // Its thread is still there, and a message there is the way on: the row opens it, and has no button.
  expect(Array.from(lost.querySelectorAll("button")).map((button) => button.textContent).filter((text) => text !== "Weekly digest helper")).toEqual([]);
  fireEvent.click(within(lost).getByTestId("oats-agents-reason"));
  expect(lastNavigate(slot).method).toBe("toThread");
  expect(figures(slot)[3]).toEqual(["Failed", "6", "5 automations · 1 agent"]);
  slot.unmount();
  resetApp();
  // With no thread to write in, Start… is the way on: a plain button on the row, which does not open the row.
  const base = fixtureAgents()[0]!;
  const onTmux: Agent = { ...base, instance: "elm-developer", home: base.home.replace(base.instance, "elm-developer"), alias: "elm-developer", backend: "tmux", threadId: null, projectId: null, waiting: null, running: false, runtimeState: null, sessionEnd: "lost" };
  const gone = await page({ agents: [...fixtureAgents(), onTmux] });
  const row = (await gone.findByTestId("oats-agents-list")).querySelector<HTMLElement>("li[data-trouble]")!;
  expect(row.dataset.instance).toBe("elm-developer");
  expect(within(row).getByTestId("oats-agents-reason").textContent).toBe("Lost: its session ended and nobody stopped it");
  expect(within(row).getByTestId("oats-agents-start").textContent).toBe("Start…");
  fireEvent.click(within(row).getByTestId("oats-agents-start"));
  expect(gone.inspection.navigateCalls).toEqual([]);
  // It is on one row: not among the ones that need you.
  expect(texts(gone.getByTestId("oats-agents-needs"), "oats-needs-name")).not.toContain("Elm developer");
});

test("the automations are ONE list, what is not right first, each saying why on its own row; a row says when in words, for whom, and its last runs", async () => {
  const slot = await page();
  const list = await slot.findByTestId("oats-agents-automations");
  let rows = within(list).getAllByTestId("oats-agents-automation");
  expect(rows).toHaveLength(8); // every one that failed, needs you or runs (8 of the 18), the rest behind "Show all 18"
  expect(rows.every((each) => ["failed", "needs-you", "running"].includes(each.dataset.state!))).toBe(true);
  const row = (id: string) => rows.find((each) => each.dataset.id === id)!;
  const said = (id: string) => ["open", "when", "for", "last"].map((part) => within(row(id)).getByTestId(`oats-agents-automation-${part}`).textContent);
  expect(said("local/daily-review")).toEqual(["Daily review", "Weekdays 09:00", "Marta", "Needs you"]);
  expect(said("local/hourly-check").slice(0, 3)).toEqual(["Hourly check", "Every hour", "—"]);
  expect(said("local/hourly-check")[3]).toMatch(/ · Did not start$/);
  // What is not right is the row's second line, in the place of what it does.
  expect(texts(list, "oats-agents-automation-reason").map((reason) => reason!.split(":")[0])).toEqual(["Did not start", "Does not run", "Does not run", "Does not run", "Does not run", "Last run ended without a report"]);
  expect(within(row("oats-real/release-check")).getByTestId("oats-agents-automation-reason").textContent).toBe("Does not run: this machine does not trust it yet");
  expect(within(row("oats-real/release-check")).queryByTestId("oats-agents-automation-what")).toBeNull();
  fireEvent.click(within(list).getByTestId("oats-agents-automations-all"));
  rows = within(list).getAllByTestId("oats-agents-automation");
  expect(rows).toHaveLength(18);
  const rank: Record<string, number> = { failed: 0, "needs-you": 1, running: 2, on: 3, elsewhere: 4, off: 5 };
  expect(rows.map((each) => rank[each.dataset.state!]!)).toEqual(rows.map((each) => rank[each.dataset.state!]!).sort((x, y) => x - y));
  // Its last runs, oldest first, as small marks before when the newest was and how it ended.
  const digest = row("oats-real/nightly-digest");
  expect(said("oats-real/nightly-digest")[3]).toMatch(/ · Done$/);
  expect(within(digest).getByTestId("oats-agents-automation-what").textContent).toBe("Write the nightly digest of what the team shipped");
  expect(within(digest).getAllByTestId("oats-agents-automation-run-mark").map((mark) => mark.dataset.state)).toEqual(["failed", "ok", "ok"]);
  expect(within(digest).getByTestId("oats-agents-automation-runs").getAttribute("aria-label")).toBe("Last 3 runs, oldest first: Failed, Done, Done");
  expect(within(digest).getAllByTestId("oats-agents-automation-run-mark").at(-1)!.getAttribute("title")).toMatch(/ · Done$/);
  expect(within(row("local/weekly-cleanup")).queryByTestId("oats-agents-automation-runs")).toBeNull();
  // No cron text, no id and no chip of a machine's state anywhere in the list.
  expect(list.textContent).not.toMatch(/\d+ \d+ \* \*|\*\/\d+|local\/|oats-real\/|Scheduler|Not trusted here|Off here|Needs attention/);
});

test("an automation's acts are plain buttons on its row, Run now and Turn off (or Turn on): no menu; a press on one does not open the row", async () => {
  const calls: unknown[] = [];
  const slot = await page({ over: { automationEnable: (input) => { calls.push(input); throw new Error("held for the test"); } } });
  const list = await slot.findByTestId("oats-agents-automations");
  fireEvent.click(within(list).getByTestId("oats-agents-automations-all"));
  const rows = within(list).getAllByTestId("oats-agents-automation");
  const row = (id: string) => rows.find((each) => each.dataset.id === id)!;
  const acts = (id: string) => Array.from(row(id).querySelectorAll('[data-testid="oats-agents-automation-acts"] button')).map((button) => button.textContent);
  expect(acts("oats-real/nightly-digest")).toEqual(["Run now", "Turn off"]);
  expect(acts("local/weekly-cleanup")).toEqual(["Turn on"]);
  expect(acts("local/pr-triage")).toEqual(["Turn off"]); // a trigger has no Run now
  expect(acts("oats-real/weekly-report")).toEqual([]); // another machine's
  expect(within(row("oats-real/nightly-digest")).getByTestId("oats-agents-automation-toggle").getAttribute("aria-label")).toBe("Turn off: Nightly digest");
  expect(list.querySelectorAll("[aria-haspopup], [role='menu'], [role='menuitem']")).toHaveLength(0);
  fireEvent.click(within(row("local/weekly-cleanup")).getByTestId("oats-agents-automation-toggle"));
  await waitFor(() => expect(calls).toEqual([{ kind: "schedule", id: "local/weekly-cleanup", enabled: true }]));
  expect(slot.inspection.navigateCalls).toEqual([]);
});

test("the WHOLE row of an automation opens its own page, which keeps the strip with Agents selected and goes back to this page", async () => {
  const slot = await page();
  const list = await slot.findByTestId("oats-agents-automations");
  const review = within(list).getAllByTestId("oats-agents-automation").find((row) => row.dataset.id === "local/daily-review")!;
  expect(review.hasAttribute("data-opens")).toBe(true);
  fireEvent.click(within(review).getByTestId("oats-agents-automation-when"));
  const call = lastNavigate(slot);
  expect([call.method, call.path]).toEqual(["toPluginPanel", "automations"]);
  expect(call.options).toEqual({ subPath: "schedules/local/daily-review" });
  // Its name is the same link, for the keyboard: a button, pressed once.
  fireEvent.click(within(review).getByTestId("oats-agents-automation-open"));
  expect(slot.inspection.navigateCalls).toHaveLength(2);
  slot.unmount();
  resetApp();
  const detail = await page({ panel: "automations", subPath: call.options!.subPath! });
  await detail.findByTestId("oats-automations-page");
  await waitFor(() => expect(tabs(detail.container)).toEqual(["Agents:true", "Souls:false", "Capabilities:false", "Teams:false", "Machines:false"]));
  detail.unmount();
  resetApp();
  // The automations' route with no row is this page: there is no second list.
  const bare = await page({ panel: "automations" });
  await bare.findByTestId("oats-agents-page");
  expect(bare.queryByTestId("oats-automations-page")).toBeNull();
});

test("a scheduler that is off is said once, over the automations it stops, with its act; and no chip", async () => {
  const slot = await page({ over: { automations: answer({ schedule: schedules("schedule-list-scheduler-off.json") }) } });
  const list = await slot.findByTestId("oats-agents-automations");
  const notice = within(list).getByTestId("oats-agents-scheduler-off");
  expect(notice.querySelector("p")!.textContent).toBe("Nothing scheduled runs: the scheduler is off on this machine");
  expect(Array.from(notice.querySelectorAll("button")).map((button) => button.textContent)).toEqual(["Enable scheduler"]);
  expect(slot.queryByTestId("oats-scheduler-chip")).toBeNull();
});

test("the recent runs are open: the newest six, each what ran, for whom, what it said, when and how it ended; a run's row opens its agent's thread, else its automation", async () => {
  const slot = await page();
  const runs = await slot.findByTestId("oats-agents-runs");
  let rows = within(runs).getAllByTestId("oats-agents-run");
  expect(rows).toHaveLength(6);
  expect(within(rows[0]!).getByTestId("oats-agents-run-what").textContent).toBe("Pr triage");
  expect(within(rows[0]!).getByTestId("oats-agents-run-for").textContent).toBe("for Ana");
  expect(within(rows[0]!).getByTestId("oats-agents-run-said").textContent).toBe("Reading the pull request.");
  expect(within(rows[0]!).getByTestId("oats-agents-run-facts").textContent).toMatch(/ · Running$/);
  // No agent of the roster ran these: each opens the automation it is a run of.
  expect(rows.every((each) => each.hasAttribute("data-opens"))).toBe(true);
  fireEvent.click(within(rows[2]!).getByTestId("oats-agents-run-facts"));
  expect(lastNavigate(slot)).toMatchObject({ method: "toPluginPanel", path: "automations", options: { subPath: "schedules/oats-real/nightly-digest" } });
  fireEvent.click(within(runs).getByTestId("oats-agents-runs-all"));
  rows = within(runs).getAllByTestId("oats-agents-run");
  expect(rows).toHaveLength(9);
  expect(texts(runs, "oats-agents-run-facts").map((fact) => fact!.split(" · ")[1])).toEqual(["Running", "Needs you", "Done", "Ended without a report", "Blocked", "Done", "Failed", "Done", "Done"]);
  slot.unmount();
  resetApp();
  // A run of an agent the roster lists opens that agent's thread.
  const mine: RunReport = { runId: "run-mine", automation: null, owner: "Ana", instance: "redesign-ui-lead", startedAt: "2026-11-21T19:00:00.000Z", endedAt: "2026-11-21T19:20:00.000Z", outcome: "ok", summary: "Done.", waiting: null };
  const second = await page({ over: { automations: answer({ runs: [mine] }) } });
  const row = within(await second.findByTestId("oats-agents-runs")).getByTestId("oats-agents-run");
  expect(row.textContent).toContain("started by hand");
  fireEvent.click(row);
  expect(lastNavigate(second)).toMatchObject({ method: "toThread", threadId: "thr_redesign" });
});

test("with no capability that reports runs there is no Recent runs, the runs of today are a dash, and a row's last run is the kernel's own word", async () => {
  const slot = await page({ over: { automations: answer({ runs: null }) } });
  const list = await slot.findByTestId("oats-agents-automations");
  expect(slot.queryByTestId("oats-agents-runs")).toBeNull();
  expect(figures(slot)[2]).toEqual(["Runs today", "—", "No run reports"]);
  fireEvent.click(within(list).getByTestId("oats-agents-automations-all"));
  const digest = within(list).getAllByTestId("oats-agents-automation").find((row) => row.dataset.id === "oats-real/nightly-digest")!;
  expect(within(digest).getByTestId("oats-agents-automation-for").textContent).toBe("—");
  expect(within(digest).queryByTestId("oats-agents-automation-runs")).toBeNull();
});

test("the setting `pages` still decides: without `automations` the page is the agents alone, without `home` the automations alone", async () => {
  const agentsOnly = await page({ settings: { pages: "home, souls" } });
  await agentsOnly.findByTestId("oats-agents-list");
  expect(tabs(agentsOnly.container)).toEqual(["Agents:true", "Souls:false"]);
  expect(agentsOnly.inspection.rpcCalls.some((call) => call.method === "automations")).toBe(false);
  for (const id of ["oats-agents-automations", "oats-agents-runs"]) expect(agentsOnly.queryByTestId(id)).toBeNull();
  expect(figures(agentsOnly).map((figure) => figure.slice(0, 2))).toEqual([["Working", "3"], ["Need you", "3"], ["Runs today", "—"], ["Failed", "0"]]);
  agentsOnly.unmount();
  resetApp();
  const automationsOnly = await page({ settings: { pages: "automations, teams" } });
  await automationsOnly.findByTestId("oats-agents-automations");
  expect(tabs(automationsOnly.container)).toEqual(["Agents:true", "Teams:false"]);
  for (const id of ["oats-agents-needs", "oats-agents-list", "oats-agents-new-agent"]) expect(automationsOnly.queryByTestId(id)).toBeNull();
  expect(figures(automationsOnly).map((figure) => figure[0])).toEqual(["Runs today", "Failed"]);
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
  expect(slot.getByTestId("oats-agents-list")).toBeTruthy();
  expect(slot.queryByTestId("oats-agents-automations")).toBeNull();
  fail = false;
  fireEvent.click(slot.getByTestId("oats-agents-automations-retry"));
  await slot.findByTestId("oats-agents-automations");
  expect(slot.queryByTestId("oats-agents-automations-failed")).toBeNull();
});

test("a workspace with nothing says so in two short lines and offers New agent", async () => {
  const slot = await page({ agents: [], over: { automations: answer({ schedule: schedules("schedule-list-empty.json"), trigger: triggers("trigger-list-empty.json"), runs: [] }) } });
  await waitFor(() => expect(slot.getByTestId("oats-agents-page").textContent).toContain("No automation yet."));
  expect(figures(slot)).toEqual([["Working", "0", "of 0 agents"], ["Need you", "0", "Nothing waits for you"], ["Runs today", "0", "0 in the last 7 days"], ["Failed", "0", "Nothing failed"]]);
  expect(slot.getByTestId("oats-agents-page").textContent).toContain("No agents yet.");
  for (const id of ["oats-agents-needs", "oats-agents-list", "oats-agents-runs"]) expect(slot.queryByTestId(id)).toBeNull();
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
  // Who works is never hidden; who is at rest is behind "Show all N".
  const agentsList = slot.getByTestId("oats-agents-list");
  const shownAgents = within(agentsList).getAllByTestId("oats-agents-agent").length;
  expect(shownAgents).toBeLessThan(Number(heading(agentsList).replace("Agents", "")));
  expect(within(agentsList).getByTestId("oats-agents-list-all").textContent).toMatch(/^Show all \d+$/);
  expect(within(slot.getByTestId("oats-agents-needs")).getAllByTestId("oats-needs-card").length).toBeLessThanOrEqual(6);
  // Search is over the whole list: it comes with "Show all", and narrows the list by a row's words.
  fireEvent.click(within(list).getByTestId("oats-agents-automations-all"));
  const search = within(list).getByTestId("oats-search").querySelector("input") ?? (within(list).getByTestId("oats-search") as HTMLInputElement);
  fireEvent.change(search, { target: { value: "job 37" } });
  await waitFor(() => expect(within(list).getAllByTestId("oats-agents-automation").map((row) => row.dataset.id)).toEqual(["local/job-37"]));
});

test("an automation that is off and could not run here anyway says why on its second line, and is not counted as failed", async () => {
  const schedule = schedules();
  const off = { ...schedule.rows.find((row) => row.reason === "untrusted")!, id: "local/weekly-churn-brief", name: "weekly-churn-brief", enabled: false, enabledHere: false };
  const slot = await page({ over: { automations: answer({ schedule: { ...schedule, rows: [...schedule.rows, off] } }) } });
  const list = await slot.findByTestId("oats-agents-automations");
  fireEvent.click(within(list).getByTestId("oats-agents-automations-all"));
  const row = within(list).getAllByTestId("oats-agents-automation").find((each) => each.dataset.id === "local/weekly-churn-brief")!;
  expect(row.dataset.state).toBe("off");
  expect(within(row).getByTestId("oats-agents-automation-note").textContent).toBe("Off · this machine does not trust it yet");
  expect(within(row).queryByTestId("oats-agents-automation-reason")).toBeNull();
  expect(figures(slot)[3]).toEqual(["Failed", "6", "6 automations"]);
});

// ---- the sample ----
/** A workspace's own sample, as its capability answers it: small, and not the built-in one. */
const OWN: SampleSpec = {
  agents: [
    { name: "desk-brief-writer", role: "brief-writer", state: "needs-you", startedMinutesAgo: 30, asks: { text: "Which week should the brief cover?", minutesAgo: 10 }, messages: [{ kind: "task", minutesAgo: 30, text: "Write the weekly brief." }, { kind: "note", minutesAgo: 20, text: "Read the notes of the week." }] },
    { name: "desk-reviewer", role: "code-reviewer", state: "lost", startedMinutesAgo: 600, asks: null, messages: [] },
  ],
  automations: [
    { name: "weekly-desk-brief", what: "The brief of the week", cron: "0 8 * * 1", events: [], role: "brief-writer", for: "Joan", off: false, untrusted: false, runs: [{ outcome: "waiting", minutesAgo: 30, summary: "Which week should the brief cover?", agent: "desk-brief-writer", messages: [] }, { outcome: "ok", minutesAgo: 60 * 24 * 7, summary: "Brief of last week.", agent: null, messages: [] }] },
    { name: "review-on-open", what: "Reviews a pull request", cron: null, events: ["opened"], role: "code-reviewer", for: null, off: true, untrusted: false, runs: [] },
  ],
  runs: [{ agent: "desk-reviewer", for: "Igor", outcome: "failed", minutesAgo: 590, summary: "The review stopped half way.", messages: [] }],
};

test("the setting `sample` draws the built-in sample under one line that says so, where no capability is named: the same sections, and nothing acts", async () => {
  const slot = await page({ settings: { sample: true } });
  expect((await slot.findByTestId("oats-agents-sample")).textContent).toBe("Sample data");
  expect(heading(slot.getByTestId("oats-agents-needs"))).toMatch(/^Needs you\d+$/);
  expect(heading(slot.getByTestId("oats-agents-automations"))).toBe(`Automations${BUILT_IN.automations.length}`);
  expect(heading(slot.getByTestId("oats-agents-runs"))).toBe(`Recent runs${BUILT_IN.automations.reduce((n, each) => n + each.runs.length, 0) + BUILT_IN.runs.length}`);
  // Nothing of the deployment is read: only whether the workspace has a sample of its own.
  expect(slot.inspection.rpcCalls.filter((call) => ["automations", "snapshot", "souls", "capabilities", "teams"].includes(call.method))).toEqual([]);
  expect(slot.inspection.rpcCalls.filter((call) => call.method === "automationsSample")).toHaveLength(1);
  // An agent in trouble and an automation that failed say so on their own rows here too.
  expect(texts(slot.getByTestId("oats-agents-list"), "oats-agents-reason")).toEqual(["Failed: session ended", "Lost: its session ended and nobody stopped it"]);
  expect(texts(slot.getByTestId("oats-agents-automations"), "oats-agents-automation-reason")).toContain("Last run failed: The payments export timed out after 10 minutes.");
  // Every button that would change something is off; what is left only opens, unfolds or shows more.
  const acting = Array.from(slot.getByTestId("oats-agents-page").querySelectorAll<HTMLButtonElement>("button")).filter((button) => !button.disabled && button.getAttribute("role") !== "tab");
  const only = new Set(["oats-agents-name", "oats-needs-name", "oats-agents-automation-open", "oats-agents-run-what", "oats-needs-answer", "oats-agents-automations-all", "oats-agents-runs-all", "oats-agents-list-all", "oats-agents-needs-all"]);
  expect(acting.map((button) => button.dataset.testid).filter((id) => !only.has(id ?? ""))).toEqual([]);
  expect(slot.getByTestId("oats-agents-new-agent")).toHaveProperty("disabled", true);
});

test("where the setting `reports` names a capability that answers a sample, THAT sample is drawn; one that cannot be read falls back to the built-in one", async () => {
  const own = await page({ settings: { sample: true }, over: { automationsSample: () => ({ ok: true as const, sample: OWN }) } });
  expect((await own.findByTestId("oats-agents-sample")).textContent).toBe("Sample data of this workspace");
  expect(texts(own.getByTestId("oats-agents-automations"), "oats-agents-automation-open")).toEqual(["Weekly desk brief", "Review on open"]);
  expect(texts(own.getByTestId("oats-agents-needs"), "oats-needs-name")).toEqual(["Desk brief writer"]);
  expect(texts(own.getByTestId("oats-agents-list"), "oats-agents-name")).toEqual(["Desk reviewer"]);
  expect(figures(own).map((figure) => figure.slice(0, 2))).toEqual([["Working", "0"], ["Needs you", "1"], ["Runs today", expect.any(String)], ["Failed", "1"]]);
  own.unmount();
  resetApp();
  for (const answerOf of [() => ({ ok: false as const, code: "OATS_BAD_ANSWER", message: "not a sample" }), () => { throw new Error("no answer"); }]) {
    const fallen = await page({ settings: { sample: true }, over: { automationsSample: answerOf } });
    expect((await fallen.findByTestId("oats-agents-sample")).textContent).toBe("Sample data");
    expect(heading(fallen.getByTestId("oats-agents-automations"))).toBe(`Automations${BUILT_IN.automations.length}`);
    fallen.unmount();
    resetApp();
  }
});

test("on the sample every row opens the sample's own view: an agent its messages, an automation its page with its runs, a run its transcript; nothing there acts", async () => {
  const over = { automationsSample: () => ({ ok: true as const, sample: OWN }) };
  const slot = await page({ settings: { sample: true }, over });
  await slot.findByTestId("oats-agents-sample");
  const opened = (press: HTMLElement) => {
    fireEvent.click(press);
    const call = lastNavigate(slot);
    expect([call.method, call.path]).toEqual(["toPluginPanel", "home"]);
    return call.options!.subPath!;
  };
  const agentPath = opened(within(slot.getByTestId("oats-agents-needs")).getByTestId("oats-needs-card"));
  const lostPath = opened(within(slot.getByTestId("oats-agents-list")).getByTestId("oats-agents-agent"));
  const automationPath = opened(within(slot.getByTestId("oats-agents-automations")).getAllByTestId("oats-agents-automation")[0]!);
  const runPath = opened(within(slot.getByTestId("oats-agents-runs")).getAllByTestId("oats-agents-run").find((row) => row.textContent!.includes("Brief of last week."))!);
  expect([agentPath, lostPath, automationPath, runPath]).toEqual(["sample/agent/desk-brief-writer", "sample/agent/desk-reviewer", "sample/automation/weekly-desk-brief", "sample/run/weekly-desk-brief-1"]);
  slot.unmount();
  resetApp();

  // An agent: its name, one line of facts, and its messages in their order, the question it asks last.
  const agent = await page({ settings: { sample: true }, over, panel: "home", subPath: agentPath });
  const view = await agent.findByTestId("oats-sample-agent");
  expect(within(view).getByTestId("oats-sample-title").textContent).toBe("Desk brief writer");
  expect(within(view).getByTestId("oats-sample-facts").textContent).toMatch(/Brief writer · for Joan · started 30 min ago$/);
  expect(within(view).getAllByTestId("oats-sample-message").map((message) => [message.dataset.kind, message.querySelector("p")!.textContent])).toEqual([["task", "Write the weekly brief."], ["note", "Read the notes of the week."], ["question", "Which week should the brief cover?"]]);
  expect(within(view).getByTestId("oats-sample-no-acts").textContent).toBe("Sample data: nothing here is sent or run.");
  expect(view.querySelectorAll("textarea, input")).toHaveLength(0);
  fireEvent.click(within(view).getByTestId("oats-sample-back"));
  expect(lastNavigate(agent)).toMatchObject({ method: "toPluginPanel", path: "home" });
  expect(tabs(agent.container)[0]).toBe("Agents:true");
  agent.unmount();
  resetApp();

  // An automation: what it does, when, for whom, its acts (off), and its runs, each of which opens.
  const automation = await page({ settings: { sample: true }, over, panel: "home", subPath: automationPath });
  const page_ = await automation.findByTestId("oats-sample-automation");
  expect(within(page_).getByTestId("oats-sample-title").textContent).toBe("Weekly desk brief");
  expect(within(page_).getByTestId("oats-sample-facts").textContent).toBe("Mondays 08:00 · for Joan · Brief writer · Needs you");
  expect([within(page_).getByTestId("oats-sample-run-now"), within(page_).getByTestId("oats-sample-toggle")].map((button) => [button.textContent, (button as HTMLButtonElement).disabled])).toEqual([["Run now", true], ["Turn off", true]]);
  const runs = within(page_).getAllByTestId("oats-sample-run");
  expect(runs.map((run) => run.dataset.state)).toEqual(["waiting", "ok"]);
  fireEvent.click(runs[1]!);
  expect(lastNavigate(automation).options).toEqual({ subPath: runPath });
  automation.unmount();
  resetApp();

  // A run: how it ended, for whom, and its transcript (here made of what is known: the task and the result); back leads to its automation.
  const run = await page({ settings: { sample: true }, over, panel: "home", subPath: runPath });
  const transcript = await run.findByTestId("oats-sample-run-view");
  expect(within(transcript).getByTestId("oats-sample-facts").textContent).toMatch(/^Done · .* · for Joan$/);
  expect(within(transcript).getAllByTestId("oats-sample-message").map((message) => [message.dataset.kind, message.querySelector("p")!.textContent])).toEqual([["task", "The brief of the week"], ["result", "Brief of last week."]]);
  expect(within(transcript).getByTestId("oats-sample-back").textContent).toBe("‹Weekly desk brief");
  fireEvent.click(within(transcript).getByTestId("oats-sample-back"));
  expect(lastNavigate(run).options).toEqual({ subPath: automationPath });
  run.unmount();
  resetApp();

  // A name the sample does not have says so, and leads back.
  const missing = await page({ settings: { sample: true }, over, panel: "home", subPath: "sample/agent/nobody" });
  expect((await missing.findByTestId("oats-sample-title")).textContent).toBe("Not in the sample");
});
