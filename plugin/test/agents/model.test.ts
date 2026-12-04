// The Agents page's rules (app/agents/model.ts): its labels, its times in words, what an automation's
// line says, the order of the automations, what counts as a problem and how it is said, and the summary line.
import { describe, expect, it } from "vitest";
import type { AutomationRow, RunReport } from "../../contract/automations";
import { ageWords, automationLines, automationRows, automationWhen, cannotRun, labelOf, problemsOf, reportByInstance, runWhat, schedulerRuns, schedulerStops, summaryOf, whenWords } from "../../app/agents/model";
import { reports, rowOf, schedules, triggers } from "../automations/fixtures";

/** Two hours after the recording, as the Automations page's own tests have it. */
const NOW = Date.parse(schedules().scheduler!.lastTick!) + 2 * 3600e3;
const ROWS = automationRows([schedules(), triggers()]);
const row = (id: string): AutomationRow => rowOf(schedules(), id);
const local = (y: number, m: number, d: number, h = 0, min = 0): string => new Date(y, m, d, h, min).toISOString();

describe("labels", () => {
  it("an id reads as words: its last part, hyphens and underscores as spaces, the first letter upper-cased", () => {
    expect([labelOf("octolens-oats/weekly-churn-brief"), labelOf("local/daily_review"), labelOf("brief-writer-4"), labelOf("oats.okf/knowledge-harvester")]).toEqual(["Weekly churn brief", "Daily review", "Brief writer 4", "Knowledge harvester"]);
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

describe("problems", () => {
  const given = { rows: ROWS, reports: reports(), lists: [schedules(), triggers()], now: NOW };
  it("each is ONE sentence: an automation that cannot run, a run that ended badly, an agent in trouble", () => {
    const problems = problemsOf({ ...given, agents: [{ instance: "oats-expert", trouble: "lost", detail: null }, { instance: "ci-runner", trouble: "failed", detail: "session ended" }, { instance: "fine", trouble: null, detail: null }] });
    const sentences = problems.map((problem) => problem.sentence);
    expect(sentences).toContain("Oats expert was lost");
    expect(sentences).toContain("Ci runner failed");
    expect(sentences).toContain("Release check does not run: this machine does not trust it yet");
    expect(sentences).toContain("Reconcile does not run: this machine is signed in to GitHub as another account");
    expect(sentences).toContain("Proposal review ended without a report");
    expect(sentences.filter((sentence) => sentence.startsWith("Hourly check"))).toHaveLength(1);
    // The newest run of the nightly digest ended well: its older failed run is history, not a problem.
    expect(sentences.some((sentence) => sentence.startsWith("Nightly digest"))).toBe(false);
    expect(new Set(problems.map((problem) => problem.key)).size).toBe(problems.length);
    expect(problems.find((problem) => problem.sentence === "Ci runner failed")).toMatchObject({ kind: "agent", detail: "session ended" });
  });
  it("an agent that was lost while its run waited for an answer says so, with the question under it, once", () => {
    const waiting: RunReport = { runId: "r1", automation: null, owner: "Joan Reyero", instance: "brief-writer-trial", startedAt: new Date(NOW - 3600e3).toISOString(), endedAt: null, outcome: null, summary: null, waiting: { since: new Date(NOW - 3000e3).toISOString(), text: "Is the desk working for you in bb?" } };
    const problems = problemsOf({ agents: [{ instance: "brief-writer-trial", trouble: "lost", detail: null }], rows: [], reports: [waiting], lists: [], now: NOW });
    expect(problems).toEqual([{ kind: "agent", key: "agent:brief-writer-trial", instance: "brief-writer-trial", sentence: "Brief writer trial was lost while it waited for an answer", detail: "Is the desk working for you in bb?", who: "Joan Reyero" }]);
  });
  it("a run that ended badly more than a week ago is history", () => {
    const old: RunReport = { runId: "r2", automation: null, owner: null, instance: "old-one", startedAt: new Date(NOW - 9 * 86400e3).toISOString(), endedAt: new Date(NOW - 9 * 86400e3 + 60e3).toISOString(), outcome: "failed", summary: "It broke.", waiting: null };
    expect(problemsOf({ agents: [], rows: [], reports: [old], lists: [], now: NOW })).toEqual([]);
    expect(problemsOf({ agents: [], rows: [], reports: [{ ...old, startedAt: new Date(NOW - 3600e3).toISOString(), endedAt: new Date(NOW - 3000e3).toISOString() }], lists: [], now: NOW })).toMatchObject([{ kind: "run", sentence: "Old one failed", detail: "It broke." }]);
  });
  it("a scheduler that is off while something here waits on it is the first problem, said once", () => {
    const off = schedules("schedule-list-scheduler-off.json");
    expect([schedulerRuns([off]), schedulerStops([off]), schedulerRuns([schedules()]), schedulerStops([schedules()]), schedulerRuns([])]).toEqual([false, true, true, false, true]);
    const problems = problemsOf({ agents: [], rows: automationRows([off]), reports: [], lists: [off], now: NOW });
    expect(problems[0]).toEqual({ kind: "scheduler", key: "scheduler", sentence: "Nothing scheduled runs: the scheduler is off on this machine", detail: null, who: null });
    expect(problems.filter((problem) => problem.kind === "scheduler")).toHaveLength(1);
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

describe("the summary line", () => {
  it("counts what works, what needs you and what is not right; a part that counts nothing is left out", () => {
    expect(summaryOf({ working: 3, needing: 1, problems: 2 })).toBe("3 agents work · 1 needs you · 2 problems");
    expect(summaryOf({ working: 1, needing: 4, problems: 1 })).toBe("1 agent works · 4 need you · 1 problem");
    expect(summaryOf({ working: 0, needing: 0, problems: 3 })).toBe("3 problems");
    expect(summaryOf({ working: 0, needing: 0, problems: 0 })).toBe("Nothing is running");
  });
});
