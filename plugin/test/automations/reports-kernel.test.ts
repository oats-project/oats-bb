// Run reports below the app: the namespace rule, the argv, kernel/automations-reports.ts against a
// capability's answer as the contract words it (README "Run reports"; test/fixtures/automations/
// reports-runs.json), the `oats` process itself answering well and badly, and the two pure rules
// of model/automations.ts: which row a report is of, and its state.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isReportsNamespace, KERNEL_COMMANDS, runReports } from "../../contract/automations";
import type { RunReport } from "../../contract/automations";
import { checkReportsNamespace, parseRunReports, runReportOf, runReportsArgv } from "../../kernel/automations";
import { codes, createOats, Processes, type Oats } from "../../kernel/index.js";
import { newestFirst, reportIsOf, reportsOf, reportState } from "../../model/automations";
import { DETAIL_WITHHELD, MAX_DISPLAY_LINE } from "../../model/text";
import { installFakeOats, type FakeOats } from "../support/fake-oats.js";
import { recorded, reports } from "./fixtures";

const run = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  runId: "20261204T094142Z-brief-writer-churn",
  automation: { kind: "schedule", id: "weekly-churn-brief", qualifiedId: "octolens-oats/weekly-churn-brief" },
  owner: { name: "Jonathan" },
  instance: "brief-writer-churn",
  startedAt: "2026-12-04T09:41:42.000Z",
  endedAt: "2026-12-04T09:49:00.000Z",
  outcome: "ok",
  summary: "Brief posted: 12 accounts at risk.",
  waiting: null,
  ...over,
});
const answerOf = (runs: unknown[], over: Record<string, unknown> = {}) => ({ ok: true, reportsApi: 1, runs, problems: [], ...over });

describe("the namespace", () => {
  it("is a capability's command namespace: a lower-case letter, then up to 40 letters, digits or hyphens", () => {
    for (const namespace of ["desk", "d", "run-reports", "a1", `a${"b".repeat(40)}`]) expect(isReportsNamespace(namespace), namespace).toBe(true);
    for (const namespace of ["", "Desk", "1desk", "-desk", "--json", "desk runs", "desk/x", "../desk", "desk.runs", "desk_runs", "dèsk", "desk\n", " desk", `a${"b".repeat(41)}`]) {
      expect(isReportsNamespace(namespace), JSON.stringify(namespace)).toBe(false);
    }
  });

  it("is never a command of the kernel's own: the setting cannot make the host run one", () => {
    for (const command of ["retire", "spawn", "schedule", "trigger", "instance", "status", "sync"]) {
      expect(KERNEL_COMMANDS).toContain(command);
      expect(isReportsNamespace(command), command).toBe(false);
      expect(runReportsArgv(command).ok, command).toBe(false);
    }
  });

  it("the argv is the contract's, and a text that is no namespace is refused before any argv", () => {
    expect(runReportsArgv("desk")).toEqual({ ok: true, value: ["desk", "runs", "--json", "--limit", "200"] });
    expect(checkReportsNamespace("--dir")).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
    // The refusal never repeats what was given.
    const refused = runReportsArgv("x; rm -rf /");
    expect(refused).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
    expect(!refused.ok && refused.error.message).not.toContain("rm");
  });
});

describe("oats <namespace> runs", () => {
  it("the contract's own example is one report, and the answer is the contract's", () => {
    const parsed = parseRunReports(answerOf([run()]), "desk");
    expect(parsed).toEqual({
      ok: true,
      value: {
        runs: [
          {
            runId: "20261204T094142Z-brief-writer-churn",
            automation: { kind: "schedule", id: "weekly-churn-brief", qualifiedId: "octolens-oats/weekly-churn-brief" },
            owner: "Jonathan",
            instance: "brief-writer-churn",
            startedAt: "2026-12-04T09:41:42.000Z",
            endedAt: "2026-12-04T09:49:00.000Z",
            outcome: "ok",
            summary: "Brief posted: 12 accounts at risk.",
            waiting: null,
          },
        ],
      },
    });
    expect(parsed.ok && runReports.safeParse(parsed.value).success).toBe(true);
  });

  it("the fixture: every run that is one, newest started first whatever order they came in", () => {
    const runs = reports();
    expect(runReports.safeParse({ runs }).success).toBe(true);
    expect(runs.map((entry) => entry.startedAt)).toEqual([...runs.map((entry) => entry.startedAt)].sort().reverse());
    expect(runs.map((entry) => entry.instance)).toEqual([
      "pr-triage-7",
      "oats-developer-review-a",
      "digest-writer-b",
      "proposal-review-41",
      "hourly-check-a",
      "digest-writer-c",
      "digest-writer-a",
      "brief-writer-by-hand",
      "gone-a",
    ]);
  });

  it("extra keys anywhere are tolerated and never forwarded: a report holds what the page draws and no more", () => {
    const raw = recorded("reports-runs.json") as unknown as { runs: Record<string, unknown>[]; problems: unknown[] };
    expect(raw.problems).toHaveLength(1);
    expect(raw.runs.some((entry) => "events" in entry && "task" in entry && "home" in entry && "soul" in entry && "slack" in entry && "host" in entry)).toBe(true);
    const keys = ["automation", "endedAt", "instance", "outcome", "owner", "runId", "startedAt", "summary", "waiting"];
    for (const entry of reports()) expect(Object.keys(entry).sort()).toEqual(keys);
    const one = runReportOf(run({ events: [{ type: "x" }], task: "t", home: "/abs/home", soul: "s", slack: { ts: "1" }, owner: { name: "Ana", slack: "U1", email: "ana@example.com" }, automation: { kind: "schedule", id: "a", qualifiedId: "m/a", path: "/x" }, waiting: { since: "2026-12-04T09:45:00.000Z", text: "Which?", options: ["a"] } }))!;
    expect(Object.keys(one).sort()).toEqual(keys);
    expect(one.owner).toBe("Ana");
    expect(one.automation).toEqual({ kind: "schedule", id: "a", qualifiedId: "m/a" });
    expect(one.waiting).toEqual({ since: "2026-12-04T09:45:00.000Z", text: "Which?" });
  });

  it("what may be null is null: a run by hand, no owner, a run that has not ended, no outcome, no summary", () => {
    expect(runReportOf(run({ automation: null, owner: null, endedAt: null, outcome: null, summary: null }))).toMatchObject({ automation: null, owner: null, endedAt: null, outcome: null, summary: null, waiting: null });
    // A fact that is missing, or of another type, is null as well; an outcome this version does not name says nothing.
    expect(runReportOf({ runId: "r", startedAt: "2026-12-04T09:41:42.000Z", outcome: "superb", owner: "Jonathan", endedAt: 5, summary: ["x"], instance: {} })).toEqual({
      runId: "r",
      automation: null,
      owner: null,
      instance: null,
      startedAt: "2026-12-04T09:41:42.000Z",
      endedAt: null,
      outcome: null,
      summary: null,
      waiting: null,
    });
  });

  it("a run with no id or no start is no run, and never fails the others", () => {
    const parsed = parseRunReports(answerOf([run({ runId: null }), "text", null, run({ startedAt: "yesterday" }), run({ runId: "kept" })]), "desk");
    expect(parsed.ok && parsed.value.runs.map((entry) => entry.runId)).toEqual(["kept"]);
  });

  it("every text of a report is an agent's: one display line, withheld whole when it looks like a secret, cut at the filter's length", () => {
    const hostile = runReportOf(run({ owner: { name: "Jon‮athan\nB." }, summary: "line one\nline two\ttabbed", instance: "x\u0000y", waiting: { since: null, text: "password: hunter2" } }))!;
    expect(hostile.owner).toBe("Jon�athan B.");
    expect(hostile.summary).toBe("line one line two tabbed");
    expect(hostile.instance).toBe(DETAIL_WITHHELD);
    expect(hostile.waiting).toEqual({ since: null, text: DETAIL_WITHHELD });
    expect(runReportOf(run({ summary: "x".repeat(5000) }))!.summary).toHaveLength(MAX_DISPLAY_LINE);
    // The fixture's own: a summary that holds a token is withheld, one of two lines is one line.
    const byInstance = Object.fromEntries(reports().map((entry) => [entry.instance, entry.summary]));
    expect(byInstance["digest-writer-c"]).toBe(DETAIL_WITHHELD);
    expect(byInstance["digest-writer-a"]).toBe("The digest was not posted: the channel refused it.");
  });

  it("an automation's id out of the kernel's grammar is no id: it could be no row's", () => {
    expect(runReportOf(run({ automation: { kind: "schedule", id: "../x", qualifiedId: "a/b/c" } }))!.automation).toBeNull();
    expect(runReportOf(run({ automation: { kind: "cron", id: "daily", qualifiedId: null } }))!.automation).toEqual({ kind: null, id: "daily", qualifiedId: null });
  });

  it("at most the 200 newest are read, should a capability answer more", () => {
    const many = Array.from({ length: 230 }, (_, at) => run({ runId: `r${at}`, startedAt: new Date(Date.UTC(2026, 0, 1) + at * 60_000).toISOString() }));
    const parsed = parseRunReports(answerOf(many), "desk");
    expect(parsed.ok && parsed.value.runs).toHaveLength(200);
    expect(parsed.ok && parsed.value.runs[0]!.runId).toBe("r229");
  });

  it("another api, no api, `ok` that is not true, or no runs: OATS_BAD_ANSWER, naming the command", () => {
    for (const document of [recorded("reports-runs-wrong-api.json"), { ok: true, runs: [] }, answerOf([], { reportsApi: "1" }), answerOf([], { ok: "yes" }), { ok: false, runs: [] }, { ok: true, reportsApi: 1 }, { ok: true, reportsApi: 1, runs: {} }, [], null, "runs"]) {
      const parsed = parseRunReports(document, "desk");
      expect(parsed, JSON.stringify(document)).toMatchObject({ ok: false, error: { code: codes.badAnswer } });
      expect(!parsed.ok && parsed.error.message).toContain("`oats desk runs` answered a document the plugin cannot read");
    }
  });
});

describe("the process", () => {
  let fake: FakeOats;
  let processes: Processes;
  let oats: Oats;
  beforeEach(async () => {
    fake = await installFakeOats();
    processes = new Processes();
    oats = createOats({ bin: fake.bin, cwd: fake.deployment, processes });
  });
  afterEach(async () => {
    await processes.killAll();
    await fake.remove();
  });
  const asked = async () => (await fake.calls()).map((call) => [call.verb, call.argv, call.cwd]);

  it("runs exactly `oats <namespace> runs --json --limit 200` in the deployment, whatever the namespace", async () => {
    const answered = await oats.runReports("desk");
    expect(answered.ok && answered.value.runs).toHaveLength(9);
    await oats.runReports("run-ledger");
    expect(await asked()).toEqual([
      ["<ns> runs", ["desk", "runs", "--json", "--limit", "200"], fake.deployment],
      ["<ns> runs", ["run-ledger", "runs", "--json", "--limit", "200"], fake.deployment],
    ]);
  });

  it("a text that is no namespace, or a command of the kernel's own, starts no process", async () => {
    for (const namespace of ["", "--json", "Desk", "a b", "retire", "schedule"]) expect(await oats.runReports(namespace), namespace).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
    expect(await asked()).toEqual([]);
  });

  it("an answer that is not JSON is OATS_NOT_JSON; the kernel's refusal is its code and message", async () => {
    await fake.behave({ "<ns> runs": { stdout: "12 runs\n" } });
    expect(await oats.runReports("desk")).toMatchObject({ ok: false, error: { code: codes.notJson } });
    const refusal = { schemaVersion: 1, ok: false, error: { code: "E_CAPABILITY_UNKNOWN", message: 'no capability provides the command "desk"' } };
    await fake.behave({ "<ns> runs": { stdout: JSON.stringify(refusal) } });
    expect(await oats.runReports("desk")).toEqual({ ok: false, error: { code: "E_CAPABILITY_UNKNOWN", message: 'no capability provides the command "desk"' } });
    // The capability's own "no": `ok` false with its error, as the contract's envelope has it.
    await fake.behave({ "<ns> runs": { stdout: JSON.stringify({ ok: false, error: { code: "DESK_LOCKED", message: "the ledger is being rebuilt" } }) } });
    expect(await oats.runReports("desk")).toEqual({ ok: false, error: { code: "DESK_LOCKED", message: "the ledger is being rebuilt" } });
  });

  it("another api is OATS_BAD_ANSWER; a process that fails with no answer is OATS_FAILED", async () => {
    await fake.behave({ "<ns> runs": { file: "automations/reports-runs-wrong-api.json" } });
    expect(await oats.runReports("desk")).toMatchObject({ ok: false, error: { code: codes.badAnswer } });
    await fake.behave({ "<ns> runs": { stdout: "", stderr: "desk: crashed\n", exit: 2 } });
    expect(await oats.runReports("desk")).toMatchObject({ ok: false, error: { code: codes.failed } });
  });

  it("one that does not answer in the read's time is stopped: OATS_TIMEOUT", async () => {
    await fake.behave({ "<ns> runs": { file: "automations/reports-runs.json", sleepMs: 60_000 } });
    const slow = createOats({ bin: fake.bin, cwd: fake.deployment, processes, timeouts: { read: 300 } });
    expect(await slow.runReports("desk")).toMatchObject({ ok: false, error: { code: codes.timeout } });
  });
});

describe("which row a report is of", () => {
  const of = (automation: RunReport["automation"]) => ({ automation });
  const schedule = (id: string) => ({ kind: "schedule" as const, id });

  it("its qualified id is the row's id", () => {
    expect(reportIsOf(of({ kind: "schedule", id: "weekly", qualifiedId: "member/weekly" }), schedule("member/weekly"))).toBe(true);
    expect(reportIsOf(of({ kind: "schedule", id: "weekly", qualifiedId: "local/weekly" }), schedule("local/weekly"))).toBe(true);
    expect(reportIsOf(of({ kind: "schedule", id: "weekly", qualifiedId: "member/weekly" }), schedule("other/weekly"))).toBe(false);
    // A qualified id with a slash is the whole address: its bare id is no local row's.
    expect(reportIsOf(of({ kind: "schedule", id: "weekly", qualifiedId: "member/weekly" }), schedule("local/weekly"))).toBe(false);
  });

  it("with a qualified id that holds no slash, or none, its id is a local row's", () => {
    expect(reportIsOf(of({ kind: "schedule", id: "weekly", qualifiedId: "weekly" }), schedule("local/weekly"))).toBe(true);
    expect(reportIsOf(of({ kind: "schedule", id: "weekly", qualifiedId: null }), schedule("local/weekly"))).toBe(true);
    expect(reportIsOf(of({ kind: "schedule", id: "weekly", qualifiedId: null }), schedule("member/weekly"))).toBe(false);
    expect(reportIsOf(of({ kind: "schedule", id: null, qualifiedId: "weekly" }), schedule("local/weekly"))).toBe(false);
  });

  it("a report that names a kind is never the other kind's row; one that names none is matched by its id", () => {
    expect(reportIsOf(of({ kind: "trigger", id: "weekly", qualifiedId: "local/weekly" }), schedule("local/weekly"))).toBe(false);
    expect(reportIsOf(of({ kind: null, id: "weekly", qualifiedId: "local/weekly" }), schedule("local/weekly"))).toBe(true);
    expect(reportIsOf(of({ kind: null, id: "weekly", qualifiedId: "local/weekly" }), { kind: "trigger", id: "local/weekly" })).toBe(true);
  });

  it("a run a person started by hand is no row's", () => {
    expect(reportIsOf(of(null), schedule("local/weekly"))).toBe(false);
  });

  it("the fixture's reports land on their rows, newest first, and one of a row that is gone lands on none", () => {
    const runs = reports();
    expect(reportsOf(runs, schedule("oats-real/nightly-digest")).map((entry) => entry.instance)).toEqual(["digest-writer-b", "digest-writer-c", "digest-writer-a"]);
    expect(reportsOf(runs, schedule("local/daily-review")).map((entry) => entry.instance)).toEqual(["oats-developer-review-a"]);
    expect(reportsOf(runs, schedule("local/hourly-check")).map((entry) => entry.instance)).toEqual(["hourly-check-a"]);
    expect(reportsOf(runs, { kind: "trigger", id: "local/pr-triage" }).map((entry) => entry.instance)).toEqual(["pr-triage-7"]);
    expect(reportsOf(runs, { kind: "trigger", id: "oats-real/proposal-review" }).map((entry) => entry.instance)).toEqual(["proposal-review-41"]);
    expect(reportsOf(runs, schedule("local/weekly-cleanup"))).toEqual([]);
    expect(reportsOf([...runs].reverse(), schedule("oats-real/nightly-digest")).map((entry) => entry.instance)).toEqual(["digest-writer-b", "digest-writer-c", "digest-writer-a"]);
  });

  it("newest first never trusts the order given, and a time that cannot be read sorts last", () => {
    expect(newestFirst([{ startedAt: "2026-01-01T00:00:00Z" }, { startedAt: "nonsense" }, { startedAt: "2026-03-01T00:00:00Z" }]).map((entry) => entry.startedAt)).toEqual(["2026-03-01T00:00:00Z", "2026-01-01T00:00:00Z", "nonsense"]);
  });
});

describe("a report's state", () => {
  const WAITING = { since: "2026-12-04T09:45:00.000Z", text: "Which one?" };
  const END = "2026-12-04T09:49:00.000Z";

  it("is its outcome when it has one, whatever else it says", () => {
    expect(reportState({ outcome: "ok", waiting: null, endedAt: END })).toBe("ok");
    expect(reportState({ outcome: "failed", waiting: WAITING, endedAt: null })).toBe("failed");
    expect(reportState({ outcome: "blocked", waiting: null, endedAt: null })).toBe("blocked");
  });

  it("else it needs an answer while it waits and has not ended", () => {
    expect(reportState({ outcome: null, waiting: WAITING, endedAt: null })).toBe("waiting");
  });

  it("else it ended without a report when it has an end, a wait or none", () => {
    expect(reportState({ outcome: null, waiting: null, endedAt: END })).toBe("unreported");
    expect(reportState({ outcome: null, waiting: WAITING, endedAt: END })).toBe("unreported");
  });

  it("else it is running", () => {
    expect(reportState({ outcome: null, waiting: null, endedAt: null })).toBe("running");
  });
});
