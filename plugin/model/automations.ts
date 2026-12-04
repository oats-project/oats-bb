// What the Automations kernel adapter and the app both say of a trigger's event: its source's
// name, its label and its kind in words. Pure, like everything in model/: no bb, no React.
import { DETAIL_WITHHELD, displayLine } from "./text.js";

export const PULL_REQUEST = "github.pull_request";

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A trigger event's name for display: its `subject`, else its `number`, as `#42` only for a
 * pull-request source (`source`: the list row's `on.source`; a status row carries no `on`); else
 * its `key`; else null. Never "#null".
 */
export function eventLabel(entry: unknown, source: string | null): string | null {
  if (!record(entry)) return null;
  const name = displayLine(entry.subject) ?? (Number.isSafeInteger(entry.number) && (entry.number as number) > 0 ? String(entry.number) : null);
  if (name !== null) return source === PULL_REQUEST && name !== DETAIL_WITHHELD ? `#${name}` : name;
  return displayLine(entry.key);
}
/** An event kind in words ("ready for review"). */
export const eventWords = (value: unknown): string | null => displayLine(value)?.replace(/_/g, " ") ?? null;

/** The kernel's rule for a summary: one line of up to 200 characters (code points), no control character. Empty removes it. */
export const DESCRIPTION_MAX = 200;
export const descriptionValid = (value: string): boolean => [...value].length <= DESCRIPTION_MAX && !/[\p{Cc}\u2028\u2029]/u.test(value);
export const DESCRIPTION_RULE = `A summary is one line of up to ${DESCRIPTION_MAX} characters, without control characters.`;

// ---- run reports (contract/automations.ts `runReport`; README "Run reports") ----
/** What the rules below read of a report: the contract's `RunReport` has these. */
type Reported = {
  automation: { kind: "schedule" | "trigger" | null; id: string | null; qualifiedId: string | null } | null;
  startedAt: string;
  endedAt: string | null;
  outcome: "ok" | "failed" | "blocked" | null;
  waiting: { since: string | null; text: string | null } | null;
};

/** A report's state for display: how the run ended, or what is so of one that says no outcome. */
export type ReportState = "ok" | "failed" | "blocked" | "waiting" | "unreported" | "running";
/**
 * The one rule: the outcome when the report has one; else the run needs an answer while it waits
 * and has not ended; else it ended without a report; else it is running.
 */
export function reportState(report: Pick<Reported, "outcome" | "waiting" | "endedAt">): ReportState {
  if (report.outcome !== null) return report.outcome;
  if (report.waiting !== null && report.endedAt === null) return "waiting";
  return report.endedAt !== null ? "unreported" : "running";
}

/**
 * Whether a report is of this row: its automation's `qualifiedId` is the row's id; or, where that
 * holds no slash (or is missing), its `id` is a local row's (`local/<id>`). A report that names a
 * kind is never another kind's row (a schedule and a trigger may share an id); one that names no
 * automation (a person started the run) is no row's.
 */
export function reportIsOf(report: Pick<Reported, "automation">, row: { kind: "schedule" | "trigger"; id: string }): boolean {
  const automation = report.automation;
  if (automation === null) return false;
  if (automation.kind !== null && automation.kind !== row.kind) return false;
  if (automation.qualifiedId !== null && automation.qualifiedId === row.id) return true;
  return (automation.qualifiedId === null || !automation.qualifiedId.includes("/")) && automation.id !== null && row.id === `local/${automation.id}`;
}

/** When a run started, for sorting: one that cannot be read sorts last. */
const started = (report: Pick<Reported, "startedAt">): number => {
  const at = Date.parse(report.startedAt);
  return Number.isFinite(at) ? at : -Infinity;
};
/** Reports newest started first, whatever order they came in. A new array. */
export const newestFirst = <Report extends Pick<Reported, "startedAt">>(reports: readonly Report[]): Report[] => [...reports].sort((a, b) => started(b) - started(a) || 0);

/** How many reports a row's page lists. */
export const REPORTS_SHOWN = 20;
/** The reports of one row, newest first. */
export const reportsOf = <Report extends Reported>(reports: readonly Report[], row: { kind: "schedule" | "trigger"; id: string }): Report[] =>
  newestFirst(reports.filter((report) => reportIsOf(report, row)));
