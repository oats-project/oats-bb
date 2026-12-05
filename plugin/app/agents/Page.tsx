// The Agents page: the plugin's first page where bb's own thread list stays (the default). It has
// TWO views, each a route of its own under the top tab Agents (app/workspace/Workspace.tsx):
// - Running (`home`): four figures (who runs, who needs you, the runs of today, what failed), then
//   what waits for you, who runs, and every other agent (one in trouble says what happened on its
//   own row; the ones at rest are one press away).
// - Automations (`automations`): every automation in one list, each with its last runs, and the
//   recent runs.
// Hairlines, no boxes; small upper-case labels; a label, never an id. What is not right is said on
// the row of the thing it is about. EVERY row opens what it is about with a press anywhere on it
// (an agent its messages, an automation its page, a run its agent's messages); its name is that
// same link for the keyboard. What changes something is a plain button on the row (Answer, Start,
// Run now, Turn off): no menu, and no button whose one job is to lead somewhere. The owner of a
// run is a quiet value in its own place at the row's end (app/ui/owner.tsx), the same on every
// list. The rules (what is listed, its order, its words) are model.ts.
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
import type { AutomationKind, AutomationList, AutomationRow, RunReport, SampleSpec } from "../../contract/automations";
import { newestFirst, reportIsOf, reportState } from "../../model/automations";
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
import { useSample } from "../mode";
import { useOats } from "../oats";
import type { Oats } from "../oats";
import { useNow } from "../roster/now";
import { HELD_REASON, isUnreadable, RosterNotice } from "../roster/unreadable";
import { useRead } from "../store";
import type { Contract } from "../store";
import { Button, Dot, Empty, Loading, Notice, SearchField, TARGET } from "../ui";
import { Owner, OWNER_ROW, ownerSays } from "../ui/owner";
import { FILL } from "../ui/patterns";
import { ROW_OPENS, rowPress } from "../ui/row-press";
import { shown } from "../ui/text";
import { Frame, matches } from "../workspace/Workspace";
import { hasNewAgent, newAgentHeld, openNewAgent, usePagesShown } from "../workspace/pages";
import {
  ageWords, automationLines, automationRows, AUTOMATIONS_SEARCH_FROM, figuresOf, labelOf, NEEDS_SHOWN, reportByInstance, reportTone, RESULT, RUNS_SHOWN, runWhat, SCHEDULER_OFF, schedulerStops, troubleLine,
  whenWords,
} from "./model";
import type { AutomationLine, Figure, Tone, Trouble } from "./model";
import { BUILT_IN, SAMPLE_LINE, SAMPLE_LINE_OWN, SAMPLE_WORKSPACE, sampleOf } from "./sample";
import type { Sample } from "./sample";
import { SampleMode, SampleOpen, useSampleMode, useSampleOpen } from "./sample-mode";
import type { SampleOpens } from "./sample-mode";
import { sampleRoute, SampleView, sampleSubPath } from "./SampleViews";

type Ready = Extract<Oats, { phase: "ready" }>;

export const NEEDS_YOU = "Needs you";
export const AUTOMATIONS = "Automations";
export const RECENT_RUNS = "Recent runs";
export const NO_AGENTS = "No agents yet.";
export const NO_AUTOMATIONS_YET = "No automation yet.";
export const showAll = (n: number): string => `Show all ${n}`;
export const SHOW_FEWER = "Show fewer";
export const RUN_NOW = "Run now";
export const TURN_ON = "Turn on";
export const TURN_OFF = "Turn off";
export const RUNNING = "Running";
export const NOT_RUNNING = "Not running";
export const NONE_RUNNING = "No agent is running.";
export const showIdle = (n: number): string => `Show ${n} idle`;
export const HIDE_IDLE = "Hide idle";
/** The page's two views, each a route of its own: who runs now (the agents), and the automations with their runs. */
export type AgentsView = "running" | "automations";

type Lists = { schedule: AutomationList | null; trigger: AutomationList | null };
/** What the page reads of the automations, and how it acts on them. */
type Auto = {
  lists: Lists;
  /** the automations could not be read (again): the kernel's code where it gave one, and its message */
  error: { code: string | null; message: string } | null;
  loading: boolean;
  reports: ReportsRead | null;
  acts: Acts;
  retry(): void;
  onOpen(row: Pick<AutomationRow, "kind" | "id">): void;
};

// ---- the page's own parts: hairlines, small labels, one dot ----
/** The small upper-case label: over a figure, and as a section's heading. */
export const LABEL = "text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground";
const DOT: Record<Tone, string> = { working: FILL.working, "needs-you": "bg-warning-text", failed: FILL.error, on: FILL.stopped, off: FILL.idle };
const DOT_AT = "mt-[18px] md:mt-3";
/** The page's one mark: a small dot whose colour is the state. It is never the only sign: the row says the state in words too. */
export function Mark({ tone, label, at = DOT_AT }: { tone: Tone; label?: string; at?: string }) {
  return <span role={label === undefined ? undefined : "img"} aria-label={label} aria-hidden={label === undefined ? true : undefined} data-tone={tone} className={`${at} inline-block size-2 shrink-0 rounded-full ${DOT[tone]}`} />;
}
// (`-mx-2 px-2`: a row's fill under the pointer reaches a little past its text, and the rule over it with it.)
export const ROW = "-mx-2 flex min-w-0 items-start gap-3 border-t border-border px-2 py-2 first:border-t-0";
export const SMALL = "text-xs text-muted-foreground";
const FIRST = `${TARGET} inline-flex items-center`;
export const SECOND = "m-0 -mt-2 line-clamp-1 min-w-0 break-words text-xs text-muted-foreground md:-mt-0.5";
/** A name that opens what its row is about: the row's link for the keyboard. */
export const NAME_BUTTON = `${TARGET} inline-flex min-w-0 items-center break-words rounded text-left font-semibold text-foreground underline-offset-2 hover:underline focus-visible:underline`;
/** A row's own act: a plain small button. */
const ACT = "px-2 text-xs";

/** A section: its small label with its count, over a list that starts with a hairline. */
export function Part({ title, n, testId, children }: { title: string; n?: number; testId: string; children: ReactNode }) {
  return (
    <section data-testid={testId} className="flex min-w-0 flex-col gap-2">
      <h2 className={`m-0 flex items-baseline gap-2 ${LABEL}`}>
        <span>{title}</span>
        {n === undefined ? null : <span className="font-normal tabular-nums">{n}</span>}
      </h2>
      <div className="@container flex min-w-0 flex-col gap-2 border-t border-border pt-1">{children}</div>
    </section>
  );
}

/** A list that shows its first rows; the rest are behind "Show all N". */
function Capped<T>({ items, most, testId, children }: { items: readonly T[]; most: number; testId: string; children: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false);
  const visible = all || items.length <= most ? items : items.slice(0, most);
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

// ---- the figures ----
const FIGURE_TONE: Partial<Record<Figure["id"], Tone>> = { needs: "needs-you", failed: "failed" };
// Two by two on a phone, one row of four from a wide page: hairlines between the cells, no box.
const CELL = ["", "border-l border-border pl-4", "border-t border-border @2xl:border-l @2xl:border-t-0 @2xl:pl-4", "border-l border-t border-border pl-4 @2xl:border-t-0"];
/** The figures over the page: a small label, a large light number, one muted line of what it counts. A number that is not known is a dash, never a zero. */
function Figures({ figures, opens = {} }: { figures: readonly Figure[]; /** where a figure leads (the runs of today: the automations and their runs); its cell then opens with a press, and its label is the link */ opens?: Partial<Record<Figure["id"], () => void>> }) {
  return (
    <div className="@container min-w-0">
      <dl data-testid="oats-agents-figures" className="m-0 grid grid-cols-2 border-y border-border @2xl:grid-cols-4">
        {figures.map((figure, at) => {
          const tone = figure.value !== null && figure.value > 0 ? FIGURE_TONE[figure.id] : undefined;
          const open = opens[figure.id] ?? null;
          return (
            <div key={figure.id} data-testid={`oats-agents-figure-${figure.id}`} className={`flex min-w-0 flex-col gap-2 py-4 pr-4 ${CELL[at] ?? ""} ${open === null ? "" : ROW_OPENS}`} {...rowPress(open)}>
              <dt className={`m-0 flex items-center gap-1.5 ${LABEL}`}>
                {tone === undefined ? null : <Mark tone={tone} at="" />}
                {open === null ? (
                  figure.label
                ) : (
                  <button type="button" data-testid="oats-agents-figure-open" className={`${TARGET} -my-3.5 inline-flex items-center rounded uppercase underline-offset-2 hover:underline focus-visible:underline md:-my-2`} onClick={open}>
                    {figure.label}
                  </button>
                )}
              </dt>
              <dd data-testid="oats-agents-figure-value" className="m-0 text-3xl font-light tabular-nums leading-none tracking-tight text-foreground">
                {figure.value === null ? "—" : figure.value}
              </dd>
              <dd data-testid="oats-agents-figure-detail" className={`m-0 ${SMALL}`}>
                {figure.detail}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

// ---- rows ----
/** One agent as a row: its mark, its name, who it works for, one line under it where there is something to say (what it does; what is not right), its facts at the row's end, and its one act where it has one. The whole row opens the agent's messages. */
function AgentLine({ entry, oats, who, owners, second, trouble = null, facts, testId, tone, act }: { entry: Entry; oats: Ready; who: string | null; /** a row of this list names an owner: every row keeps the owner's place */ owners: boolean; second?: string | null; /** the agent is in trouble: the line under its name says what happened, in the page's own text colour */ trouble?: Trouble | null; facts: readonly (string | null)[]; testId: string; /** the mark where it is not the agent's own state (a run that waits; an agent in trouble) */ tone?: Tone; act?: ReactNode }) {
  const open = useOpen(oats)(entry);
  const said = facts.filter((fact): fact is string => fact !== null && fact !== "");
  return (
    <li data-testid={testId} data-instance={entry.agent.instance} data-trouble={trouble ?? undefined} className={`${ROW} ${OWNER_ROW} ${ROW_OPENS}`} {...rowPress(open.onClick)}>
      {tone === undefined ? (
        <span className={`${DOT_AT} inline-flex shrink-0`}>
          <Dot state={entry.status.state} />
        </span>
      ) : (
        <Mark tone={tone} label={trouble === null ? undefined : "Not right"} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <AgentName entry={entry} oats={oats} testId="oats-agents-name" />
        </div>
        {second === undefined || second === null || second === "" ? null : (
          <p data-testid={trouble === null ? "oats-agents-second" : "oats-agents-reason"} title={shown(second)} className={`${SECOND} ${trouble === null ? "" : "text-foreground"}`}>
            {shown(second)}
          </p>
        )}
      </div>
      {said.length === 0 ? null : (
        <span data-testid="oats-agents-facts" className={`${FIRST} shrink-0 text-right ${SMALL}`}>
          {said.map((fact) => shown(fact)).join(" · ")}
        </span>
      )}
      {who === null && !owners ? null : <Owner who={who} testId="oats-agents-owner" />}
      {act ?? null}
    </li>
  );
}

/** An automation's last runs as small marks, oldest first, then when the newest was and how it ended. */
function RunStrip({ line }: { line: AutomationLine }) {
  return (
    <span data-testid="oats-agents-automation-last-cell" className="flex min-w-0 flex-wrap items-center gap-x-2">
      {line.strip.length === 0 ? null : (
        <span data-testid="oats-agents-automation-runs" role="img" aria-label={`Last ${line.strip.length === 1 ? "run" : `${line.strip.length} runs`}, oldest first: ${line.strip.map((mark) => RESULT[mark.state]).join(", ")}`} className="inline-flex shrink-0 items-center gap-1">
          {line.strip.map((mark) => (
            <span key={mark.runId} data-testid="oats-agents-automation-run-mark" data-state={mark.state} title={shown(mark.said)} className={`inline-block size-1.5 rounded-full ${DOT[mark.tone]}`} />
          ))}
        </span>
      )}
      <span data-testid="oats-agents-automation-last">{shown(line.last)}</span>
    </span>
  );
}

// From a wide page up an automation's facts stand in columns, the same for every row; under it they are one line under the name.
const AUTOMATION_GRID = "@3xl:grid @3xl:grid-cols-[auto_minmax(0,1fr)_10rem_6rem_14rem_7.5rem] @3xl:items-start @3xl:gap-x-3";
// A row's acts are always on the row, quiet: plain words at the row's end (under its facts on a narrow page), which
// take the page's text colour while the pointer or the keyboard is in the row. Never behind a menu, never only on hover.
const AUTOMATION_ACTS = "order-3 flex basis-full items-center gap-1 pl-5 @3xl:order-none @3xl:basis-auto @3xl:justify-end @3xl:pl-0";
const AUTOMATION_ACT = "px-2 text-xs text-muted-foreground group-hover:text-foreground group-focus-within:text-foreground";

/** One automation: its mark, its label with one line under it (what it does; or what is not right), when it runs, for whom, its last runs, and its acts (plain words at the row's end). The whole row opens the automation. */
function AutomationItem({ line, auto }: { line: AutomationLine; auto: Auto }) {
  const { row } = line;
  const sample = useSampleMode();
  const sampleOpen = useSampleOpen();
  const off = line.state === "off" || line.state === "elsewhere";
  // What is not right comes first; an automation that is off and could not run here anyway says why; else what it does.
  const second = line.reason ?? line.note ?? row.description;
  const secondId = line.reason !== null ? "oats-agents-automation-reason" : line.note !== null ? "oats-agents-automation-note" : "oats-agents-automation-what";
  const acts = auto.acts.menuOf(row).filter((item) => item.id === "run" || item.id === "toggle");
  const open = sample ? (sampleOpen === null ? null : () => sampleOpen.automation(row.name ?? row.id)) : () => auto.onOpen(row);
  const fact = `min-w-0 break-words @3xl:flex @3xl:min-h-8 @3xl:items-center ${off ? "text-muted-foreground" : "text-foreground"}`;
  return (
    <li data-testid="oats-agents-automation" data-id={row.id} data-state={line.state} className={`${AUTOMATION_GRID} group -mx-2 flex min-w-0 flex-wrap items-start gap-x-3 gap-y-0.5 border-t border-border px-2 py-2 first:border-t-0 ${open === null ? "" : ROW_OPENS}`} {...rowPress(open)}>
      <Mark tone={line.tone} label={line.state === "failed" ? "Not right" : line.state === "needs-you" ? "Needs you" : line.state === "running" ? "Running" : line.state === "on" ? "On" : "Off"} />
      <div className="flex min-w-0 flex-1 basis-3/4 flex-col @3xl:basis-auto">
        {open === null ? (
          <span data-testid="oats-agents-automation-open" className={`${FIRST} min-w-0 break-words font-semibold ${off ? "text-muted-foreground" : "text-foreground"}`}>
            {shown(line.label)}
          </span>
        ) : (
          <button type="button" data-testid="oats-agents-automation-open" title={sample ? undefined : shown(row.id)} className={`${NAME_BUTTON} ${off ? "text-muted-foreground" : ""}`} onClick={open}>
            {shown(line.label)}
          </button>
        )}
        {second === null || second === "" ? null : (
          <p data-testid={secondId} title={shown(secondId === "oats-agents-automation-what" ? second : [second, row.description].filter(Boolean).join(" — "))} className={`${SECOND} ${line.reason === null ? "" : "text-foreground"}`}>
            {shown(second)}
          </p>
        )}
      </div>
      <span data-testid="oats-agents-automation-when" className={`order-2 @3xl:order-none ${fact} basis-full pl-5 text-xs @3xl:basis-auto @3xl:pl-0 @3xl:text-sm`}>
        {shown(line.when)}
      </span>
      <span data-testid="oats-agents-automation-owner" title={line.who === null ? undefined : ownerSays(line.who)} className={`order-2 @3xl:order-none ${fact} pl-5 text-xs @3xl:pl-0 @3xl:text-sm`}>
        {line.who === null ? null : <span className="sr-only">Owner: </span>}
        {line.who === null ? "—" : shown(line.who)}
      </span>
      <span className={`order-2 @3xl:order-none ${fact} text-xs @3xl:text-sm`}>
        <RunStrip line={line} />
      </span>
      {acts.length === 0 ? null : (
        <span data-testid="oats-agents-automation-acts" className={AUTOMATION_ACTS}>
          {acts.map((item) => (
            <Button key={item.id} variant="ghost" data-testid={`oats-agents-automation-${item.id}`} className={AUTOMATION_ACT} disabled={item.disabled === true || sample} aria-label={`${item.id === "run" ? RUN_NOW : row.enabledHere ? TURN_OFF : TURN_ON}: ${shown(line.label)}`} onClick={item.onSelect}>
              {item.id === "run" ? RUN_NOW : row.enabledHere ? TURN_OFF : TURN_ON}
            </Button>
          ))}
        </span>
      )}
    </li>
  );
}

/** One run, as a capability of the workspace recorded it: what ran, for whom, when, how it ended, and what it said. The whole row opens the run: its agent's messages, or, for an agent that is gone, its automation. */
function RunRow({ report, now, entry, row, oats, auto, owners }: { report: RunReport; now: number; /** a run of this list names an owner: every row keeps the owner's place */ owners: boolean; entry: Entry | undefined; /** the automation the run is of, where the lists name it */ row: AutomationRow | null; oats: Ready; auto: Auto | null }) {
  const openAgent = useOpen(oats);
  const sample = useSampleMode();
  const sampleOpen = useSampleOpen();
  const what = runWhat(report);
  const state = reportState(report);
  const said = report.summary ?? (state === "waiting" ? (report.waiting?.text ?? null) : null);
  const open: ((event: React.MouseEvent<HTMLElement>) => void) | null = sample
    ? sampleOpen === null
      ? null
      : () => sampleOpen.run(report.runId)
    : entry !== undefined
      ? (event) => openAgent(entry).onClick(event)
      : row !== null && auto !== null
        ? () => auto.onOpen(row)
        : null;
  const name = (
    <>
      {shown(what.label)}
      {what.byHand ? <span className={`ml-2 font-normal ${SMALL}`}>started by hand</span> : null}
    </>
  );
  return (
    <li data-testid="oats-agents-run" data-run={report.runId} data-state={state} className={`${ROW} ${OWNER_ROW} ${open === null ? "" : ROW_OPENS}`} {...rowPress(open)}>
      <Mark tone={reportTone(state)} label={RESULT[state]} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          {open === null ? (
            <span data-testid="oats-agents-run-what" className={`${FIRST} min-w-0 break-words font-semibold text-foreground`}>
              {name}
            </span>
          ) : (
            <button type="button" data-testid="oats-agents-run-what" className={NAME_BUTTON} onClick={open}>
              {name}
            </button>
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
      {report.owner === null && !owners ? null : <Owner who={report.owner} testId="oats-agents-run-owner" />}
    </li>
  );
}

/**
 * The automations' list: every schedule and trigger in one list, what is not right first. From
 * twelve automations it has a search. A scheduler that is off is said over the rows: it is about
 * all of them.
 */
function AutomationsSection({ lines, auto, schedulerOff }: { lines: readonly AutomationLine[]; auto: Auto; schedulerOff: boolean }) {
  const [query, setQuery] = useState("");
  const searching = lines.length >= AUTOMATIONS_SEARCH_FROM;
  const visible = !searching || query.trim() === "" ? lines : lines.filter((line) => matches(query, line.label, line.row.id, line.row.description, line.when, line.who, line.last, line.note, line.reason));
  return (
    <Part title={AUTOMATIONS} n={lines.length} testId="oats-agents-automations">
      {!schedulerOff ? null : (
        <div data-testid="oats-agents-scheduler-off" className="flex min-w-0 flex-wrap items-center gap-3 border-b border-border py-2">
          <Mark tone="failed" label="Not right" at="" />
          <p className="m-0 min-w-0 flex-1 break-words text-foreground">{SCHEDULER_OFF}</p>
          {auto.acts.schedulerAction}
        </div>
      )}
      {searching ? <SearchField label="Search automations" placeholder="Search automations" value={query} onChange={setQuery} /> : null}
      {lines.length === 0 ? (
        <Empty>{NO_AUTOMATIONS_YET}</Empty>
      ) : visible.length === 0 ? (
        <Empty>No automation matches.</Empty>
      ) : (
        <ul className="m-0 flex min-w-0 list-none flex-col p-0">
          {visible.map((line) => (
            <AutomationItem key={`${line.row.kind}:${line.row.id}`} line={line} auto={auto} />
          ))}
        </ul>
      )}
    </Part>
  );
}

function Body({ auto, agentsShown, view }: { auto: Auto | null; agentsShown: boolean; view: AgentsView }) {
  const oats = useOats();
  const now = useNow();
  const navigate = useBbNavigate();
  const pages = usePagesShown();
  const { cli, checking, failure: checkFailure, check } = useCli(true, oats.phase === "ready");
  if (oats.phase === "loading") return <Loading>Reading…</Loading>;
  if (oats.phase === "failed") return <RosterNotice oats={oats} />;
  return <Sections view={view} oats={oats} auto={auto} agentsShown={agentsShown} now={now} navigate={navigate as BbNavigate} soulsShown={pages.has("souls")} cliNotice={<CliNotice cli={cli} checking={checking} failure={checkFailure} onCheck={check} />} newAgentOff={newAgentHeld(oats.stale !== null, cli)} />;
}

function Sections({ view, oats, auto, agentsShown, now, navigate, soulsShown, cliNotice, newAgentOff, sample = null }: { view: AgentsView; oats: Ready; auto: Auto | null; agentsShown: boolean; now: number; navigate: BbNavigate; soulsShown: boolean; cliNotice: ReactNode; newAgentOff: boolean; /** what is drawn is a sample, under this line: nothing acts */ sample?: string | null }) {
  // (On the sample nothing is written to an agent: its rows are held, as while the roster shown is the last one read.)
  const sampled = sample !== null;
  const held = oats.stale !== null || sampled;
  const made = useMemo(() => board(oats.view, now), [oats.view, now]);
  const all = agentsShown ? made.all : [];
  const entries = useMemo(() => new Map(all.map((entry) => [entry.agent.instance, entry])), [all]);
  const reports = auto?.reports?.runs ?? null;
  const runs = useMemo(() => newestFirst(reports ?? []), [reports]);
  const reportOf = useMemo(() => reportByInstance(runs), [runs]);
  const whoOf = (entry: Entry): string | null => reportOf.get(entry.agent.instance)?.owner ?? null;
  const soulOf = (entry: Entry): string => labelOf(oats.soulOf(entry.agent));

  // Who is where: an agent is on ONE row. What needs a person's answer is over the lists; every other agent is in the
  // agents' list: the ones in trouble first (each says what happened), then who works, then who is at rest.
  const troubleOf = (entry: Entry): Trouble | null => (isLost(entry, oats) ? "lost" : entry.status.state === "error" ? "failed" : entry.status.state === "unreachable" ? "unreachable" : null);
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
  const [idleOpen, setIdleOpen] = useState(false);
  const owned = (entries: readonly Entry[]): boolean => entries.some((entry) => whoOf(entry) !== null);

  const lists = auto === null ? [] : [auto.lists.schedule, auto.lists.trigger];
  const rows = useMemo(() => automationRows(lists), [auto?.lists.schedule, auto?.lists.trigger]);
  const lines = useMemo(() => automationLines(rows, runs, now), [rows, runs, now]);
  const needCount = needs.length + asked.length;
  const waits = [...needs.map((entry) => entry.agent.waiting?.since ?? null), ...asked.map((entry) => reportOf.get(entry.agent.instance)?.waiting?.since ?? null)].filter((since): since is string => since !== null).sort()[0] ?? null;
  const figures = figuresOf({ agents: all.length, working: working.length, needing: needCount, longestWait: waits, reports: auto === null ? null : reports, failedAgents: troubled.length, failedAutomations: lines.filter((line) => line.state === "failed").length, now });

  const gate = auto?.error ?? null;
  const newAgent = agentsShown && (sampled || hasNewAgent(soulsShown));
  const sampleLine = !sampled ? null : (
    <p data-testid="oats-agents-sample" className={`m-0 ${SMALL}`}>
      {sample}
    </p>
  );

  if (view === "automations") {
    const runOwners = runs.some((report) => report.owner !== null);
    return (
      <HereContext.Provider value={hereOf(oats.deployment.machine)}>
        {auto?.acts.dialog ?? null}
        {sampleLine}
        <RosterNotice oats={oats} />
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
        {auto === null ? null : rows.length === 0 && auto.loading ? <Loading>Reading…</Loading> : rows.length === 0 && gate !== null ? null : <AutomationsSection lines={lines} auto={auto} schedulerOff={schedulerStops(lists)} />}
        {reports === null || runs.length === 0 ? null : (
          <Part title={RECENT_RUNS} n={runs.length} testId="oats-agents-runs">
            <Capped items={runs} most={RUNS_SHOWN} testId="oats-agents-runs-all">
              {(report) => <RunRow key={report.runId} report={report} now={now} owners={runOwners} entry={report.instance === null ? undefined : entries.get(report.instance)} row={rows.find((row) => reportIsOf(report, row)) ?? null} oats={oats} auto={auto} />}
            </Capped>
          </Part>
        )}
      </HereContext.Provider>
    );
  }

  // Running: the figures, what waits for you, who runs, then every other agent (who is in trouble says so; who is at
  // rest is one press away), so no agent is out of reach.
  const toAutomations = auto === null ? undefined : () => void navigate.toPluginPanel(PATH);
  const needOwners = owned([...needs, ...asked]);
  const workOwners = owned(working);
  const restOwners = owned([...troubled, ...idle]);
  return (
    <HereContext.Provider value={hereOf(oats.deployment.machine)}>
      <div data-testid="oats-agents-head" className="flex min-w-0 flex-col gap-3">
        {!sampled && !newAgent ? null : (
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            {sampleLine ?? <span />}
            {newAgent ? (
              <Button variant={all.length === 0 ? "primary" : "default"} data-testid="oats-agents-new-agent" disabled={newAgentOff || sampled} onClick={() => void openNewAgent(navigate, soulsShown)}>
                New agent
              </Button>
            ) : null}
          </div>
        )}
        <Figures figures={figures} opens={toAutomations === undefined ? {} : { runs: toAutomations, ...(lines.some((line) => line.state === "failed") ? { failed: toAutomations } : {}) }} />
      </div>
      <RosterNotice oats={oats} />
      {cliNotice}
      {all.length === 0 ? <Empty>{NO_AGENTS}</Empty> : null}

      {needCount === 0 ? null : (
        <Part title={NEEDS_YOU} n={needCount} testId="oats-agents-needs">
          <Capped items={[...needs.map((entry) => ({ entry, card: true })), ...asked.map((entry) => ({ entry, card: false }))]} most={NEEDS_SHOWN} testId="oats-agents-needs-all">
            {({ entry, card }) =>
              !card ? (
                <AgentLine
                  key={entry.agent.instance}
                  entry={entry}
                  oats={oats}
                  who={whoOf(entry)}
                  owners={needOwners}
                  tone="needs-you"
                  testId="oats-agents-asked"
                  second={reportOf.get(entry.agent.instance)?.waiting?.text ?? null}
                  facts={[ageWords(reportOf.get(entry.agent.instance)?.waiting?.since ?? null, now)]}
                />
              ) : entry.status.state === "outside" ? (
                <OutsideCard key={entry.agent.instance} entry={entry} oats={oats} held={held} row />
              ) : (
                <NeedsYouCard key={entry.agent.instance} entry={entry} oats={oats} held={held} who={whoOf(entry)} owners={needOwners} row soul={soulOf(entry)} />
              )
            }
          </Capped>
        </Part>
      )}

      {all.length === 0 ? null : (
        <Part title={RUNNING} n={working.length} testId="oats-agents-running">
          {working.length === 0 ? (
            <Empty>{NONE_RUNNING}</Empty>
          ) : (
            <ul className="m-0 flex min-w-0 list-none flex-col p-0">
              {working.map((entry) => {
                const report = reportOf.get(entry.agent.instance);
                return <AgentLine key={entry.agent.instance} entry={entry} oats={oats} who={whoOf(entry)} owners={workOwners} testId="oats-agents-agent" second={report === undefined ? null : (report.summary ?? report.waiting?.text ?? null)} facts={[soulOf(entry), ageWords(entry.agent.startedAt ?? null, now)]} />;
              })}
            </ul>
          )}
        </Part>
      )}

      {troubled.length + idle.length === 0 ? null : (
        <Part title={NOT_RUNNING} n={troubled.length + idle.length} testId="oats-agents-rest">
          {/* Who is in trouble is never folded away; who is at rest is one press away. */}
          {troubled.length === 0 && !(idleOpen && idle.length > 0) ? null : (
            <ul className="m-0 flex min-w-0 list-none flex-col p-0">
              {troubled.map((entry) => {
                const report = reportOf.get(entry.agent.instance);
                const trouble = troubleOf(entry)!;
                const waited = report !== undefined && report.outcome === null && report.waiting !== null ? report.waiting.text : null;
                // ONE rule with the thread's own line (the home's LostRow): where a message is the way on, the row opens the thread; else Start… through OATS.
                const starts = trouble === "lost" && !messageResumes(entry.agent, entry.thread);
                return (
                  <AgentLine
                    key={entry.agent.instance}
                    entry={entry}
                    oats={oats}
                    who={whoOf(entry)}
                    owners={restOwners}
                    tone="failed"
                    trouble={trouble}
                    testId="oats-agents-agent"
                    second={troubleLine(trouble, { asked: waited, detail: entry.status.detail ?? report?.summary ?? null })}
                    facts={[soulOf(entry)]}
                    act={
                      starts ? (
                        <Button data-testid="oats-agents-start" className={ACT} disabled={held || auto?.error != null} aria-label={`${START}: ${shown(labelOf(entry.agent.instance))}`} onClick={() => openAct("start", entry.agent.instance)}>
                          {START}
                        </Button>
                      ) : null
                    }
                  />
                );
              })}
              {!idleOpen ? null : idle.map((entry) => <AgentLine key={entry.agent.instance} entry={entry} oats={oats} who={whoOf(entry)} owners={restOwners} testId="oats-agents-agent" facts={[soulOf(entry), entry.status.word]} />)}
            </ul>
          )}
          {idle.length === 0 ? null : (
            <div>
              <Button data-testid="oats-agents-idle" aria-expanded={idleOpen} onClick={() => setIdleOpen(!idleOpen)}>
                {idleOpen ? HIDE_IDLE : showIdle(idle.length)}
              </Button>
            </div>
          )}
        </Part>
      )}
    </HereContext.Provider>
  );
}

/** The automations' reads and acts, for the page: the lists (kept while a later read fails), the run reports, and the Automations feature's own acts. */
function WithAutomations({ agentsShown, view }: { agentsShown: boolean; view: AgentsView }) {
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
  return <Body auto={auto} agentsShown={agentsShown} view={view} />;
}

// ---- the sample (the setting `sample`) ----
const noop = () => undefined;
/** The automations' acts on the sample: every one is there, and off. */
const SAMPLE_ACTS: Acts = {
  result: null,
  switchOf: () => null,
  menuOf: (row) => [
    { id: "run", label: RUN_NOW, onSelect: noop, disabled: true },
    { id: "toggle", label: row.enabledHere ? TURN_OFF : TURN_ON, onSelect: noop, disabled: true },
  ],
  rowParts: () => ({}),
  schedulerAction: null,
  dialog: null,
};

/** A sample as the page's own reads: the roster, the lists and the reports, with no machine behind them. */
function sampleRead(data: Sample, from: number): { oats: Ready; auto: Auto } {
  const threads = data.threads as unknown as PluginSidebarThread[];
  const made = view(data.agents, data.threads);
  const nodes = flatten(made.roots);
  const oats: Ready = {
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
  const auto: Auto = { lists: { schedule: data.schedule, trigger: data.trigger }, error: null, loading: false, reports: { runs: data.runs, error: null }, acts: SAMPLE_ACTS, retry: noop, onOpen: noop };
  return { oats, auto };
}

/**
 * The page over a sample: the same sections, drawn by the same rules from sample agents,
 * automations and runs. The sample is the workspace's own where the setting `reports` names a
 * capability that answers one (`oats <namespace> sample --json`, the page's one read here), else
 * the built-in one. Nothing on it acts: every button that would change something is off. What a
 * row is about opens all the same, as a view of the sample (SampleViews.tsx): an agent's messages,
 * an automation's page with its runs, a run's transcript.
 */
function SamplePage({ subPath, view }: { subPath: string; view: AgentsView }) {
  const ticked = useNow();
  const navigate = useBbNavigate();
  const read = useRead("automationsSample", { live: false });
  // The sample is counted back from the moment the page opened: its ages then grow with the clock, as a deployment's do.
  const from = useRef(Date.now()).current;
  // (The clock the page ticks by started a moment before: the sample is never ahead of it.)
  const now = Math.max(ticked, from);
  const answered = read.data;
  const own: SampleSpec | null = answered !== undefined && answered !== null && answered.ok ? answered.sample : null;
  const data = useMemo(() => sampleOf(from, own ?? BUILT_IN), [from, own]);
  const { oats, auto } = useMemo(() => sampleRead(data, from), [data, from]);
  const opens = useMemo<SampleOpens>(() => {
    const to = (path: string) => void navigate.toPluginPanel("home", { subPath: path });
    return { agent: (name) => to(sampleSubPath("agent", name)), automation: (name) => to(sampleSubPath("automation", name)), run: (runId) => to(sampleSubPath("run", runId)) };
  }, [navigate]);
  // Until the workspace's sample has answered (or failed), nothing is drawn: never the built-in one for a moment, then another.
  if (read.status === "loading") return <Loading>Reading…</Loading>;
  const line = own === null ? SAMPLE_LINE : SAMPLE_LINE_OWN;
  const route = sampleRoute(subPath);
  return (
    <SampleMode.Provider value={true}>
      <SampleOpen.Provider value={opens}>
        {route === null ? (
          <Sections view={view} oats={oats} auto={auto} agentsShown now={now} navigate={navigate as BbNavigate} soulsShown={false} cliNotice={null} newAgentOff sample={line} />
        ) : (
          <SampleView route={route} data={data} oats={oats} lines={automationLines(automationRows([data.schedule, data.trigger]), newestFirst(data.runs), now)} now={now} line={line} onBack={(to) => void navigate.toPluginPanel(to)} />
        )}
      </SampleOpen.Provider>
    </SampleMode.Provider>
  );
}

/** The view a sample's own view is under: an agent's messages under Running, an automation's page and a run's transcript under Automations. */
const viewOfSample = (subPath: string): AgentsView | null => {
  const route = sampleRoute(subPath);
  return route === null ? null : route.kind === "agent" ? "running" : "automations";
};

/**
 * The page, as one of its two views (each a route: `home` is Running, `automations` is
 * Automations). `home` in the setting `pages` shows the agents, `automations` the automations and
 * their runs: where one is not shown the page is the other view. The setting `sample` draws a
 * sample in their place.
 */
export function AgentsPage({ subPath, view: asked = "running" }: PluginNavPanelProps & { view?: AgentsView }) {
  const pages = usePagesShown();
  const sample = useSample();
  const agentsShown = pages.has("home");
  if (sample) {
    const view = viewOfSample(subPath ?? "") ?? asked;
    return (
      <Frame tab={view === "automations" ? "automations" : "home"} testId="oats-agents-page" gap="gap-8" quiet>
        <SamplePage subPath={subPath ?? ""} view={view} />
      </Frame>
    );
  }
  const view: AgentsView = !agentsShown ? "automations" : !pages.has("automations") ? "running" : asked;
  return (
    <Frame tab={view === "automations" ? "automations" : "home"} testId="oats-agents-page" gap="gap-8">
      {pages.has("automations") ? <WithAutomations agentsShown={agentsShown} view={view} /> : <Body auto={null} agentsShown={agentsShown} view={view} />}
    </Frame>
  );
}
