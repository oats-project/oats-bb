// A workspace's own sample below the app (README "Sample data", version 1): the argv, the parser of
// kernel/automations-reports.ts against a capability's answer (test/fixtures/automations/sample.json),
// and the server's answer to the page: the sample; why it could not be read; or null where the
// setting `reports` names no capability. All or nothing: a sample that is not the contract's shape
// is not drawn in part.
import { afterEach, describe, expect, it } from "vitest";
import { REPORTS_SETTING_INVALID, sampleAnswer, sampleSpec } from "../../contract/automations";
import { parseSample, sampleArgv } from "../../kernel/automations";
import { BUILT_IN } from "../../app/agents/sample";
import { DETAIL_WITHHELD } from "../../model/text";
import { startBackend, type Backend } from "../support/backend";
import { recorded } from "./fixtures";

const answer = (): { ok: true; sampleApi: number; sample: Record<string, unknown[]> } => structuredClone(recorded("sample.json")) as never;

describe("the read's command", () => {
  it("is exactly `oats <namespace> sample --json`, for a namespace under the reports' rule", () => {
    expect(sampleArgv("desk")).toEqual({ ok: true, value: ["desk", "sample", "--json"] });
    for (const namespace of ["retire", "--json", "desk sample", "../desk", ""]) expect(sampleArgv(namespace).ok, namespace).toBe(false);
  });
});

describe("the capability's answer", () => {
  it("is the sample as the contract words it; a key beside it that the contract does not name is ignored", () => {
    const parsed = parseSample(answer(), "desk");
    if (!parsed.ok) throw new Error(parsed.error.message);
    expect(sampleSpec.safeParse(parsed.value.sample).success).toBe(true);
    expect(parsed.value.sample.agents.map((agent) => agent.name)).toEqual(["desk-brief-writer", "desk-reviewer", "desk-digest-writer"]);
    expect(parsed.value.sample.automations.map((automation) => [automation.name, automation.runs.length])).toEqual([["weekly-desk-brief", 2], ["daily-desk-digest", 3], ["review-on-open", 0]]);
  });

  it("the built-in sample is of the same contract", () => {
    expect(sampleSpec.safeParse(BUILT_IN).success).toBe(true);
  });

  it("is all or nothing: another version, a name out of its grammar, a text too long, too many of something or an unknown field is OATS_BAD_ANSWER", () => {
    const broken: ((document: ReturnType<typeof answer>) => void)[] = [
      (document) => void (document.sampleApi = 2),
      (document) => void ((document.sample.agents![0] as { name: string }).name = "Desk Writer"),
      (document) => void ((document.sample.agents![0] as { name: string }).name = "../../etc/passwd"),
      (document) => void ((document.sample.automations![0] as { what: string }).what = "x".repeat(401)),
      (document) => void ((document.sample.automations![0] as { cron: string }).cron = "0 8 * * 1; rm -rf /"),
      (document) => void ((document.sample.automations![0] as { events: string[] }).events = ["deleted"]),
      (document) => void ((document.sample.agents![0] as { command?: string }).command = "oats retire everyone"),
      (document) => void (document.sample.agents = Array.from({ length: 41 }, (_, index) => ({ ...(document.sample.agents![0] as object), name: `agent-${index}` }))),
      (document) => void ((document.sample.agents![0] as { messages: unknown[] }).messages = Array.from({ length: 13 }, () => ({ kind: "note", minutesAgo: 1, text: "A note." }))),
      (document) => void ((document.sample.agents![0] as { startedMinutesAgo: number }).startedMinutesAgo = -5),
      (document) => void delete document.sample.runs,
    ];
    for (const [index, change] of broken.entries()) {
      const document = answer();
      change(document);
      expect(parseSample(document, "desk"), `change ${index}`).toMatchObject({ ok: false, error: { code: "OATS_BAD_ANSWER" } });
    }
    expect(parseSample({ ok: false }, "desk")).toMatchObject({ ok: false });
    expect(parseSample("a sample", "desk")).toMatchObject({ ok: false });
  });

  it("every text is one display line: a credential's shape is withheld, never drawn", () => {
    const document = answer();
    (document.sample.runs![0] as { summary: string }).summary = "token ghp_abcdefghijklmnopqrstuvwxyz0123456789ABCD leaked";
    const parsed = parseSample(document, "desk");
    if (!parsed.ok) throw new Error(parsed.error.message);
    expect(parsed.value.sample.runs[0]!.summary).toBe(DETAIL_WITHHELD);
  });
});

describe("the server's answer to the page", () => {
  let backend: Backend | undefined;
  afterEach(async () => {
    await backend?.dispose();
    backend = undefined;
  });
  const SAMPLE = "<ns> sample";
  const argvs = async (running: Backend) => (await running.fake.calls()).filter((call) => call.verb === SAMPLE).map((call) => call.argv);

  it("with no capability named there is no sample of the workspace, and no process runs", async () => {
    backend = await startBackend();
    expect(await backend.rpc("automationsSample")).toBeNull();
    expect(await argvs(backend)).toEqual([]);
  });

  it("with one named, the host runs exactly `oats <namespace> sample --json` in the deployment and the sample is answered", async () => {
    backend = await startBackend({ settings: { reports: "desk" } });
    const answered = sampleAnswer.parse(await backend.rpc("automationsSample"));
    if (answered === null || !answered.ok) throw new Error("no sample");
    expect(answered.sample.automations.map((automation) => automation.name)).toEqual(["weekly-desk-brief", "daily-desk-digest", "review-on-open"]);
    const calls = (await backend.fake.calls()).filter((call) => call.verb === SAMPLE);
    expect(calls.map((call) => [call.argv, call.cwd])).toEqual([[["desk", "sample", "--json"], backend.fake.deployment]]);
  });

  it("a capability without the command, or an answer that is not a sample, is answered as that (never thrown): the page has its built-in one", async () => {
    const refusal = { schemaVersion: 1, ok: false, error: { code: "E_USAGE", message: 'desk: unknown command "sample"' } };
    for (const [behaviour, code] of [[{ stdout: JSON.stringify(refusal) }, "E_USAGE"], [{ stdout: JSON.stringify({ ok: true, sampleApi: 1, sample: { agents: "many" } }) }, "OATS_BAD_ANSWER"], [{ stdout: "", stderr: "desk: crashed\n", exit: 2 }, "OATS_FAILED"]] as const) {
      backend = await startBackend({ settings: { reports: "desk" }, verbs: { [SAMPLE]: behaviour } });
      expect(await backend.rpc("automationsSample")).toMatchObject({ ok: false, code });
      await backend.dispose();
      backend = undefined;
    }
  });

  it("a setting that is no namespace reaches no process", async () => {
    backend = await startBackend({ settings: { reports: "desk; rm -rf /" } });
    expect(await backend.rpc("automationsSample")).toMatchObject({ ok: false, code: REPORTS_SETTING_INVALID });
    expect(await argvs(backend)).toEqual([]);
  });
});
