// Run reports, read: `oats <namespace> runs --json --limit 200`, where the namespace is the
// plugin's setting `reports`: the command namespace of a capability that records what each run
// did, for whom, and how it ended (README "Run reports", version 1). The kernel's own lists never
// say that. This adapter knows the contract and no capability: the answer is one JSON object
// `{ok: true, reportsApi: 1, runs: [...]}`; anything else is a typed error, and the page then says
// that the reports could not be read while the lists stay as they are. Every text of a report is
// an agent's: it is made a display line here, on the machine, before it leaves it. What the page
// does not draw (a run's events, its task, its home, …) is not read and never forwarded.
import { z } from "zod";
import { isReportsNamespace, REPORTS_API, REPORTS_LIMIT, SAMPLE_API, sampleSpec, SCHEDULE_ID } from "../contract/automations.js";
import type { RunReport, RunReports, SampleSpec } from "../contract/automations.js";
import { newestFirst } from "../model/automations.js";
import { displayLine } from "../model/text.js";
import { record, text, type Json } from "./automations-read.js";
import { shaped } from "./envelope.js";
import { codes, err, ok, type Result } from "./result.js";
import type { Runner } from "./runner.js";

/** The namespace as one argv element, or the refusal: no process starts for a text that is not one. */
export function checkReportsNamespace(namespace: string): Result<string> {
  return isReportsNamespace(namespace) ? ok(namespace) : err(codes.invalidInput, "the reports setting is not the command namespace of a capability");
}

export function runReportsArgv(namespace: string): Result<string[]> {
  const checked = checkReportsNamespace(namespace);
  return checked.ok ? ok([checked.value, "runs", "--json", "--limit", String(REPORTS_LIMIT)]) : checked;
}

/** A time as the capability wrote it, when it is one. */
const time = (value: unknown): string | null => {
  const at = text(value);
  return at !== null && Number.isFinite(Date.parse(at)) ? at : null;
};
/** An automation's id: only ever compared with a row's, so one out of the kernel's grammar is no id. */
const automationId = (value: unknown): string | null => {
  const id = text(value);
  return id !== null && SCHEDULE_ID.test(id) ? id : null;
};

function automationOf(raw: unknown): RunReport["automation"] {
  if (!record(raw)) return null;
  const automation = { kind: raw.kind === "schedule" || raw.kind === "trigger" ? (raw.kind as "schedule" | "trigger") : null, id: automationId(raw.id), qualifiedId: automationId(raw.qualifiedId) };
  return automation.id === null && automation.qualifiedId === null ? null : automation;
}

/** One run of the answer as the page's report, or null for something that is no run (no id, or no time it started). */
export function runReportOf(raw: unknown): RunReport | null {
  if (!record(raw)) return null;
  const runId = displayLine(raw.runId);
  const startedAt = time(raw.startedAt);
  if (runId === null || startedAt === null) return null;
  const waiting: Json | null = record(raw.waiting) ? raw.waiting : null;
  return {
    runId,
    automation: automationOf(raw.automation),
    owner: record(raw.owner) ? displayLine(raw.owner.name) : null,
    instance: displayLine(raw.instance),
    startedAt,
    endedAt: time(raw.endedAt),
    // An outcome this version does not name says nothing: the run is then judged by its other facts.
    outcome: raw.outcome === "ok" || raw.outcome === "failed" || raw.outcome === "blocked" ? raw.outcome : null,
    summary: displayLine(raw.summary),
    waiting: waiting === null ? null : { since: time(waiting.since), text: displayLine(waiting.text) },
  };
}

const answered = z.looseObject({ ok: z.literal(true), reportsApi: z.literal(REPORTS_API), runs: z.array(z.unknown()) });

/**
 * The capability's answer as the runs the page draws: newest started first (its order is not
 * trusted), at most REPORTS_LIMIT. One run the plugin cannot read never fails the others; an
 * answer that is not version 1's (`ok` not true, another or no `reportsApi`, no `runs`) is
 * OATS_BAD_ANSWER.
 */
export function parseRunReports(document: unknown, namespace: string): Result<RunReports> {
  const parsed = shaped(answered, document, `oats ${namespace} runs`);
  if (!parsed.ok) return parsed;
  const runs = parsed.value.runs.map(runReportOf).filter((run): run is RunReport => run !== null);
  return ok({ runs: newestFirst(runs).slice(0, REPORTS_LIMIT) });
}

export function sampleArgv(namespace: string): Result<string[]> {
  const checked = checkReportsNamespace(namespace);
  return checked.ok ? ok([checked.value, "sample", "--json"]) : checked;
}

const sampled = z.looseObject({ ok: z.literal(true), sampleApi: z.literal(SAMPLE_API), sample: z.unknown() });
/** Every text of a sample as one display line, as a report's texts are: it is a file's, written by whoever wrote the capability. */
const lines = <T,>(value: T): T => {
  if (typeof value === "string") return (displayLine(value) ?? "") as T;
  if (Array.isArray(value)) return value.map(lines) as T;
  if (record(value)) return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, key === "name" || key === "role" || key === "agent" || key === "cron" || key === "kind" || key === "outcome" || key === "state" ? each : lines(each)])) as T;
  return value;
};

/**
 * The capability's answer as the sample the page draws. All or nothing: an answer that is not
 * version 1's, or a sample that is not the contract's shape (a name out of its grammar, a text too
 * long, too many of something, a field it does not know), is OATS_BAD_ANSWER, and nothing of it is drawn.
 */
export function parseSample(document: unknown, namespace: string): Result<{ sample: SampleSpec }> {
  const parsed = shaped(sampled, document, `oats ${namespace} sample`);
  if (!parsed.ok) return parsed;
  const sample = shaped(sampleSpec, parsed.value.sample, `oats ${namespace} sample`);
  if (!sample.ok) return sample;
  // A text that the display filter empties (or withholds) stays a text: the shape was checked before it.
  const shownSample = sampleSpec.safeParse(lines(sample.value));
  return shownSample.success ? ok({ sample: shownSample.data }) : err(codes.badAnswer, `oats ${namespace} sample: a text of the sample cannot be shown`);
}

/** The reads' commands. */
export const verbs = (oats: Runner) => ({
  sampleData: (namespace: string, signal?: AbortSignal): Promise<Result<{ sample: SampleSpec }>> => oats.run(sampleArgv(namespace), (document) => parseSample(document, namespace), oats.timeouts.read, signal),
  runReports: (namespace: string, signal?: AbortSignal): Promise<Result<RunReports>> => oats.run(runReportsArgv(namespace), (document) => parseRunReports(document, namespace), oats.timeouts.read, signal),
});
