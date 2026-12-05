// Whether what is drawn is the Agents page's sample (the setting `sample`): nothing on it acts, so
// every button that would change something is off. What a row is ABOUT still opens, as on a
// deployment: an agent its messages, an automation its page, a run its transcript, each a view of
// the sample that the page draws itself (`SampleOpens`). Contexts, so that the rows the page
// shares with the home (a name, a needs-you row) know both without each being told.
import { createContext, useContext } from "react";

export const SampleMode = createContext(false);
export const useSampleMode = (): boolean => useContext(SampleMode);

/** Where a row of the sample leads: a view of the sample, by the name of what it is about. */
export type SampleOpens = { agent(name: string): void; automation(name: string): void; run(runId: string): void };
export const SampleOpen = createContext<SampleOpens | null>(null);
export const useSampleOpen = (): SampleOpens | null => useContext(SampleOpen);
