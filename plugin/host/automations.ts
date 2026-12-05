// Automations' host verbs: the reads (`oats schedule list`, `oats trigger list`,
// `oats trigger status <id>`, and a capability's run reports: `oats <namespace> runs`) and the acts on a row (on and off, run now, test, a summary, delete,
// check a run) and on this host (install the scheduler's timer).
import type { host } from "../contract/automations.js";
import type { Handlers, HostCore } from "./core.js";

export const handlers = (core: HostCore): Handlers<typeof host> => ({
  scheduleList: (base, context) => core.run(base, context, (oats) => oats.scheduleList(context.signal)),
  triggerList: (base, context) => core.run(base, context, (oats) => oats.triggerList(context.signal)),
  triggerStatus: ({ id, source, ...base }, context) => core.run(base, context, (oats) => oats.triggerStatus(id, source, context.signal)),
  runReports: ({ namespace, ...base }, context) => core.run(base, context, (oats) => oats.runReports(namespace, context.signal)),
  sampleData: ({ namespace, ...base }, context) => core.run(base, context, (oats) => oats.sampleData(namespace, context.signal)),

  automationEnable: ({ kind, id, enabled, ...base }, context) => core.run(base, context, (oats) => oats.automationEnable(kind, id, enabled, context.signal)),
  scheduleRun: ({ id, ...base }, context) => core.run(base, context, (oats) => oats.scheduleRun(id, context.signal)),
  automationTest: ({ kind, id, source, runSource, ...base }, context) => core.run(base, context, (oats) => oats.automationTest(kind, id, { source, runSource }, context.signal)),
  automationDescribe: ({ kind, id, description, ...base }, context) => core.run(base, context, (oats) => oats.automationDescribe(kind, id, description, context.signal)),
  scheduleRemove: ({ id, ...base }, context) => core.run(base, context, (oats) => oats.scheduleRemove(id, context.signal)),
  scheduleReconcile: ({ id, ...base }, context) => core.run(base, context, (oats) => oats.scheduleReconcile(id, context.signal)),
  schedulerEnable: (base, context) => core.run(base, context, (oats) => oats.schedulerEnable(context.signal)),
});
