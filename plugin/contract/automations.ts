// Automations (OATS's own schedules and triggers): the rows and answers that travel between the
// plugin's three parts. The host entry reads the kernel's `oats schedule … --json` and
// `oats trigger … --json` answers into these (kernel/automations.ts), the server passes them on,
// and the app draws them. The kernel places every row (runsHere, reason, enabledHere): nothing
// here, and nothing that reads these, derives a placement again.
import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { answer, hostBase, hostRead } from "./shared.js";

const text = z.string().nullable();
const count = z.number().int().nullable();

export const automationKind = z.enum(["schedule", "trigger"]);
/** Where the page lists a row: the machine runs it (or would), it needs attention here, or it runs elsewhere. */
export const automationGroup = z.enum(["here", "attention", "elsewhere"]);
/** Why a row does not run here. `other` is a reason this plugin does not know: it does not run here, as sent. */
export const automationReason = z.enum(["host-unnamed", "assigned-elsewhere", "owner-mismatch", "untrusted", "other"]);

export const automationOrigin = z.object({
  kind: z.enum(["workspace", "local"]),
  /** the member of a workspace item (the first part of its qualified id) */
  member: text,
  repoKey: text,
  path: text,
  commit: text,
  /** the file's web address at its commit, https only */
  url: text,
  /** the file on this machine: a local item's definitions file, a workspace item's in the member's clone */
  localPath: text,
});

export const automationSoul = z.object({
  name: z.string(),
  origin: z
    .object({ kind: z.string(), package: text, version: text, member: text, repoKey: text, source: text, candidates: count })
    .nullable(),
});

/** One run of a schedule or one fire of a trigger, as the kernel recorded it. */
export const automationRun = z.object({
  at: text,
  startedAt: text,
  scheduledFor: text,
  outcome: text,
  error: text,
  errorCode: text,
  reason: text,
  event: text,
  number: count,
  subject: text,
  key: text,
  instance: text,
});

/** What a trigger watches. `params` are a capability source's, as the trigger file gives them. */
export const automationOn = z.object({
  source: text,
  repo: text,
  events: z.array(z.string()),
  labels: z.array(z.string()),
  base: text,
  poll: text,
  /** `value` is null for a value that is not text */
  params: z.array(z.object({ name: z.string(), value: text })),
});

export const automationProblem = z.object({ code: text, message: text, field: text, at: text });

export const automationRow = z.object({
  kind: automationKind,
  /** what a run does: a schedule's kernel kind (spawn, command, wake, operation); a trigger spawns */
  run: text,
  /** the qualified id (`local/<id>`, `<member>/<id>`): the row's address in every act */
  id: z.string(),
  name: z.string(),
  origin: automationOrigin,
  description: text,
  owner: text,
  runsOn: text,
  runsHere: z.boolean(),
  reason: automationReason.nullable(),
  reasonDetail: text,
  /** the kernel's own word for a reason this plugin does not know */
  reasonCode: text,
  enabledHere: z.boolean(),
  enabled: z.boolean(),
  soul: automationSoul.nullable(),
  task: text,
  message: text,
  home: text,
  operation: text,
  cwd: text,
  argv: z.array(z.string()).nullable(),
  purpose: text,
  backend: text,
  yolo: z.boolean().nullable(),
  wake: z.object({ cron: z.string(), tz: text, message: text }).nullable(),
  /** the job's lock on the machine: a host slot, not proof of a launch */
  running: z.boolean(),
  /** a launch with no recorded result */
  attempt: z
    .object({ scheduledFor: text, startedAt: text, error: text, exited: z.boolean().nullable(), exitStatus: count, exitSignal: text })
    .nullable(),
  pendingWake: z.object({ scheduledFor: text }).nullable(),
  scope: text,
  createdAt: text,
  updatedAt: text,
  cron: text,
  tz: text,
  teams: z.array(z.string()),
  launchConfig: text,
  harness: text,
  model: text,
  concurrency: z.object({ max: count, perKey: count }).nullable(),
  template: z.object({ package: text, template: text, from: text, version: text, commit: text }).nullable(),
  on: automationOn.nullable(),
  lastRun: automationRun.nullable(),
  nextDue: text,
  recentRuns: z.array(automationRun),
  /** the stored definition no longer validates, or (with `at`) a capability source's check failed at a poll */
  invalid: automationProblem.nullable(),
  /** the kernel could not read the row at all */
  unreadable: automationProblem.nullable(),
  group: automationGroup,
});

export const automationHost = z.object({
  /** this machine's `host.name` in oats-local.yaml */
  name: text,
  /** who this machine's gh is logged in as, by GitHub host; null: not logged in there */
  ghUser: z.record(z.string(), text),
});

/** The host timer. Nothing runs unless it is installed, active and registered for this deployment. */
export const automationScheduler = z.object({
  installed: z.boolean(),
  active: z.boolean(),
  registered: z.boolean().nullable(),
  lastTick: text,
  maxConcurrent: count,
});

export const automationList = z.object({
  kind: automationKind,
  host: automationHost,
  scheduler: automationScheduler.nullable(),
  /** the last sync's snapshot of the workspace's items; null before the first */
  snapshot: z.object({ takenAt: text, problems: z.number().int() }).nullable(),
  rows: z.array(automationRow),
});

const says = z.object({ code: text, message: text });
const fired = z.object({ key: text, at: text, outcome: text, event: text, label: text, instance: text });

/** One trigger's recorded state (`oats trigger status`): every string is already one display line. */
export const triggerStatus = z.object({
  fired: z.array(fired),
  firedTotal: count,
  live: z.array(z.object({ instance: text, label: text, event: text })),
  liveCount: count,
  max: count,
  /** newest observed first */
  pending: z.array(z.object({ key: text, label: text, event: text, observedAt: text })),
  lastPoll: z
    .object({
      at: z.string(),
      ok: z.boolean(),
      /** a pull-request trigger's good poll */
      prs: count,
      matching: count,
      /** a capability source's good poll: four counts */
      events: count,
      filtered: count,
      skipped: count,
      refused: count,
      /** a failed poll */
      error: text,
      cause: text,
      says: says.nullable(),
    })
    .nullable(),
  lastError: z.object({ at: text, code: text, message: text, key: text, says: says.nullable() }).nullable(),
  /** a capability source's row only: the source as the kernel names it, and its last good poll's lists */
  source: z.object({ capability: text, name: text }).nullable(),
  refused: z.array(z.object({ text: text, rule: text })),
  skipped: z.array(z.object({ subject: text, why: text })),
  invalid: automationProblem.nullable(),
});

// ---- run reports (version 1): what a capability of the workspace recorded of each run ----
// The kernel says that a run was launched, never what it did, for whom, or whether it worked. A
// workspace can have a capability that keeps that record; the setting `reports` names its command
// namespace, and the host reads `oats <namespace> runs --json --limit 200` (README "Run reports").
// The plugin knows that contract and no capability.

/** The setting's rule: a capability's command namespace. It starts with a letter, so it is never read as an option. */
export const REPORTS_NAMESPACE = /^[a-z][a-z0-9-]{0,40}$/;
/**
 * The kernel's own commands, as far as this plugin knows them: none is a capability's namespace, so
 * the setting never makes the host run one (`oats retire runs …` would be the kernel's retire).
 */
export const KERNEL_COMMANDS: readonly string[] = [
  "act", "capabilities", "help", "host", "init", "inspect", "instance", "mail", "operation", "readiness", "retire", "schedule", "server",
  "session", "set", "snapshot", "souls", "spawn", "status", "sync", "team", "teams", "trigger", "unset", "update", "version", "workspace",
];
/** Whether a text is a namespace the host may ask for run reports: the rule above, and no command of the kernel's own. */
export const isReportsNamespace = (value: string): boolean => REPORTS_NAMESPACE.test(value) && !KERNEL_COMMANDS.includes(value);
/** The version of the answer this plugin reads (`reportsApi`). */
export const REPORTS_API = 1;
/** How many runs are asked for (`--limit`), and the most that are read of an answer. */
export const REPORTS_LIMIT = 200;
/** How a run ended, as its report says it. */
export const runReportOutcome = z.enum(["ok", "failed", "blocked"]);

/** One run's report. Every text is an agent's, already one display line (model/text.ts). */
export const runReport = z.object({
  runId: z.string(),
  /** the schedule or trigger that started the run; null for a run a person started by hand */
  automation: z.object({ kind: automationKind.nullable(), id: text, qualifiedId: text }).nullable(),
  /** the person the run was for (`owner.name`) */
  owner: text,
  instance: text,
  startedAt: z.string(),
  endedAt: text,
  outcome: runReportOutcome.nullable(),
  summary: text,
  /** the run waits for a person's answer */
  waiting: z.object({ since: text, text: text }).nullable(),
});
/** The answer of `oats <namespace> runs`: newest started first. */
export const runReports = z.object({ runs: z.array(runReport) });

// ---- a workspace's own sample (version 1): what the Agents page draws under the setting `sample` ----
// The plugin has a built-in sample (app/agents/sample.ts) that is about no company. A workspace can
// supply its own: the capability the setting `reports` names answers `oats <namespace> sample --json`
// with `{ok: true, sampleApi: 1, sample: {...}}` in the shape below (README "Sample data"). It is
// a description, read and drawn: names, plain texts and ages in minutes. Nothing of it is run, no
// path and no id of it reaches a process, and an answer that is not this shape is not drawn at all
// (the built-in sample is). Bounded: so many agents, automations, runs and messages, texts so long.

/** The version of the sample this plugin reads (`sampleApi`). */
export const SAMPLE_API = 1;
/** A name of the sample (an agent, an automation, a role): lower-case words joined by hyphens; the page says it as words. */
export const SAMPLE_NAME = /^[a-z][a-z0-9-]{0,60}$/;
const sampleName = z.string().regex(SAMPLE_NAME);
const sampleText = z.string().min(1).max(400);
/** Minutes before now: at most a year. */
const sampleAgo = z.number().int().min(0).max(60 * 24 * 366);
/** One message of a sample conversation: the task an agent was given, a note of its work, a question it asks, a person's answer, its result. */
export const sampleMessage = z.object({ kind: z.enum(["task", "note", "question", "answer", "result"]), minutesAgo: sampleAgo, text: sampleText }).strict();
const sampleMessages = z.array(sampleMessage).max(12);
export const sampleOutcome = z.enum(["ok", "failed", "blocked", "waiting", "running", "unreported"]);
export const sampleAgent = z
  .object({
    name: sampleName,
    role: sampleName,
    state: z.enum(["needs-you", "working", "idle", "stopped", "lost", "failed"]),
    startedMinutesAgo: sampleAgo,
    /** what it asks a person, and since when it waits */
    asks: z.object({ text: sampleText, minutesAgo: sampleAgo }).strict().nullable(),
    messages: sampleMessages,
  })
  .strict();
export const sampleRun = z
  .object({
    outcome: sampleOutcome,
    minutesAgo: sampleAgo,
    /** what the run said at its end; for a run that waits, what it asks */
    summary: sampleText.nullable(),
    /** the sample agent that ran it, by its name */
    agent: sampleName.nullable(),
    messages: sampleMessages,
  })
  .strict();
export const sampleAutomation = z
  .object({
    name: sampleName,
    what: sampleText,
    /** a schedule's five cron fields; null for a trigger */
    cron: z.string().regex(/^[0-9*\/,-]+( [0-9*\/,-]+){4}$/).max(60).nullable(),
    /** a trigger's pull request events; empty for a schedule */
    events: z.array(z.enum(["opened", "ready_for_review", "synchronize", "reopened", "labeled", "closed"])).max(4),
    role: sampleName,
    /** the person its runs are for */
    for: z.string().min(1).max(60).nullable(),
    off: z.boolean(),
    /** this machine would not run it (it does not trust it yet) */
    untrusted: z.boolean(),
    /** its runs, newest first */
    runs: z.array(sampleRun).max(12),
  })
  .strict();
/** A run a person started by hand: no automation is named. */
export const sampleHandRun = z.object({ agent: sampleName, for: z.string().min(1).max(60).nullable(), outcome: sampleOutcome, minutesAgo: sampleAgo, summary: sampleText.nullable(), messages: sampleMessages }).strict();
export const sampleSpec = z.object({ agents: z.array(sampleAgent).max(40), automations: z.array(sampleAutomation).max(60), runs: z.array(sampleHandRun).max(40) }).strict();
export type SampleSpec = z.infer<typeof sampleSpec>;
export type SampleMessage = z.infer<typeof sampleMessage>;
export type SampleOutcome = z.infer<typeof sampleOutcome>;
/** The workspace's sample as a client gets it: the sample; why it could not be read; or null while the setting `reports` names no capability. */
export const sampleAnswer = z.union([z.object({ ok: z.literal(true), sample: sampleSpec }), z.object({ ok: z.literal(false), code: z.string(), message: z.string() })]).nullable();

export type AutomationKind = z.infer<typeof automationKind>;
export type RunReportOutcome = z.infer<typeof runReportOutcome>;
export type RunReport = z.infer<typeof runReport>;
export type RunReports = z.infer<typeof runReports>;
export type AutomationGroup = z.infer<typeof automationGroup>;
export type AutomationOrigin = z.infer<typeof automationOrigin>;
export type AutomationSoul = z.infer<typeof automationSoul>;
export type AutomationRun = z.infer<typeof automationRun>;
export type AutomationOn = z.infer<typeof automationOn>;
export type AutomationProblem = z.infer<typeof automationProblem>;
export type AutomationRow = z.infer<typeof automationRow>;
export type AutomationHost = z.infer<typeof automationHost>;
export type AutomationScheduler = z.infer<typeof automationScheduler>;
export type AutomationList = z.infer<typeof automationList>;
export type TriggerStatus = z.infer<typeof triggerStatus>;

// ---- the answers of the acts ----

/** What a capability source did when a confirmed test ran it. */
export const automationTestSource = z.object({
  capability: text,
  name: text,
  ok: z.boolean(),
  /** how many events the trigger selects, and how many valid ones it does not */
  events: z.number().int(),
  filtered: z.number().int(),
  refused: z.array(z.object({ text: text, rule: text })),
  skipped: z.array(z.object({ subject: text, why: text })),
  /** its meaning fails */
  invalid: automationProblem.nullable(),
  /** the poll failed: the kernel's cause, error and code, and the source's own refusal */
  cause: text,
  error: text,
  code: text,
  says: says.nullable(),
});

/** `oats schedule test` or `oats trigger test`, as the Test result card reads it. It ran nothing but, when confirmed, a capability's source command. */
export const automationTest = z.object({
  ok: z.boolean(),
  problems: z.array(z.string()),
  warnings: z.array(z.string()),
  /** what would fire now; null where the answer does not say (a schedule's) */
  wouldFire: z
    .array(
      z.object({
        key: text,
        label: z.string(),
        /** the name the spawn would be asked to derive; null when unknown */
        instance: text,
        nameCut: z.boolean(),
        held: z.boolean(),
        /** the kernel's reason for holding it, when it gives one */
        heldReason: text,
        /** a capability source's: text, never a link */
        url: text,
      }),
    )
    .nullable(),
  nextDue: text,
  soul: z.object({ resolves: z.boolean(), error: text }).nullable(),
  /** the account this machine's gh acts as */
  account: text,
  source: automationTestSource.nullable(),
});

/** `oats schedule run`: the run it made, as the kernel recorded it. */
export const scheduleRunReceipt = z.object({ run: automationRun.nullable() });
/** `oats schedule reconcile`: what the kernel now knows of a run whose state was unknown, and what to do when it still is. */
export const scheduleReconciled = z.object({ reconciled: text, remedy: text });

export type AutomationTestSource = z.infer<typeof automationTestSource>;
export type AutomationTest = z.infer<typeof automationTest>;
export type ScheduleRunReceipt = z.infer<typeof scheduleRunReceipt>;
export type ScheduleReconciled = z.infer<typeof scheduleReconciled>;

// ---- the verbs ----

/** The plugin's own code for an OATS that has no automations lists (feature `automations`, automationsApi 1: OATS 0.29). */
export const NO_AUTOMATIONS = "OATS_NO_AUTOMATIONS";

/** One list as a client gets it: the kernel's answer, or why there is none (the kernel's code and message, or one of the plugin's own). */
export const automationListAnswer = z.union([
  z.object({ ok: z.literal(true), list: automationList }),
  z.object({ ok: z.literal(false), code: z.string(), message: z.string() }),
]);
/** The plugin's own code for a `reports` setting that is no command namespace: nothing is run for it. */
export const REPORTS_SETTING_INVALID = "REPORTS_SETTING_INVALID";
/** The run reports as a client gets them: the runs, or why they could not be read (the kernel's code and message, or one of the plugin's own). */
export const runReportsAnswer = z.union([
  z.object({ ok: z.literal(true), runs: z.array(runReport) }),
  z.object({ ok: z.literal(false), code: z.string(), message: z.string() }),
]);
// The kernel's grammar for a qualified id (`local/<id>`, `<member>/<id>`) or a bare local one: a
// member of at most 64 characters, a trigger's id of at most 64 and a schedule's of at most 100.
export const TRIGGER_ID = /^(?:[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/)?[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export const SCHEDULE_ID = /^(?:[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/)?[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
/** An id as an RPC takes it: never a path, never an option. The wider of the two; the host holds each kind to its own. */
export const automationId = z.string().regex(SCHEDULE_ID);

/** app -> server */
export const rpc = defineRpcContract({
  /**
   * Both lists, read together: each tab counts its rows, and one that fails does not hide the
   * other; and, where the setting `reports` names a capability, its run reports beside them. `hostId` is the bb machine that holds the deployment (a row's file opens there). An
   * OATS that does not list the feature `automations` is not asked for them.
   */
  automations: {
    input: z.null(),
    output: z.object({
      at: z.string(),
      hostId: z.string().nullable(),
      /** that machine's name as bb gives it, where one is known: for the notice of an OATS that cannot be read */
      machine: z.string().nullable().optional(),
      /** what this OATS says of itself (`oats version --json`); null when it could not be asked */
      oats: z.object({ version: z.string(), features: z.array(z.string()), automationsApi: z.number().nullable() }).nullable(),
      schedule: automationListAnswer,
      trigger: automationListAnswer,
      /** the run reports, read with the lists; null while the setting `reports` is empty (no process runs for them) */
      reports: runReportsAnswer.nullable().optional(),
    }),
  },
  /** One trigger's recorded state. The id must be a trigger of the current list. */
  triggerStatus: { input: z.object({ id: z.string().regex(TRIGGER_ID) }).strict(), output: triggerStatus },
  /**
   * The workspace's own sample for the Agents page (the setting `sample`), of the capability the setting `reports` names:
   * null while that setting is empty. A capability without the command, or an answer that is not the sample's shape, is
   * `ok: false`: the page then draws its built-in sample.
   */
  automationsSample: { input: z.null(), output: sampleAnswer },

  // ---- the acts on a row of the current list; an id it does not name starts no process ----
  /** On or off on the machine: a local item's own switch, a workspace item's entry in this host's opt-outs. */
  automationEnable: { input: z.object({ kind: automationKind, id: automationId, enabled: z.boolean() }).strict(), output: z.object({ row: automationRow }) },
  /** Run a schedule now. A launch can take as long as a spawn. */
  scheduleRun: { input: z.object({ id: automationId }).strict(), output: scheduleRunReceipt },
  /**
   * Test one: it runs nothing, except that `runSource: true` (a person's confirmed press, a
   * capability source's trigger only) lets the kernel run that source's command once.
   */
  automationTest: { input: z.object({ kind: automationKind, id: automationId, runSource: z.literal(true).optional() }).strict(), output: automationTest },
  /** The summary of a local item: one line of up to 200 characters; empty removes it. */
  automationDescribe: { input: z.object({ kind: automationKind, id: automationId, description: z.string().max(800) }).strict(), output: z.object({ row: automationRow }) },
  /** Delete a local schedule. */
  scheduleRemove: { input: z.object({ id: automationId }).strict(), output: z.object({ removed: z.string() }) },
  /** Check a run whose state is unknown. */
  scheduleReconcile: { input: z.object({ id: automationId }).strict(), output: scheduleReconciled },
  /** Install the host timer for this deployment (a systemd user timer, or a launchd agent, of the account bb's machine runs as). */
  schedulerEnable: { input: z.null(), output: z.object({ scheduler: automationScheduler, warnings: z.array(z.string()) }) },
});

const hostAutomation = z.object({ ...hostBase, id: automationId }).strict();

/** server -> host: one method per `oats` command the feature runs. */
export const host = defineRpcContract({
  scheduleList: { experimental_retryable: true, input: hostRead, output: answer(automationList) },
  triggerList: { experimental_retryable: true, input: hostRead, output: answer(automationList) },
  /** `source` is the list row's `on.source`, which decides how an event is named; it reaches no argv. */
  triggerStatus: {
    experimental_retryable: true,
    input: z.object({ ...hostBase, id: automationId, source: z.string().nullable() }).strict(),
    output: answer(triggerStatus),
  },
  /** `oats <namespace> runs --json --limit 200`: the namespace is the setting `reports`, held to its rule here and again before the argv. */
  runReports: { experimental_retryable: true, input: z.object({ ...hostBase, namespace: z.string().regex(REPORTS_NAMESPACE) }).strict(), output: answer(runReports) },
  /** `oats <namespace> sample --json`: the same namespace, under the same rule. */
  sampleData: { experimental_retryable: true, input: z.object({ ...hostBase, namespace: z.string().regex(REPORTS_NAMESPACE) }).strict(), output: answer(z.object({ sample: sampleSpec })) },
  // The acts: never retried by bb. `id` is the qualified id the list named.
  automationEnable: { input: z.object({ ...hostBase, kind: automationKind, id: automationId, enabled: z.boolean() }).strict(), output: answer(z.object({ row: automationRow })) },
  scheduleRun: { input: hostAutomation, output: answer(scheduleRunReceipt) },
  automationTest: {
    input: z.object({ ...hostBase, kind: automationKind, id: automationId, source: z.string().nullable(), runSource: z.boolean() }).strict(),
    output: answer(automationTest),
  },
  automationDescribe: { input: z.object({ ...hostBase, kind: automationKind, id: automationId, description: z.string().max(800) }).strict(), output: answer(z.object({ row: automationRow })) },
  scheduleRemove: { input: hostAutomation, output: answer(z.object({ removed: z.string() })) },
  scheduleReconcile: { input: hostAutomation, output: answer(scheduleReconciled) },
  schedulerEnable: { input: hostRead, output: answer(z.object({ scheduler: automationScheduler, warnings: z.array(z.string()) })) },
});
