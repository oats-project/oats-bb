// The pages the plugin's setting `pages` shows where it is not set: ONE list, read by the server
// (the setting's declared default, which bb shows in the field: server/core.ts) and by the app
// (what an unset or cleared value stands for: app/workspace/pages.ts). All six: Automations, the
// agents' page (`home`), and Souls, Capabilities, Teams, Machines.
export const DEFAULT_PAGES = "automations, home, souls, capabilities, teams, machines";
/** The plugin's name in bb where the setting `title` is not set: read by the server (the setting's default) and by the app (app/mode.ts). */
export const DEFAULT_TITLE = "OATS";
