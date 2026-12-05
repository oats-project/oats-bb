// Automations' kernel adapter, as the rest of the plugin imports it: the reads
// (kernel/automations-read.ts: the lists, a trigger's status, and the parsers of a row that the
// acts share), the acts (kernel/automations-acts.ts, which imports the reads) and the run reports of
// a capability (kernel/automations-reports.ts). This module only joins them, so none of them
// imports another back.
import { verbs as actVerbs } from "./automations-acts.js";
import { verbs as readVerbs } from "./automations-read.js";
import { verbs as reportVerbs } from "./automations-reports.js";
import type { Runner } from "./runner.js";

export * from "./automations-read.js";
export { checkReportsNamespace, parseRunReports, parseSample, runReportOf, runReportsArgv, sampleArgv } from "./automations-reports.js";

/** Automations' commands: the reads, the acts and the run reports. */
export const verbs = (oats: Runner) => ({ ...actVerbs(oats), ...readVerbs(oats), ...reportVerbs(oats) });
