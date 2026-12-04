// The pages the plugin's setting `pages` shows where it is not set: ONE list, read by the server
// (the setting's declared default, which bb shows in the field: server/core.ts) and by the app
// (what an unset or cleared value stands for: app/workspace/pages.ts). All six: `automations` and
// `home` (the two halves of the Agents page where bb's own thread list stays: app/agents/), and
// Souls, Capabilities, Teams, Machines.
export const DEFAULT_PAGES = "automations, home, souls, capabilities, teams, machines";
/** The plugin's name in bb where the setting `title` is not set: read by the server (the setting's default) and by the app (app/mode.ts). */
export const DEFAULT_TITLE = "OATS";
