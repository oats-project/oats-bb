// Whether what is drawn is the Agents page's built-in sample (the setting `sample`): nothing on it
// acts, so a name there is text and no link, and every button is off. A context, so that the rows
// the page shares with the home (a name, a needs-you row) know it without each being told.
import { createContext, useContext } from "react";

export const SampleMode = createContext(false);
export const useSampleMode = (): boolean => useContext(SampleMode);
