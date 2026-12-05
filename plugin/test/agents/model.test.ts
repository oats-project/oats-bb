// The Agents page's rules (app/agents/model.ts): its labels, its times in words, what an automation's
// line says, the order of the automations, what a row says where something is not right, an automation's strip of runs, and the figures over the page.
import { describe, expect, it } from "vitest";
import type { AutomationRow, RunReport } from "../../contract/automations";
import { ageWords, automationLines, automationRows, automationWhen, cannotRun, figuresOf, labelOf, reportByInstance, RUNS_STRIP, runWhat, SCHEDULER_OFF, schedulerRuns, schedulerStops, troubleLine, whenWords } from "../../app/agents/model";
import { reports, rowOf, schedules, triggers } from "../automations/fixtures";

/** Two hours after the recording, as the Automations page's own tests have it. */
const NOW = Date.parse(schedules().scheduler!.lastTick!) + 2 * 3600e3;
const ROWS = automationRows([schedules(), triggers()]);
const row = (id: string): AutomationRow => rowOf(schedules(), id);
const local = (y: number, m: number, d: number, h = 0, min = 0): string => new Date(y, m, d, h, min).toISOString();

describe("labels", () => {
  it("an id reads as words: its last part, hyphens and underscores as spaces, the first letter upper-cased", () => {
    expect([labelOf("acme-oats/weekly-churn-brief"), labelOf("local/daily_review"), labelOf("brief-writer-4"), labelOf("oats.okf/knowledge-harvester")]).toEqual(["Weekly churn brief", "Daily review", "Brief writer 4", "Knowledge harvester"]);
    expect([labelOf(null), labelOf("")]).toEqual(["", ""]);
  });
  it("a run is named for its automation, or for its agent with `started by hand`", () => {
    const all = reports();
    expect(runWhat(all.find((report) => report.instance === "digest-writer-b")!)).toEqual({ label: "Nightly digest", byHand: false, id: "oats-real/nightly-digest" });
    expect(runWhat(all.find((report) => report.instance === "brief-writer-by-hand")!)).toEqual({ label: "Brief writer by hand", byHand: true, id: null });
  });
});

describe("times in words", () => {
  const now = new Date(2026, 10, 21, 22, 40).getTime();
  it("a past time is said as a person says it, and is never ahead of now", () => {
    expect(whenWords(new Date(now - 20_000).toISOString(), now)).toBe("Just now");
    expect(whenWords(new Date(now - 12 * 60_000).toISOString(), now)).toBe("12 min ago");
    expect(whenWords(local(2026, 10, 21, 9, 0), now)).toBe("Today 09:00");
    expect(whenWords(local(2026, 10, 20, 16, 30), now)).toBe("Yesterday 16:30");
    expect(whenWords(local(2026, 10, 3, 8, 0), now)).toBe("3 Nov");
    expect(whenWords(local(2025, 11, 31, 8, 0), now)).toBe("31 Dec 2025");
    expect(whenWords(new Date(now + 5 * 60_000).toISOString(), now)).toBe("Just now");
    expect([whenWords(null, now), whenWords("not a time", now)]).toEqual([null, null]);
  });
  it("an age is short: minutes, hours, days", () => {
    expect([ageWords(new Date(now - 10_000).toISOString(), now), ageWords(new Date(now - 12 * 60_000).toISOString(), now), ageWords(new Date(now - 3 * 3600e3).toISOString(), now), ageWords(new Date(now - 4 * 86400e3).toISOString(), now), ageWords(null, now)]).toEqual(["now", "12 min", "3 h", "4 d", null]);
  });
});

describe("when an automation runs", () => {
  it("a schedule's cron is words, never the cron: one with no words is `At set times`", () => {
    expect(automationWhen(row("local/daily-review"))).toBe("Weekdays 09:00");
    expect(automationWhen(row("local/hourly-check"))).toBe("Every hour");
    expect(automationWhen(row("local/status-check"))).toBe("Every 15 minutes");
    expect(automationWhen(row("oats-real/weekly-report"))).toBe("Mondays 09:00");
    expect(automationWhen({ kind: "schedule", cron: "5 4 1 * *", on: null })).toBe("At set times");
  });
  it("a trigger says the event it waits for", () => {
    for (const trigger of triggers().rows) expect(automationWhen(trigger)).toMatch(/^On [a-z]/);
    expect(automationWhen({ kind: "trigger", cron: null, on: null })).toBe("On an event");
  });
});

describe("an automation that cannot run", () => {
  it("says why as the end of one sentence; one that is off, or another machine's, is no problem", () => {
    expect(cannotRun(row("oats-real/release-check"))).toBe("this machine does not trust it yet");
    expect(cannotRun(row("oats-real/reconcile"))).toBe("this machine is signed in to GitHub as another account");
    expect(cannotRun(row("oats-real/weekly-report"))).toBeNull();
    expect(cannotRun(row("local/weekly-cleanup"))).toBeNull();
    expect(cannotRun(row("local/daily-review"))).toBeNull();
    expect(cannotRun({ ...row("oats-real/release-check"), enabled: false })).toBeNull();
  });
});

describe("the automations' list", () => {
  const lines = automationLines(ROWS, reports(), NOW);
  const of = (id: string) => lines.find((line) => line.row.id === id)!;
  it("is ONE list of every schedule and trigger, what needs a person first: failed, needs you, running, on, another machine's, off", () => {
    expect(lines).toHaveLength(ROWS.length);
    const rank = { failed: 0, "needs-you": 1, running: 2, on: 3, elsewhere: 4, off: 5 };
    const ranks = lines.map((line) => rank[line.state]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(new Set(lines.map((line) => line.state)).has("failed")).toBe(true);
  });
  it("a line says its label, when it runs, for whom its last reported run was, and how that run ended", () => {
    expect(of("oats-real/nightly-digest")).toMatchObject({ label: "Nightly digest", when: "Daily 07:00", who: "Jonathan", state: "on", tone: "on" });
    expect(of("oats-real/nightly-digest").last).toMatch(/ · Done$/);
    expect(of("local/daily-review")).toMatchObject({ label: "Daily review", who: "Marta", state: "needs-you", last: "Needs you" });
    expect(of("local/weekly-cleanup")).toMatchObject({ state: "off", last: "Off", who: null });
    expect(of("oats-real/weekly-report")).toMatchObject({ state: "elsewhere", last: "On another machine" });
    expect(of("oats-real/release-check")).toMatchObject({ state: "failed", tone: "failed" });
    expect(of("local/hourly-check").state).toBe("failed");
  });
  it("with no reports a line reads the kernel's own facts: started, did not start, no run yet", () => {
    const bare = automationLines(ROWS, [], NOW);
    const bareOf = (id: string) => bare.find((line) => line.row.id === id)!;
    expect(bareOf("local/hourly-check").last).toMatch(/Did not start$/);
    expect(bareOf("local/notes-checkpoint").last).toMatch(/ · Started$/);
    expect(bareOf("oats-real/nightly-digest")).toMatchObject({ last: "No run yet", who: null, state: "on" });
  });
});

describe("what is not right is said on the row it is about", () => {
  const lines = automationLines(ROWS, reports(), NOW);
  const reasonOf = (label: string) => lines.find((line) => line.label === label)!.reason;
  it("an automation's row says why it does not run, that its last run did not start, or how it ended badly; one that is fine says nothing", () => {
    expect(reasonOf("Release check")).toBe("Does not run: this machine does not trust it yet");
    expect(reasonOf("Reconcile")).toBe("Does not run: this machine is signed in to GitHub as another account");
    expect(reasonOf("Hourly check")).toMatch(/^Did not start/);
    expect(reasonOf("Proposal review")).toBe("Last run ended without a report");
    // The newest run of the nightly digest ended well: its older failed run is history, on its strip.
    expect(reasonOf("Nightly digest")).toBeNull();
    expect(lines.filter((line) => line.state === "failed").every((line) => line.reason !== null)).toBe(true);
    expect(lines.filter((line) => line.state !== "failed").every((line) => line.reason === null)).toBe(true);
  });
  it("a failed run's own words follow the colon", () => {
    const failed: RunReport = { runId: "r9", automation: { kind: "schedule", id: "nightly-digest", qualifiedId: "oats-real/nightly-digest" }, owner: null, instance: null, startedAt: new Date(NOW - 60e3).toISOString(), endedAt: new Date(NOW - 30e3).toISOString(), outcome: "failed", summary: "The export timed out.", waiting: null };
    const line = automationLines(ROWS, [failed], NOW).find((each) => each.row.id === "oats-real/nightly-digest")!;
    expect([line.state, line.reason]).toEqual(["failed", "Last run failed: The export timed out."]);
    expect(automationLines(ROWS, [{ ...failed, outcome: "blocked", summary: null }], NOW).find((each) => each.row.id === "oats-real/nightly-digest")!.reason).toBe("Last run was blocked");
  });
  it("an agent in trouble says what happened in one line, with what is known of it", () => {
    expect(troubleLine("lost")).toBe("Lost: its session ended and nobody stopped it");
    expect(troubleLine("failed")).toBe("Failed: its session ended in an error");
    expect(troubleLine("failed", { detail: "session ended" })).toBe("Failed: session ended");
    expect(troubleLine("unreachable")).toBe("Cannot be reached");
    expect(troubleLine("lost", { asked: "Is the desk working for you in bb?" })).toBe("Lost while it waited for an answer: Is the desk working for you in bb?");
  });
  it("a scheduler that is off while something here waits on it is said over the automations, in one sentence", () => {
    const off = schedules("schedule-list-scheduler-off.json");
    expect([schedulerRuns([off]), schedulerStops([off]), schedulerRuns([schedules()]), schedulerStops([schedules()]), schedulerRuns([])]).toEqual([false, true, true, false, true]);
    expect(SCHEDULER_OFF).toBe("Nothing scheduled runs: the scheduler is off on this machine");
  });
});

describe("an automation's strip of runs", () => {
  it("is its last runs, oldest first, at most six, each with when it was and how it ended", () => {
    const at = (minutes: number) => new Date(NOW - minutes * 60e3).toISOString();
    const made: RunReport[] = Array.from({ length: 8 }, (_, index) => ({ runId: `s${index}`, automation: { kind: "schedule" as const, id: "nightly-digest", qualifiedId: "oats-real/nightly-digest" }, owner: null, instance: null, startedAt: at(10 + index * 10), endedAt: at(8 + index * 10), outcome: index === 2 ? ("failed" as const) : ("ok" as const), summary: null, waiting: null }));
    const line = automationLines(ROWS, made, NOW).find((each) => each.row.id === "oats-real/nightly-digest")!;
    expect(RUNS_STRIP).toBe(6);
    expect(line.strip.map((mark) => mark.runId)).toEqual(["s5", "s4", "s3", "s2", "s1", "s0"]);
    expect(line.strip.map((mark) => mark.state)).toEqual(["ok", "ok", "ok", "failed", "ok", "ok"]);
    expect(line.strip.at(-1)!.said).toBe("8 min ago · Done");
    expect(automationLines(ROWS, [], NOW).every((each) => each.strip.length === 0)).toBe(true);
  });
});

describe("who an agent works for", () => {
  it("is the owner of the newest report of its instance", () => {
    const byInstance = reportByInstance(reports());
    expect(byInstance.get("digest-writer-b")?.owner).toBe("Jonathan");
    expect(byInstance.get("hourly-check-a")?.owner).toBeNull();
    expect(byInstance.has("nobody")).toBe(false);
  });
});

describe("the figures over the page", () => {
  const given = { agents: 9, working: 3, needing: 2, longestWait: new Date(NOW - 3 * 3600e3).toISOString(), reports: reports(), failedAgents: 1, failedAutomations: 2, now: NOW };
  it("are four: who works, who needs you, the runs of today, what failed; each with one line of what it counts", () => {
    const figures = figuresOf(given);
    expect(figures.map((figure) => figure.label)).toEqual(["Running", "Need you", "Runs today", "Failed"]);
    expect(figures.map((figure) => figure.value)).toEqual([3, 2, expect.any(Number), 3]);
    expect(figures.map((figure) => figure.detail)).toEqual(["of 9 agents", "Longest wait 3 h", expect.stringMatching(/^\d+ in the last 7 days$/), "2 automations · 1 agent"]);
  });
  it("say so in words where they count nothing, and never a zero for what is not known", () => {
    const figures = figuresOf({ ...given, agents: 1, working: 0, needing: 0, longestWait: null, reports: null, failedAgents: 0, failedAutomations: 0 });
    expect(figures.map((figure) => [figure.label, figure.value, figure.detail])).toEqual([["Running", 0, "of 1 agent"], ["Need you", 0, "Nothing waits for you"], ["Runs today", null, "No run reports"], ["Failed", 0, "Nothing failed"]]);
    expect(figuresOf({ ...given, needing: 1 })[1]!.label).toBe("Needs you");
  });
  it("count a run as today's from the day's first minute, by this machine's clock", () => {
    const run = (startedAt: string): RunReport => ({ runId: startedAt, automation: null, owner: null, instance: null, startedAt, endedAt: null, outcome: null, summary: null, waiting: null });
    const now = new Date(2026, 11, 5, 12, 0).getTime();
    const figures = figuresOf({ ...given, now, reports: [run(local(2026, 11, 5, 0, 1)), run(local(2026, 11, 5, 11, 0)), run(local(2026, 11, 4, 23, 59)), run(local(2026, 10, 20))] });
    expect([figures[2]!.value, figures[2]!.detail]).toEqual([2, "3 in the last 7 days"]);
  });
});
