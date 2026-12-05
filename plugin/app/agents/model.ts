// The Agents page's rules: what it lists, in which order and in which words. The page (Page.tsx)
// draws what these functions answer and decides nothing itself. Pure: no bb, no React.
//
// The page answers ONE question, "what do my agents need from me, and what are they doing?", so:
// what waits for a person is first; a thing that cannot run or did not end well says so on ITS OWN
// row (an agent's in the agents' list, an automation's in the automations'), in one plain line; an
// automation says what it does, when, for whom, and how its last runs ended. A person's words
// everywhere: a label, never an id; a time in words, never a cron.
import type { AutomationList, AutomationRow, RunReport } from "../../contract/automations";
import { newestFirst, reportIsOf, reportState } from "../../model/automations";
import type { ReportState } from "../../model/automations";
import { cronInWords, lastRunFailed, onSummary, runTime, schedulerOn } from "../automations/words";
import { instanceDisplayName } from "../ui/words";

// ---- labels ----
/** An id as a label: its last part (`acme-oats/weekly-churn-brief` is "Weekly churn brief"), `-` and `_` as spaces, the first letter upper-cased. The id stays in the title. */
export function labelOf(id: string | null | undefined): string {
  if (typeof id !== "string") return "";
  const last = id.split("/").filter((part) => part !== "").pop() ?? "";
  return instanceDisplayName(last.replace(/_+/g, "-")) || id;
}

// ---- times ----
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (n: number): string => String(n).padStart(2, "0");
const dayOf = (at: Date): number => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
/**
 * When something happened, as a person says it: "Just now", "12 min ago", "Today 09:00",
 * "Yesterday 16:30", "3 Dec" (with the year once it is another one). Never ahead of now. Null for no time.
 */
export function whenWords(iso: string | null | undefined, now: number): string | null {
  const at = Date.parse(iso ?? "");
  if (!Number.isFinite(at)) return null;
  const past = Math.min(at, now);
  const minutes = Math.floor((now - past) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const then = new Date(past);
  const days = Math.round((dayOf(new Date(now)) - dayOf(then)) / 86_400_000);
  const clock = `${two(then.getHours())}:${two(then.getMinutes())}`;
  if (days === 0) return `Today ${clock}`;
  if (days === 1) return `Yesterday ${clock}`;
  const date = `${then.getDate()} ${MONTHS[then.getMonth()]}`;
  return then.getFullYear() === new Date(now).getFullYear() ? date : `${date} ${then.getFullYear()}`;
}
/** How long since: "12 min", "3 h", "4 d". Null for no time. */
export function ageWords(iso: string | null | undefined, now: number): string | null {
  const at = Date.parse(iso ?? "");
  if (!Number.isFinite(at)) return null;
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`;
  return `${Math.floor(minutes / (60 * 24))} d`;
}

/** What starts an automation, in words: "Mondays 08:00", "Every hour", "On pull request opened". Never the cron: one the page has no words for is "At set times" (the cron is on its own page). */
export function automationWhen(row: Pick<AutomationRow, "kind" | "cron" | "on">): string {
  if (row.kind === "schedule") return cronInWords(row.cron)?.replace(" at ", " ") ?? "At set times";
  const on = onSummary(row.on);
  if (on === null) return "On an event";
  const title = on.title.trim();
  return title === "" ? "On an event" : `On ${title.charAt(0).toLowerCase()}${title.slice(1)}`;
}

// ---- run reports ----
/** A report's result, in one word or a few. */
export const RESULT: Record<ReportState, string> = { ok: "Done", failed: "Failed", blocked: "Blocked", waiting: "Needs you", running: "Running", unreported: "Ended without a report" };
/** The mark of a report's state, as a tone of the page's one dot. */
export type Tone = "working" | "needs-you" | "failed" | "on" | "off";
export const reportTone = (state: ReportState): Tone => (state === "running" ? "working" : state === "waiting" ? "needs-you" : state === "ok" ? "on" : "failed");
/** When a report's state began: its end, else since it waits, else its start. */
export const reportAt = (report: Pick<RunReport, "startedAt" | "endedAt" | "waiting">): string => report.endedAt ?? report.waiting?.since ?? report.startedAt;
/** The newest report of each agent, by its instance. */
export function reportByInstance(reports: readonly RunReport[]): Map<string, RunReport> {
  const map = new Map<string, RunReport>();
  for (const report of newestFirst(reports)) if (report.instance !== null && !map.has(report.instance)) map.set(report.instance, report);
  return map;
}
/** What a run was of: its automation's label, or its agent's with "started by hand". */
export function runWhat(report: Pick<RunReport, "automation" | "instance">): { label: string; byHand: boolean; id: string | null } {
  const id = report.automation?.qualifiedId ?? report.automation?.id ?? null;
  if (id !== null) return { label: labelOf(id), byHand: false, id };
  return { label: labelOf(report.instance) || "A run", byHand: true, id: null };
}

// ---- automations ----
/** Every schedule and trigger of the lists that were read, in ONE list. */
export const automationRows = (lists: readonly (AutomationList | null | undefined)[]): AutomationRow[] => lists.flatMap((list) => list?.rows ?? []);

/** Why an automation that is meant to run on this machine cannot, as the end of the sentence "<Label> does not run: …"; null where nothing stops it (or it is another machine's, or off). */
export function cannotRun(row: AutomationRow): string | null {
  if (!row.enabled) return null;
  if (row.unreadable !== null) return "its file cannot be read";
  if (row.invalid !== null) return "its definition is not valid";
  if (row.reason === "untrusted") return "this machine does not trust it yet";
  if (row.reason === "owner-mismatch") return "this machine is signed in to GitHub as another account";
  if (row.reason === "host-unnamed") return "this machine has no name in OATS yet";
  if (row.reason === "other") return "OATS does not run it on this machine";
  return null;
}

/** Why an automation that is OFF could not run on this machine even if it were turned on, as the end of "Off · …"; null where nothing would stop it (or it is on, or another machine's). */
export function offWhy(row: AutomationRow): string | null {
  if (row.enabled || row.reason === "assigned-elsewhere") return null;
  return cannotRun({ ...row, enabled: true });
}

export type AutomationState = "failed" | "needs-you" | "running" | "on" | "elsewhere" | "off";
export type AutomationLine = {
  row: AutomationRow;
  label: string;
  when: string;
  /** who its last reported run was for; null: nobody is known (a dash) */
  who: string | null;
  state: AutomationState;
  tone: Tone;
  /** "Today 09:00 · Done", "2 min ago · Failed", "Needs you", "Running", "No run yet", "Off", "On another machine" */
  last: string;
  /** An automation that is off and could not run here anyway: "Off · this machine does not trust it yet", for its second line. Null: nothing to add. */
  note: string | null;
  /** What is not right with it, in one plain line, for its second line: "Does not run: …", "Last run failed: …", "Did not start: …". Null: nothing is wrong. */
  reason: string | null;
  /** Its last runs, oldest first (the newest is last, at the row's end): at most RUNS_STRIP. */
  strip: RunMark[];
};
/** One run in an automation's strip: its mark, and what a pointer over it says ("Today 09:00 · Done"). */
export type RunMark = { runId: string; state: ReportState; tone: Tone; said: string };
/** How many of its last runs an automation's row marks. */
export const RUNS_STRIP = 6;
/** A text after a colon, where there is one: "Last run failed: the export timed out". */
const withWhy = (what: string, why: string | null | undefined): string => (why === null || why === undefined || why.trim() === "" ? what : `${what}: ${why.trim()}`);
const ORDER: Record<AutomationState, number> = { failed: 0, "needs-you": 1, running: 2, on: 3, elsewhere: 4, off: 5 };
const TONE: Record<AutomationState, Tone> = { failed: "failed", "needs-you": "needs-you", running: "working", on: "on", elsewhere: "off", off: "off" };

/** One automation's line. */
export function automationLine(row: AutomationRow, reports: readonly RunReport[], now: number): AutomationLine {
  const own = newestFirst(reports.filter((each) => reportIsOf(each, row)));
  const report = own[0] ?? null;
  const reported = report === null ? null : reportState(report);
  const elsewhere = row.reason === "assigned-elsewhere";
  const off = !row.enabledHere && !elsewhere && cannotRun(row) === null;
  const kernelFailed = lastRunFailed(row);
  // The newest fact wins: a report of a run that began after the kernel's failed launch says how things are now.
  const kernelAt = Date.parse(runTime(row.lastRun) ?? "");
  const reportStarted = report === null ? Number.NaN : Date.parse(report.startedAt);
  const kernelNewer = kernelFailed && (!Number.isFinite(reportStarted) || (Number.isFinite(kernelAt) && kernelAt > reportStarted));
  const state: AutomationState =
    cannotRun(row) !== null || kernelNewer || reported === "failed" || reported === "blocked" || reported === "unreported"
      ? "failed"
      : reported === "waiting"
        ? "needs-you"
        : reported === "running" || row.running
          ? "running"
          : off
            ? "off"
            : elsewhere
              ? "elsewhere"
              : "on";
  let last: string;
  if (state === "off") last = "Off";
  else if (state === "elsewhere") last = "On another machine";
  else if (kernelNewer) last = [whenWords(runTime(row.lastRun), now), "Did not start"].filter(Boolean).join(" · ");
  else if (reported === "waiting") last = RESULT.waiting;
  else if (reported === "running" || (reported === null && row.running)) last = RESULT.running;
  else if (report !== null && reported !== null) last = [whenWords(reportAt(report), now), RESULT[reported]].filter(Boolean).join(" · ");
  else if (row.lastRun !== null) last = [whenWords(runTime(row.lastRun), now), "Started"].filter(Boolean).join(" · ");
  else last = "No run yet";
  const why = state === "off" ? offWhy(row) : null;
  const stops = cannotRun(row);
  const reason =
    stops !== null
      ? `Does not run: ${stops}`
      : kernelNewer
        ? withWhy("Did not start", row.lastRun?.error)
        : reported === "failed"
          ? withWhy("Last run failed", report?.summary)
          : reported === "blocked"
            ? withWhy("Last run was blocked", report?.summary)
            : reported === "unreported"
              ? "Last run ended without a report"
              : null;
  const strip = own
    .slice(0, RUNS_STRIP)
    .reverse()
    .map((each): RunMark => {
      const how = reportState(each);
      return { runId: each.runId, state: how, tone: reportTone(how), said: [whenWords(reportAt(each), now), RESULT[how]].filter(Boolean).join(" · ") };
    });
  return { row, label: labelOf(row.id), when: automationWhen(row), who: report?.owner ?? null, state, tone: TONE[state], last, note: why === null ? null : `Off · ${why}`, reason, strip };
}

/** The automations' list: what needs a person first (failed, needs you), then running, on, another machine's, off; each group in the lists' own order. */
export function automationLines(rows: readonly AutomationRow[], reports: readonly RunReport[], now: number): AutomationLine[] {
  return rows
    .map((row, at) => ({ line: automationLine(row, reports, now), at }))
    .sort((a, b) => ORDER[a.line.state] - ORDER[b.line.state] || a.at - b.at)
    .map((each) => each.line);
}

/** An automation that a person must look at now, or that runs now: it is never behind "Show all N". */
export const isUrgent = (line: Pick<AutomationLine, "state">): boolean => line.state === "failed" || line.state === "needs-you" || line.state === "running";
/**
 * How many automations the list shows before "Show all N": every one that failed, needs you or
 * runs (they are first in the list), then the next ones up to `most` in all.
 */
export const automationsShown = (lines: readonly Pick<AutomationLine, "state">[], most: number = AUTOMATIONS_SHOWN): number => Math.min(lines.length, Math.max(most, lines.filter(isUrgent).length));

/** Whether the host scheduler is off while something here waits on it: nothing scheduled runs. */
export function schedulerStops(lists: readonly (AutomationList | null | undefined)[]): boolean {
  const scheduler = lists.find((list) => list?.scheduler != null)?.scheduler ?? null;
  if (scheduler === null || schedulerOn(scheduler)) return false;
  return automationRows(lists).some((row) => row.enabledHere && row.runsHere);
}
/** Whether the host scheduler runs (true where the lists do not say). */
export function schedulerRuns(lists: readonly (AutomationList | null | undefined)[]): boolean {
  const scheduler = lists.find((list) => list?.scheduler != null)?.scheduler ?? null;
  return scheduler === null || schedulerOn(scheduler);
}

// ---- what is not right, on the row it is about ----
/** An agent in trouble: "lost": its session is gone and nobody stopped it; "failed": its session ended in an error; "unreachable": the kernel cannot reach it. */
export type Trouble = "lost" | "failed" | "unreachable";
const TROUBLE: Record<Trouble, string> = {
  lost: "Lost: its session ended and nobody stopped it",
  failed: "Failed: its session ended in an error",
  unreachable: "Cannot be reached",
};
/**
 * What an agent's row says where the agent is in trouble, in ONE plain line: what happened, and
 * what is known of it (the question it waited with, else the kernel's own detail).
 */
export function troubleLine(trouble: Trouble, { asked = null, detail = null }: { asked?: string | null; detail?: string | null } = {}): string {
  if (asked !== null && asked.trim() !== "") return `${TROUBLE[trouble].split(":")[0]} while it waited for an answer: ${asked.trim()}`;
  return trouble === "lost" || detail === null || detail.trim() === "" ? TROUBLE[trouble] : `${TROUBLE[trouble].split(":")[0]}: ${detail.trim()}`;
}
/** What the automations' list says over its rows while the host scheduler is off: nothing scheduled runs. */
export const SCHEDULER_OFF = "Nothing scheduled runs: the scheduler is off on this machine";

// ---- the figures over the page ----
/** One figure: a label, a number (null: not known, drawn as a dash, never as a zero), and one line of what it counts. */
export type Figure = { id: "working" | "needs" | "runs" | "failed"; label: string; value: number | null; detail: string };
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/**
 * The four figures: who works, who needs you, how many runs began today, what failed. `reports`
 * null: no capability keeps run reports, so the runs are not known.
 */
export function figuresOf({ agents, working, needing, longestWait, reports, failedAgents, failedAutomations, now }: { agents: number; working: number; needing: number; /** since when the one that waits longest waits */ longestWait: string | null; reports: readonly RunReport[] | null; failedAgents: number; failedAutomations: number; now: number }): Figure[] {
  const today = dayOf(new Date(now));
  const started = (reports ?? []).map((report) => Date.parse(report.startedAt)).filter(Number.isFinite);
  const runsToday = started.filter((at) => at >= today && at <= now).length;
  const week = started.filter((at) => now - at <= 7 * 86_400_000).length;
  const waits = ageWords(longestWait, now);
  const failed = [failedAutomations === 0 ? null : count(failedAutomations, "automation", "automations"), failedAgents === 0 ? null : count(failedAgents, "agent", "agents")].filter(Boolean);
  return [
    { id: "working", label: "Running", value: working, detail: `of ${count(agents, "agent", "agents")}` },
    { id: "needs", label: needing === 1 ? "Needs you" : "Need you", value: needing, detail: needing === 0 ? "Nothing waits for you" : waits === null ? "Waiting for an answer" : `Longest wait ${waits}` },
    { id: "runs", label: "Runs today", value: reports === null ? null : runsToday, detail: reports === null ? "No run reports" : `${week} in the last 7 days` },
    { id: "failed", label: "Failed", value: failedAgents + failedAutomations, detail: failed.length === 0 ? "Nothing failed" : failed.join(" · ") },
  ];
}

// ---- section sizes ----
export const NEEDS_SHOWN = 6;
export const AGENTS_SHOWN = 8;
export const AUTOMATIONS_SHOWN = 6;
export const RUNS_SHOWN = 6;
/** From how many automations the list has a search field. */
export const AUTOMATIONS_SEARCH_FROM = 12;
