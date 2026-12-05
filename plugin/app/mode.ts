// What the plugin must know BEFORE bb has read its settings: the name of its entry in bb's
// navigation (the setting `title`) and whether it draws the sidebar's thread list itself (the
// setting `threadList`). bb takes a plugin's slots once, when the app's window loads, and a slot's
// title cannot change after that; the settings are read later. So each window keeps the two values
// it last read in the browser's own storage, and the next load of the window registers with them:
// a change of either setting shows after the app is loaded once more. Inside the plugin's pages
// the name is the setting's own, at once (`useTitle`).
import { useEffect } from "react";
import { useSettings } from "@get-bb/plugin-sdk/app";
import { DEFAULT_TITLE } from "../model/pages";

export { DEFAULT_TITLE };

const TITLE_KEY = "oats.title";
const THREAD_LIST_KEY = "oats.threadList";
/** No longer than a navigation entry holds. */
const TITLE_MAX = 40;

function kept(key: string): string | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem(key);
  } catch {
    // Storage that is off (a private window): the defaults.
    return null;
  }
}
function keep(key: string, value: string | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Nothing is kept: the next load registers with the defaults.
  }
}

/** A `title` value as the plugin shows it: one line, trimmed, bounded; the default for one that is no text or empty. */
export function titleOf(value: unknown): string {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return text === "" ? DEFAULT_TITLE : text.slice(0, TITLE_MAX);
}
/** A `threadList` value: on only for true (or the word, from a setting kept as text). */
export const threadListOf = (value: unknown): boolean => value === true || value === "true";

/** For the unit tests alone: what an unset `threadList` stands for there (test/helpers/render.ts). */
let listWhenUnset = false;
export function ownThreadListWhenUnset(on: boolean): void {
  listWhenUnset = on;
}

/** The name the window registers its navigation entry with: the one it last read from the settings. */
export const registeredTitle = (): string => titleOf(kept(TITLE_KEY));

/**
 * Whether this window draws the sidebar's thread list itself: what it last read of the setting
 * `threadList`. Off (the default), the plugin registers no thread list and bb's own stays; the
 * plugin then says nothing on a thread it does not know to be an OATS agent's.
 */
export function ownThreadList(): boolean {
  const value = kept(THREAD_LIST_KEY);
  return value === null ? listWhenUnset : value === "true";
}

/** The plugin's name, as the setting `title` gives it now; the registered one until bb has read the settings. */
export function useTitle(): string {
  const settings = useSettings();
  return settings.values === undefined ? registeredTitle() : titleOf(settings.values.title);
}

/** Keeps what the settings say for the window's next load. Drawn once, in a slot that is always there. */
export function useRememberSettings(): void {
  const settings = useSettings();
  const values = settings.values;
  const title = values === undefined ? null : titleOf(values.title);
  const list = values === undefined || values.threadList === undefined ? null : threadListOf(values.threadList);
  useEffect(() => {
    if (title !== null) keep(TITLE_KEY, title === DEFAULT_TITLE ? null : title);
  }, [title]);
  useEffect(() => {
    if (list !== null) keep(THREAD_LIST_KEY, list ? "true" : null);
  }, [list]);
}

// ---- settings the pages read at once (no slot is registered with them) ----
/** A soul's key as a setting gives it: trimmed, bounded; "" for one that is no text. */
const soulKeyOf = (value: unknown): string => (typeof value === "string" ? value.trim().slice(0, 128) : "");

/**
 * The expert of the dock (the settings `expert` and `expertName`): the soul's key, and the name a
 * person gave it ("" for none: the soul's name in words). Null: no expert is set, bb has not read
 * the settings yet, or the plugin draws the sidebar itself (the dock belongs to the quiet pages).
 */
export function useExpert(): { soul: string; name: string } | null {
  const settings = useSettings();
  const soul = soulKeyOf(settings.values?.expert);
  if (soul === "" || ownThreadList()) return null;
  const name = settings.values?.expertName;
  return { soul, name: typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, TITLE_MAX) : "" };
}

/** Whether the Agents page draws its built-in sample (the setting `sample`). */
export function useSample(): boolean {
  const value: unknown = useSettings().values?.sample;
  return value === true || value === "true";
}

/** A choice of this window, kept in the browser's own storage (a section that is open): null where nothing is kept. */
export const keptChoice = (key: string): string | null => kept(`oats.${key}`);
export const keepChoice = (key: string, value: string | null): void => keep(`oats.${key}`, value);
