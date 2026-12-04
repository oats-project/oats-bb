// Run reports on the Automations page: what a capability of the workspace recorded of each run
// (for whom, how it ended, in one line what it did), drawn on the row of the schedule or trigger
// that started it and on that row's page. The kernel's own facts (launched, launch failed) stay
// where they are; these stand beside them. The page knows the contract (README "Run reports") and
// no capability. Every text of a report is an agent's: it is drawn as text through the display
// filter, and no markup, link or title is ever made from it.
import type { RunReport } from "../../contract/automations";
import { REPORTS_SHOWN, reportState } from "../../model/automations";
import { Card, Empty, Notice, Toned } from "../ui";
import { shown } from "../ui/text";
import { Tokens } from "./parts";
import { NO_REPORTS, pastTime, REPORT_STATES, reportFor, reportsNotice, reportSaid, reportTime, reportTone } from "./words";

/** What the page has of the run reports while the setting names a capability: the runs last read (null: none was), and why the last read failed. */
export type ReportsRead = { runs: readonly RunReport[] | null; error: { code: string; message: string } | null };

/** A report's state: its word, marked where the run did not end well (a failure) or waits for a person (a warning). Never by colour alone. */
function ReportState({ report, age = null }: { report: RunReport; /** after the word, in a list: "2 h ago" */ age?: string | null }) {
  const state = reportState(report);
  const tone = reportTone(state);
  const words = age === null ? REPORT_STATES[state] : `${REPORT_STATES[state]} · ${age}`;
  return (
    <span data-testid="oats-automation-report-state" data-state={state} data-tone={tone ?? undefined} className={tone === null ? "text-foreground" : "font-semibold text-foreground"}>
      {tone === null ? words : <Toned tone={tone}>{words}</Toned>}
    </span>
  );
}

/** A row's last report, in the list: for whom, its state with its age, and what it said in one line (whole in its title, and on the row's page). */
export function RowReport({ report, now }: { report: RunReport; now: number }) {
  const at = pastTime(reportTime(report), now);
  const who = reportFor(report.owner);
  const said = reportSaid(report);
  return (
    <span data-testid="oats-automation-report" className="flex min-w-0 flex-col gap-x-3 @4xl:basis-full gap-y-0.5 text-xs text-muted-foreground @4xl:flex-row @4xl:items-baseline">
      <span className="sr-only">Last report: </span>
      {who === null ? null : (
        <span data-testid="oats-automation-report-for" className="min-w-0 shrink-0 break-words text-foreground">
          {shown(who)}
        </span>
      )}
      <span title={at?.title} className="min-w-0 shrink-0">
        <ReportState report={report} age={at?.label ?? null} />
      </span>
      {said === null ? null : (
        <span data-testid="oats-automation-report-summary" title={shown(said)} className="min-w-0 truncate @4xl:flex-1">
          {shown(said)}
        </span>
      )}
    </span>
  );
}

/** A row's page: its latest reports, newest first, each with when it started, its state, for whom, the agent's name and its summary whole. */
export function ReportsCard({ reports, now }: { reports: readonly RunReport[]; now: number }) {
  const listed = reports.slice(0, REPORTS_SHOWN);
  return (
    <Card title="Reports" testId="oats-automation-reports">
      {listed.length === 0 ? (
        <Empty>{NO_REPORTS}</Empty>
      ) : (
        <ul aria-label="Reports" className="flex flex-col">
          {listed.map((report) => {
            const at = pastTime(report.startedAt, now);
            const who = reportFor(report.owner);
            return (
              <li key={report.runId} data-testid="oats-automation-report" className="flex min-w-0 flex-col gap-0.5 border-t border-border py-1.5 text-sm first:border-t-0 @xl:flex-row @xl:items-baseline @xl:gap-3">
                <span className="shrink-0 @xl:w-24">
                  <time title={at?.title} dateTime={report.startedAt} className="shrink-0 text-xs text-muted-foreground">
                    {at?.label ?? "—"}
                  </time>
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 break-words text-foreground">
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <ReportState report={report} />
                    {who === null ? null : <span data-testid="oats-automation-report-for">{shown(who)}</span>}
                    {report.instance === null ? null : (
                      <span data-testid="oats-automation-report-instance" className="min-w-0 font-mono text-xs text-muted-foreground">
                        <Tokens text={shown(report.instance)} />
                      </span>
                    )}
                  </span>
                  {report.summary === null ? null : <span data-testid="oats-automation-report-summary">{shown(report.summary)}</span>}
                  {/* What a run that waits asks: the agent's own line, under its state. */}
                  {reportState(report) !== "waiting" || report.waiting === null || report.waiting.text === null ? null : (
                    <span data-testid="oats-automation-report-waiting" className="text-xs text-muted-foreground">
                      {shown(report.waiting.text)}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {reports.length > listed.length ? <p className="text-xs text-muted-foreground">{`and ${reports.length - listed.length} more`}</p> : null}
    </Card>
  );
}

/** The one notice of run reports that could not be read: quiet (the lists under it are as read), with the code and the message one press away. */
export function ReportsNotice({ read }: { read: ReportsRead }) {
  if (read.error === null) return null;
  const words = reportsNotice(read.error.code, read.runs !== null);
  return (
    <div data-testid="oats-automations-reports-failed">
      <Notice title={words.title} code={read.error.code} details={read.error.message}>
        <p>{words.detail}</p>
      </Notice>
    </div>
  );
}
