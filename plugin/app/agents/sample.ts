// Sample data for the Agents page (the setting `sample`): what a company's page reads like with
// more on it than a new deployment has. A sample is a DESCRIPTION (contract/automations.ts
// `sampleSpec`): agents, automations with their runs, runs started by hand, and the messages of a
// few conversations, as names, plain texts and ages in minutes. Two can be drawn: the built-in
// one below (about no company: 14 agents, 24 automations, 47 runs), and a workspace's own, which
// the capability the setting `reports` names answers (`oats <namespace> sample --json`).
// `sampleOf` makes of either the SHAPES the page draws from (the roster's agents, bb's threads, the
// kernel's two automation lists, a capability's run reports), so the page draws a sample with its
// own rules and nothing here words a row. Pure: no bb, no React, and no read of any machine. Times
// are counted back from `now`, so the page reads the same whenever it is opened.
import type { AutomationList, AutomationRow, RunReport, SampleMessage, SampleOutcome, SampleSpec } from "../../contract/automations";
import type { Agent, BbThread } from "../../model/types";

export const SAMPLE_WORKSPACE = "sample";
export const SAMPLE_LINE = "Sample data";
/** The line over a workspace's own sample. */
export const SAMPLE_LINE_OWN = "Sample data of this workspace";
/** What a sample view says in the place of its acts. */
export const SAMPLE_NO_ACTS = "Sample data: nothing here is sent or run.";

type AgentSpec = SampleSpec["agents"][number];
type AutomationSpec = SampleSpec["automations"][number];
type RunSpec = AutomationSpec["runs"][number];

const iso = (now: number, minutesAgo: number): string => new Date(now - minutesAgo * 60_000).toISOString();

// ---- the built-in sample ----
const agent = (name: string, role: string, startedMinutesAgo: number, state: AgentSpec["state"], asks: [string, number] | null = null, messages: SampleMessage[] = []): AgentSpec => ({ name, role, startedMinutesAgo, state, asks: asks === null ? null : { text: asks[0], minutesAgo: asks[1] }, messages });
const say = (kind: SampleMessage["kind"], minutesAgo: number, text: string): SampleMessage => ({ kind, minutesAgo, text });
const run = (outcome: SampleOutcome, minutesAgo: number, summary: string | null = null, by: string | null = null, messages: SampleMessage[] = []): RunSpec => ({ outcome, minutesAgo, summary, agent: by, messages });
const automation = (name: string, what: string, when: string | AutomationSpec["events"], role: string, who: string | null, runs: RunSpec[] = [], off: boolean | "untrusted" = false): AutomationSpec => ({ name, what, cron: typeof when === "string" ? when : null, events: typeof when === "string" ? [] : when, role, for: who, off: off !== false, untrusted: off === "untrusted", runs });

const CHURN_ASKS = "Three accounts dropped under the usage floor. Include the two on annual plans?";
const REVIEW_ASKS = "Pull request 482 changes the billing webhook. Review it as a security change too?";
const TRIAGE_ASKS = "Ticket 9113 asks for a refund over the limit. Hand it to Chloe?";

export const BUILT_IN: SampleSpec = {
  agents: [
    agent("churn-brief-writer-monday", "brief-writer", 38, "needs-you", [CHURN_ASKS, 12], [
      say("task", 38, "Write Monday's brief of the accounts at risk of leaving, for Ana."),
      say("note", 31, "Read last week's usage for 212 accounts. 11 are under the floor."),
      say("note", 20, "Compared with last Monday: 3 are new on the list, 2 left it."),
      say("question", 12, CHURN_ASKS),
    ]),
    agent("pr-reviewer-482", "code-reviewer", 95, "needs-you", [REVIEW_ASKS, 41], [
      say("task", 95, "Review pull request 482 once it is ready."),
      say("note", 80, "Read the 14 changed files. The tests pass."),
      say("question", 41, REVIEW_ASKS),
    ]),
    agent("support-triager-morning", "support-triager", 190, "needs-you", [TRIAGE_ASKS, 126]),
    agent("pre-call-brief-acme", "brief-writer", 6, "working", null, [
      say("task", 6, "Write the brief for this afternoon's call."),
      say("note", 3, "Read the account's last three months of tickets and usage."),
    ]),
    agent("weekly-metrics-writer", "metrics-writer", 18, "working"),
    agent("docs-link-checker", "docs-checker", 9, "working"),
    agent("pr-reviewer-485", "code-reviewer", 3, "working"),
    agent("release-notes-writer", "release-writer", 60 * 26, "lost"),
    agent("data-export-helper", "data-helper", 60 * 7, "failed"),
    agent("onboarding-email-writer", "email-writer", 60 * 30, "idle"),
    agent("changelog-writer", "release-writer", 60 * 50, "idle"),
    agent("workspace-setup-expert", "setup-expert", 60 * 4, "idle", null, [
      say("task", 60 * 4, "Add a soul that drafts renewal reminders."),
      say("note", 60 * 4 - 20, "Wrote the soul and its one capability. The checks pass."),
      say("result", 60 * 4 - 9, "Added the soul for renewal reminders, as pull request 31."),
    ]),
    agent("invoice-checker-friday", "invoice-checker", 60 * 70, "stopped"),
    agent("competitor-watcher", "research-expert", 60 * 28, "idle"),
  ],
  automations: [
    automation("weekly-churn-brief", "Monday's brief of the accounts at risk of leaving", "0 8 * * 1", "brief-writer", "Ana", [run("waiting", 38, CHURN_ASKS, "churn-brief-writer-monday"), run("ok", 60 * 24 * 7, "11 accounts at risk, 3 new this week."), run("ok", 60 * 24 * 14, "9 accounts at risk."), run("failed", 60 * 24 * 21, "The usage export was empty."), run("ok", 60 * 24 * 28, "8 accounts at risk.")]),
    automation("pre-call-brief", "A brief of the account before each customer call", "0 7 * * 1-5", "brief-writer", "Ana", [run("running", 6, null, "pre-call-brief-acme"), run("ok", 60 * 24, "Briefs for 4 calls."), run("ok", 60 * 48, "Briefs for 2 calls."), run("ok", 60 * 72, "Briefs for 5 calls.")]),
    automation("weekly-metrics", "Signups, activation and revenue against last week", "0 9 * * 1", "metrics-writer", "Dev", [run("running", 18, null, "weekly-metrics-writer"), run("ok", 60 * 24 * 7, "Signups up, activation flat.")]),
    automation("docs-link-check", "Checks every link in the docs", "0 6 * * *", "docs-checker", "Ben", [run("running", 9, null, "docs-link-checker"), run("ok", 60 * 24, "412 links, none broken."), run("ok", 60 * 48, "410 links, 1 fixed."), run("ok", 60 * 72, "410 links, none broken.")]),
    automation("invoice-check", "Compares this week's invoices with the payments received", "0 10 * * 5", "invoice-checker", "Dev", [run("failed", 60 * 24 * 2 + 30, "The payments export timed out after 10 minutes."), run("ok", 60 * 24 * 9, "38 invoices, all paid."), run("ok", 60 * 24 * 16, "41 invoices, 1 late.")]),
    automation("nightly-data-export", "Exports yesterday's usage to the warehouse", "0 2 * * *", "data-helper", "Dev", [run("unreported", 60 * 7, null, "data-export-helper"), run("ok", 60 * 31, "1.2 million rows."), run("ok", 60 * 55, "1.1 million rows.")]),
    automation("daily-support-digest", "Yesterday's tickets, by topic, with the ones still open", "30 8 * * 1-5", "support-triager", "Chloe", [run("ok", 95, "64 tickets, 9 open. Billing is the top topic."), run("ok", 60 * 25, "58 tickets, 7 open.")]),
    automation("renewal-reminders", "Drafts the reminder for each renewal due in 30 days", "0 9 * * 1-5", "email-writer", "Ana", [run("ok", 70, "5 drafts, waiting in the outbox.")]),
    automation("trial-ending-brief", "Who ends a trial this week, and how much they used", "0 8 * * 1-5", "brief-writer", "Ana", [run("ok", 130, "14 trials end this week, 6 are active.")]),
    automation("stale-ticket-sweep", "Marks tickets with no answer for three days", "*/30 * * * *", "support-triager", "Chloe", [run("ok", 12, "2 tickets marked."), run("ok", 42, "None."), run("ok", 72, "1 ticket marked."), run("ok", 102, "None."), run("ok", 132, "None."), run("ok", 162, "3 tickets marked.")]),
    automation("uptime-summary", "The last hour's errors and slow requests", "0 * * * *", "metrics-writer", "Ben", [run("ok", 22, "No incident."), run("blocked", 82, "No access to the logs for 20 minutes."), run("ok", 142, "No incident."), run("ok", 202, "One slow endpoint.")]),
    automation("changelog-draft", "Friday's draft of the changelog from the merged pull requests", "0 16 * * 5", "release-writer", "Ben", [run("ok", 60 * 24 * 3, "9 changes, 2 need a better title.")]),
    automation("competitor-watch", "What three competitors shipped and said this week", "0 7 * * 1", "research-expert", "Dev", [run("ok", 60 * 3, "Two pricing changes, one launch.")]),
    automation("nps-digest", "Wednesday's digest of the survey answers", "0 9 * * 3", "metrics-writer", null),
    automation("quarterly-board-pack", "The numbers and notes for the board, on the first of the month", "0 9 1 * *", "metrics-writer", null, [], true),
    automation("release-notes", "Thursday's release notes for customers", "0 15 * * 4", "release-writer", null, [], "untrusted"),
    automation("pr-review", "Reviews every pull request that is ready", ["opened", "ready_for_review"], "code-reviewer", "Ben", [run("running", 3, null, "pr-reviewer-485"), run("waiting", 95, REVIEW_ASKS, "pr-reviewer-482"), run("ok", 60 * 5, "Pull request 479: two comments, approved.")]),
    automation("pr-security-review", "A second review for a change to login, billing or keys", ["labeled"], "code-reviewer", "Ben", [run("ok", 60 * 26, "Pull request 470: no finding.")]),
    automation("support-triage", "Sorts each new ticket and drafts the first answer", ["opened"], "support-triager", "Chloe", [run("waiting", 190, TRIAGE_ASKS, "support-triager-morning"), run("ok", 60 * 6, "Ticket 9108: sorted as billing, answer drafted.")]),
    automation("docs-pr-check", "Checks the examples in a docs pull request still run", ["opened", "synchronize"], "docs-checker", "Ben", [run("ok", 60 * 4, "All 12 examples run.")]),
    automation("release-pr-notes", "Writes the notes when a release pull request is merged", ["closed"], "release-writer", "Ben"),
    automation("dependency-update-review", "Reads the changelog of each dependency update", ["opened"], "code-reviewer", "Dev", [run("failed", 60 * 20, "The registry refused the request.")]),
    automation("onboarding-emails", "Drafts the welcome email for each new workspace", ["opened"], "email-writer", "Ana", [], true),
    automation("translation-check", "Checks new strings have all four languages", ["opened", "reopened"], "docs-checker", null, [], true),
  ],
  runs: [
    { agent: "workspace-setup-expert", for: "Ana", outcome: "ok", minutesAgo: 60 * 4, summary: "Added the soul for renewal reminders, as pull request 31.", messages: [] },
    { agent: "onboarding-email-writer", for: "Ana", outcome: "ok", minutesAgo: 60 * 30, summary: "Welcome email for the new plan, in the outbox.", messages: [] },
  ],
};

// ---- a sample as the shapes the page reads ----
const threadIdOf = (instance: string): string => `sample-${instance}`;

function agentOf(spec: AgentSpec, now: number): Agent {
  const runs = spec.state === "needs-you" || spec.state === "working" || spec.state === "idle";
  return {
    instance: spec.name,
    soul: spec.role,
    home: `/sample/agents/${spec.role}/instances/${spec.name}`,
    parent: null,
    human: null,
    alias: null,
    team: null,
    address: null,
    backend: "bb",
    server: null,
    projectId: null,
    threadId: threadIdOf(spec.name),
    running: runs ? true : false,
    runtimeState: spec.state === "stopped" || spec.state === "lost" ? "stopped" : "unknown",
    runtimeError: null,
    startedAt: iso(now, spec.startedMinutesAgo),
    waiting: spec.asks === null ? null : { reason: "question", message: spec.asks.text, since: iso(now, spec.asks.minutesAgo) },
    sessionEnd: spec.state === "stopped" ? "stopped" : spec.state === "lost" ? "lost" : spec.state === "failed" ? "exited" : null,
  };
}

function threadOf(spec: AgentSpec, now: number): BbThread {
  return {
    id: threadIdOf(spec.name),
    projectId: "sample",
    displayTitle: spec.name,
    updatedAt: now - Math.min(spec.startedMinutesAgo, 5) * 60_000,
    isUnread: false,
    isArchived: false,
    isHidden: false,
    hasPendingInteraction: false,
    status: spec.state === "working" ? "active" : "idle",
    queuedWork: "none",
    startFailure: null,
  };
}

const MEMBER = "sample";
const qualified = (id: string): string => `${MEMBER}/${id}`;
/** A sample run's id: its automation's name and its place in that automation's runs; a run by hand, its place among those. */
export const sampleRunId = (automation: string | null, index: number): string => (automation === null ? `by-hand-${index}` : `${automation}-${index}`);

function rowOf(spec: AutomationSpec, now: number): AutomationRow {
  const kind = spec.cron !== null ? "schedule" : "trigger";
  const off = spec.off;
  const running = spec.runs[0]?.outcome === "running";
  const last = spec.runs[0];
  return {
    kind,
    run: "spawn",
    id: qualified(spec.name),
    name: spec.name,
    origin: { kind: "workspace", member: MEMBER, repoKey: null, path: null, commit: null, url: null, localPath: null },
    description: spec.what,
    owner: null,
    runsOn: "sample",
    runsHere: !spec.untrusted,
    reason: spec.untrusted ? "untrusted" : null,
    reasonDetail: null,
    reasonCode: null,
    enabledHere: !off,
    enabled: !off,
    soul: { name: spec.role, origin: null },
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
    cron: spec.cron,
    tz: spec.cron === null ? null : "Europe/Madrid",
    teams: [],
    launchConfig: null,
    harness: null,
    model: null,
    concurrency: null,
    template: null,
    on: spec.cron !== null ? null : { source: "github.pull_request", repo: null, events: spec.events, labels: [], base: null, poll: null, params: [] },
    lastRun: last === undefined ? null : { at: iso(now, last.minutesAgo), startedAt: iso(now, last.minutesAgo), scheduledFor: null, outcome: "launched", error: null, errorCode: null, reason: null, event: null, number: null, subject: null, key: null, instance: last.agent },
    nextDue: null,
    recentRuns: [],
    invalid: null,
    unreadable: null,
    group: spec.untrusted ? "attention" : "here",
  };
}

function reportOf(runId: string, automation: AutomationSpec | null, who: string | null, spec: { outcome: SampleOutcome; minutesAgo: number; summary: string | null; agent: string | null }, now: number): RunReport {
  const how = spec.outcome;
  const ended = how === "ok" || how === "failed" || how === "blocked" || how === "unreported";
  return {
    runId,
    automation: automation === null ? null : { kind: automation.cron !== null ? "schedule" : "trigger", id: automation.name, qualifiedId: qualified(automation.name) },
    owner: who,
    instance: spec.agent,
    startedAt: iso(now, spec.minutesAgo),
    endedAt: ended ? iso(now, Math.max(0, spec.minutesAgo - 4)) : null,
    outcome: how === "ok" || how === "failed" || how === "blocked" ? how : null,
    summary: how === "waiting" || how === "running" || how === "unreported" ? null : (spec.summary ?? (how === "ok" ? "Done." : null)),
    waiting: how === "waiting" ? { since: iso(now, Math.max(0, spec.minutesAgo - 2)), text: spec.summary } : null,
  };
}

/** One message of a sample conversation, as a view draws it. */
export type Said = { kind: SampleMessage["kind"]; at: string; text: string };
/** One sample run with what its view needs: its report, the automation it is of, and its messages. */
export type SampleRun = { report: RunReport; automation: string | null; messages: Said[] };
export type Sample = {
  agents: Agent[];
  threads: BbThread[];
  schedule: AutomationList;
  trigger: AutomationList;
  runs: RunReport[];
  /** an agent's conversation, by its name; empty for one the sample gives none */
  messagesOf(agent: string): Said[];
  /** a run, by its id */
  runOf(runId: string): SampleRun | null;
};

/** A sample as of `now`: the built-in one, or a workspace's. */
export function sampleOf(now: number, spec: SampleSpec = BUILT_IN): Sample {
  const rows = spec.automations.map((each) => rowOf(each, now));
  const list = (kind: "schedule" | "trigger"): AutomationList => ({
    kind,
    host: { name: "sample", ghUser: {} },
    scheduler: { installed: true, active: true, registered: true, lastTick: iso(now, 1), maxConcurrent: 5 },
    snapshot: { takenAt: iso(now, 30), problems: 0 },
    rows: rows.filter((row) => row.kind === kind),
  });
  const said = (messages: readonly SampleMessage[]): Said[] => [...messages].sort((a, b) => b.minutesAgo - a.minutesAgo).map((message) => ({ kind: message.kind, at: iso(now, message.minutesAgo), text: message.text }));
  const agents = new Map(spec.agents.map((each) => [each.name, each]));
  const messagesOf = (name: string): Said[] => {
    const found = agents.get(name);
    if (found === undefined) return [];
    const messages = said(found.messages);
    // What it asks is the last thing it said, whether or not its messages have it.
    if (found.asks !== null && !messages.some((message) => message.kind === "question" && message.text === found.asks!.text)) messages.push({ kind: "question", at: iso(now, found.asks.minutesAgo), text: found.asks.text });
    return messages;
  };
  const runs = new Map<string, SampleRun>();
  /** A run's own messages; else its agent's; else what is known of it: the task (what its automation does) and how it ended. */
  const told = (own: readonly SampleMessage[], by: string | null, task: string | null, spec_: { outcome: SampleOutcome; minutesAgo: number; summary: string | null }): Said[] => {
    if (own.length > 0) return said(own);
    const theirs = by === null ? [] : messagesOf(by);
    if (theirs.length > 0) return theirs;
    const made: Said[] = task === null ? [] : [{ kind: "task", at: iso(now, spec_.minutesAgo), text: task }];
    if (spec_.summary !== null) made.push({ kind: spec_.outcome === "waiting" ? "question" : "result", at: iso(now, Math.max(0, spec_.minutesAgo - 4)), text: spec_.summary });
    return made;
  };
  spec.automations.forEach((each) =>
    each.runs.forEach((one, index) => {
      const runId = sampleRunId(each.name, index);
      runs.set(runId, { report: reportOf(runId, each, each.for, one, now), automation: each.name, messages: told(one.messages, one.agent, each.what, one) });
    }),
  );
  spec.runs.forEach((one, index) => {
    const runId = sampleRunId(null, index);
    runs.set(runId, { report: reportOf(runId, null, one.for, one, now), automation: null, messages: told(one.messages, one.agent, null, one) });
  });
  return {
    agents: spec.agents.map((each) => agentOf(each, now)),
    threads: spec.agents.map((each) => threadOf(each, now)),
    schedule: list("schedule"),
    trigger: list("trigger"),
    runs: [...runs.values()].map((each) => each.report),
    messagesOf,
    runOf: (runId) => runs.get(runId) ?? null,
  };
}
