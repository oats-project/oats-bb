// The Agents page's rules: what it lists, in which order and in which words. The page (Page.tsx)
// draws what these functions answer and decides nothing itself. Pure: no bb, no React.
//
// The page answers ONE question, "what do my agents need from me, and what are they doing?", so:
// what waits for a person is first; a thing that cannot run or did not end well is said once, as a
// sentence, under Problems; an automation says what it does, when, for whom and how its last run
// ended. A person's words everywhere: a label, never an id; a time in words, never a cron.
import type { AutomationList, AutomationRow, RunReport } from "../../contract/automations";
import { newestFirst, reportIsOf, reportState } from "../../model/automations";
import type { ReportState } from "../../model/automations";
import { cronInWords, lastRunFailed, onSummary, runTime, schedulerOn } from "../automations/words";
import { instanceDisplayName } from "../ui/words";

// ---- labels ----
/** An id as a label: its last part (`octolens-oats/weekly-churn-brief` is "Weekly churn brief"), `-` and `_` as spaces, the first letter upper-cased. The id stays in the title. */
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
};
const ORDER: Record<AutomationState, number> = { failed: 0, "needs-you": 1, running: 2, on: 3, elsewhere: 4, off: 5 };
const TONE: Record<AutomationState, Tone> = { failed: "failed", "needs-you": "needs-you", running: "working", on: "on", elsewhere: "off", off: "off" };

/** One automation's line. */
export function automationLine(row: AutomationRow, reports: readonly RunReport[], now: number): AutomationLine {
  const report = newestFirst(reports.filter((each) => reportIsOf(each, row)))[0] ?? null;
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
  return { row, label: labelOf(row.id), when: automationWhen(row), who: report?.owner ?? null, state, tone: TONE[state], last, note: why === null ? null : `Off · ${why}` };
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

// ---- problems ----
/** One thing that is not right, as ONE sentence, and the one act that helps where there is one. */
export type Problem =
  | { kind: "agent"; key: string; instance: string; sentence: string; detail: string | null; who: string | null }
  | { kind: "run"; key: string; instance: string | null; automation: AutomationRow | null; sentence: string; detail: string | null; who: string | null }
  | { kind: "automation"; key: string; automation: AutomationRow; sentence: string; detail: string | null; who: null }
  | { kind: "scheduler"; key: "scheduler"; sentence: string; detail: null; who: null };

/** An agent the page lists, as the rules here read it. */
export type Listed = { instance: string; /** "lost": its session is gone and nobody stopped it; "failed": its session ended in an error; "unreachable": the kernel cannot reach it */ trouble: "lost" | "failed" | "unreachable" | null; detail: string | null };

/** A run that ended badly is a problem for this long: after that it is history (Recent runs keeps it). */
export const PROBLEM_RUN_MS = 7 * 86_400_000;

const AGENT_SENTENCE: Record<NonNullable<Listed["trouble"]>, (name: string) => string> = {
  lost: (name) => `${name} was lost`,
  failed: (name) => `${name} failed`,
  unreachable: (name) => `${name} cannot be reached`,
};
const RUN_SENTENCE: Partial<Record<ReportState, (what: string) => string>> = {
  failed: (what) => `${what} failed`,
  blocked: (what) => `${what} was blocked`,
  unreported: (what) => `${what} ended without a report`,
};

/**
 * What is not right, most urgent first: the scheduler that is off, the agents in trouble, the
 * automations that cannot run or did not start, the runs that ended badly (the newest run of an
 * automation, or of an agent started by hand, within a week). A thing is said once: a run of an
 * agent that is itself listed is that agent's row.
 */
export function problemsOf({ agents, rows, reports, lists, now }: { agents: readonly Listed[]; rows: readonly AutomationRow[]; reports: readonly RunReport[]; lists: readonly (AutomationList | null | undefined)[]; now: number }): Problem[] {
  const problems: Problem[] = [];
  const byInstance = reportByInstance(reports);
  if (schedulerStops(lists)) problems.push({ kind: "scheduler", key: "scheduler", sentence: "Nothing scheduled runs: the scheduler is off on this machine", detail: null, who: null });
  const troubled = new Set<string>();
  for (const agent of agents) {
    if (agent.trouble === null) continue;
    troubled.add(agent.instance);
    const report = byInstance.get(agent.instance) ?? null;
    const asked = report !== null && report.outcome === null && report.waiting !== null ? report.waiting.text : null;
    const name = labelOf(agent.instance);
    problems.push({
      kind: "agent",
      key: `agent:${agent.instance}`,
      instance: agent.instance,
      sentence: asked === null ? AGENT_SENTENCE[agent.trouble](name) : `${AGENT_SENTENCE[agent.trouble](name)} while it waited for an answer`,
      detail: asked ?? agent.detail,
      who: report?.owner ?? null,
    });
  }
  for (const row of rows) {
    const why = cannotRun(row);
    if (why !== null) problems.push({ kind: "automation", key: `automation:${row.kind}:${row.id}`, automation: row, sentence: `${labelOf(row.id)} does not run: ${why}`, detail: null, who: null });
  }
  // The newest run of each automation, and of each agent started by hand.
  const newest = new Map<string, RunReport>();
  for (const report of newestFirst(reports)) {
    const what = runWhat(report);
    const key = what.id !== null ? `a:${report.automation?.kind ?? ""}:${what.id}` : `i:${report.instance ?? report.runId}`;
    if (!newest.has(key)) newest.set(key, report);
  }
  const listedRows = new Set<string>();
  for (const report of newest.values()) {
    const state = reportState(report);
    const sentence = RUN_SENTENCE[state];
    if (sentence === undefined) continue;
    if (report.instance !== null && troubled.has(report.instance)) continue;
    const at = Date.parse(reportAt(report));
    if (Number.isFinite(at) && now - at > PROBLEM_RUN_MS) continue;
    const automation = rows.find((row) => reportIsOf(report, row)) ?? null;
    if (automation !== null) listedRows.add(`${automation.kind}:${automation.id}`);
    problems.push({ kind: "run", key: `run:${report.runId}`, instance: report.instance, automation, sentence: sentence(runWhat(report).label), detail: report.summary, who: report.owner });
  }
  // A schedule whose last launch failed, where no report of a later run says otherwise.
  for (const row of rows) {
    if (!lastRunFailed(row) || listedRows.has(`${row.kind}:${row.id}`) || cannotRun(row) !== null) continue;
    const line = automationLine(row, reports, now);
    if (line.last.endsWith("Did not start")) problems.push({ kind: "run", key: `launch:${row.id}`, instance: null, automation: row, sentence: `${labelOf(row.id)} did not start`, detail: row.lastRun?.error ?? null, who: null });
  }
  return problems;
}

// ---- the summary line ----
/** "3 agents work · 1 needs you · 2 problems"; a part that counts nothing is left out; "Nothing is running" where all do. */
export function summaryOf({ working, needing, problems }: { working: number; needing: number; problems: number }): string {
  const parts = [
    working === 0 ? null : working === 1 ? "1 agent works" : `${working} agents work`,
    needing === 0 ? null : needing === 1 ? "1 needs you" : `${needing} need you`,
    problems === 0 ? null : problems === 1 ? "1 problem" : `${problems} problems`,
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? "Nothing is running" : parts.join(" · ");
}

// ---- section sizes ----
export const NEEDS_SHOWN = 6;
export const WORKING_SHOWN = 6;
export const PROBLEMS_SHOWN = 6;
export const AUTOMATIONS_SHOWN = 6;
export const RUNS_SHOWN = 8;
export const IDLE_SHOWN = 4;
/** From how many automations the list has a search field. */
export const AUTOMATIONS_SEARCH_FROM = 12;
