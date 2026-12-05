// The Agents page: the plugin's first page where bb's own thread list stays (the default). ONE
// page for the agents and the automations, in the order a person needs them: what waits for you,
// what works, what is not right, what runs on a clock or an event, what ran, and the agents at rest.
// Hairline rows with their facts in columns; a label, never an id; one act on a row. The rules
// (what is listed, its order, its words) are model.ts; this file draws them.
//
// It reads what the old home and the Automations page read, and nothing more: the roster, the two
// automation lists with the run reports (only where the setting `pages` shows `automations`), and
// the installed CLI. Answering in place is the home's own card; an automation's acts are the
// Automations feature's own; one automation's page is that feature's page, opened from its row.
import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useBbNavigate, useRpc } from "@get-bb/plugin-sdk/app";
import type { BbNavigate, PluginNavPanelProps, PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { NO_AUTOMATIONS } from "../../contract/automations";
import type { AutomationKind, AutomationList, AutomationRow, RunReport } from "../../contract/automations";
import { newestFirst, reportState } from "../../model/automations";
import { messageResumes } from "../../model/rest";
import { flatten, view } from "../../model/view";
import { useActs } from "../automations/acts";
import type { Acts } from "../automations/acts";
import { HereContext } from "../automations/here";
import { PATH, subPathOf } from "../automations/Page";
import { PAGE_REREAD_MS, useAutomations } from "../automations/read";
import { ReportsNotice } from "../automations/Reports";
import type { ReportsRead } from "../automations/Reports";
import { hereOf } from "../automations/words";
import type { FileTarget } from "../automations/words";
import { board } from "../home/board";
import type { Entry } from "../home/board";
import { useCli } from "../home/cli";
import { AgentName, CliNotice, isLost, NeedsYouCard, OutsideCard, START, useOpen } from "../home/Home";
import { openAct } from "../lifecycle";
import { keepChoice, keptChoice, useSample } from "../mode";
import { useOats } from "../oats";
import type { Oats } from "../oats";
import { useNow } from "../roster/now";
import { HELD_REASON, isUnreadable, RosterNotice } from "../roster/unreadable";
import type { Contract } from "../store";
import { Button, Dot, Empty, Loading, Menu, Notice, SearchField, Section, TARGET } from "../ui";
import { FILL } from "../ui/patterns";
import { shown } from "../ui/text";
import { agentName } from "../ui/words";
import { Frame, matches } from "../workspace/Workspace";
import { hasNewAgent, newAgentHeld, openNewAgent, usePagesShown } from "../workspace/pages";
import {
  ageWords, automationLines, automationRows, AUTOMATIONS_SEARCH_FROM, automationsShown, IDLE_SHOWN, labelOf, NEEDS_SHOWN, problemsOf, PROBLEMS_SHOWN, reportByInstance,
  reportTone, RESULT, RUNS_SHOWN, runWhat, summaryOf, whenWords, WORKING_SHOWN,
} from "./model";
import type { AutomationLine, Listed, Problem, Tone } from "./model";
import { SAMPLE_LINE, SAMPLE_WORKSPACE, sampleOf } from "./sample";
import { SampleMode, useSampleMode } from "./sample-mode";

type Ready = Extract<Oats, { phase: "ready" }>;

export const NEEDS_YOU = "Needs you";
export const WORKING = "Working";
export const PROBLEMS = "Problems";
export const AUTOMATIONS = "Automations";
export const RECENT_RUNS = "Recent runs";
export const IDLE = "Idle";
export const NO_AGENTS = "No agents yet.";
export const NO_AUTOMATIONS_YET = "No automation yet.";
export const showAll = (n: number): string => `Show all ${n}`;
export const SHOW_FEWER = "Show fewer";
export const forWhom = (who: string): string => `for ${who}`;

// ---- what the page has of the automations ----
type Lists = { schedule: AutomationList | null; trigger: AutomationList | null };
type Auto = {
  lists: Lists;
  /** Why the lists are not as just read: the server did not answer, or OATS refused. Null: they are. */
  error: { code: string | null; message: string } | null;
  /** The lists were never read and are being read now. */
  loading: boolean;
  reports: ReportsRead | null;
  acts: Acts;
  retry: () => void;
  onOpen: (row: Pick<AutomationRow, "kind" | "id">) => void;
};

const DOT: Record<Tone, string> = {
  working: FILL.working,
  "needs-you": "bg-warning-text",
  failed: FILL.error,
  on: FILL.stopped,
  off: FILL.idle,
};
const TONE_WORD: Record<Tone, string> = { working: "Running", "needs-you": "Needs you", failed: "Not right", on: "On", off: "Off" };
/** The page's one mark: a small dot whose colour is a state, named for a screen reader. */
function Mark({ tone, label = TONE_WORD[tone] }: { tone: Tone; label?: string }) {
  return <span role="img" aria-label={label} title={label} data-mark="" data-tone={tone} className={`${DOT_AT} inline-block size-2 shrink-0 rounded-full ${DOT[tone]}`} />;
}

const ROW = "flex min-w-0 items-start gap-3 border-t border-border py-2 first:border-t-0";
const SMALL = "text-xs text-muted-foreground";
/** A row's first line is as high as a control (its name is one), so that the dot, the name and the facts stand on one line. */
const FIRST = `${TARGET} inline-flex items-center`;
const DOT_AT = "mt-[18px] md:mt-3";
const SECOND = `m-0 -mt-1 min-w-0 truncate ${SMALL}`;
const NAME_BUTTON = `${FIRST} min-w-0 break-words rounded text-left font-semibold text-foreground underline-offset-2 hover:underline focus-visible:underline`;

/** A list that shows its first rows and then offers the rest in place: "Show all N". */
function Capped<Item>({ items, most, testId, children }: { items: readonly Item[]; most: number; testId: string; children: (item: Item) => ReactNode }) {
  const [all, setAll] = useState(false);
  const visible = all ? items : items.slice(0, most);
  return (
    <>
      <ul className="m-0 flex min-w-0 list-none flex-col p-0">{visible.map(children)}</ul>
      {items.length <= most ? null : (
        <div>
          <Button data-testid={testId} aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? SHOW_FEWER : showAll(items.length)}
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * A section that is closed until its heading is pressed: the heading with its count is all that is
 * drawn. For what a person looks at now and then (the runs that ended, the agents at rest). The
 * choice is this window's, kept for its next load (the browser's own storage).
 */
function Fold({ id, title, n, testId, children }: { id: string; title: string; n: number; testId: string; children: ReactNode }) {
  const key = `agents.open.${id}`;
  const [open, setOpen] = useState(() => keptChoice(key) === "true");
  const toggle = () => {
    keepChoice(key, open ? null : "true");
    setOpen(!open);
  };
  return (
    <section data-testid={testId} data-open={open} className="flex min-w-0 flex-col gap-2">
      <h2 className="m-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <button type="button" data-testid={`${testId}-toggle`} aria-expanded={open} className={`${TARGET} -my-2 inline-flex items-center gap-2 rounded text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground`} onClick={toggle}>
          <span aria-hidden="true" className="inline-block w-3 text-center font-normal">
            {open ? "▾" : "▸"}
          </span>
          <span>{title}</span>
          <span className="font-normal normal-case">{n}</span>
        </button>
      </h2>
      {open ? children : null}
    </section>
  );
}

/** One agent as a row: its mark, its name (which opens it), who it works for, a second line where there is something to say, and its facts at the row's end. */
function AgentLine({ entry, oats, who, second, facts, testId, tone, act }: { entry: Entry; oats: Ready; who: string | null; second?: string | null; facts: readonly (string | null)[]; testId: string; /** the mark where it is not the agent's own state (a run that waits) */ tone?: Tone; act?: ReactNode }) {
  const said = facts.filter((fact): fact is string => fact !== null && fact !== "");
  return (
    <li data-testid={testId} data-instance={entry.agent.instance} className={ROW}>
      {tone === undefined ? (
        <span className={`${DOT_AT} inline-flex shrink-0`}>
          <Dot state={entry.status.state} />
        </span>
      ) : (
        <Mark tone={tone} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <AgentName entry={entry} oats={oats} testId="oats-agents-name" />
          {who === null ? null : (
            <span data-testid="oats-agents-for" className={SMALL}>
              {forWhom(shown(who))}
            </span>
          )}
        </div>
        {second === undefined || second === null || second === "" ? null : (
          <p data-testid="oats-agents-second" title={shown(second)} className={SECOND}>
            {shown(second)}
          </p>
        )}
      </div>
      {said.length === 0 ? null : (
        <span data-testid="oats-agents-facts" className={`${FIRST} shrink-0 text-right ${SMALL}`}>
          {said.map((fact) => shown(fact)).join(" · ")}
        </span>
      )}
      {act ?? null}
    </li>
  );
}

/** One thing that is not right: its sentence, what more is known under it, and the one act that helps. */
function ProblemRow({ problem, oats, entries, auto, held }: { problem: Problem; oats: Ready; entries: ReadonlyMap<string, Entry>; auto: Auto | null; held: boolean }) {
  const open = useOpen(oats);
  const sample = useSampleMode();
  const entry = problem.kind === "agent" || problem.kind === "run" ? (problem.instance === null ? undefined : entries.get(problem.instance)) : undefined;
  let act: ReactNode = null;
  if (problem.kind === "scheduler") act = auto?.acts.schedulerAction ?? null;
  else if (problem.kind === "automation") {
    act = auto === null ? null : (
      <Button data-testid="oats-problem-open" disabled={sample} aria-label={`Open ${labelOf(problem.automation.id)}`} onClick={() => auto.onOpen(problem.automation)}>
        Open
      </Button>
    );
  } else if (problem.kind === "agent" && entry !== undefined) {
    // ONE rule with the thread's own line (the home's LostRow): where a message is the way on, Open; else Start… through OATS.
    const lost = isLost(entry, oats);
    act =
      lost && !messageResumes(entry.agent, entry.thread) ? (
        <Button data-testid="oats-problem-start" disabled={held || sample} onClick={() => openAct("start", entry.agent.instance)}>
          {START}
        </Button>
      ) : (
        <Button data-testid="oats-problem-open" disabled={sample} aria-label={`Open ${agentName(entry.agent.instance)}`} onClick={(event) => open(entry).onClick(event)}>
          Open
        </Button>
      );
  } else if (problem.kind === "run") {
    const again = problem.automation === null || auto === null ? undefined : auto.acts.menuOf(problem.automation).find((item) => item.id === "run");
    if (again !== undefined) {
      act = (
        <Button data-testid="oats-problem-again" disabled={again.disabled === true || sample} onClick={again.onSelect}>
          Run again
        </Button>
      );
    } else if (entry !== undefined) {
      act = (
        <Button data-testid="oats-problem-open" disabled={sample} aria-label={`Open ${agentName(entry.agent.instance)}`} onClick={(event) => open(entry).onClick(event)}>
          Open
        </Button>
      );
    } else if (problem.automation !== null && auto !== null) {
      const row = problem.automation;
      act = (
        <Button data-testid="oats-problem-open" disabled={sample} aria-label={`Open ${labelOf(row.id)}`} onClick={() => auto.onOpen(row)}>
          Open
        </Button>
      );
    }
  }
  return (
    <li data-testid="oats-problem" data-kind={problem.kind} data-key={problem.key} className={ROW}>
      <Mark tone="failed" label="Problem" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p data-testid="oats-problem-sentence" className={`${TARGET} m-0 flex min-w-0 flex-wrap items-center break-words text-foreground`}>
          {shown(problem.sentence)}
          {problem.who === null ? null : <span className={`ml-2 ${SMALL}`}>{forWhom(shown(problem.who))}</span>}
        </p>
        {problem.detail === null || problem.detail === "" ? null : (
          <p data-testid="oats-problem-detail" title={shown(problem.detail)} className={SECOND}>
            {shown(problem.detail)}
          </p>
        )}
      </div>
      {act}
    </li>
  );
}

// From a wide page up an automation's facts stand in columns, the same for every row; under it they are one line under the name.
const AUTOMATION_GRID = "@3xl:grid @3xl:grid-cols-[auto_minmax(0,1fr)_11rem_9rem_13rem_auto] @3xl:items-start @3xl:gap-x-3";

/** One automation: its mark, its label with one line of what it does, when it runs, for whom, how its last run ended, and its menu. */
function AutomationItem({ line, auto }: { line: AutomationLine; auto: Auto }) {
  const { row } = line;
  const sample = useSampleMode();
  const off = line.state === "off" || line.state === "elsewhere";
  // An automation that is off and could not run here anyway says why, in the place of what it does (that is on its own page).
  const second = line.note ?? row.description;
  const menu = auto.acts.menuOf(row).filter((item) => item.id === "open" || item.id === "run" || item.id === "toggle").map((item) => (item.id === "toggle" ? { ...item, label: row.enabledHere ? "Turn off" : "Turn on" } : item));
  const fact = `min-w-0 break-words @3xl:flex @3xl:min-h-8 @3xl:items-center ${off ? "text-muted-foreground" : "text-foreground"}`;
  return (
    <li data-testid="oats-agents-automation" data-id={row.id} data-state={line.state} className={`${AUTOMATION_GRID} flex min-w-0 flex-wrap items-start gap-x-3 gap-y-0.5 border-t border-border py-2 first:border-t-0`}>
      <Mark tone={line.tone} label={line.state === "failed" ? "Not right" : line.state === "needs-you" ? "Needs you" : line.state === "running" ? "Running" : line.state === "on" ? "On" : "Off"} />
      <div className="flex min-w-0 flex-1 basis-3/4 flex-col @3xl:basis-auto">
        {sample ? (
          <span data-testid="oats-agents-automation-open" className={`${FIRST} min-w-0 break-words font-semibold ${off ? "text-muted-foreground" : "text-foreground"}`}>
            {shown(line.label)}
          </span>
        ) : (
          <button type="button" data-testid="oats-agents-automation-open" title={shown(row.id)} className={`${NAME_BUTTON} ${off ? "text-muted-foreground" : ""}`} onClick={() => auto.onOpen(row)}>
            {shown(line.label)}
          </button>
        )}
        {second === null || second === "" ? null : (
          <p data-testid={line.note === null ? "oats-agents-automation-what" : "oats-agents-automation-note"} title={shown(line.note === null ? second : [second, row.description].filter(Boolean).join(" — "))} className={SECOND}>
            {shown(second)}
          </p>
        )}
      </div>
      <span data-testid="oats-agents-automation-when" className={`order-2 @3xl:order-none ${fact} basis-full pl-5 text-xs @3xl:basis-auto @3xl:pl-0 @3xl:text-sm`}>
        {shown(line.when)}
      </span>
      <span data-testid="oats-agents-automation-for" className={`order-2 @3xl:order-none ${fact} pl-5 text-xs @3xl:pl-0 @3xl:text-sm`}>
        {line.who === null ? "—" : shown(line.who)}
      </span>
      <span data-testid="oats-agents-automation-last" className={`order-2 @3xl:order-none ${fact} text-xs @3xl:text-sm`}>
        {shown(line.last)}
      </span>
      <span data-testid="oats-agents-automation-menu" className="order-1 ml-auto flex items-start justify-end @3xl:order-none">
        <Menu label={`Actions for ${shown(line.label)}`} items={menu} />
      </span>
    </li>
  );
}

/** One run, as a capability of the workspace recorded it: what ran, for whom, when, how it ended, and what it said. */
function RunRow({ report, now, entry, oats }: { report: RunReport; now: number; entry: Entry | undefined; oats: Ready }) {
  const open = useOpen(oats);
  const sample = useSampleMode();
  const what = runWhat(report);
  const state = reportState(report);
  const said = report.summary ?? (state === "waiting" ? (report.waiting?.text ?? null) : null);
  const name = (
    <>
      {shown(what.label)}
      {what.byHand ? <span className={`ml-2 font-normal ${SMALL}`}>started by hand</span> : null}
    </>
  );
  return (
    <li data-testid="oats-agents-run" data-run={report.runId} data-state={state} className={ROW}>
      <Mark tone={reportTone(state)} label={RESULT[state]} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          {entry === undefined || sample ? (
            <span data-testid="oats-agents-run-what" className={`${FIRST} min-w-0 break-words font-semibold text-foreground`}>
              {name}
            </span>
          ) : (
            <button type="button" data-testid="oats-agents-run-what" title={shown(entry.agent.instance)} className={NAME_BUTTON} onClick={(event) => open(entry).onClick(event)}>
              {name}
            </button>
          )}
          {report.owner === null ? null : (
            <span data-testid="oats-agents-run-for" className={SMALL}>
              {forWhom(shown(report.owner))}
            </span>
          )}
        </div>
        {said === null || said === "" ? null : (
          <p data-testid="oats-agents-run-said" title={shown(said)} className={SECOND}>
            {shown(said)}
          </p>
        )}
      </div>
      <span data-testid="oats-agents-run-facts" className={`${FIRST} shrink-0 text-right ${SMALL}`}>
        {[whenWords(report.startedAt, now), RESULT[state]].filter(Boolean).join(" · ")}
      </span>
    </li>
  );
}

/**
 * The automations' own section: every schedule and trigger in one list. It opens on the ones that
 * are not right, need you or run, and the next ones up to six in all; "Show all N" gives the rest,
 * and with them (from twelve automations) a search.
 */
function AutomationsSection({ lines, auto }: { lines: readonly AutomationLine[]; auto: Auto }) {
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const first = automationsShown(lines);
  const every = all || lines.length <= first;
  // The search is the whole list's: over the first rows alone there is none.
  const searching = every && lines.length >= AUTOMATIONS_SEARCH_FROM;
  const found = !searching || query.trim() === "" ? lines : lines.filter((line) => matches(query, line.label, line.row.id, line.row.description, line.when, line.who, line.last, line.note));
  const visible = every ? found : lines.slice(0, first);
  return (
    <Section title={AUTOMATIONS} n={lines.length} testId="oats-agents-automations">
      {searching ? <SearchField label="Search automations" placeholder="Search automations" value={query} onChange={setQuery} /> : null}
      {lines.length === 0 ? (
        <Empty>{NO_AUTOMATIONS_YET}</Empty>
      ) : (
        <div className="@container flex min-w-0 flex-col gap-2">
          {visible.length === 0 ? (
            <Empty>No automation matches.</Empty>
          ) : (
            <ul className="m-0 flex min-w-0 list-none flex-col p-0">
              {visible.map((line) => (
                <AutomationItem key={`${line.row.kind}:${line.row.id}`} line={line} auto={auto} />
              ))}
            </ul>
          )}
          {lines.length <= first ? null : (
            <div>
              <Button
                data-testid="oats-agents-automations-all"
                aria-expanded={all}
                onClick={() => {
                  setQuery("");
                  setAll(!all);
                }}
              >
                {all ? SHOW_FEWER : showAll(lines.length)}
              </Button>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

function Body({ auto, agentsShown }: { auto: Auto | null; agentsShown: boolean }) {
  const oats = useOats();
  const now = useNow();
  const navigate = useBbNavigate();
  const pages = usePagesShown();
  const { cli, checking, failure: checkFailure, check } = useCli(true, oats.phase === "ready");
  if (oats.phase === "loading") return <Loading>Reading…</Loading>;
  if (oats.phase === "failed") return <RosterNotice oats={oats} />;
  return <Sections oats={oats} auto={auto} agentsShown={agentsShown} now={now} navigate={navigate as BbNavigate} soulsShown={pages.has("souls")} cliNotice={<CliNotice cli={cli} checking={checking} failure={checkFailure} onCheck={check} />} newAgentOff={newAgentHeld(oats.stale !== null, cli)} />;
}

function Sections({ oats, auto, agentsShown, now, navigate, soulsShown, cliNotice, newAgentOff, sample = false }: { oats: Ready; auto: Auto | null; agentsShown: boolean; now: number; navigate: BbNavigate; soulsShown: boolean; cliNotice: ReactNode; newAgentOff: boolean; /** what is drawn is the built-in sample: nothing acts */ sample?: boolean }) {
  // (On the sample nothing is written to an agent: its rows are held, as while the roster shown is the last one read.)
  const held = oats.stale !== null || sample;
  const made = useMemo(() => board(oats.view, now), [oats.view, now]);
  const all = agentsShown ? made.all : [];
  const entries = useMemo(() => new Map(all.map((entry) => [entry.agent.instance, entry])), [all]);
  const reports = auto?.reports?.runs ?? null;
  const runs = useMemo(() => newestFirst(reports ?? []), [reports]);
  const reportOf = useMemo(() => reportByInstance(runs), [runs]);
  const whoOf = (entry: Entry): string | null => reportOf.get(entry.agent.instance)?.owner ?? null;
  const soulOf = (entry: Entry): string => labelOf(oats.soulOf(entry.agent));

  // Who is where: an agent is in ONE section.
  const troubleOf = (entry: Entry): Listed["trouble"] => (isLost(entry, oats) ? "lost" : entry.status.state === "error" ? "failed" : entry.status.state === "unreachable" ? "unreachable" : null);
  const troubled = all.filter((entry) => troubleOf(entry) !== null);
  const inTrouble = new Set(troubled.map((entry) => entry.agent.instance));
  const needs = (agentsShown ? made.needsYou : []).filter((entry) => !inTrouble.has(entry.agent.instance));
  const needing = new Set(needs.map((entry) => entry.agent.instance));
  // A run whose report says it waits for an answer, of an agent the roster does not (yet) say needs a person.
  const asked = all.filter((entry) => {
    const report = reportOf.get(entry.agent.instance);
    return !needing.has(entry.agent.instance) && !inTrouble.has(entry.agent.instance) && report !== undefined && reportState(report) === "waiting";
  });
  const asking = new Set(asked.map((entry) => entry.agent.instance));
  const taken = (entry: Entry) => needing.has(entry.agent.instance) || asking.has(entry.agent.instance) || inTrouble.has(entry.agent.instance);
  const working = (agentsShown ? made.working : []).filter((entry) => !taken(entry));
  const atWork = new Set(working.map((entry) => entry.agent.instance));
  const idle = all.filter((entry) => !taken(entry) && !atWork.has(entry.agent.instance));

  const lists = auto === null ? [] : [auto.lists.schedule, auto.lists.trigger];
  const rows = useMemo(() => automationRows(lists), [auto?.lists.schedule, auto?.lists.trigger]);
  const lines = useMemo(() => automationLines(rows, runs, now), [rows, runs, now]);
  const problems = problemsOf({ agents: troubled.map((entry) => ({ instance: entry.agent.instance, trouble: troubleOf(entry), detail: entry.status.detail })), rows, reports: runs, lists, now });
  const needCount = needs.length + asked.length;

  const head = (
    <div data-testid="oats-agents-head" className="flex min-w-0 flex-wrap items-center justify-between gap-2">
      <p data-testid="oats-agents-summary" className="m-0 min-w-0 text-foreground">
        {summaryOf({ working: working.length, needing: needCount, problems: problems.length })}
      </p>
      {agentsShown && (sample || hasNewAgent(soulsShown)) ? (
        <Button variant={all.length === 0 ? "primary" : "default"} data-testid="oats-agents-new-agent" disabled={newAgentOff || sample} onClick={() => void openNewAgent(navigate, soulsShown)}>
          New agent
        </Button>
      ) : null}
    </div>
  );
  const nothing = all.length === 0 && rows.length === 0 && runs.length === 0 && problems.length === 0;
  const gate = auto?.error ?? null;
  return (
    <HereContext.Provider value={hereOf(oats.deployment.machine)}>
      {auto?.acts.dialog ?? null}
      {sample ? (
        <p data-testid="oats-agents-sample" className={`m-0 ${SMALL}`}>
          {SAMPLE_LINE}
        </p>
      ) : null}
      {head}
      <RosterNotice oats={oats} />
      {cliNotice}
      {auto?.acts.result ?? null}
      {/* The automations could not be read (again): one line and Retry. While the roster's own notice stands it says so already. */}
      {gate === null || held ? null : gate.code === NO_AUTOMATIONS ? (
        <p data-testid="oats-agents-automations-old" className={`m-0 ${SMALL}`}>
          Automations need OATS 0.29 or later.
        </p>
      ) : gate.code !== null && isUnreadable(gate.code) ? null : (
        <div data-testid="oats-agents-automations-failed">
          <Notice title="Automations could not be read" tone="error" code={gate.code} details={gate.message} actions={<Button data-testid="oats-agents-automations-retry" onClick={auto?.retry}>Retry</Button>} />
        </div>
      )}
      {auto === null || auto.reports === null ? null : <ReportsNotice read={auto.reports} />}
      {nothing ? auto?.loading === true ? <Loading>Reading…</Loading> : <Empty>{NO_AGENTS}</Empty> : null}

      {needCount === 0 ? null : (
        <Section title={NEEDS_YOU} n={needCount} testId="oats-agents-needs">
          <Capped items={[...needs.map((entry) => ({ entry, card: true })), ...asked.map((entry) => ({ entry, card: false }))]} most={NEEDS_SHOWN} testId="oats-agents-needs-all">
            {({ entry, card }) =>
              !card ? (
                <AgentLine
                  key={entry.agent.instance}
                  entry={entry}
                  oats={oats}
                  who={whoOf(entry)}
                  tone="needs-you"
                  testId="oats-agents-asked"
                  second={reportOf.get(entry.agent.instance)?.waiting?.text ?? null}
                  facts={[ageWords(reportOf.get(entry.agent.instance)?.waiting?.since ?? null, now)]}
                />
              ) : entry.status.state === "outside" ? (
                <OutsideCard key={entry.agent.instance} entry={entry} oats={oats} held={held} row />
              ) : (
                <NeedsYouCard key={entry.agent.instance} entry={entry} oats={oats} held={held} who={whoOf(entry)} row soul={soulOf(entry)} />
              )
            }
          </Capped>
        </Section>
      )}

      {working.length === 0 ? null : (
        <Section title={WORKING} n={working.length} testId="oats-agents-working">
          <Capped items={working} most={WORKING_SHOWN} testId="oats-agents-working-all">
            {(entry) => {
              const report = reportOf.get(entry.agent.instance);
              return <AgentLine key={entry.agent.instance} entry={entry} oats={oats} who={whoOf(entry)} testId="oats-agents-working-row" second={report === undefined ? null : (report.summary ?? report.waiting?.text ?? null)} facts={[soulOf(entry), ageWords(entry.agent.startedAt ?? null, now)]} />;
            }}
          </Capped>
        </Section>
      )}

      {problems.length === 0 ? null : (
        <Section title={PROBLEMS} n={problems.length} testId="oats-agents-problems">
          <Capped items={problems} most={PROBLEMS_SHOWN} testId="oats-agents-problems-all">
            {(problem) => <ProblemRow key={problem.key} problem={problem} oats={oats} entries={entries} auto={auto} held={held || auto?.error != null} />}
          </Capped>
        </Section>
      )}

      {auto === null || (rows.length === 0 && (auto.loading || gate !== null)) ? null : <AutomationsSection lines={lines} auto={auto} />}

      {reports === null || runs.length === 0 ? null : (
        <Fold id="runs" title={RECENT_RUNS} n={runs.length} testId="oats-agents-runs">
          <Capped items={runs} most={RUNS_SHOWN} testId="oats-agents-runs-all">
            {(report) => <RunRow key={report.runId} report={report} now={now} entry={report.instance === null ? undefined : entries.get(report.instance)} oats={oats} />}
          </Capped>
        </Fold>
      )}

      {idle.length === 0 ? null : (
        <Fold id="idle" title={IDLE} n={idle.length} testId="oats-agents-idle">
          <Capped items={idle} most={IDLE_SHOWN} testId="oats-agents-idle-all">
            {(entry) => <AgentLine key={entry.agent.instance} entry={entry} oats={oats} who={whoOf(entry)} testId="oats-agents-idle-row" facts={[soulOf(entry), entry.status.state === "idle" ? null : entry.status.word]} />}
          </Capped>
        </Fold>
      )}
    </HereContext.Provider>
  );
}

/** The automations' reads and acts, for the page: the lists (kept while a later read fails), the run reports, and the Automations feature's own acts. */
function WithAutomations({ agentsShown }: { agentsShown: boolean }) {
  const read = useAutomations(PAGE_REREAD_MS);
  const rpc = useRpc<Contract>();
  const navigate = useBbNavigate();
  const kept = useRef<Lists>({ schedule: null, trigger: null });
  const keptReports = useRef<readonly RunReport[] | null>(null);
  const failure = read.status === "error" ? read.error : null;
  let error: Auto["error"] = failure === null ? null : { code: null, message: failure };
  for (const kind of ["schedule", "trigger"] as const) {
    const answer = read.data?.[kind];
    if (answer === undefined) continue;
    if (answer.ok) kept.current = { ...kept.current, [kind]: answer.list };
    else error ??= { code: answer.code, message: answer.message };
  }
  const answered = read.data?.reports;
  let reports: ReportsRead | null;
  if (read.data === undefined) reports = keptReports.current === null ? null : { runs: keptReports.current, error: null };
  else if (answered === undefined || answered === null) {
    keptReports.current = null;
    reports = null;
  } else if (answered.ok) {
    keptReports.current = answered.runs;
    reports = { runs: answered.runs, error: null };
  } else reports = { runs: keptReports.current, error: { code: answered.code, message: answered.message } };

  const reread = useRef(read.refresh);
  reread.current = read.refresh;
  const refresh = useCallback(() => void reread.current(), []);
  const hostId = read.data?.hostId ?? null;
  const here = useMemo(() => hereOf(read.data?.machine ?? null), [read.data?.machine]);
  const onOpen = useCallback((row: Pick<AutomationRow, "kind" | "id">) => navigate.toPluginPanel(PATH, { subPath: subPathOf(row.kind as AutomationKind, row.id) }), [navigate]);
  const onOpenFile = useCallback(
    (target: FileTarget) => {
      if (target.kind === "preview") navigate.experimental_openFilePreview({ target: { kind: "host", hostId: target.hostId, path: target.path }, location: null });
      else navigate.openUrl(target.url);
    },
    [navigate],
  );
  const heldWhy = error === null ? null : HELD_REASON;
  const acts = useActs({
    here,
    rpc,
    refresh,
    summaries: read.data?.oats?.features.includes("automation-descriptions") ?? false,
    kind: "schedule",
    open: null,
    held: { schedule: heldWhy, trigger: heldWhy },
    onOpen,
    onOpenFile,
    hostId,
    neighbourOf: () => () => document.querySelector<HTMLElement>('[data-testid="oats-agents-automation-open"]'),
    onRemoved: () => undefined,
  });
  const auto: Auto = { lists: kept.current, error, loading: read.data === undefined && read.status === "loading", reports, acts, retry: refresh, onOpen };
  return <Body auto={auto} agentsShown={agentsShown} />;
}

// ---- the sample (the setting `sample`) ----
const noop = () => undefined;
/** The automations' acts on the sample: every one is there, and off. */
const SAMPLE_ACTS: Acts = {
  result: null,
  switchOf: () => null,
  menuOf: (row) => [
    { id: "open", label: "Open", onSelect: noop, disabled: true },
    { id: "run", label: "Run now", onSelect: noop, disabled: true },
    { id: "toggle", label: row.enabledHere ? "Turn off" : "Turn on", onSelect: noop, disabled: true },
  ],
  rowParts: () => ({}),
  schedulerAction: null,
  dialog: null,
};

/**
 * The page over its built-in sample: the same sections, drawn by the same rules from sample agents,
 * automations and runs. It reads no machine (no roster, no automations, no CLI check), and nothing
 * on it acts: a name is text, and every button is off.
 */
function SamplePage() {
  const now = useNow();
  const navigate = useBbNavigate();
  // The sample is counted back from the moment the page opened: its ages then grow with the clock, as a deployment's do.
  const from = useRef(Date.now()).current;
  const { oats, auto } = useMemo(() => {
    const data = sampleOf(from);
    const threads = data.threads as unknown as PluginSidebarThread[];
    const made = view(data.agents, data.threads);
    const nodes = flatten(made.roots);
    const ready: Ready = {
      phase: "ready",
      threads,
      threadById: new Map(threads.map((thread) => [thread.id, thread])),
      retry: noop,
      reread: noop,
      soulOf: (agent) => agent.soul,
      stale: null,
      at: new Date(from).toISOString(),
      deployment: { root: "", workspace: SAMPLE_WORKSPACE, machine: SAMPLE_WORKSPACE },
      agents: data.agents,
      view: made,
      gone: new Set(),
      whereOf: () => "open",
      nodeByThread: new Map(nodes.map((node) => [node.thread.id, node])),
      nodeByInstance: new Map(nodes.map((node) => [node.agent.instance, node])),
    };
    const lists: Auto = { lists: { schedule: data.schedule, trigger: data.trigger }, error: null, loading: false, reports: { runs: data.runs, error: null }, acts: SAMPLE_ACTS, retry: noop, onOpen: noop };
    return { oats: ready, auto: lists };
  }, [from]);
  return (
    <SampleMode.Provider value={true}>
      <Sections oats={oats} auto={auto} agentsShown now={now} navigate={navigate as BbNavigate} soulsShown={false} cliNotice={null} newAgentOff sample />
    </SampleMode.Provider>
  );
}

/** The page. `home` in the setting `pages` shows its agents, `automations` its automations and their runs; the setting `sample` draws the built-in sample in their place. */
export function AgentsPage(_props: PluginNavPanelProps) {
  const pages = usePagesShown();
  const sample = useSample();
  const agentsShown = pages.has("home");
  if (sample) {
    return (
      <Frame tab="home" testId="oats-agents-page" gap="gap-4" quiet>
        <SamplePage />
      </Frame>
    );
  }
  return (
    <Frame tab="home" testId="oats-agents-page" gap="gap-4">
      {pages.has("automations") ? <WithAutomations agentsShown={agentsShown} /> : <Body auto={null} agentsShown={agentsShown} />}
    </Frame>
  );
}
