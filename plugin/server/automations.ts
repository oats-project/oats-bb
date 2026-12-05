// Automations' RPC handlers. The two lists are read together, once for all clients that ask while
// the roster stands as it was read: whatever makes the server read OATS again (an event of the
// deployment, one of the plugin's own acts, Retry, the slow poll) makes the next client's lists
// new too. A trigger's state is read for a trigger the current list names, and no other id
// reaches the host. Where the setting `reports` names a capability, its run reports are read with
// the lists, as a third answer beside them, under the same rules; while it is empty no process
// runs for them and the answer says so (`reports: null`).
import type { ExperimentalPluginRpcHandlersWithContext } from "@get-bb/plugin-sdk";
import type { z } from "zod";
import { isReportsNamespace, NO_AUTOMATIONS, REPORTS_SETTING_INVALID, type AutomationKind, type AutomationRow, type automationListAnswer, type rpc, type runReportsAnswer } from "../contract/automations.js";
import { PULL_REQUEST } from "../model/automations.js";
import { codes, isKernelCode } from "../kernel/result.js";
import { HOST_TIMEOUT, invalid, refusal, refusedWith, type Core } from "./core.js";

/** The longest one read of the lists serves: the page, the sidebar's mark and a second window ask at once. */
export const LISTS_TTL_MS = 30_000;

type ListAnswer = z.infer<typeof automationListAnswer>;
type ReportsAnswer = z.infer<typeof runReportsAnswer>;
type Lists = z.infer<(typeof rpc)["automations"]["output"]>;

/** What is said of a `reports` setting that is no command namespace. Never the value itself: it reaches no process and no screen. */
export const REPORTS_SETTING_RULE =
  'The "Run reports" setting of the OATS plugin must be the command namespace of a capability: a lower-case letter, then up to 40 lower-case letters, digits or hyphens, and no command of OATS itself. Correct it, or empty it to turn run reports off.';

/** A refusal as the client is told it: the kernel's code and message, or the plugin's own. */
function failed(error: unknown): Extract<ListAnswer, { ok: false }> {
  const code = (typeof error === "object" && error !== null ? refusedWith.get(error) : undefined) ?? codes.failed;
  const said = error instanceof Error ? error.message : String(error);
  // The refusal's own message leads with its code ("E_…: …"); the code travels beside it here.
  return { ok: false, code, message: said.startsWith(`${code}: `) ? said.slice(code.length + 2) : said };
}

export const handlers = (core: Core): ExperimentalPluginRpcHandlersWithContext<typeof rpc> => {
  /** The lists, the roster read they were made beside (its `at`), whether that read has ended, and whether an act has run since it started. */
  let held: { at: number; roster: string; reports: string; value: Promise<Lists>; settled: boolean; stale: boolean } | null = null;
  /** The one read that waits behind a read still running: every ask of a newer roster shares it. */
  let queued: Promise<Lists> | null = null;
  /** The newest roster read an ask waits with: the queued read is made beside it. */
  let waiting = "";
  /** The `reports` setting that ask came with: the queued read is made with it. */
  let waitingReports = "";

  const read = (kind: "scheduleList" | "triggerList"): Promise<ListAnswer> =>
    core.call(kind, {}, HOST_TIMEOUT.read, core.signal).then(
      (list) => ({ ok: true as const, list }),
      (error: unknown) => failed(error),
    );
  /**
   * The run reports of the capability the setting names. null: the setting is empty, and nothing runs. A setting that is
   * no namespace is said as that, and reaches no process. Any other failure (the kernel's refusal, no answer in time, an
   * answer that is not the contract's) is the reports' own: the lists beside it are answered as ever.
   */
  const readReports = (namespace: string): Promise<ReportsAnswer | null> => {
    if (namespace === "") return Promise.resolve(null);
    if (!isReportsNamespace(namespace)) return Promise.resolve({ ok: false as const, code: REPORTS_SETTING_INVALID, message: REPORTS_SETTING_RULE });
    return core.call("runReports", { namespace }, HOST_TIMEOUT.read, core.signal).then(
      (reports) => ({ ok: true as const, runs: reports.runs }),
      (error: unknown) => failed(error),
    );
  };
  /** Both lists (and the run reports): this read, or the one made beside the same roster read under the same `reports` setting, if it is recent. */
  const lists = async (): Promise<Lists> => {
    const snapshot = await core.clientSnapshot();
    const roster = snapshot.at;
    const reports = await core.reportsSetting();
    if (held !== null && !held.stale && held.roster === roster && held.reports === reports && Date.now() - held.at < LISTS_TTL_MS) return held.value;
    // What the plugin itself lacks (no machine, no deployment, no `oats` there) is said once, in
    // the server's own words for it, which name the machine and what to do: no list is asked for.
    if (!snapshot.ok && !isKernelCode(snapshot.code)) {
      const lack: ListAnswer = { ok: false, code: snapshot.code, message: snapshot.message };
      // With no list there is no row to draw a report on: none is asked for.
      return { at: snapshot.at, hostId: null, machine: snapshot.machine ?? null, oats: null, schedule: lack, trigger: lack, reports: null };
    }
    // Never two reads at once: with a kernel whose lists are slow and a roster that keeps changing,
    // each ask would start another pair of processes. One read runs and one waits behind it.
    if (held !== null && !held.settled) {
      waiting = roster;
      waitingReports = reports;
      const after = () => {
        queued = null;
        return start(waiting, waitingReports);
      };
      queued ??= held.value.then(after, after);
      return queued;
    }
    return start(roster, reports);
  };
  /** Reads both lists now, beside that roster read, and the run reports of `reports` (the setting; empty: none) with them. */
  const start = (roster: string, reports: string): Promise<Lists> => {
    const value = (async (): Promise<Lists> => {
      // The kernel's own word on what it can do; when it cannot be asked, the lists' refusals say why.
      const version = await core.versionOf().catch(() => null);
      const oats = version === null ? null : { version: version.version, features: version.features, automationsApi: version.apis.automationsApi ?? null };
      const supported = oats === null || (oats.features.includes("automations") && oats.automationsApi === 1);
      const none: ListAnswer = { ok: false, code: NO_AUTOMATIONS, message: `OATS ${oats?.version ?? ""} has no automations lists: they need OATS 0.29 or later.` };
      // The reports are drawn on the lists' rows: an OATS without the lists is not asked for them either.
      const [schedule, trigger, reported] = supported ? await Promise.all([read("scheduleList"), read("triggerList"), readReports(reports)]) : [none, none, null];
      return { at: new Date().toISOString(), hostId: core.target()?.hostId ?? null, machine: core.target()?.machine ?? null, oats, schedule, trigger, reports: reported };
    })();
    const entry = { at: Date.now(), roster, reports, value, settled: false, stale: false };
    const done = () => {
      entry.settled = true;
    };
    value.then(done, done);
    held = entry;
    return value;
  };

  /** The row of the current list an act names: by its qualified id, or a bare local one. An id the list does not name reaches no process. */
  const rowOf = async (kind: AutomationKind, id: string): Promise<AutomationRow> => {
    const answer = (await lists())[kind];
    // A list that could not be read names nothing: the act is refused with why the list could not be read, never as "no such row".
    if (!answer.ok) throw refusal({ code: answer.code, message: answer.message });
    const row = answer.list.rows.find((entry) => entry.id === id || entry.id === `local/${id}`);
    if (row === undefined) throw invalid(`"${id}" is not a ${kind} of this OATS deployment's current list`, "row-gone");
    return row;
  };
  /** After an act: the lists are read again for the next client, and so is the roster (a run launches an agent). */
  const changed = () => {
    // Not dropped: a read still running is waited for, so the next lists are read after it and never beside it.
    if (held !== null) held.stale = true;
    core.rereadSoon();
  };
  // An act (`core.act`: logged; not ended by its caller going away, only by the plugin's own end): its guard is the
  // row it names, read now; once the kernel was asked, the lists are read again (`changed`).
  /**
   * Who an act on a row is about, in the log: the id the caller gave until the guard has found the row, then the ROW's
   * own id (the kernel is asked with that one: `x` is found as `local/x`), so one row is logged under one name.
   */
  const naming = (kind: AutomationKind, id: string) => {
    let found = id;
    return {
      subject: () => ({ automation: `${kind}:${found}` }),
      row: async () => {
        const row = await rowOf(kind, id);
        found = row.id;
        return row;
      },
    };
  };

  return {
    automations: () => lists(),
    /** The workspace's sample, asked of the capability the setting `reports` names; a refusal is answered, never thrown: the page has its built-in one. */
    async automationsSample() {
      const namespace = await core.reportsSetting();
      if (namespace === "") return null;
      if (!isReportsNamespace(namespace)) return { ok: false as const, code: REPORTS_SETTING_INVALID, message: REPORTS_SETTING_RULE };
      return core.call("sampleData", { namespace }, HOST_TIMEOUT.read, core.signal).then(
        (answer) => ({ ok: true as const, sample: answer.sample }),
        (error: unknown) => failed(error),
      );
    },

    async automationEnable({ kind, id, enabled }, context) {
      const named = naming(kind, id);
      return (await core.act("automationEnable", named.subject, context, HOST_TIMEOUT.act, async () => ({ kind, id: (await named.row()).id, enabled }), changed)).value;
    },
    async scheduleRun({ id }, context) {
      const named = naming("schedule", id);
      return (await core.act("scheduleRun", named.subject, context, HOST_TIMEOUT.long, async () => ({ id: (await named.row()).id }), changed)).value;
    },
    async automationTest({ kind, id, runSource }, context) {
      // What a test is asked with, read now: the row it names, and its source.
      const named = naming(kind, id);
      const guards = async (run: boolean) => {
        const row = await named.row();
        const source = row.on?.source ?? null;
        // Only a trigger on a capability's source has a command a test could run, and only a confirmed press runs it.
        if (run && (kind !== "trigger" || source === null || source === PULL_REQUEST)) throw invalid(`${row.id} has no capability source for a test to run`, "no-source");
        return { kind, id: row.id, source, runSource: run };
      };
      // A test changes nothing: it is ended with its caller. One that RUNS the source's command (a confirmed press) is an
      // act all the same: it is logged, with its hold where the guard refuses (server/act-log.ts ACTS_BY_ARGUMENT), and
      // `core.call` would refuse it.
      if (runSource === true) return (await core.act("automationTest", named.subject, context, HOST_TIMEOUT.preview, () => guards(true), undefined, context.experimental_signal)).value;
      return core.call("automationTest", await guards(false), HOST_TIMEOUT.preview, context.experimental_signal);
    },
    async automationDescribe({ kind, id, description }, context) {
      const named = naming(kind, id);
      return (await core.act("automationDescribe", named.subject, context, HOST_TIMEOUT.act, async () => ({ kind, id: (await named.row()).id, description }), changed)).value;
    },
    async scheduleRemove({ id }, context) {
      const named = naming("schedule", id);
      return (await core.act("scheduleRemove", named.subject, context, HOST_TIMEOUT.act, async () => ({ id: (await named.row()).id }), changed)).value;
    },
    async scheduleReconcile({ id }, context) {
      const named = naming("schedule", id);
      return (await core.act("scheduleReconcile", named.subject, context, HOST_TIMEOUT.act, async () => ({ id: (await named.row()).id }), changed)).value;
    },
    schedulerEnable: async (_input, context) => (await core.act("schedulerEnable", { scheduler: true }, context, HOST_TIMEOUT.act, () => ({}), changed)).value,

    async triggerStatus({ id }, context) {
      const row = await rowOf("trigger", id);
      return core.call("triggerStatus", { id: row.id, source: row.on?.source ?? null }, HOST_TIMEOUT.read, context.experimental_signal);
    },
  };
};
