// Run reports through the whole backend: bb's fake plugin host, the real host entry, and the fake
// `oats` answering `<namespace> runs` as a capability would. Off (the setting `reports` empty)
// nothing changes and no process runs; on, the reports are a third answer beside the two lists,
// read with them and kept with them.
import { afterEach, describe, expect, it } from "vitest";
import { REPORTS_SETTING_INVALID, runReportsAnswer, rpc } from "../../contract/automations";
import { REPORTS_SETTING_RULE } from "../../server/automations";
import { startBackend, type Backend } from "../support/backend";
import { alive } from "../support/fake-oats";

let backend: Backend | undefined;
afterEach(async () => {
  await backend?.dispose();
  backend = undefined;
});

type Reports = { ok: true; runs: { instance: string | null; startedAt: string }[] } | { ok: false; code: string; message: string } | null;
type Lists = { at: string; schedule: { ok: boolean }; trigger: { ok: boolean }; reports?: Reports };
const RUNS = "<ns> runs";
const argvs = async (running: Backend, verb: string) => (await running.fake.calls()).filter((call) => call.verb === verb).map((call) => call.argv);
const on = { settings: { reports: "desk" } };

describe("off: the setting is empty", () => {
  it("the answer says so, the lists are as ever, and no process runs for reports", async () => {
    backend = await startBackend();
    const lists = await backend.rpc<Lists>("automations");
    expect(lists.reports).toBeNull();
    expect([lists.schedule.ok, lists.trigger.ok]).toEqual([true, true]);
    expect(rpc.automations.output.safeParse(lists).success).toBe(true);
    // Every process the page's read started: the roster's, the version's and the two lists'.
    expect((await backend.verbs()).sort()).toEqual(["schedule list", "status", "trigger list", "version"]);
  });

  it("a setting of spaces alone is empty", async () => {
    backend = await startBackend({ settings: { reports: "  " } });
    expect((await backend.rpc<Lists>("automations")).reports).toBeNull();
    expect(await argvs(backend, RUNS)).toEqual([]);
  });
});

describe("on: the setting names a capability's command namespace", () => {
  it("the host runs exactly `oats <namespace> runs --json --limit 200` in the deployment, once, beside the two lists", async () => {
    backend = await startBackend(on);
    const lists = await backend.rpc<Lists>("automations");
    expect(rpc.automations.output.safeParse(lists).success).toBe(true);
    expect([lists.schedule.ok, lists.trigger.ok]).toEqual([true, true]);
    const calls = (await backend.fake.calls()).filter((call) => call.verb === RUNS);
    expect(calls.map((call) => [call.argv, call.cwd])).toEqual([[["desk", "runs", "--json", "--limit", "200"], backend.fake.deployment]]);
    expect(await argvs(backend, "schedule list")).toHaveLength(1);
    expect(await argvs(backend, "trigger list")).toHaveLength(1);
  });

  it("answers the runs newest first, each with what the page draws and no more", async () => {
    backend = await startBackend(on);
    const reports = runReportsAnswer.parse((await backend.rpc<Lists>("automations")).reports);
    if (!reports.ok) throw new Error(reports.message);
    expect(reports.runs).toHaveLength(9);
    expect(reports.runs.map((run) => run.startedAt)).toEqual([...reports.runs.map((run) => run.startedAt)].sort().reverse());
    expect(reports.runs[2]).toEqual({
      runId: "20261121T200000Z-digest-writer-b",
      automation: { kind: "schedule", id: "nightly-digest", qualifiedId: "oats-real/nightly-digest" },
      owner: "Jonathan",
      instance: "digest-writer-b",
      startedAt: "2026-11-21T20:00:00.000Z",
      endedAt: "2026-11-21T20:07:30.000Z",
      outcome: "ok",
      summary: "Digest posted: 12 changes shipped.",
      waiting: null,
    });
  });

  it("the namespace is the setting's, whatever capability it names, with spaces around it dropped", async () => {
    backend = await startBackend({ settings: { reports: " run-ledger " } });
    await backend.rpc<Lists>("automations");
    expect(await argvs(backend, RUNS)).toEqual([["run-ledger", "runs", "--json", "--limit", "200"]]);
  });

  it("one read serves every client that asks while the roster stands as it was read, as the lists' does", async () => {
    backend = await startBackend(on);
    const first = await backend.rpc<Lists>("automations");
    const [second, third] = await Promise.all([backend.rpc<Lists>("automations"), backend.rpc<Lists>("automations")]);
    expect([second.at, third.at]).toEqual([first.at, first.at]);
    expect(second.reports).toEqual(first.reports);
    expect(await argvs(backend, RUNS)).toHaveLength(1);
  });

  it("whatever makes the lists new makes the reports new: they are read again with them", async () => {
    backend = await startBackend(on);
    const first = await backend.rpc<Lists>("automations");
    await backend.fake.behave({ [RUNS]: { stdout: JSON.stringify({ ok: true, reportsApi: 1, runs: [] }) } });
    await backend.rpc("refresh");
    const second = await backend.rpc<Lists>("automations");
    expect(second.at).not.toBe(first.at);
    expect(second.reports).toEqual({ ok: true, runs: [] });
    expect(await argvs(backend, RUNS)).toHaveLength(2);
    expect(await argvs(backend, "schedule list")).toHaveLength(2);
  }, 20_000);

  it("with reads that are slow and a roster that keeps changing, one reports process runs at a time and one read waits behind it", async () => {
    backend = await startBackend({
      ...on,
      verbs: { "schedule list": { file: "automations/schedule-list.json", sleepMs: 6_000 }, "trigger list": { file: "automations/trigger-list.json", sleepMs: 6_000 }, [RUNS]: { file: "automations/reports-runs.json", sleepMs: 6_000 } },
    });
    const running = backend;
    const living = async () => {
      const calls = (await running.fake.calls()).filter((call) => call.verb === RUNS || call.verb.endsWith(" list"));
      return (await Promise.all(calls.map((call) => alive(call.pid)))).filter(Boolean).length;
    };
    const first = running.rpc<Lists>("automations");
    for (let wait = 0; wait < 100 && (await living()) < 3; wait += 1) await new Promise((resolve) => setTimeout(resolve, 100)); // the first three run
    const asks: Promise<Lists>[] = [];
    let most = 0;
    for (let change = 0; change < 3; change += 1) {
      await running.rpc("refresh");
      asks.push(running.rpc<Lists>("automations"));
      await new Promise((resolve) => setTimeout(resolve, 150));
      most = Math.max(most, await living());
    }
    expect(most).toBe(3);
    const [second, third] = await Promise.all(asks);
    expect((await first).at).not.toBe(second!.at);
    expect(third!.at).toBe(second!.at);
    expect(await argvs(running, RUNS)).toHaveLength(2);
  }, 40_000);

  it("a change of the setting is not answered from the read made under the old one", async () => {
    backend = await startBackend(on);
    expect((await backend.rpc<Lists>("automations")).reports).toMatchObject({ ok: true });
    // No new read of OATS in between: the roster stands, and only the setting changed.
    await backend.server.harness.setSettings({ reports: "run-ledger" });
    expect((await backend.rpc<Lists>("automations")).reports).toMatchObject({ ok: true });
    expect(await argvs(backend, RUNS)).toEqual([
      ["desk", "runs", "--json", "--limit", "200"],
      ["run-ledger", "runs", "--json", "--limit", "200"],
    ]);
    await backend.server.harness.setSettings({ reports: "" });
    expect((await backend.rpc<Lists>("automations")).reports).toBeNull();
    expect(await argvs(backend, RUNS)).toHaveLength(2);
  });
});

describe("a setting that is no namespace", () => {
  it("is said as a settings problem in a person's words, never passed to a process; the lists are as ever", async () => {
    for (const value of ["Desk", "--json", "desk runs --force", "../x", "a".repeat(42), "retire", "schedule"]) {
      backend = await startBackend({ settings: { reports: value } });
      const lists = await backend.rpc<Lists>("automations");
      expect(lists.reports, value).toEqual({ ok: false, code: REPORTS_SETTING_INVALID, message: REPORTS_SETTING_RULE });
      expect([lists.schedule.ok, lists.trigger.ok]).toEqual([true, true]);
      expect((await backend.verbs()).sort(), value).toEqual(["schedule list", "status", "trigger list", "version"]);
      await backend.dispose();
      backend = undefined;
    }
    // The words name the setting and what it must be, and never repeat the value.
    expect(REPORTS_SETTING_RULE).toMatch(/^The "Run reports" setting of the OATS plugin must be the command namespace of a capability/);
  }, 30_000);
});

describe("reports that could not be read", () => {
  const failing = async (behaviour: { stdout?: string; file?: string; exit?: number; stderr?: string }) => {
    backend = await startBackend({ ...on, verbs: { [RUNS]: behaviour } });
    const lists = await backend.rpc<Lists>("automations");
    // The rest of Automations is exactly as before.
    expect([lists.schedule.ok, lists.trigger.ok]).toEqual([true, true]);
    await backend.dispose();
    backend = undefined;
    return lists.reports;
  };

  it("another reportsApi, or none: OATS_BAD_ANSWER", async () => {
    expect(await failing({ file: "automations/reports-runs-wrong-api.json" })).toMatchObject({ ok: false, code: "OATS_BAD_ANSWER", message: expect.stringContaining("`oats desk runs` answered a document the plugin cannot read") });
    expect(await failing({ stdout: JSON.stringify({ ok: true, runs: [] }) })).toMatchObject({ ok: false, code: "OATS_BAD_ANSWER" });
  });

  it("`ok` that is not true: OATS_BAD_ANSWER, or the refusal's own code and message when it gives one", async () => {
    expect(await failing({ stdout: JSON.stringify({ ok: false, reportsApi: 1, runs: [] }), exit: 0 })).toMatchObject({ ok: false, code: "OATS_BAD_ANSWER" });
    expect(await failing({ stdout: JSON.stringify({ ok: false, error: { code: "DESK_LOCKED", message: "the ledger is being rebuilt" } }) })).toEqual({ ok: false, code: "DESK_LOCKED", message: "the ledger is being rebuilt" });
  });

  it("an answer that is not JSON: OATS_NOT_JSON", async () => {
    expect(await failing({ stdout: "12 runs\n" })).toMatchObject({ ok: false, code: "OATS_NOT_JSON" });
  });

  it("the kernel's refusal (no capability has that namespace): its code and message", async () => {
    const refusal = { schemaVersion: 1, ok: false, error: { code: "E_CAPABILITY_UNKNOWN", message: 'no capability provides the command "desk"' } };
    expect(await failing({ stdout: JSON.stringify(refusal) })).toEqual({ ok: false, code: "E_CAPABILITY_UNKNOWN", message: 'no capability provides the command "desk"' });
  });

  it("a process that fails with no answer: OATS_FAILED", async () => {
    expect(await failing({ stdout: "", stderr: "desk: crashed\n", exit: 2 })).toMatchObject({ ok: false, code: "OATS_FAILED" });
  });
});

describe("where there is no list to draw a report on", () => {
  it("an OATS without the automations lists is not asked for reports either", async () => {
    const old = JSON.stringify({ schemaVersion: 1, name: "@awebai/oats", version: "0.28.0", desktopApi: 1, scheduleApi: 2, features: ["schedule"] });
    backend = await startBackend({ ...on, verbs: { version: { stdout: old } } });
    expect((await backend.rpc<Lists>("automations")).reports).toBeNull();
    expect(await argvs(backend, RUNS)).toEqual([]);
  });

  it("an OATS that cannot be read at all starts no process", async () => {
    backend = await startBackend({ settings: { reports: "desk", oatsBin: "/nowhere/oats" } });
    expect((await backend.rpc<Lists>("automations")).reports).toBeNull();
    expect(await backend.verbs()).toEqual([]);
  });
});
