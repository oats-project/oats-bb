// Sample data for the Agents page (the setting `sample`): what a small company's page reads like
// with more on it than a new deployment has. About 14 agents in every state, 24 automations
// (schedules and triggers, for several people; failed, needs you, running, on, off) and 30 runs.
// It is the SHAPES the page draws from (the roster's agents, bb's threads, the kernel's two
// automation lists, a capability's run reports), so the page draws it with its own rules and
// nothing here words a row. Pure: no bb, no React, and no read of any machine. Times are counted
// back from `now`, so the page reads the same whenever it is opened.
import type { AutomationList, AutomationRow, RunReport } from "../../contract/automations";
import type { Agent, BbThread } from "../../model/types";

export const SAMPLE_WORKSPACE = "sample";
export const SAMPLE_LINE = "Sample data";

type Outcome = "ok" | "failed" | "blocked" | "waiting" | "running" | "unreported";

const iso = (now: number, minutesAgo: number): string => new Date(now - minutesAgo * 60_000).toISOString();

// ---- agents ----
type AgentSpec = {
  instance: string;
  soul: string;
  /** minutes since OATS started it */
  started: number;
  state: "needs-you" | "working" | "idle" | "stopped" | "lost" | "failed";
  /** what it asks, and for how many minutes it has waited */
  asks?: [string, number];
};

const AGENTS: readonly AgentSpec[] = [
  { instance: "churn-brief-writer-monday", soul: "brief-writer", started: 38, state: "needs-you", asks: ["Three accounts dropped under the usage floor. Include the two on annual plans?", 12] },
  { instance: "pr-reviewer-482", soul: "code-reviewer", started: 95, state: "needs-you", asks: ["Pull request 482 changes the billing webhook. Review it as a security change too?", 41] },
  { instance: "support-triager-morning", soul: "support-triager", started: 190, state: "needs-you", asks: ["Ticket 9113 asks for a refund over the limit. Hand it to Chloe?", 126] },
  { instance: "pre-call-brief-acme", soul: "brief-writer", started: 6, state: "working" },
  { instance: "weekly-metrics-writer", soul: "metrics-writer", started: 18, state: "working" },
  { instance: "docs-link-checker", soul: "docs-checker", started: 9, state: "working" },
  { instance: "pr-reviewer-485", soul: "code-reviewer", started: 3, state: "working" },
  { instance: "release-notes-writer", soul: "release-writer", started: 60 * 26, state: "lost" },
  { instance: "data-export-helper", soul: "data-helper", started: 60 * 7, state: "failed" },
  { instance: "onboarding-email-writer", soul: "email-writer", started: 60 * 30, state: "idle" },
  { instance: "changelog-writer", soul: "release-writer", started: 60 * 50, state: "idle" },
  { instance: "workspace-setup-expert", soul: "setup-expert", started: 60 * 4, state: "idle" },
  { instance: "invoice-checker-friday", soul: "invoice-checker", started: 60 * 70, state: "stopped" },
  { instance: "competitor-watcher", soul: "research-expert", started: 60 * 28, state: "idle" },
];

const threadIdOf = (instance: string): string => `sample-${instance}`;

function agentOf(spec: AgentSpec, now: number): Agent {
  const runs = spec.state === "needs-you" || spec.state === "working" || spec.state === "idle";
  return {
    instance: spec.instance,
    soul: spec.soul,
    home: `/sample/agents/${spec.soul}/instances/${spec.instance}`,
    parent: null,
    human: null,
    alias: null,
    team: null,
    address: null,
    backend: "bb",
    server: null,
    projectId: null,
    threadId: threadIdOf(spec.instance),
    running: runs ? true : false,
    runtimeState: spec.state === "stopped" || spec.state === "lost" ? "stopped" : "unknown",
    runtimeError: null,
    startedAt: iso(now, spec.started),
    waiting: spec.asks === undefined ? null : { reason: "question", message: spec.asks[0], since: iso(now, spec.asks[1]) },
    sessionEnd: spec.state === "stopped" ? "stopped" : spec.state === "lost" ? "lost" : spec.state === "failed" ? "exited" : null,
  };
}

function threadOf(spec: AgentSpec, now: number): BbThread {
  return {
    id: threadIdOf(spec.instance),
    projectId: "sample",
    displayTitle: spec.instance,
    updatedAt: now - Math.min(spec.started, 5) * 60_000,
    isUnread: false,
    isArchived: false,
    isHidden: false,
    hasPendingInteraction: false,
    status: spec.state === "working" ? "active" : "idle",
    queuedWork: "none",
    startFailure: null,
  };
}

// ---- automations ----
type AutomationSpec = {
  id: string;
  what: string;
  /** a schedule's cron, or a trigger's events of a pull request */
  cron?: string;
  events?: string[];
  soul: string;
  /** who its runs are for */
  who: string | null;
  /** off: not turned on; untrusted: off, and this machine would not run it anyway */
  off?: true | "untrusted";
  /** its runs, newest first: how each ended and how many minutes ago it started */
  runs?: [Outcome, number, string?, string?][];
};

const DONE = "Done.";
const AUTOMATIONS: readonly AutomationSpec[] = [
  { id: "weekly-churn-brief", what: "Monday's brief of the accounts at risk of leaving", cron: "0 8 * * 1", soul: "brief-writer", who: "Ana", runs: [["waiting", 38, "Three accounts dropped under the usage floor. Include the two on annual plans?", "churn-brief-writer-monday"], ["ok", 60 * 24 * 7, "11 accounts at risk, 3 new this week."]] },
  { id: "pre-call-brief", what: "A brief of the account before each customer call", cron: "0 7 * * 1-5", soul: "brief-writer", who: "Ana", runs: [["running", 6, undefined, "pre-call-brief-acme"], ["ok", 60 * 24, "Briefs for 4 calls."]] },
  { id: "weekly-metrics", what: "Signups, activation and revenue against last week", cron: "0 9 * * 1", soul: "metrics-writer", who: "Dev", runs: [["running", 18, undefined, "weekly-metrics-writer"]] },
  { id: "docs-link-check", what: "Checks every link in the docs", cron: "0 6 * * *", soul: "docs-checker", who: "Ben", runs: [["running", 9, undefined, "docs-link-checker"], ["ok", 60 * 24, "412 links, none broken."]] },
  { id: "invoice-check", what: "Compares this week's invoices with the payments received", cron: "0 10 * * 5", soul: "invoice-checker", who: "Dev", runs: [["failed", 60 * 24 * 2 + 30, "The payments export timed out after 10 minutes."], ["ok", 60 * 24 * 9, "38 invoices, all paid."]] },
  { id: "nightly-data-export", what: "Exports yesterday's usage to the warehouse", cron: "0 2 * * *", soul: "data-helper", who: "Dev", runs: [["unreported", 60 * 7, undefined, "data-export-helper"], ["ok", 60 * 31, "1.2 million rows."]] },
  { id: "daily-support-digest", what: "Yesterday's tickets, by topic, with the ones still open", cron: "30 8 * * 1-5", soul: "support-triager", who: "Chloe", runs: [["ok", 95, "64 tickets, 9 open. Billing is the top topic."]] },
  { id: "renewal-reminders", what: "Drafts the reminder for each renewal due in 30 days", cron: "0 9 * * 1-5", soul: "email-writer", who: "Ana", runs: [["ok", 70, "5 drafts, waiting in the outbox."]] },
  { id: "trial-ending-brief", what: "Who ends a trial this week, and how much they used", cron: "0 8 * * 1-5", soul: "brief-writer", who: "Ana", runs: [["ok", 130, "14 trials end this week, 6 are active."]] },
  { id: "stale-ticket-sweep", what: "Marks tickets with no answer for three days", cron: "*/30 * * * *", soul: "support-triager", who: "Chloe", runs: [["ok", 12, "2 tickets marked."], ["ok", 42, "None."]] },
  { id: "uptime-summary", what: "The last hour's errors and slow requests", cron: "0 * * * *", soul: "metrics-writer", who: "Ben", runs: [["ok", 22, "No incident."], ["blocked", 82, "No access to the logs for 20 minutes."]] },
  { id: "changelog-draft", what: "Friday's draft of the changelog from the merged pull requests", cron: "0 16 * * 5", soul: "release-writer", who: "Ben", runs: [["ok", 60 * 24 * 3, "9 changes, 2 need a better title."]] },
  { id: "competitor-watch", what: "What three competitors shipped and said this week", cron: "0 7 * * 1", soul: "research-expert", who: "Dev", runs: [["ok", 60 * 3, "Two pricing changes, one launch."]] },
  { id: "nps-digest", what: "Wednesday's digest of the survey answers", cron: "0 9 * * 3", soul: "metrics-writer", who: null },
  { id: "quarterly-board-pack", what: "The numbers and notes for the board, on the first of the month", cron: "0 9 1 * *", soul: "metrics-writer", who: null, off: true },
  { id: "release-notes", what: "Thursday's release notes for customers", cron: "0 15 * * 4", soul: "release-writer", who: null, off: "untrusted" },
  { id: "pr-review", what: "Reviews every pull request that is ready", events: ["opened", "ready_for_review"], soul: "code-reviewer", who: "Ben", runs: [["running", 3, undefined, "pr-reviewer-485"], ["waiting", 95, "Pull request 482 changes the billing webhook. Review it as a security change too?", "pr-reviewer-482"], ["ok", 60 * 5, "Pull request 479: two comments, approved."]] },
  { id: "pr-security-review", what: "A second review for a change to login, billing or keys", events: ["labeled"], soul: "code-reviewer", who: "Ben", runs: [["ok", 60 * 26, "Pull request 470: no finding."]] },
  { id: "support-triage", what: "Sorts each new ticket and drafts the first answer", events: ["opened"], soul: "support-triager", who: "Chloe", runs: [["waiting", 190, "Ticket 9113 asks for a refund over the limit. Hand it to Chloe?", "support-triager-morning"], ["ok", 60 * 6, "Ticket 9108: sorted as billing, answer drafted."]] },
  { id: "docs-pr-check", what: "Checks the examples in a docs pull request still run", events: ["opened", "synchronize"], soul: "docs-checker", who: "Ben", runs: [["ok", 60 * 4, "All 12 examples run."]] },
  { id: "release-pr-notes", what: "Writes the notes when a release pull request is merged", events: ["closed"], soul: "release-writer", who: "Ben" },
  { id: "dependency-update-review", what: "Reads the changelog of each dependency update", events: ["opened"], soul: "code-reviewer", who: "Dev", runs: [["failed", 60 * 20, "The registry refused the request."]] },
  { id: "onboarding-emails", what: "Drafts the welcome email for each new workspace", events: ["opened"], soul: "email-writer", who: "Ana", off: true },
  { id: "translation-check", what: "Checks new strings have all four languages", events: ["opened", "reopened"], soul: "docs-checker", who: null, off: true },
];

const MEMBER = "sample";
const qualified = (id: string): string => `${MEMBER}/${id}`;

function rowOf(spec: AutomationSpec, now: number): AutomationRow {
  const kind = spec.cron !== undefined ? "schedule" : "trigger";
  const off = spec.off !== undefined;
  const running = spec.runs?.[0]?.[0] === "running";
  const last = spec.runs?.[0];
  return {
    kind,
    run: "spawn",
    id: qualified(spec.id),
    name: spec.id,
    origin: { kind: "workspace", member: MEMBER, repoKey: null, path: null, commit: null, url: null, localPath: null },
    description: spec.what,
    owner: null,
    runsOn: "sample",
    runsHere: spec.off !== "untrusted",
    reason: spec.off === "untrusted" ? "untrusted" : null,
    reasonDetail: null,
    reasonCode: null,
    enabledHere: !off,
    enabled: !off,
    soul: { name: spec.soul, origin: null },
    task: null,
    message: null,
    home: null,
    operation: null,
    cwd: null,
    argv: null,
    purpose: null,
    backend: "bb",
    yolo: true,
    wake: null,
    running,
    attempt: null,
    pendingWake: null,
    scope: null,
    createdAt: iso(now, 60 * 24 * 40),
    updatedAt: iso(now, 60 * 24 * 3),
    cron: spec.cron ?? null,
    tz: spec.cron === undefined ? null : "Europe/Madrid",
    teams: [],
    launchConfig: null,
    harness: null,
    model: null,
    concurrency: null,
    template: null,
    on: spec.events === undefined ? null : { source: "github.pull_request", repo: null, events: spec.events, labels: [], base: null, poll: null, params: [] },
    lastRun: last === undefined ? null : { at: iso(now, last[1]), startedAt: iso(now, last[1]), scheduledFor: null, outcome: "launched", error: null, errorCode: null, reason: null, event: null, number: null, subject: null, key: null, instance: last[3] ?? null },
    nextDue: null,
    recentRuns: [],
    invalid: null,
    unreadable: null,
    group: spec.off === "untrusted" ? "attention" : "here",
  };
}

function reportsOf(spec: AutomationSpec, now: number): RunReport[] {
  const kind = spec.cron !== undefined ? "schedule" : "trigger";
  return (spec.runs ?? []).map(([how, ago, said, instance], index) => {
    const ended = how === "ok" || how === "failed" || how === "blocked" || how === "unreported";
    return {
      runId: `${spec.id}-${index}`,
      automation: { kind, id: spec.id, qualifiedId: qualified(spec.id) },
      owner: spec.who,
      instance: instance ?? null,
      startedAt: iso(now, ago),
      endedAt: ended ? iso(now, Math.max(0, ago - 4)) : null,
      outcome: how === "ok" || how === "failed" || how === "blocked" ? how : null,
      summary: how === "waiting" ? null : (said ?? (how === "ok" ? DONE : null)),
      waiting: how === "waiting" ? { since: iso(now, Math.max(0, ago - 2)), text: said ?? null } : null,
    };
  });
}

/** Runs a person started by hand: no automation is named. */
const BY_HAND: readonly [string, string, Outcome, number, string][] = [
  ["workspace-setup-expert", "Ana", "ok", 60 * 4, "Added the soul for renewal reminders, as pull request 31."],
  ["onboarding-email-writer", "Ana", "ok", 60 * 30, "Welcome email for the new plan, in the outbox."],
];

export type Sample = { agents: Agent[]; threads: BbThread[]; schedule: AutomationList; trigger: AutomationList; runs: RunReport[] };

/** The sample, as of `now`. */
export function sampleOf(now: number): Sample {
  const rows = AUTOMATIONS.map((spec) => rowOf(spec, now));
  const list = (kind: "schedule" | "trigger"): AutomationList => ({
    kind,
    host: { name: "sample", ghUser: {} },
    scheduler: { installed: true, active: true, registered: true, lastTick: iso(now, 1), maxConcurrent: 5 },
    snapshot: { takenAt: iso(now, 30), problems: 0 },
    rows: rows.filter((row) => row.kind === kind),
  });
  const byHand: RunReport[] = BY_HAND.map(([instance, who, how, ago, said], index) => ({
    runId: `by-hand-${index}`,
    automation: null,
    owner: who,
    instance,
    startedAt: iso(now, ago),
    endedAt: iso(now, Math.max(0, ago - 9)),
    outcome: how === "ok" || how === "failed" || how === "blocked" ? how : null,
    summary: said,
    waiting: null,
  }));
  return {
    agents: AGENTS.map((spec) => agentOf(spec, now)),
    threads: AGENTS.map((spec) => threadOf(spec, now)),
    schedule: list("schedule"),
    trigger: list("trigger"),
    runs: [...AUTOMATIONS.flatMap((spec) => reportsOf(spec, now)), ...byHand],
  };
}
