// What the Automations page says about a row, in the Desktop's words (awebai/oats
// packages/desktop/renderer/automation-rows.mjs and views/automations.mjs at a4a43220). Pure
// functions over the rows of contract/automations.ts: no bb and no React import. Nothing here
// derives a placement: the kernel's `runsHere`, `reason` and `enabledHere` are read as given.
import { REPORTS_SETTING_INVALID } from "../../contract/automations";
import type { AutomationHost, AutomationKind, AutomationList, AutomationOn, AutomationRow, AutomationRun, AutomationScheduler, AutomationSoul, RunReport } from "../../contract/automations";
import { eventLabel, PULL_REQUEST, reportState } from "../../model/automations";
import type { ReportState } from "../../model/automations";
import { displayLine, MAX_DISPLAY_LINE, refusalCode } from "../ui/text";

export const TITLES: Record<AutomationKind, string> = { schedule: "Schedules", trigger: "Triggers" };
export const NOUNS: Record<AutomationKind, string> = { schedule: "schedule", trigger: "trigger" };

// ---- the machine the page is about ----
/**
 * The machine that holds the deployment, as the page names it: bb's name for it, as the sidebar
 * does. "Here" on this page is that machine, which need not be the computer the person sits at,
 * so where the Desktop says "this computer" (it runs on the computer it is on) the page says the
 * name, in one form everywhere. Only while bb gives no name does it keep the Desktop's words.
 * `on` stands inside a sentence, `name` where it starts one or is a label.
 */
export type Here = { on: string; name: string };
export function hereOf(machine: string | null | undefined): Here {
  const name = displayLine(machine);
  return name === null ? { on: "this computer", name: "This computer" } : { on: name, name };
}
/** The machine while bb has not named it. */
export const HERE: Here = hereOf(null);

// ---- groups, the filter and the search ----
export const GROUPS = [{ id: "here" }, { id: "attention" }, { id: "elsewhere" }] as const;
/** The first group's heading while the host scheduler is off: nothing runs here then, and the page never says it does. */
export const hereWhileOff = (here: Here = HERE): string => `Set to run on ${here.on}`;
export const groupTitle = (id: (typeof GROUPS)[number]["id"], running: boolean, here: Here): string =>
  id === "here" ? (running ? `Runs on ${here.on}` : hereWhileOff(here)) : id === "attention" ? "Needs attention here" : "Runs elsewhere";
/** The groups in page order, each with its rows; a group with no row is left out. `running` is false while the host scheduler is off. */
export function groupRows(rows: readonly AutomationRow[], running = true, here: Here = HERE) {
  return GROUPS.map((group) => ({ ...group, title: groupTitle(group.id, running, here), rows: rows.filter((row) => row.group === group.id) })).filter((group) => group.rows.length > 0);
}

export type OriginFilter = "all" | "workspace" | "local";
export const ORIGIN_FILTERS: readonly { id: OriginFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "workspace", label: "Workspace" },
  { id: "local", label: "Local" },
];

/** The origin filter and the search: the id, the soul, the task or wake message, the summary, where it runs and as whom. */
export function filterRows(rows: readonly AutomationRow[], { origin = "all", query = "" }: { origin?: OriginFilter; query?: string } = {}): AutomationRow[] {
  const needle = query.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (origin === "all" || row.origin.kind === origin) &&
      (needle === "" ||
        [row.id, row.soul?.name, row.task, row.message, row.description, row.runsOn, row.owner].some((value) => typeof value === "string" && value.toLowerCase().includes(needle))),
  );
}

// ---- the summary line ----
const PROMPT_LINE = "No summary set — first line of the prompt";
/**
 * The row's summary: the authored description, else the first non-empty line of what it sends to
 * an agent (a spawn's or a trigger's task, a wake's message), marked derived; else null (a command
 * or an operation: "No summary", never a label made from its argv).
 */
export function summaryLine(row: AutomationRow): { text: string; title: string; derived: boolean } | null {
  if (row.description !== null) return { text: row.description, title: row.description, derived: false };
  const prompt = row.run === "wake" ? row.message : row.run === "spawn" ? row.task : null;
  const first = prompt === null ? undefined : prompt.split(/\r\n|[\n\r\u2028\u2029]/).map((line) => line.trim()).find((line) => line !== "");
  return first === undefined ? null : { text: first, title: PROMPT_LINE, derived: true };
}

// ---- a soul and where it comes from ----
/** A soul's origin in words: the short form under its name, the long form as its title. */
export function soulOriginText(origin: AutomationSoul["origin"]): { short: string; long: string } {
  if (origin === null) return { short: "not found here", long: "This name does not resolve in this workspace (or there is no snapshot yet)" };
  if (origin.kind === "package") return { short: `package ${origin.package ?? ""}`.trim(), long: `A soul of the locked package ${[origin.package, origin.version].filter(Boolean).join(" ")}` };
  if (origin.kind === "member") return { short: origin.member ?? "member", long: `A soul in the member ${origin.member ?? origin.repoKey ?? ""}` };
  if (origin.kind === "external") return { short: "external", long: `An external soul${origin.source !== null ? ` from ${origin.source}` : ""}` };
  if (origin.kind === "ambiguous") return { short: "ambiguous name", long: `${origin.candidates ?? "Several"} souls answer to this name; a spawn needs the qualified name` };
  return { short: origin.kind, long: origin.kind };
}

/** A harness's display name (Claude, Pi, Codex), else the value as reported. */
export function harnessName(value: string): string {
  const names: Record<string, string> = { claude: "Claude", pi: "Pi", codex: "Codex" };
  const reported = value.trim();
  return names[reported.toLowerCase()] ?? reported;
}

// ---- when ----
const pad = (n: string): string => n.padStart(2, "0");
const DAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
/** Common cron shapes in words; anything else is null (the page then shows the cron itself). */
export function cronInWords(cron: string | null): string | null {
  const fields = cron === null ? [] : cron.trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const [min, hour, dom, mon, dow] = fields as [string, string, string, string, string];
  const every = /^\*\/(\d+)$/.exec(min);
  if (every && hour === "*" && dom === "*" && mon === "*" && dow === "*") return `Every ${every[1]} minutes`;
  if (min === "0" && hour === "*" && dom === "*" && mon === "*" && dow === "*") return "Every hour";
  if (!/^\d+$/.test(min) || !/^\d+$/.test(hour) || dom !== "*" || mon !== "*") return null;
  const at = `${pad(hour)}:${pad(min)}`;
  if (dow === "*") return `Daily at ${at}`;
  if (dow === "1-5") return `Weekdays at ${at}`;
  if (/^[0-6]$/.test(dow)) return `${DAYS[Number(dow)]} at ${at}`;
  return null;
}

/** A timestamp relative to now ("in 5 min", "2 h ago"), with the absolute time for its title. */
export function relativeTime(iso: string | null, now: number): { label: string; title: string } | null {
  const at = Date.parse(iso ?? "");
  if (!Number.isFinite(at)) return null;
  const delta = at - now;
  const size = Math.abs(delta);
  const future = delta > 0;
  const unit = size < 60e3 ? null : size < 3600e3 ? `${Math.round(size / 60e3)} min` : size < 86400e3 ? `${Math.round(size / 3600e3)} h` : `${Math.round(size / 86400e3)} d`;
  return { label: unit === null ? (future ? "in under a minute" : "less than a minute ago") : future ? `in ${unit}` : `${unit} ago`, title: new Date(at).toLocaleString() };
}
/**
 * When something that has happened did (a run, a fire, a poll, a check), relative to now. It is
 * never said to lie ahead: a time the kernel stamped a moment after the page's own clock (two
 * clocks, or a page drawn from an older tick) reads as less than a minute ago.
 */
export function pastTime(iso: string | null, now: number): { label: string; title: string } | null {
  const at = Date.parse(iso ?? "");
  return relativeTime(iso, Number.isFinite(at) ? Math.max(now, at) : now);
}

// ---- a trigger's source ----
export type CapabilitySource = { id: string | null; capability: string | null; name: string | null; lookup: string | null };
// The kernel's capability-name grammar: only such a name is ever looked up (Open capability).
const CAPABILITY_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
/**
 * A capability source, from a trigger's `on`: `on.source` is `<capability>:<source>`, an open
 * string (anything that is not github.pull_request). Null for a pull-request trigger and for a
 * definition with no readable source. `status`: the status row's own `source`, preferred.
 */
export function capabilitySource(on: AutomationOn | null, status: { capability: string | null; name: string | null } | null = null): CapabilitySource | null {
  const id = on?.source ?? null;
  if (id === null || id === PULL_REQUEST) return null;
  const at = id.indexOf(":");
  const split = at > 0 ? [id.slice(0, at), id.slice(at + 1)] : [id, ""];
  const capability = status?.capability || split[0]!;
  const name = status?.name || split[1]!;
  return { id: displayLine(id), capability: displayLine(capability), name: displayLine(name), lookup: CAPABILITY_NAME.test(capability) ? capability : null };
}
/** "acme.graph · harvest-branches": how a capability source is named everywhere. */
export const sourceLabel = (source: { capability: string | null; name: string | null } | null): string | null =>
  [source?.capability, source?.name].filter(Boolean).join(" · ") || null;

const SOURCES: Record<string, string> = { [PULL_REQUEST]: "Pull request" };
export type OnSummary = { title: string; repo: string | null; labels: string[]; base: string | null; poll: string | null; source: CapabilitySource | null; events: string[] };
/**
 * A trigger's event in words: "Pull request opened, reopened", with its repo, labels and base. A
 * capability source's is "<capability> · <name>: <events>", its event names as the source declares them.
 */
export function onSummary(on: AutomationOn | null): OnSummary | null {
  if (on === null) return null;
  const source = capabilitySource(on);
  if (source !== null) {
    const events = on.events.map((event) => displayLine(event)).filter((event): event is string => event !== null);
    return { title: [sourceLabel(source), events.join(", ")].filter(Boolean).join(": "), repo: null, labels: [], base: null, poll: displayLine(on.poll), source, events };
  }
  const events = on.events.map((event) => event.replace(/_/g, " "));
  return {
    title: [(on.source !== null ? SOURCES[on.source] : undefined) ?? on.source ?? "Event", events.join(", ")].filter(Boolean).join(" "),
    repo: on.repo !== null ? on.repo.replace(/^github\.com\//, "") : null,
    labels: on.labels,
    base: on.base,
    poll: on.poll,
    source: null,
    events,
  };
}

/** A poll failure's cause in words; an unknown cause shows its code as it is. */
const CAUSES: Record<string, string> = {
  exit: "the source's command failed",
  result: "the source's answer was not valid",
  "too-many-events": "the source returned too many events",
  timeout: "the source's command timed out",
  refused: "the source refused",
  resolution: "the source could not be found",
};
export const causeWords = (cause: string | null): string | null => (cause !== null && Object.hasOwn(CAUSES, cause) ? CAUSES[cause]! : displayLine(cause));
/** Why OATS refused an event, in words; an unknown rule shows its code. */
const RULES: Record<string, string> = {
  shape: "not an event object",
  "unknown-key": "an unknown key",
  key: "a bad key",
  subject: "a bad subject",
  event: "an event this source doesn't declare",
  url: "a URL that isn't allowed",
  fields: "a field that isn't allowed",
  "duplicate-key": "a repeated key",
};
export const ruleWords = (rule: string | null): string | null => (rule !== null && Object.hasOwn(RULES, rule) ? RULES[rule]! : displayLine(rule));

/** At most this many parameters, refused events and skipped items are listed; the rest are counted. */
export const PARAMS_SHOWN = 16;
export const EVENTS_SHOWN = 10;
/**
 * A capability-source trigger's parameters as display-only lines: `name = value`, as written,
 * through the display filter; nothing is substituted, linked or interpreted. A value cut to fit
 * a line says so, as does an empty one and one that is not text.
 */
export function sourceParams(on: AutomationOn | null): { count: number; lines: { text: string | null; note: string | null }[]; more: number } {
  const entries = on?.params ?? [];
  const lines = entries.slice(0, PARAMS_SHOWN).map(({ name, value }) => {
    if (value === null) return { text: displayLine(name), note: "Its value is not text: not shown." };
    const whole = `${name} = ${value}`;
    return { text: displayLine(whole), note: value === "" ? "Its value is empty." : whole.length > MAX_DISPLAY_LINE ? `Cut at ${MAX_DISPLAY_LINE} characters: the end is not shown.` : null };
  });
  return { count: entries.length, lines, more: Math.max(0, entries.length - PARAMS_SHOWN) };
}

/** The lead-ins of the quote treatment: whose text a quoted line is, in the product's own words. */
export const LEAD_INS = {
  /** a trigger source's own words: a skipped item's why, a refused event's text, its refusal */
  source: (capability: string | null, name: string | null): string => `${[capability, name].filter(Boolean).join(" · ") || "The source"} says:`,
  /** a workspace or local trigger file's values (its parameters) */
  triggerFile: "From the trigger file:",
} as const;

// ---- the prompt's fields ----
/** The fields a pull-request trigger's templates take, and a capability source's (which also takes `{fields.<name>}`). */
export const PULL_REQUEST_TASK_FIELDS = ["repo", "number", "url", "event", "headSha", "trigger", "subject", "key"] as const;
export const SOURCE_TASK_FIELDS = ["trigger", "source", "subject", "event", "key", "url"] as const;
export type TaskPart = { text: string } | { field: string };
/** A trigger's task template split into text and the fields the kernel fills from the event, for highlighting. */
export function taskParts(task: string, on: AutomationOn | null): TaskPart[] {
  const named = capabilitySource(on) !== null;
  const fields: readonly string[] = named ? SOURCE_TASK_FIELDS : PULL_REQUEST_TASK_FIELDS;
  const pattern = new RegExp(`\\{(${[...fields, ...(named ? ["fields\\.[A-Za-z][A-Za-z0-9_]{0,39}"] : [])].join("|")})\\}`, "g");
  const parts: TaskPart[] = [];
  let at = 0;
  for (const match of task.matchAll(pattern)) {
    if (match.index > at) parts.push({ text: task.slice(at, match.index) });
    parts.push({ field: match[1]! });
    at = match.index + match[0].length;
  }
  if (at < task.length) parts.push({ text: task.slice(at) });
  return parts;
}

// ---- where it runs ----
/** "github.com/acme-kb-bot" as its host and login. */
export function ownerParts(owner: string | null): { host: string; login: string } | null {
  const match = owner === null ? null : /^([^/\s]+)\/([^/\s]+)$/.exec(owner);
  return match ? { host: match[1]!, login: match[2]! } : null;
}

/** Who this machine's gh is logged in as on the owner's GitHub host: "github.com/alex", "not logged in", or null when the kernel does not say. */
export function hostLogin(host: AutomationHost, owner: string | null): string | null {
  const parts = ownerParts(owner);
  if (parts === null || !Object.hasOwn(host.ghUser, parts.host)) return null;
  const login = host.ghUser[parts.host];
  return login ? `${parts.host}/${login}` : "not logged in";
}

/** The tone of a placement: it runs here (ok), it cannot (bad), it is off here or another computer's (muted). */
export type Tone = "ok" | "bad" | "muted";
/** Where a row runs, in words, with the tone of its dot and the detail behind it. */
export function placementText(row: AutomationRow, host: AutomationHost, running = true, here: Here = HERE): { label: string; tone: Tone; detail: string | null } {
  const placed = placedText(row, host, here);
  // A row that would run here does not while the host scheduler is off: its mark is not the one of a thing that runs.
  return placed.tone === "ok" && !running ? { ...placed, tone: "muted", detail: schedulerOff(here).title } : placed;
}
function placedText(row: AutomationRow, host: AutomationHost, here: Here): { label: string; tone: Tone; detail: string | null } {
  if (row.origin.kind === "local") {
    // A local row that is on but cannot run (its definition is invalid or unreadable) is not drawn as one that runs: it says what it is.
    if (row.enabledHere && !row.runsHere) return { label: row.unreadable !== null ? "Unreadable" : row.invalid !== null ? "Invalid" : "Doesn't run here", tone: "bad", detail: row.reasonDetail ?? row.unreadable?.message ?? row.invalid?.message ?? null };
    return { label: here.name, tone: row.enabledHere ? "ok" : "muted", detail: `Local: runs on ${here.on} as its own gh login` };
  }
  if (row.reason === "owner-mismatch") return { label: "Wrong account here", tone: "bad", detail: row.reasonDetail };
  if (row.reason === "untrusted") return { label: "Not trusted here", tone: "bad", detail: row.reasonDetail };
  if (row.reason === "other") return { label: "Doesn't run here", tone: "bad", detail: row.reasonDetail ?? `reason: ${row.reasonCode}` };
  if (row.reason === "host-unnamed") return { label: row.runsOn ?? "Not named", tone: "muted", detail: hostUnnamed(here).title };
  if (row.reason === "assigned-elsewhere") return { label: row.runsOn ?? "Another host", tone: "muted", detail: row.reasonDetail };
  return { label: here.name, tone: row.enabledHere ? "ok" : "muted", detail: host.name !== null ? `${here.name}'s host name is ${host.name}` : null };
}

/** Under where it runs: "local", or the account it acts as. */
export function actsAs(row: AutomationRow): string {
  if (row.origin.kind === "local") return "local";
  const owner = ownerParts(row.owner);
  return owner !== null ? `as @${owner.login}` : (row.owner ?? "");
}

// ---- the host scheduler ----
/** Nothing runs unless the host timer is installed, active and registered for this deployment. */
export const schedulerOn = (scheduler: AutomationScheduler): boolean => scheduler.installed && scheduler.active && scheduler.registered !== false;
/** The header's line: "Scheduler on · checked 2 min ago · up to 5 at once", or "Scheduler off". */
export function schedulerLine(scheduler: AutomationScheduler, now: number): string {
  if (!schedulerOn(scheduler)) return "Scheduler off";
  const checked = pastTime(scheduler.lastTick, now);
  return ["Scheduler on", checked !== null ? `checked ${checked.label}` : null, scheduler.maxConcurrent !== null ? `up to ${scheduler.maxConcurrent} at once` : null].filter(Boolean).join(" · ");
}
// The two notices above a list. The Desktop says each as one sentence in a banner; the plugin's
// notice has a title, so the sentence's first clause is the title and the rest follows (WORDS.md).
export const schedulerOff = (here: Here = HERE) => ({ title: `The scheduler is not running on ${here.on}`, detail: "Nothing here runs until it is enabled." }) as const;
export const hostUnnamed = (here: Here = HERE) => ({ title: `${here.name} has no host name in OATS` }) as const;
export const hostUnnamedDetail = (kind: AutomationKind): string =>
  `It runs none of the workspace's ${TITLES[kind].toLowerCase()}. Name it in this deployment's local settings to take on the ones assigned to it.`;
/** What helps there, said where the notice is: the plugin has no act for it, so the place and the key are named. */
export const hostNameHow = (here: Here = HERE): string => `In the deployment's oats-local.yaml on ${here.on}, set host: name: to the name it goes by in the workspace, then press Refresh.`;
/** An empty list: creating one from here is not built yet, so the page says how it is done today. */
export const emptyHow = (kind: AutomationKind, here: Here = HERE): string =>
  `Commit one to a member repository's ${NOUNS[kind]}s folder to share it with the workspace, or add a local one on ${here.on} with oats ${NOUNS[kind]} add. Creating one from this page is not built yet.`;
/** The notices a list shows above its rows: this host has no name, and the host timer is off. */
export function listBanners(list: AutomationList): { hostUnnamed: boolean; schedulerOff: boolean } {
  return {
    hostUnnamed: list.host.name === null && list.rows.some((row) => row.reason === "host-unnamed"),
    schedulerOff: list.scheduler !== null && !schedulerOn(list.scheduler) && list.rows.some((row) => row.runsHere),
  };
}

/** The line under a list: how old the workspace's items are, and what a sync could not read. */
export function snapshotLine(list: AutomationList, now: number): string {
  const taken = list.snapshot !== null ? relativeTime(list.snapshot.takenAt, now) : null;
  const title = TITLES[list.kind].toLowerCase();
  return [
    list.snapshot !== null ? `Workspace ${title} as of the last sync${taken !== null ? ` (${taken.label})` : ""}` : "Workspace items appear after the next sync",
    list.snapshot !== null && list.snapshot.problems > 0 ? `${list.snapshot.problems} discovery ${list.snapshot.problems === 1 ? "problem" : "problems"}` : null,
    "Only members you can read in Git contribute.",
  ]
    .filter(Boolean)
    .join(" · ");
}

// ---- last and next ----
/** A run's outcome in the list's words (lower case, after "Last 2 h ago · "). */
const OUTCOMES: Record<string, string> = {
  launched: "agent launched",
  active: "agent active",
  running: "agent active",
  ended: "run ended",
  stopped: "agent stopped",
  unknown: "launch state unknown",
  "launch-failed": "launch failed",
  skipped: "skipped",
  delivered: "wake delivered",
};
export const outcomeWords = (outcome: string | null): string | null => (outcome === null ? null : (OUTCOMES[outcome] ?? outcome));

/** When a run happened: a trigger's fire has `at`, a schedule's run its start, else the minute it was due. */
export const runTime = (run: AutomationRun | null): string | null => run?.at ?? run?.startedAt ?? run?.scheduledFor ?? null;

/** A run's outcome as a mark for the list: one that did not happen, or whose state nobody knows. */
export const outcomeTone = (outcome: string | null): "bad" | "warn" | null =>
  outcome === null ? null : FAILED_OUTCOMES.includes(outcome) ? "bad" : outcome === "unknown" || outcome === "stopped" ? "warn" : null;
/** What stands where a next run would, for a row that does not run on the machine (it needs attention there, or another host runs it). */
export const notRunHere = (here: Here = HERE): string => `Does not run on ${here.on}`;
/**
 * A due time as what is so: ahead it is next; one that has passed (a list kept after a read that
 * failed, a host that was asleep, the moment before the next tick) was due, and is never called
 * next. The one rule for the list, a row's page and a test's card. Null for no time.
 */
export function dueWords(iso: string | null, now: number): { word: "Next" | "Was due"; label: string; title: string } | null {
  const at = relativeTime(iso, now);
  return at === null ? null : { word: Date.parse(iso ?? "") <= now ? "Was due" : "Next", ...at };
}

/**
 * The row's last cell: "Next in 5 min" (or "Off here", "Scheduler off", "Was due 3 min ago",
 * "Polls at the next tick", "Next not reported") over "Last 2 h ago · agent launched" (or "Not
 * run yet"). A row that does not run on the machine says so in place of a next run, over its last
 * run there when it has one; with none it is null (the list says it does not run there).
 */
export function lastNext(
  row: AutomationRow,
  now: number,
  running = true,
  here: Here = HERE,
): { next: string; nextTitle: string; last: string; lastOutcome: string | null; lastTone: "bad" | "warn" | null; lastTitle: string | null } | null {
  const elsewhere = !row.runsHere && row.group !== "here";
  if (elsewhere && row.lastRun === null) return null;
  const next = dueWords(row.nextDue, now);
  // A run has happened: it is never said to lie ahead, whatever the two clocks say.
  const last = pastTime(runTime(row.lastRun), now);
  // What is so, and no more: a row that does not run here has no next run here; under a scheduler
  // that is off nothing is next. A trigger that runs here but has not polled yet polls at the next
  // tick (nextDue null).
  const nextText = elsewhere
    ? notRunHere(here)
    : !row.enabledHere
    ? "Off here"
    : !running
      ? "Scheduler off"
      : next !== null
        ? `${next.word} ${next.label}`
        : row.runsHere && row.kind === "trigger"
          ? "Polls at the next tick"
          : "Next not reported";
  // A trigger's last fire is named by its event's subject, else its number; a schedule's by its outcome.
  const fired = row.lastRun === null ? null : row.kind === "trigger" ? eventLabel(row.lastRun, row.on?.source ?? null) : row.lastRun.number ? `#${row.lastRun.number}` : null;
  const outcome = outcomeWords(row.lastRun?.outcome ?? null);
  return {
    next: nextText,
    // The whole time is the title only where the text is that time ("Next …", "Was due …"): never behind "Scheduler off" or "Off here".
    nextTitle: next !== null && nextText === `${next.word} ${next.label}` ? next.title : nextText,
    last: last !== null ? `Last ${last.label}` : "Not run yet",
    lastOutcome: last === null ? null : (outcome ?? fired),
    lastTone: last === null ? null : outcomeTone(row.lastRun?.outcome ?? null),
    lastTitle: last !== null ? last.title : null,
  };
}

// ---- run state ----
export type RunState = {
  running: { since: string | null } | null;
  unknown: { since: string | null; scheduledFor: string | null; holdsSlot: boolean; exited: boolean | null; exitStatus: number | null; exitSignal: string | null; error: string | null } | null;
  pendingWake: { scheduledFor: string | null } | null;
};
/**
 * A schedule's run state on the machine, from the kernel's row: unknown, running, and a wake
 * waiting to be delivered. `running` is the job's lock (a host slot), not proof of a launch: an
 * attempt whose effects are unconfirmed keeps its lock, so unknown wins: an attempt with an
 * error, a last run of outcome `unknown`, or an attempt with no lock (a crash before its result).
 * Null when there is nothing to say.
 */
export function runState(row: AutomationRow): RunState | null {
  if (row.kind !== "schedule") return null;
  const { attempt, lastRun: last } = row;
  const unresolved = (attempt !== null && attempt.error !== null) || last?.outcome === "unknown" || (attempt !== null && !row.running);
  const running = row.running && !unresolved ? { since: attempt?.startedAt ?? last?.startedAt ?? null } : null;
  const unknown = unresolved
    ? {
        since: (attempt ?? last)?.startedAt ?? (attempt ?? last)?.scheduledFor ?? null,
        scheduledFor: (attempt ?? last)?.scheduledFor ?? null,
        holdsSlot: row.running,
        exited: attempt?.exited === true ? true : null,
        exitStatus: attempt?.exitStatus ?? null,
        exitSignal: attempt?.exitSignal ?? null,
        error: attempt?.error ?? last?.error ?? null,
      }
    : null;
  const pendingWake = row.pendingWake !== null ? { scheduledFor: row.pendingWake.scheduledFor } : null;
  return running !== null || unknown !== null || pendingWake !== null ? { running, unknown, pendingWake } : null;
}

// The kernel's own shell-safe word test for a --dir it prints.
const shellWord = (value: string): string => (/^[\w./@%+=:,-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`);
/** `oats schedule reconcile <qualified id> [--clear] --dir <scope>`: a command that works when pasted. */
export function reconcileCommand(row: AutomationRow, { clear = false }: { clear?: boolean } = {}): string {
  return ["oats schedule reconcile", shellWord(row.id), clear ? "--clear" : null, row.scope !== null ? `--dir ${shellWord(row.scope)}` : null].filter(Boolean).join(" ");
}

// ---- where it comes from ----
/** "oats.okf:proposal-review" for a row's package template. */
export function templateLabel(template: AutomationRow["template"]): string | null {
  if (template === null) return null;
  return [template.package, template.template].filter(Boolean).join(":") || null;
}
/** A package template's provenance in words: "oats.okf:proposal-review v0.4.0 @abc1234", or a workspace trigger's `from:`. */
export function templateProvenance(template: AutomationRow["template"]): string | null {
  if (template === null) return null;
  const label = templateLabel(template) ?? template.from;
  if (label === null) return null;
  return [label, template.version !== null ? `v${template.version.replace(/^v/, "")}` : null, template.commit !== null ? `@${template.commit.slice(0, 7)}` : null].filter(Boolean).join(" ");
}

// ---- the failed-run mark ----
/** The producer's words for a run that did not happen. */
export const FAILED_OUTCOMES: readonly string[] = ["launch-failed", "invalid"];
/** What the mark says, after the row's name: "Automations, a run failed". */
export const FAILED_RUN_TEXT = ", a run failed";
/**
 * Whether a row failed its last run. Only a schedule's can: a trigger's last run records a fire
 * and carries no outcome, and `unknown`, a missing last run and any other word do not mark.
 */
export const lastRunFailed = (row: AutomationRow): boolean => row.kind === "schedule" && row.lastRun !== null && row.lastRun.outcome !== null && FAILED_OUTCOMES.includes(row.lastRun.outcome);

// ---- a row's file ----
/** How a row's defining file can be opened: in bb's preview on the machine that holds the deployment, or as its web page. */
export type FileTarget = { kind: "preview"; hostId: string; path: string } | { kind: "web"; url: string };
/**
 * What Open file opens, decided in one place: the file on the deployment's machine when the
 * kernel names it there and that machine is known, else its web page, else nothing, with why.
 */
export function fileTarget(row: AutomationRow, hostId: string | null, here: Here = HERE): { target: FileTarget | null; title: string } {
  const { localPath, url } = row.origin;
  if (localPath !== null && hostId !== null) return { target: { kind: "preview", hostId, path: localPath }, title: localPath };
  if (url !== null) return { target: { kind: "web", url }, title: url };
  return {
    target: null,
    title: localPath !== null ? "The machine that holds this deployment did not answer, so its file cannot be opened from here" : `${here.name} has no clone of this member, and the kernel reports no web address for the file`,
  };
}

// ---- the acts ----
/**
 * What a run now did, in the Desktop's words (views/schedules.mjs scheduleOutcome): the outcome.
 * The Desktop joins the kernel's error and reason to it in one line; here they are lines of their
 * own (`runWhy`), filtered apart from it.
 */
const RUN_OUTCOMES: Record<string, string> = {
  launched: "Agent launched",
  active: "Agent active",
  running: "Agent active",
  ended: "Run ended",
  stopped: "Agent stopped — needs attention",
  unknown: "Launch state unknown — needs attention",
  "launch-failed": "Launch failed",
  skipped: "Skipped",
  delivered: "Wake message delivered",
};
export const scheduleOutcome = (run: AutomationRun | null): string => (run === null ? "Not run yet" : ((run.outcome !== null ? RUN_OUTCOMES[run.outcome] : undefined) ?? run.outcome ?? "Attempt recorded"));
/** The kernel's own words on a run that did not go as asked: its error, then its reason. Drawn apart from the outcome, so one that is withheld leaves the outcome said. */
export const runWhy = (run: AutomationRun | null): string[] => (run === null ? [] : [run.error, run.reason].filter((line): line is string => line !== null && line !== ""));
/** Whether a run now went through, did not, or left a state nobody knows. */
export const runTone = (run: AutomationRun | null): "done" | "failed" | "unknown" =>
  run === null || run.outcome === null ? "unknown" : run.outcome === "launch-failed" || run.outcome === "invalid" ? "failed" : run.outcome === "unknown" || run.outcome === "stopped" ? "unknown" : "done";

/** What a row's switch says it does (its title), as the Desktop's. */
export function switchTitle(row: AutomationRow, here: Here = HERE): string {
  if (row.reason === "untrusted") return `${row.enabledHere ? "On" : "Off"} here, but not trusted on ${here.on}: it runs only once oats-local.yaml trusts it`;
  return row.enabledHere ? `On here: click to turn it off on ${here.on}` : "Off here: click to turn it on";
}

/** A one-click test of a trigger that turned out to watch a capability's source: nothing ran. */
export const NOTHING_RAN = "Nothing ran. Testing this trigger runs a capability's source command and needs your confirmation.";
/** A test that found nothing against the row: it would run here; while the host scheduler is off, only once it is on. */
export const testReady = (running: boolean): string => (running ? "Ready: it would run here." : "Ready once the scheduler is on.");
export const TEST_TIMED_OUT = "The test did not answer in time. Nothing was recorded.";
/** What leads a test the kernel refused: a person's words first, the kernel's message after them. */
export const TEST_REFUSED = "The test did not run.";
/** A test whose answer did not arrive whole: its command may have run, so nothing is claimed either way. */
export const TEST_UNREAD = "The test gave no answer the plugin can read.";
/**
 * The title of an act that failed, as what is so: `no` ("… was not run") when the act was REFUSED
 * (the kernel said no, or the plugin's server turned the request down before any process: what
 * acts.tsx's `failureOf` reads from the error), `maybe` ("… may not have been run") for any other
 * failure, since a lost answer says nothing about what the kernel did. One rule for every act.
 */
export type Failed = { no: string; maybe: string };
export const failedTitle = (refused: boolean, failed: Failed): string => (refused ? failed.no : failed.maybe);
/** What leads a summary that failed to save: that it was not saved when it was refused, else that it may not have been. */
export const summaryFailed = (refused: boolean, code: string | null, message: string): string =>
  `${refused ? "The summary was not saved" : "The summary may not have been saved"}: ${message}${code === null ? "" : ` (${code})`}`;
export const NAME_CUT = "The purpose was cut and a hash added so the name fits 64 characters.";

/** A refusal as the server words it, `<code>: <message>`, apart: the message for a person, the code after it. One rule for what a code is (ui/text). */
export function refusalParts(text: string): { code: string | null; message: string } {
  const code = refusalCode(text);
  return code === null ? { code: null, message: text } : { code, message: text.slice(code.length + 2) };
}

// ---- run reports (what a capability recorded of a run; the kernel's own facts are above) ----
/** A report's state in words (`reportState`, model/automations.ts, is the rule). */
export const REPORT_STATES: Record<ReportState, string> = {
  ok: "Done",
  failed: "Failed",
  blocked: "Blocked",
  waiting: "Needs an answer",
  unreported: "Ended without a report",
  running: "Running",
};
/** A report's mark: a run that did not end well is marked as a failed last run is, one that waits for a person as a warning; the others are unmarked. */
export const reportTone = (state: ReportState): "bad" | "warn" | null => (state === "failed" || state === "blocked" || state === "unreported" ? "bad" : state === "waiting" ? "warn" : null);
/** For whom a run was: "For Jonathan". The name is an agent's text. */
export const reportFor = (owner: string | null): string | null => (owner === null ? null : `For ${owner}`);
/** When a report's state began, for its age in a list: the run's end; a run that waits, since it waits; else its start. */
export const reportTime = (report: Pick<RunReport, "startedAt" | "endedAt" | "outcome" | "waiting">): string =>
  report.endedAt ?? (reportState(report) === "waiting" ? report.waiting?.since : null) ?? report.startedAt;
/** A report's one line in a list: its summary; a run that waits with none says what it asks. */
export const reportSaid = (report: Pick<RunReport, "summary" | "endedAt" | "outcome" | "waiting">): string | null =>
  report.summary ?? (reportState(report) === "waiting" ? (report.waiting?.text ?? null) : null);
export const NO_REPORTS = "No reports yet.";
/** The notice of run reports that could not be read. `kept`: reports read before are still drawn. */
export function reportsNotice(code: string | null, kept: boolean): { title: string; detail: string } {
  if (code === REPORTS_SETTING_INVALID) return { title: "The Run reports setting names no capability", detail: "No run reports are read until the setting is corrected in the OATS plugin's settings, or emptied." };
  return {
    title: "Run reports could not be read",
    detail: kept ? "The schedules and triggers are as read. Their reports are the last that were read." : "The schedules and triggers are as read, without their reports.",
  };
}
