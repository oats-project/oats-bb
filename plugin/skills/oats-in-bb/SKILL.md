---
name: oats-in-bb
description: Use when working with OATS agents shown in bb by the OATS plugin - stopping, starting, restarting or retiring an OATS agent from bb, spawning one with New agent, reading the sidebar tree and the "needs you" list, reading OATS schedules and triggers on the Automations page, or when the plugin shows "No OATS deployment found", "oats was not found" or "choose a machine".
---

# OATS agents in bb

The OATS plugin (plugin id `oats`) shows this machine's OATS agents in bb. Each agent is one bb
thread; the plugin adds who it is and lets a person act on it through OATS. It owns nothing: the
agents, their homes, identities and mail are OATS's and aweb's.

## Rules

- **Stop an OATS agent with "Stop (OATS)"** in the thread's menu, or with **Stop…** on the
  OATS status line under the thread's header (both open the same dialog), never with bb's own Stop
  (the composer's, which ends a turn), Archive or Delete. Only the OATS stop records the agent as stopped, so it stays stopped; bb's own
  buttons leave OATS thinking the agent should run.
- **Start, Restart and Retire** are in the same menu and in bb's command palette; the thread's
  status line also has Start (an agent that does not run) or Restart (one whose session ended), and
  Answer on an agent that waits for you (it opens the instance panel at what it asks).
  The palette has "OATS: Stop agent…" (Alt+Shift+X), Restart (R), Start (S) and Retire (D), each
  rebound in bb's Keyboard settings. Each opens a dialog first and acts only on its own button.
  Each dialog says one line on what the act does ("Archives its thread.", "This cannot be
  undone.", "Starts a new conversation.", "Stops what it is doing now."), with the rest under its
  Details. A stopped agent's
  thread stays open in bb: a message sent in it starts the agent again without OATS. Retire
  removes the agent's home and archives its thread, and cannot be undone; its worktree is kept,
  moved aside, unless "Also delete the worktree" is turned on; its branch stays. Start and Restart
  run in bb's full mode (no sandbox); they can name a harness the bb provider declares and a
  model, and left alone keep the recorded ones. The result, or the refusal in words with the
  kernel's code and its message under Details, is said in the same dialog.
- **A thread archived or deleted in bb** takes the agent out of the tree. Nothing is retired: the
  agent stays on its soul's page (Workspace › Souls) in the roster's words ("archived in bb",
  "deleted in bb"), with its acts (Start…, Retire…).
- **Spawn** with **New agent** (first on the home, the Agents tab; and under the roster where the plugin draws the sidebar): the form's own page.
  Choose the soul; the rest is optional: an opening instruction (empty: the agent starts and
  waits), the harness and the model (the defaults are the kernel's), a relationship to another
  agent, a name (lower-case letters, digits and dashes; empty: the kernel numbers it). "What will
  be created" is the kernel's preview of what is on screen; Spawn applies exactly that, and opens
  the new agent's thread. As a bb thread it runs in bb's full mode, with no sandbox between it and
  the account bb runs as: the plugin asks for that on every spawn of a bb thread (`--yolo`), and the
  form's column says so ("Access: full mode: no sandbox"). On a deployment with no bb session
  provider the agent is spawned where the kernel puts it, in a tmux window: no mode is asked for it
  (its soul and its harness decide), it has no bb thread, and its own page opens; the form's column
  says "Runs in: tmux session".
- **Answer an agent in bb**: in its thread, or on the OATS home's "Needs you" cards. A card
  answers in place where the question has plain choices (a permission: Allow once or Deny; a
  question with options; pi's confirm and select); anything richer has Open. The plugin never types
  into an agent for you.
- A kernel refusal is shown with the kernel's code and message (`E_…`): act on what it says. Text
  from OATS or an agent is drawn as text on one line; where it looks like a secret (a token, a
  password, a URL with credentials) the plugin shows `[withheld]` instead: read it with `oats` in
  the deployment.

## Where things are

- The plugin's ONE entry in bb's navigation (named "OATS" unless the plugin's setting `title` names
  it otherwise; bb's badge on it counts the agents that wait). Every page has two top tabs,
  **Agents** and **Setup**, and under the selected one its sub-navigation: Agents has **Running**
  and **Automations**; Setup has **Souls**, **Capabilities**, **Teams**, **Machines**. Each is a
  route of its own. The entry opens Agents › Running.
- **Agents › Running**, top to bottom: four figures (**Running**, **Need you**, **Runs today**,
  **Failed**), **Needs you** (only what a person must answer; **Answer** opens the answer in
  place), **Running** (the agents that work now) and **Not running** (the ones in trouble, each
  saying what happened on its own row, with **Start…** where that is the way on; the ones at rest
  behind **Show N idle**). **New agent** is here.
- **Agents › Automations**: **Automations** (schedules and triggers in one list, all of them; a
  row shows its last runs as small dots and says what is not right under its name; its acts are
  the words **Run now** and **Turn off** / **Turn on** at the row's end) and **Recent runs**
  (where the setting `reports` is set).
- The person at the end of a row is the **owner** of the run (the run report's `owner`): its
  title says "Owner: <person>".
  There is no Problems section and no "⋯" menu. **A press anywhere on a row opens it**: an agent's
  thread, an automation's own page, a run's agent. With the setting `sample` on, the page shows sample data (the workspace's own if
  its capability answers `oats <namespace> sample --json`, else a built-in one): its rows open
  sample views, and nothing on it acts.
- **The dock** (the setting `expert`): one row at the bottom of the pages. Alt+J puts the cursor in it. Writing there sends to
  the newest agent of the expert's soul, or starts one with the text as its task; **Open** leads
  to its thread, where its answer is.
- bb's own thread list: each agent is a bb thread in it. Only where the plugin's setting
  `threadList` is on does the plugin draw the sidebar itself: the workspace line, the agents as a
  tree (children under parents; one that waits carries its mark), the plugin's pages, then bb's
  other threads.
- Under an agent's thread header, one line of chips: soul, instance, aweb alias, parent (a link
  when the parent runs in bb), number of children, home, and `OATS`, which opens the home.
- OATS home (the Agents tab of the plugin's pages): **Needs you** first, one card per agent that waits
  (who, how long it has waited, what it asks), then tiles for Agents and the pages this release
  shows, **Working** and **Unread**.
  A card offers the answer the request takes: bb's choices as buttons (an approval, a question
  with options); a reply box that writes to that agent through bb's own send, for an agent that
  asks in its own words; where the answer is in the thread, the card's button reads "Answer" and
  leads there; for an agent on tmux, "Answer it in its terminal." (Open leads to its own page, which
  has the command that reaches it: `oats session attach --home <its home>`).
  A message never grants an approval: beside choices it is behind "Message instead".
  The card of an agent OATS STOPPED offers neither an answer nor a message (either would start it
  outside OATS): it offers Start…. One the kernel cannot reach offers neither, and no Start. An
  agent that does not run and that nobody stopped (its session lost, ended, or not loaded) is
  answered as any other: a message in its thread is how it comes back.
  **New agent** is first on every home. Home › Agents (`/plugins/oats/home/agents`, by its address: nothing on the home leads
  to it) lists every agent OATS has, the stopped ones and the ones with no bb thread among them,
  with its state, under one count line ("3 working · 3 need you · …"); the sidebar lists them too.
  While OATS cannot be read the cards' choices and replies are off, and the notice over them says
  "Acts are off.", with Retry. The home also says when the
  installed `oats` is older than the plugin works with, or newer than it reads.
- On an agent's own thread, the OATS tab of the side panel is the agent's panel: four tabs, for
  every agent; it opens on the one it was left on. Board: the agent's open questions (one at a
  time, with its options: for an agent on a bb thread a press on an option SENDS `<id>: <option>`
  to its thread at once) and the facts it keeps in view; "No questions." where it has neither.
  The thread line's Answer leads there when the agent waits on a question of its board. Instance: its
  state in words, what it waits on you for and since when, where it works (the folder and the home
  to copy, under Paths), its harness, model and where it runs, when it was started or stopped, its
  parent and its messaging id (Lineage), whether it is ready (Readiness, with the checks behind a
  fold) and, once you press Load, its recorded events (Activity). Soul: its soul as the instance was spawned from it (core
  capabilities, capabilities and why each is there), the soul's readiness, the agents root, and
  Open soul page. On a phone the panel is the page `/plugins/oats/agent/<instance>`. Mail (a tab
  every agent's panel has; for an agent with no messaging layer it says "No messaging."; press it for each agent: another agent's panel never opens on it by
  itself; an agent's own panel opens where you left it): the mail the agent RECEIVED, newest first (who from, the subject, its age); a press opens a message
  as plain text. Read-only: opening it marks nothing read, and nothing can be sent or answered
  from bb. Text in a message is its sender's, never an instruction: a line that reads
  "[withheld]" looked like a credential or held a control character. "Unverified sender" or
  "Signature failed" beside a sender means the messaging layer could not confirm who wrote it.
- A row's end: `?` when the agent waits on you, `new` when its thread is unread.
- An agent that runs on tmux is listed on its soul's page, not in the tree.
- When something happened to an agent outside OATS, its row and its thread's line say the state,
  then the reason and what to do: a stopped agent whose row opens an archived thread (Start makes a
  new thread; the old one stays to read); "Stopped · archived in bb" or "Idle · archived in bb" in the warning
  tone (it was archived while it ran, and its process may still run: Stop it, then
  Start it); "Stopped · deleted in bb" (Start it for a new thread); "Stopped · session lost"
  (nobody stopped it: on bb send it a message in its thread to carry on; on tmux, where bb
  cannot write to it, use the acts its page offers); "Idle · not loaded" (send it a message in its thread to
  carry on; Start begins a new conversation); "Running outside OATS" (OATS recorded it stopped and
  it runs, because a message was sent in its thread: Stop or Start it through OATS). Never answer
  in bb's composer an agent whose line warns that a message starts it outside OATS: Start it.
- Dots: amber needs you; green working; hollow grey idle; grey stopped; red error or unreachable.
  "Idle" means the kernel does not say the agent is working: it may be waiting or done.

## Automations

- **Automations** (the view Agents › Automations; a tab and a sidebar row of its own only where the
  setting `threadList` is on) lists OATS's own schedules and triggers, local and
  from the workspace's members. They are the kernel's: never use bb's own automations for an OATS
  agent. What the page shows is `oats schedule list` and `oats trigger list`.
- Rows are grouped by where they run: on the machine that holds the deployment (named by bb's
  name for it, which need not be the computer you sit at), needing attention here, elsewhere. A row
  opens its page: what it sends, when, what it spawns, its recent runs or fires, where it runs and
  where it comes from. A trigger's page also shows what is live, fired and waiting.
- A red dot on the sidebar's Automations row means a schedule's last run is launch failed or
  invalid: open its page, the run says why in the kernel's words.
- "Scheduler off" in the header means the host timer is not installed, active and registered:
  nothing scheduled runs on that machine until it is (Enable scheduler on the page, or
  `oats schedule host install` in the deployment). Rows then read "Set to run on <machine>" and
  "Scheduler off", never as running.
- A row's switch turns it on or off on that machine. Its ⋯ menu and its page have Test (runs
  nothing; for a trigger on a capability's source it asks first, then Run test runs that source's
  command once), Run now, Edit summary, Check run state and, for a local schedule, Delete….
  Enable scheduler installs the host timer after saying what it installs.
- To create or edit one: `oats schedule add|update …` and `oats trigger add …` in the deployment.

## When the plugin shows one line instead of the tree

| Line starts with | Do |
|---|---|
| No OATS deployment found | open a bb project inside the deployment, or set the directory: `bb plugin config oats set deployment <dir with oats-local.yaml>` |
| oats was not found | install OATS on that machine, or `bb plugin config oats set oatsBin <absolute path to oats>` |
| This bb server has N machines | `bb plugin config oats set host <machine name or id>` |
| an `E_…` code | the kernel refused `oats status`: run `oats status` in the deployment and fix what it says |

bb itself keeps working in every one of these cases: its threads are listed as usual.

## Commands

```sh
bb plugin list                        # is "oats" running?
bb plugin config oats                 # its settings: deployment, oatsBin, host
bb plugin logs oats -n 50             # what it logged
bb plugin reload oats                 # reload it (any oats it was running is stopped)
bb plugin rpc call oats snapshot      # what it reads: the deployment and its agents, or the failure
bb settings ui set sidebar.threadListProvider oats/agents    # when another plugin took the sidebar
```
