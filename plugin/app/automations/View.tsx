// The Automations page: one page with two tabs, Schedules and Triggers, each a list whose rows
// open their own page. What it draws is handed to it (the lists, a trigger's recorded state):
// Page.tsx reads them through the plugin's server. At a narrow width, as at any other, the list
// and a row's page show one at a time, with Back.
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { AutomationKind, AutomationList, AutomationRow, TriggerStatus } from "../../contract/automations";
import { Button, Lines, Loading, Notice, Stale, Tabs, Toned } from "../ui";
import { Detail } from "./Detail";
import type { DetailProps } from "./Detail";
import { List } from "./List";
import type { RowActs } from "./List";
import { reportsOf } from "../../model/automations";
import { ReportsNotice } from "./Reports";
import type { ReportsRead } from "./Reports";
import { readAge } from "../ui/words";
import { schedulerLine, schedulerOn, TITLES } from "./words";
import type { OriginFilter } from "./words";

export const KINDS: readonly AutomationKind[] = ["schedule", "trigger"];

/** One list as the page has it: being read, read, or failed (with what an earlier read answered, if any). */
export type ListRead = {
  list: AutomationList | undefined;
  loading: boolean;
  /** Why the last read failed: the kernel's code (or the plugin's) and message. */
  error: { code: string | null; message: string } | null;
  /** When what is shown was read. */
  readAt: string | null;
};
/** Why a list cannot be shown at all, in place of it: what is missing, and what to do about it. */
export type Gate = { title: string; detail: string | null; code: string | null };

export type ViewProps = {
  kind: AutomationKind;
  onKind: (kind: AutomationKind) => void;
  reads: Record<AutomationKind, ListRead>;
  gate: Gate | null;
  now: number;
  onRefresh: () => void;
  /** The row whose page is open, by its id; null: the list. */
  openId: string | null;
  onOpen: (id: string | null) => void;
  /** The open trigger's recorded state, once read. */
  status: TriggerStatus | null;
  /** Why that state could not be read (again), where it could not. */
  statusFailure?: DetailProps["statusFailure"];
  /** What the page adds for a row: its acts, and the cards they bring. */
  rowParts?: (row: AutomationRow) => Pick<DetailProps, "actions" | "runStateAction" | "answers" | "identityAction" | "summaryAction">;
  /** The act of the notice of a scheduler that is off (Enable scheduler). */
  schedulerAction?: ReactNode;
  /** A row's switch and menu in the list, where the page has acts. */
  rowActs?: RowActs;
  /** Why the shown kind's acts are held (its list could not be read again), where the page has acts. */
  held?: string | null;
  /** In the list's place where OATS itself cannot be read and no list is kept: the plugin's one notice for that. */
  gateNotice?: ReactNode;
  /** A re-read is in flight. */
  refreshing?: boolean;
  /** Above the list: what an act just did (a result). */
  result?: ReactNode;
  /** The run reports, while the setting `reports` names a capability; null or absent: the feature is off and nothing of it is drawn. */
  reports?: ReportsRead | null;
} & Pick<DetailProps, "onOpenFile" | "hostId" | "canOpenCapability" | "onOpenCapability">;

const PANEL = "oats-automations-panel";
/** A list read longer ago than this is marked with its age (the UX standard, freshness). */
export const STALE_MS = 30_000;

export function View({ kind, onKind, reads, gate, now, onRefresh, openId, onOpen, status, statusFailure, rowParts, schedulerAction, refreshing = false, result, rowActs, held, gateNotice, reports = null, onOpenFile, hostId, canOpenCapability, onOpenCapability }: ViewProps) {
  const read = reads[kind];
  const list = read.list;
  const title = TITLES[kind];
  // The filter and the search are the list's own: another tab starts with neither.
  const [origin, setOrigin] = useState<OriginFilter>("all");
  const [query, setQuery] = useState("");
  const [filtersOf, setFiltersOf] = useState(kind);
  if (filtersOf !== kind) {
    setFiltersOf(kind);
    setOrigin("all");
    setQuery("");
  }
  const row = openId === null ? null : (list?.rows.find((entry) => entry.id === openId) ?? null);
  // A row that left the list (removed, or another tab's) has no page: back to the list.
  useEffect(() => {
    if (openId !== null && list !== undefined && row === null) onOpen(null);
  }, [openId, list, row, onOpen]);
  // Closing a row's page puts focus back on the row it was opened from.
  const panel = useRef<HTMLDivElement>(null);
  const closed = useRef<string | null>(null);
  useEffect(() => {
    if (openId !== null) {
      closed.current = openId;
      return;
    }
    const id = closed.current;
    closed.current = null;
    if (id === null) return;
    const rows = Array.from(panel.current?.querySelectorAll<HTMLElement>('[data-testid="oats-automation-row"]') ?? []);
    rows.find((candidate) => candidate.dataset.id === id)?.querySelector<HTMLElement>('[data-testid="oats-automation-open"]')?.focus();
  }, [openId]);

  const scheduler = list?.scheduler ?? null;
  // What stands in the list's place: the page's own gate, or the plugin's one notice for an OATS that cannot be read.
  const unreadable = gateNotice ?? null;
  const gated = gate !== null || unreadable !== null;
  const onRowPage = row !== null && list !== undefined && !gated;
  return (
    <div data-testid="oats-automations" data-kind={kind} className="@container flex flex-col gap-4">
      {onRowPage ? null : (
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <Tabs label="Automations" tabs={KINDS.map((id) => ({ id, label: TITLES[id], count: reads[id].list?.rows.length }))} value={kind} onChange={onKind} panelId={PANEL} />
          <span className="min-w-0 flex-1" />
          {scheduler === null || gated ? null : (
            <span data-testid="oats-automations-scheduler" className="min-w-0 text-xs text-muted-foreground">
              <Toned tone={schedulerOn(scheduler) ? "ok" : "bad"}>{schedulerLine(scheduler, now)}</Toned>
            </span>
          )}
          <span className="flex items-center gap-2 pb-1">
            <Button data-testid="oats-automations-refresh" aria-label={`Refresh ${title.toLowerCase()}`} title="Refresh" disabled={read.loading || refreshing} onClick={onRefresh}>
              Refresh
            </Button>
          </span>
        </div>
      )}
      {/* A row's page draws no tabs, so no tab is there to name the panel: it is named in words. */}
      <div ref={panel} id={PANEL} role="tabpanel" aria-labelledby={onRowPage ? undefined : `${PANEL}-tab-${kind}`} aria-label={onRowPage ? title : undefined} className="flex flex-col gap-4">
        {unreadable !== null ? (
          // OATS itself cannot be read (no `oats`, no deployment, no machine): the one notice every place of the plugin shows for it.
          <div data-testid="oats-automations-gate">{unreadable}</div>
        ) : gate !== null ? (
          <div data-testid="oats-automations-gate">
            <Notice title={gate.title} code={gate.code}>
              {gate.detail === null ? null : (
                <p>
                  <Lines text={gate.detail} />
                </p>
              )}
            </Notice>
          </div>
        ) : (
          <>
            {read.error === null ? (
              // What is shown was read a while ago, or is being read again: it says so, with its age.
              list !== undefined && read.readAt !== null && (refreshing || now - Date.parse(read.readAt) > STALE_MS) ? (
                <Stale age={readAge(read.readAt, now)} refreshing={refreshing} />
              ) : null
            ) : (
              <div data-testid="oats-automations-failed">
                <Notice
                  tone="error"
                  title={`${title} could not be read`}
                  code={read.error.code}
                  details={read.error.message}
                  {...(list !== undefined && read.readAt !== null ? { age: readAge(read.readAt, now) } : {})}
                  actions={
                    <Button data-testid="oats-automations-retry" disabled={refreshing} onClick={onRefresh}>
                      Retry
                    </Button>
                  }
                >
                  {/* A person's words; what OATS or the plugin's server said is one press away, under Details. */}
                  <p>{list === undefined ? `Nothing can be shown of this deployment's ${title.toLowerCase()} until they are read.` : `What is below is the last list that was read.`}</p>
                  {/* The rows are still shown, and the page has acts: they are held, and that is said here. */}
                  {list !== undefined && held !== undefined && held !== null ? <p data-testid="oats-automations-held">{held}</p> : null}
                  {refreshing ? (
                    <p role="status" data-testid="oats-automations-rereading">
                      Refreshing…
                    </p>
                  ) : null}
                </Notice>
              </div>
            )}
            {/* Run reports that could not be read: one quiet notice; the list under it is as read. */}
            {reports === null || list === undefined ? null : <ReportsNotice read={reports} />}
            {result}
            {list === undefined ? (
              read.loading ? (
                <Loading>{`Reading ${title.toLowerCase()}…`}</Loading>
              ) : null
            ) : row !== null ? (
              <Detail
                row={row}
                host={list.host}
                now={now}
                running={list.scheduler === null || schedulerOn(list.scheduler)}
                status={row.kind === "trigger" ? status : null}
                statusFailure={row.kind === "trigger" ? statusFailure : null}
                onBack={() => onOpen(null)}
                onOpenFile={onOpenFile}
                hostId={hostId}
                canOpenCapability={canOpenCapability}
                onOpenCapability={onOpenCapability}
                reports={reports === null || reports.runs === null ? null : reportsOf(reports.runs, row)}
                {...rowParts?.(row)}
              />
            ) : (
              <List list={list} now={now} origin={origin} onOrigin={setOrigin} query={query} onQuery={setQuery} onOpen={onOpen} schedulerAction={schedulerAction} acts={rowActs} reports={reports?.runs ?? null} />
            )}
          </>
        )}
      </div>
    </div>
  );
}
