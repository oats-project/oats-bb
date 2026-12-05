// The person a run belongs to (the run report's owner), on a row: a quiet value in its own place
// at the row's end, the same on every list (an agent, a question, a run, an automation), so the
// lists read alike. It is never a sentence beside the name ("for Ana"): its title, and its name for
// a screen reader, say what it is ("Owner: Ana").
import { shown } from "./text";

export const ownerSays = (who: string): string => `Owner: ${shown(who)}`;

/** What a row that carries an owner's cell adds to its own classes: on a narrow page the cell wraps under the row's text. */
export const OWNER_ROW = "flex-wrap gap-y-0 @xl:flex-nowrap";
const CELL = "order-last min-w-0 shrink-0 basis-full items-center pl-5 text-xs text-muted-foreground @xl:order-none @xl:h-11 @xl:w-24 @xl:basis-auto @xl:justify-end @xl:pl-0 md:@xl:h-8";

/**
 * The owner's cell at the end of a hairline row (the row is under an `@container`, and carries
 * OWNER_ROW). On a narrow page it is a line of its own under the row's text; from a wide one it is
 * a column, the same width on every row. `who` null: an empty cell that only holds the column's
 * place on a wide page.
 */
export function Owner({ who, testId }: { who: string | null; testId: string }) {
  if (who === null) return <span data-testid={testId} data-owner="" aria-hidden="true" className={`hidden @xl:flex ${CELL}`} />;
  return (
    <span data-testid={testId} data-owner={shown(who)} title={ownerSays(who)} className={`flex ${CELL}`}>
      <span className="sr-only">Owner: </span>
      <span className="min-w-0 truncate">{shown(who)}</span>
    </span>
  );
}
