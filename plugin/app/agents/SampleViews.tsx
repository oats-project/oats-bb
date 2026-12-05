// What a row of the sample opens: the sample's own view of an agent (its messages), of an
// automation (what it does, when, its owner, and its runs) and of a run (its transcript). On a
// deployment these are bb's thread and the automation's own page; a sample has neither, so the
// page draws them itself, in its own look: a back link, a title, one line of facts, then hairline
// rows. Nothing here acts: what would change something is drawn, and off.
import type { ReactNode } from "react";
import type { RunReport } from "../../contract/automations";
import { newestFirst, reportIsOf, reportState } from "../../model/automations";
import type { Entry } from "../home/board";
import { board } from "../home/board";
import type { Oats } from "../oats";
import { Button, Empty, TARGET } from "../ui";
import { ROW_OPENS, rowPress } from "../ui/row-press";
import { shown } from "../ui/text";
import { agentName } from "../ui/words";
import { labelOf, reportTone, RESULT, whenWords } from "./model";
import type { AutomationLine } from "./model";
import { ownerSays } from "../ui/owner";
import { AUTOMATIONS, LABEL, Mark, NAME_BUTTON, Part, ROW, RUN_NOW, RUNNING, SECOND, SMALL, TURN_OFF, TURN_ON } from "./Page";
import { SAMPLE_NO_ACTS } from "./sample";
import type { Said, Sample } from "./sample";
import { useSampleOpen } from "./sample-mode";

type Ready = Extract<Oats, { phase: "ready" }>;

// ---- the views' addresses, under the page's own route ----
export type SampleRoute = { kind: "agent" | "automation" | "run"; id: string };
const KINDS = ["agent", "automation", "run"] as const;
/** The sub path of a sample view: `sample/agent/<name>`, `sample/automation/<name>`, `sample/run/<run id>`. */
export const sampleSubPath = (kind: SampleRoute["kind"], id: string): string => `sample/${kind}/${encodeURIComponent(id)}`;
/** The view a sub path names; null for the page itself (and for any path that names none). */
export function sampleRoute(subPath: string | null | undefined): SampleRoute | null {
  const [root, kind, id, ...more] = (subPath ?? "").split("/").filter((part) => part !== "");
  if (root !== "sample" || id === undefined || more.length > 0) return null;
  const found = KINDS.find((each) => each === kind);
  if (found === undefined) return null;
  try {
    return { kind: found, id: decodeURIComponent(id) };
  } catch {
    return null;
  }
}

const KIND: Record<Said["kind"], string> = { task: "Task", note: "Note", question: "Question", answer: "Answer", result: "Result" };

/** A conversation: each message on a hairline row, with what it is (the task, a note, a question, an answer, the result), what it says, and when. */
function Messages({ messages, now }: { messages: readonly Said[]; now: number }) {
  if (messages.length === 0) return <Empty>No message yet.</Empty>;
  return (
    <ol data-testid="oats-sample-messages" className="m-0 flex min-w-0 list-none flex-col p-0">
      {messages.map((message, at) => (
        <li key={at} data-testid="oats-sample-message" data-kind={message.kind} className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 border-t border-border py-2.5 first:border-t-0">
          <span className={`w-20 shrink-0 ${LABEL}`}>{KIND[message.kind]}</span>
          <p dir="auto" className={`m-0 min-w-0 flex-1 basis-64 break-words ${message.kind === "question" || message.kind === "result" ? "text-foreground" : "text-muted-foreground"}`}>
            {shown(message.text)}
          </p>
          <span className={`shrink-0 tabular-nums ${SMALL}`}>{whenWords(message.at, now)}</span>
        </li>
      ))}
    </ol>
  );
}

/** A view's top: the way back, the sample's line, its title, and one line of facts under it. */
function Top({ line, back, onBack, title, facts, mark }: { line: string; back: string; onBack(): void; title: string; facts: readonly (string | null)[]; mark: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <button type="button" data-testid="oats-sample-back" className={`${TARGET} -ml-1 inline-flex items-center gap-1 rounded px-1 text-sm text-muted-foreground hover:text-foreground`} onClick={onBack}>
          <span aria-hidden="true">‹</span>
          {back}
        </button>
        <p data-testid="oats-agents-sample" className={`m-0 ${SMALL}`}>
          {line}
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5 border-b border-border pb-4">
        <h2 data-testid="oats-sample-title" className="m-0 break-words text-2xl font-normal leading-tight tracking-tight text-foreground">
          {shown(title)}
        </h2>
        <p data-testid="oats-sample-facts" className="m-0 flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          {mark}
          {facts
            .filter((fact): fact is string => fact !== null && fact !== "")
            .map((fact) => shown(fact))
            .join(" · ")}
        </p>
      </div>
    </div>
  );
}

const NoActs = () => (
  <p data-testid="oats-sample-no-acts" className={`m-0 ${SMALL}`}>
    {SAMPLE_NO_ACTS}
  </p>
);
const Missing = ({ line, back, onBack }: { line: string; back: string; onBack(): void }) => (
  <>
    <Top line={line} back={back} onBack={onBack} title="Not in the sample" facts={[]} mark={null} />
    <Empty>The sample has nothing by that name.</Empty>
  </>
);

/** One run as a row of an automation's view: when, how it ended, what it said. It opens the run. */
function RunLine({ report, now }: { report: RunReport; now: number }) {
  const open = useSampleOpen();
  const state = reportState(report);
  const said = report.summary ?? report.waiting?.text ?? null;
  const press = open === null ? null : () => open.run(report.runId);
  return (
    <li data-testid="oats-sample-run" data-run={report.runId} data-state={state} className={`${ROW} ${press === null ? "" : ROW_OPENS}`} {...rowPress(press)}>
      <Mark tone={reportTone(state)} label={RESULT[state]} />
      <div className="flex min-w-0 flex-1 flex-col">
        <button type="button" data-testid="oats-sample-run-open" className={NAME_BUTTON} onClick={press ?? undefined}>
          {whenWords(report.startedAt, now)}
        </button>
        {said === null ? null : (
          <p title={shown(said)} className={SECOND}>
            {shown(said)}
          </p>
        )}
      </div>
      <span className={`${TARGET} inline-flex shrink-0 items-center ${SMALL}`}>{RESULT[state]}</span>
    </li>
  );
}

/** The sample's view of what a row opened. */
export function SampleView({ route, data, oats, lines, now, line, onBack: backTo }: { route: SampleRoute; data: Sample; oats: Ready; lines: readonly AutomationLine[]; now: number; /** the sample's line ("Sample data") */ line: string; /** the way back: the route of the view the row was opened from */ onBack(to: "home" | "automations"): void }) {
  const open = useSampleOpen();
  // An agent's messages are under Running; an automation's page and a run's transcript under Automations.
  const back = route.kind === "agent" ? RUNNING : AUTOMATIONS;
  const onBack = () => backTo(route.kind === "agent" ? "home" : "automations");
  if (route.kind === "agent") {
    const entry: Entry | undefined = board(oats.view, now).all.find((each) => each.agent.instance === route.id);
    if (entry === undefined) return <Missing line={line} back={back} onBack={onBack} />;
    const report = newestFirst(data.runs).find((each) => each.instance === route.id) ?? null;
    return (
      <div data-testid="oats-sample-agent" data-instance={route.id} className="flex min-w-0 flex-col gap-6">
        <Top
          line={line}
          back={back}
          onBack={onBack}
          title={agentName(route.id)}
          mark={null}
          facts={[entry.status.word, labelOf(entry.agent.soul), report?.owner == null ? null : ownerSays(report.owner), whenWords(entry.agent.startedAt, now) === null ? null : `started ${whenWords(entry.agent.startedAt, now)!.replace(/^[A-Z]/, (letter) => letter.toLowerCase())}`]}
        />
        <Part title="Messages" n={data.messagesOf(route.id).length} testId="oats-sample-conversation">
          <Messages messages={data.messagesOf(route.id)} now={now} />
        </Part>
        <NoActs />
      </div>
    );
  }
  if (route.kind === "automation") {
    const found = lines.find((each) => each.row.name === route.id);
    if (found === undefined) return <Missing line={line} back={back} onBack={onBack} />;
    const runs = newestFirst(data.runs.filter((each) => reportIsOf(each, found.row)));
    return (
      <div data-testid="oats-sample-automation" data-id={route.id} className="flex min-w-0 flex-col gap-6">
        <Top line={line} back={back} onBack={onBack} title={found.label} mark={<Mark tone={found.tone} at="" />} facts={[found.when, found.who === null ? null : ownerSays(found.who), labelOf(found.row.soul?.name ?? null), found.last]} />
        {found.row.description === null ? null : <p className="m-0 break-words text-foreground">{shown(found.reason ?? found.row.description)}</p>}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Button data-testid="oats-sample-run-now" disabled>
            {RUN_NOW}
          </Button>
          <Button data-testid="oats-sample-toggle" disabled>
            {found.row.enabledHere ? TURN_OFF : TURN_ON}
          </Button>
          <NoActs />
        </div>
        <Part title="Runs" n={runs.length} testId="oats-sample-runs">
          {runs.length === 0 ? (
            <Empty>No run yet.</Empty>
          ) : (
            <ul className="m-0 flex min-w-0 list-none flex-col p-0">
              {runs.map((report) => (
                <RunLine key={report.runId} report={report} now={now} />
              ))}
            </ul>
          )}
        </Part>
      </div>
    );
  }
  const run = data.runOf(route.id);
  if (run === null) return <Missing line={line} back={back} onBack={onBack} />;
  const state = reportState(run.report);
  const of = run.automation;
  const by = run.report.instance;
  return (
    <div data-testid="oats-sample-run-view" data-run={route.id} className="flex min-w-0 flex-col gap-6">
      <Top
        line={line}
        back={of === null || open === null ? back : labelOf(of)}
        onBack={of === null || open === null ? onBack : () => open.automation(of)}
        title={of === null ? `${labelOf(by) || "A run"}, started by hand` : labelOf(of)}
        mark={<Mark tone={reportTone(state)} at="" />}
        facts={[RESULT[state], whenWords(run.report.startedAt, now), run.report.owner === null ? null : ownerSays(run.report.owner), by === null ? null : `by ${labelOf(by)}`]}
      />
      <Part title="Messages" n={run.messages.length} testId="oats-sample-conversation">
        <Messages messages={run.messages} now={now} />
      </Part>
      <NoActs />
    </div>
  );
}
