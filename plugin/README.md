# bb-plugin-oats

The OATS plugin for bb, in `plugin/` of the `oats-bb` repository.

Your OATS agents in bb: who each one is (soul, instance, aweb alias, parent, children), which ones
need you, and the workspace they come from (souls, capabilities, teams, machines). It adds one
entry to bb's navigation and leaves bb's own thread list as it is ([What the plugin adds to bb](#what-the-plugin-adds-to-bb)). From bb you can
spawn, stop, start, restart and retire an agent. An agent spawned from bb AS A BB THREAD runs in
**bb's full mode, with no sandbox** between the agent and the account bb runs as: the plugin asks
for it on every spawn of a bb thread; on a deployment with no bb session provider an agent is
spawned where the kernel puts it (tmux), is asked no mode, and runs as its soul and its harness
decide ([How it is built](#how-it-is-built), "A spawn on bb runs in bb's full mode"). The plugin draws and asks; it owns nothing: every
OATS fact it shows is an answer of the `oats` CLI's `--json` verbs, every bb fact comes from bb's
SDK, and everything it does goes through `oats`. It never reads `instance.json`, receipts, event
files' contents or bb's database, and it never infers whether an agent runs.

Tested on bb-app 0.50.1 (plugin SDK 0.6.157); `engines` in `package.json` names the range. POSIX
only (Linux, macOS): the host entry runs `oats` in its own process group. bb, its npm packages and
this plugin's dependencies are installed and run only in containers (see [Developing](#developing)).

## Install

```sh
# from the repository, at a tag, a branch or a commit; bb asks once, then builds it and loads it
# (add --yes where nobody can answer); the plugin id is "oats"
bb plugin install git:https://github.com/oats-project/oats-bb.git@<ref> --subdirectory plugin
# or from a checkout whose dependencies are installed (`npm ci` in plugin/, in a container: see
# Developing); a path install builds from what is there and installs nothing itself
bb plugin install <path to the checkout>/plugin --yes
bb plugin list                                       # oats … running
```

`@get-bb/plugin-sdk` is under `dependencies`, not `devDependencies`: the app imports `contract/`
(the watched reads need the contract as a value), bb's frontend build bundles the SDK's root from
the plugin's own install, and a git install omits dev dependencies. The live tests install by
`git:` to keep that true.

The plugin needs, on the bb machine that holds the OATS homes: an OATS deployment (a directory
with `oats-local.yaml`), `oats` on the PATH of that machine's login shell, and an OATS kernel whose
`oats spawn` takes `--backend bb` (the bb session provider). On a kernel without it, the tree is
empty and Spawn shows the kernel's refusal (`E_BAD_ARGS: --backend must be tmux`).

## Settings

`bb plugin config oats set <key> <value>`, or Settings, Installed plugins, OATS.

| Key | Default | Meaning |
|---|---|---|
| `deployment` | `""` | The deployment directory. Empty: the plugin walks up from each bb project's root on the machine to the first directory that holds `oats-local.yaml`. |
| `oatsBin` | `""` | An absolute path to `oats`. Empty: `oats` on the PATH of the machine's login shell. |
| `host` | `""` | The bb machine (its name or id) that holds the homes. Empty: the server's only machine. |
| `pages` | `"automations, home, souls, capabilities, teams, machines"` | The plugin's pages that are shown, by id (empty: the default, all six), with commas or spaces between them: `automations`, `home` (the agents), `souls`, `capabilities`, `teams`, `machines`. By default `home` and `automations` are the two views under the top tab Agents: `home` is Running (the agents), `automations` is Automations (the automations and their runs). The others are the pages under the top tab Setup, in that order; the plugin's one entry in bb's navigation opens the first that is shown. (With `threadList` on, Automations and Agents are two tabs, as in 0.8.0.) A page that is not shown has no tab, no mark, no link to it from the thread's row, and its path answers "This page is not shown in this release of the OATS plugin." with the way back. The pattern book (`/plugins/oats/patterns`) is no page of this list: no link leads to it, and its path answers under every value, for the checks that draw it. Changing `pages` reads nothing again: the roster stays as it is. The home's own route answers under every value. |
| `title` | `"OATS"` | The plugin's name in bb: its one entry in bb's navigation, the thread tab of an agent, and the name of its tab strip. One line, 40 characters at most; empty is the default. bb takes a navigation entry's name once, when its window loads, before it has read the settings: a window keeps the name it last read (in the browser's storage) and registers with it at its next load, so **a change shows in the navigation after the window is loaded once more**. Inside the plugin's pages it shows at once. |
| `threadList` | `false` | Whether the plugin draws the sidebar's thread list itself ("The sidebar's thread list"). Off, the default: bb's own thread list stays as it is, and the agents are bb threads in it. Like `title`, it is read by a window for its NEXT load. |
| `reports` | `""` | The command namespace of a capability that keeps **run reports**: what each run of a schedule or a trigger did, for whom, and how it ended. Automations then shows them on its rows ("Run reports", under Automations, has the contract). It must match `^[a-z][a-z0-9-]{0,40}$` and be no command of OATS itself; anything else is said on the Automations page as a settings problem and reaches no process. Empty: no reports are read, no process runs for them, and nothing of them is drawn. Changing it reads no roster again: the next read of the lists is made under the new value. |
| `expert` | `""` | A soul of the workspace, by its name. The plugin's pages then have a **dock** at the bottom: what a person writes there goes to the newest agent of that soul that can be written to, or starts one with the text as its task ("The dock"). Empty: no dock. Only where `threadList` is off. |
| `expertName` | `""` | The name the dock gives the expert. Empty: the soul's name in words. |
| `sample` | `false` | On: the Agents page shows sample data under a line that says so, to judge how the page reads: the workspace's own where the setting `reports` names a capability that answers `oats <namespace> sample --json`, else the built-in one (14 agents, 24 automations, 47 runs). Its rows open sample views; nothing on it acts, and apart from that one command it reads nothing from the machine ("Sample data", under "The Agents page"). |

When something is missing, bb stays fully usable. Every place of the plugin shows one notice: what
is missing in a person's words (its title), Retry, and Open settings where a setting mends it;
what to do in a sentence, the code and the plugin's or the kernel's own message are under its
Details. Where OATS was read before, the
roster stays as last read under that notice, which says its age once ("Read <age>."), and the
OATS acts are HELD until OATS is read again, as on the Desktop: Stop, Start, Restart, Retire and
New agent stay in their place, drawn off, the notice says "Acts are off." with its Retry, and the
plugin's server takes no act meanwhile. THE NOTICE STANDS ONCE ON A SCREEN, with ONE Retry (the
lead's T3): in the pane a person is looking at: a page of the plugin's (the home, an agent's page,
the New agent form), or an agent's thread, whose own line says it on one line. Beside such a pane
the sidebar says one line, "Read <age>. Acts are off.", with nothing to press (a pane cannot know
whether bb shows its sidebar, a drawer at a phone's width: so the Retry is the pane's, and there
are never two on a screen and never none); where no pane shows the notice, the sidebar's own is
the whole one, with the Retry. A notice counts as a pane's only while it is SEEN: the home in a
thread's tab says none while bb keeps that tab mounted out of sight, nor beside a thread whose own
line says it. The panel in a thread's tab draws none: it holds its buttons; and on an
agent's page too the panel's parts with a read of their own (readiness, the soul, the activity)
draw no Retry and hold their Refresh and Load while the roster cannot be read: a part that failed
is read again on each press of the one Retry, and when the roster is read again. The rule holds on the pilot's screens; on Souls, Teams, Machines, Capabilities and
Automations a page's own failed read still draws a Retry of its own, which is not counted. Where OATS was NEVER
read the same rule holds: beside a pane that shows the notice the sidebar says one line, the
notice's TITLE alone, and so does the home in a thread's tab there (every thread's line says the
notice then: never an empty pane). A modal dialog is its own place: its own "cannot read" notice
keeps its Retry over a pane that has one ("one Retry on a screen" counts the panes a person can
press). A thread's line, the one notice on its screen, has Retry and, where the
cause offers them, "Open settings". What a place still
shows of an agent (its soul, its events, its readiness) is still read when the place opens (the
server answers it from the last roster); reading it AGAIN is held with the other acts. Where it never was,
bb's threads are listed as usual under the notice. The notice's code:

| Code | When |
|---|---|
| `NO_DEPLOYMENT` | no bb project of the machine is inside a deployment, or the `deployment` setting holds no `oats-local.yaml` |
| `OATS_NOT_FOUND` | `oats` is not on the machine's PATH, or `oatsBin` names no program |
| `CHOOSE_HOST` | the bb server has several machines and `host` is empty |
| `HOST_NOT_FOUND`, `NO_HOST`, `HOST_UNREACHABLE` | the machine set is not one of the server's, the server has none, or its daemon did not answer |
| `OATS_TIMEOUT`, `OATS_NOT_JSON`, `OATS_BAD_ANSWER`, `OATS_FAILED` | `oats status` took more than 20 s, printed something that is not JSON, answered a document the plugin cannot read, or failed with no answer |
| `E_…` | the kernel's own refusal, with its message (drawn through the display filter: "Text from OATS or an agent") |

An act's refusal has the same codes, and two of its own: `RETIRE_INCOMPLETE` (the retire ran, its
cleanup is incomplete, the kernel kept the home and its lines say what is left) and
`NO_THREAD_NAMED` (a spawn or a start went through and the kernel names no bb thread for the agent).

## What the plugin adds to bb

By default the plugin is quiet. It adds:

- **One entry in bb's navigation**, named by the setting `title` ("OATS"), with a count when agents
  need you. Every page of the plugin has **two top tabs**, large quiet words: **Agents** and
  **Setup**. Under the selected one is its sub-navigation, small words on one line. Agents:
  **Running** and **Automations** ("The Agents page", below). Setup: **Souls**, **Capabilities**,
  **Teams**, **Machines** ("The Workspace page"). Two levels, never a third. Every item is a route
  of its own, so a link and the browser's Back hold: `/plugins/oats/home` (Running),
  `/plugins/oats/automations` (Automations; with a row in it, that automation's own page, which
  keeps Agents › Automations selected), `/plugins/oats/souls`, …. A top tab opens the first page
  under it. The entry's own route, `/plugins/oats/oats`, opens Agents › Running. The setting
  `pages` still says what is shown: a sub-tab whose page is not shown is not drawn, a
  sub-navigation of one is not drawn, and a top tab with nothing under it is not drawn.
- **On an OATS agent's thread only**: the status line under the thread's header, the plugin's tab in
  the side panel (the agent's panel), and the OATS entries of the thread's menu. On a thread that is
  no agent's the plugin draws nothing, and while OATS cannot be read it says nothing on any thread
  (its pages say so, with Retry).
- The commands of the lifecycle and the board in bb's palette, as before.

bb's own thread list stays: an agent is a bb thread in it, in the bb project of its home.

## The sidebar's thread list

**Off by default** (the setting `threadList`). Turned on, the plugin registers a thread list: the
workspace's name, the agents as a tree, New agent, the plugin's pages, then every other bb thread.
bb takes the first installed thread list plugin for its sidebar, so registering one IS taking the
sidebar: that is why it is a setting, and why its default is off. With it on, the plugin's tab is
on every thread (the home, on a thread that is no agent's), and every thread's header and menu say
when OATS cannot be read. The rest of this section, and every mention of "the sidebar" in this
document, describes the plugin with the setting on.

A window registers the list only if it last read the setting as on (it keeps that in the browser's
storage: a slot is registered when the window loads, before bb has read the settings). So after
`bb plugin config oats set threadList true` the list shows from the window's second load on.

The plugin leaves bb's choice of the list on automatic: it does not pin
itself, because a pin outlives the plugin (after a disable or a removal the sidebar would show "No
thread list plugin is enabled" until someone resets it). On automatic, bb takes the first installed
thread list plugin by plugin id, so another one whose id sorts before `oats` takes the sidebar. To
choose this one, or to go back:

```sh
bb settings ui set sidebar.threadListProvider oats/agents
bb settings ui reset sidebar.threadListProvider
```

**The order of the rows** is ONE for every agent, whatever its backend (`model/view.ts`, `RANK`
and `view().rows`; its table is `test/model/order.test.ts`). Three ranks: an agent that needs you;
then one a person must look at (it runs outside OATS, or it failed); then everything else together
(working, idle, stopped, unreachable). A row is placed by the most urgent rank anywhere in its own
subtree, so a parent rises with a child that waits; children the same way under their parent; and
within a rank by the kernel's own order of the agents. The order
never follows a thread's latest activity and never puts Working above Idle: no row moves while a
person reads it, unless an agent starts to need them (it rises) or is answered (it falls back to
its kernel place). The sidebar has no line that counts who waits: those rows are first and
marked, and bb's badge on the plugin's entry says how many.

**ONE tree for every agent, whatever its backend** (`model/view.ts` `view().rows`, the type `Row`;
its table is `test/model/tree.test.ts`). An agent with no bb thread (on tmux; or one whose thread
bb does not list: archived, deleted, hidden) is a row of the same tree as the others: under its
parent where the parent is a row, whatever either's backend (a tmux child under an agent on a bb
thread, an agent on a thread under a tmux parent), and a root where it has no parent that is
drawn. The kernel's row names the parent; nothing of bb's is asked. The tree's rules are the same
for all: a cycle is cut at one link, deeper than two steps is drawn at two, and every level is in
the one order above. Such a row stays what it is: it opens the agent's own page, not a thread; and
while that page is on screen its parents are open (the page says whose it is:
`app/roster/open-agent.ts`). The row of what is on screen is MARKED, as bb marks the open
thread's row: the row of the agent whose own page is open, with or without a thread, and the
thread-less row whose archived thread is open; with a thread open it is the one row found for
that thread, never a second row of the same name. A second row of a name the kernel should never list twice is a root of
its own. `view().roots` is still the tree of the agents on a bb thread alone, for those who read
threads. The home's list of every agent walks the same tree (`app/home/board.ts`): a thread-less
agent comes after its parent's rows there.

**Children are collapsed by default** (`model/view.ts` `treeRows`, `insideOf`, `ancestorsOf`, whose
table is `test/model/fold.test.ts`; `app/roster/fold.tsx`). A parent has ONE chevron before its
mark, with no count: a button of its own, not part of the row's link, that says whose agents it
shows or hides ("Show Redesign ui lead's agents", "Hide …") and whether they are shown
(`aria-expanded`). Right on a parent's row opens it and Left closes it. Every parent is closed when
the page loads, and stays as the person left it while the window lives: the open set is the
window's memory (it outlives bb's drawer, which draws the sidebar anew), and nothing of it is
stored. A closed parent's children are not in the page, so nothing of them takes the focus. A
closed parent's line says only the parent (its own state, mark and word). The mark of any row its
subtree hides that itself carries one is said AT ITS CHEVRON, which never leaves a row that has
children (it is what says the row opens; the lead's ruling of 25 Nov 2026 on P23): a hidden row
that ASKS (its state is "needs you") puts its own mark, the needs-you disc, BESIDE the chevron,
after it and before the parent's own dot (4 px apart from it), in the same button (pressing either
opens the row): found without colour; a hidden row that failed or cannot be reached, or that runs
outside OATS or warns, with nobody asking, puts NO second dot there (two plain dots read as one
more state of the parent, told apart by colour alone): the chevron itself takes the tone: the
failure's for the first two, the warning's for the others. Which hidden row it speaks for, wherever
each stands: one that asks; then one that failed or cannot be reached (a failed row is never hidden
behind a milder one); then one that runs outside OATS or warns; among equals the tree's order. A
row that is gone, or behind a result ("Reading…"), is a quiet one for the fold. The toggle is named
in words for a screen reader and a pointer, and since the fold hides those rows' words the name
carries them as a COUNT of the kind the chevron speaks for: "Show <Name>'s agents: 1 needs you";
"…: 1 failed", "…: 1 unreachable", and both where both are hidden ("…: 1 failed, 1 unreachable");
"…: 1 running outside OATS"; over rows that warn, the count and the reason's own words ("…: 1 may
still run"). A row warns where its own mark is in the warning tone (the outside feature's
`rowWarns`: its thread archived in bb while it ran, its session lost with its thread archived, its
thread deleted in bb; such an agent has no bb thread, so it is inside its closed parent, and
nothing else would lead a person to it). The parents of the row that is on screen (a thread; or an agent's own page) are open and are never closed over it: while a parent
holds that row its chevron is drawn open and off (disabled, out of the tab order, named
"<Name>'s agents shown"), and is live again once another row is on screen.
A roster with a parent in it keeps a gutter before every row, so every mark stands in one column.

## Stopping, starting, restarting and retiring an agent

The four acts are OATS's own, each through the kernel, and each opens a dialog first: nothing runs
on one press. They are in an agent's thread menu (**Stop (OATS)**, **Start (OATS)**, **Restart (OATS)**, **Retire (OATS)**, under a row that
names the agent: the menu holds bb's own Stop beside them, hence the suffix), on the thread's status line, the OATS line under the thread's header (**Stop…** for an
agent that works or is idle, **Start…** for one that does not run, **Restart…** for one whose session
ended; and **Answer**, which is no act of OATS's: it opens the instance panel at what the agent
waits for), on a soul's page for an agent whose thread bb does not have (**Start**,
**Retire**), and in bb's command palette, each with a shortcut:

| Command | Default shortcut | Acts on |
|---|---|---|
| OATS: Stop agent… | Alt+Shift+X | the agent whose thread is in view |
| OATS: Restart agent… | Alt+Shift+R | the same |
| OATS: Start agent… | Alt+Shift+S | the same |
| OATS: Retire agent… | Alt+Shift+D | the same |

The letters are the OATS Desktop's (after its leader key); the chord is bb's, and every one is
rebound in bb's Settings, Keyboard. A key that cannot act says why in one line, through bb's
toaster ("Weekly digest helper is stopped: Start it instead.", "This thread is not an OATS
agent's."). Start is for an agent that does not run: one that is stopped or failed, and one
that is idle with NO HARNESS LOADED ("Idle · not loaded": the kernel's `running: false` beside a
session that is there), whose key and menu entry open Start and never say "is already running";
its dialog says that it begins a new conversation. bb does not run a plugin command's shortcut
while its Terminal tab has the focus.

- **Every dialog** says ONE consequence line before the act, under no heading, and holds ONE
  **Details** (Joan's direction of 23 Nov 2026, by the text audit ruled on it): Stop "Archives its
  thread."; Retire "This cannot be undone."; Start "Starts a new conversation." (an agent on tmux
  whose session was lost: "Tries to continue its last conversation; else starts fresh."); Restart
  "Starts a new conversation." too (a restart never resumes, on bb or on tmux), and before it,
  only where bb says the agent works on a turn now, "Stops what it is doing now.". Where a Retire stops others too, "Also stops: <names>." is the
  second and last line; a Stop names its children once, in its choice (below).
- **Every dialog's title names the agent that was asked for**, in every state: while its plan is
  read, where it cannot be read, where the agent is gone, and over the result ("Stop Redesign ui
  lead?", a question until the dialog has settled). What the dialog SHOWS is the kernel's: a plan
  or a check the kernel answers for another agent, or for none, is refused ("This is not the plan
  for this agent.") and never drawn under that name.
- **Where the focus starts.** On Cancel in a Stop, a Retire, and a RESTART of an agent that works on
  a turn now (it cuts the turn; its button keeps the plain look: nothing is deleted); else on the
  dialog's primary button (Start, Restart), never on a field. The Harness field of Start and Restart is the plugin's own choice (the New
  agent form's `Choice`: a button that opens a list), never the browser's select; Escape in its
  open list closes the list alone.
  Its list is the bb session provider's. On a deployment that does not hold that provider (its
  agents all run on tmux; the kernel says E_CAPABILITY_UNKNOWN) the dialogs open all the same, with
  no harness and no model to choose, and a tmux agent is started, resumed and restarted
  (`server/lifecycle.ts`). Any other failure of that read stays a refusal.
- **Stop** and **Retire** read the kernel's plan. In view: the consequence line, and the facts that are a reason not to confirm, set
  apart, only when true. For a stop that is ONE fact, said from bb's word on its thread and never from the plan's
  `midTask` (reported activity: true for every session that runs, an idle one too): "<Name> ·
  mid-turn", what the stop cuts; an agent that is not in a turn gets no line. Uncommitted work is
  not said of a stop (nothing is deleted); a retire says it, at its tick.
  Under Details: what is kept and deleted ("Nothing is deleted."; "Deletes its home.", "Keeps its
  worktree, moved aside, on branch <b>."), who is left out, and the state of each session and of
  its uncommitted work. Stop has the switch **Also stop <names>**, which names the agent's children, once (on: the
  kernel's default; off reads the plan again for the agent alone, and still names them). Retire has **Also delete the worktree** for an
  agent with a worktree of its own: while it is on, what would be lost is said at the tick, under its
  label ("Deletes 2 uncommitted changes too (a copy is saved)."), once; without it the worktree is
  kept, moved aside. Both dialogs open with the focus on Cancel. Stop's line is what the stop
  means for the agent's thread: on a provider below oats-bb 0.4.0, which leaves the thread open,
  it is the warning "A message in its thread starts it outside OATS.". Where a retire kept the
  home (its cleanup did not finish), the result says first that a message in its thread would
  start it outside OATS.
- **Start** and **Restart** first read the agent as the kernel has it now ("Checking…"). Its
  harness, machine and home are under Details, with what mode it runs in on bb: "Runs in bb's full
  mode: no sandbox." (neither act names a mode: the home's recorded choice stands). **Harness**
  starts on "Keep the recorded harness" and passes nothing; one the bb session provider declares
  is passed as `--harness`. With one harness declared there is no choice. **Model** is blank for
  the recorded or default model, or a model id ("The model is saved for later starts too." is under
  Details). A start that can
  run says nothing more; an agent the kernel says is running is not started again: Start is off,
  the dialog says why and offers its thread and **Refresh status**.
- **While the act runs** the dialog says so in a word ("Stopping…"), with Close in Cancel's
  place. **Its result** is said in the same dialog: its title ("3 sessions stopped."), the facts a
  person needs later ("Worktree kept."; where it is, the path on a line of its own, is under the
  result's Details, never on its face); a warning (a home that was kept) is the result's first
  line, under its headline, in the warning tone; a start opens the agent's new thread behind it. When the dialog is
  gone by then (the person closed it, or opened another act's), the result reaches them through
  bb's toaster. A stop, a start or a restart that is done is told whole, with **Open <agent>**,
  and leaves by itself. Anything else (a refusal, a result that is not confirmed, a retire,
  whose result holds where the worktree and the recovery copy are) is told by its title, with
  what the dialog sets first (a home that was kept); that toast stays until dismissed and has
  **Show result**, which opens the dialog again on that result, with its Details, its paths and
  its next step ("Check again" asks for the same apply: the plan and its key are kept).
- **A refusal** is a person's words; the kernel's own message and its code are under the
  result's **Details**. What to do next is a button: **Review again** reads a new plan (also
  when the plan changed under the confirmation: it comes back as it is now, with what changed
  said first, and cannot be confirmed until it was reviewed again), **Check again** asks
  for the answer to what was already sent (same revision, same key: an answer that was lost reads
  "Result not confirmed", never "nothing happened"), **Refresh status** reads the agent again
  before another start. A plan refused for a name the kernel does not know (`E_SESSION_UNKNOWN`,
  on a stop or a retire plan and nowhere else) says that the agent is not in OATS any more.
- **On a roster that is the last one read** (OATS cannot be read) the acts stay where they are,
  off; the notice on the same screen says "Acts are off.", with Retry.
- **A thread that a person archives or deletes in bb while its agent runs** is told at once,
  through bb's toaster, and stays: "<Name> may still run.", with **Stop…**, which opens the Stop
  dialog (bb took the thread away and stopped nothing OATS knows of). Never a false alarm
  (`app/lifecycle/left.ts`): only of an agent the window saw running on a thread bb listed; only
  once bb has answered that the same thread is archived or gone; never for an act through OATS,
  which archives the thread itself (OATS is asked again once, and a roster read after that
  decides, on what the row says: told where it says the agent runs or that its session was lost;
  dropped where it says an operator stopped it, where the agent is gone or on a new thread; and
  where it says neither, a retire or a restart on its way, the look waits for a later roster);
  never while an act of ours is in flight or its dialog is open; once per agent and thread in
  an app window.

bb's own composer Stop, Archive and Delete cannot be hidden by a plugin, and the plugin never acts
on its own when one of them is used: an agent whose thread was archived or deleted in bb stays in
the roster, as a row that says which of the two happened and what to do
([Outside OATS](#outside-oats)), and its soul's page says the same of it, with its acts. Nothing is retired because a thread was
deleted. A thread stopped in bb alone is not stopped for OATS: stop an agent with the OATS act, so
that it stays stopped.

How it is built: `kernel/lifecycle.ts` reads a plan and a receipt into typed facts (nothing is
worded there), `app/lifecycle/words.ts` makes the sentences from them (the Desktop's, with the
commit they were copied at in its header), `app/lifecycle/acts.tsx` draws the two dialogs on the
`Confirm` pattern, and `app/lifecycle/index.tsx` registers the ways in. Another feature opens a
dialog with `openAct(verb, instance)`, and can place the acts of one agent as buttons ("Stop…",
"Start…", "Restart…", "Retire…": the ones that apply, for an agent with no bb thread too) with
`<AgentActs instance={…} />` (`app/lifecycle/index.tsx`). The instance panel places it in its
header, under the agent's state: on the thread's OATS tab and on the agent's own page
(`app/panel/Panel.tsx`). The outside feature draws it on the archived thread's own row of an agent
the roster draws on no thread ([Outside OATS](#outside-oats)).

**Whose line it is.** The thread's line carries acts and, as a rule, no name: bb's title over it is
the agent's name as words, which the provider gives the thread at every start. A person can move
that title off the name (bb's own Rename and Regenerate title, which the plugin does not take
away; a title bb wrote from a first message), and the acts would then sit under a name that is
not the agent's. So the line starts with the agent's NAME whenever bb's title is not exactly it
(`app/roster/IdentityRow.tsx`; the same name line the archived thread's row carries), and never
when it is: no name twice. "The name as the provider writes it" is the plugin's
`instanceDisplayName` and the provider's `threadTitle`: two copies of one rule, held equal by
`test/roster/title.contract.test.ts`.

**Behind a result** (`app/roster/reading.tsx`). A result that says an agent started, restarted,
stopped or was retired is true of the agent before the roster the window holds is read again. Until
it is, the places that say that agent's state (its page, its panel, its thread's line, its
thread's menu) say **Reading…** in the state's place and EVERY act of it is off there (the line's
Answer too; the panel does not draw what it asked before the act; a command's key does nothing for
it): never the old state stated plainly beside "… started.". The agent's ROW says it too, in
the sidebar and in the home's lists: **Reading…** in its facts' place, a plain mark (no state's
colour, no warning tone), no reason; it stays the link it is; and a closed parent marks nothing
for a hidden row that says it. (Before the second look a row kept the roster's word of before:
after a Stop that archived the threads, three rows read "Idle · … · may still run", warning,
beside "3 sessions stopped.".) ONE question decides, about the
roster and not about the agent: was this roster READ AFTER THE ACT ENDED? The roster's `at` is the
plugin server's clock at the START of the status read that made it; the act's answer carries the
same clock at the act's END (`endedAt`, stamped by the server when its `oats` command returned:
`contract/lifecycle.ts`, `server/lifecycle.ts`). The window is "before" while the roster it holds
has `at` <= `endedAt`: a status read that started before the act ended cannot be trusted to hold
what the act did. One process, one clock: the window's clock is in neither, and is never compared.
Nothing else is asked: no state is kept, no word, no row, no case per act (four earlier forms
answered the question by proxy, and each was found short). The home's cards of an agent that runs outside OATS and of a stopped agent that asks read the same
rule (asked of the roster the card is drawn from: a card reads nothing of its own); the Souls
page's detached agents do not (not a pilot screen). The card of a running agent that asks holds its reply field and its choices by
it. A REPLAYED receipt ("Check again") marks as any other: pressed before the act's own read is
published, the roster in the window is still the one from before. Every agent a result names is marked:
a stop's sessions (also those that did stop in a stop that did not stop them all), a retire's
agent and the children it stopped. Every act asks the server for a status read as it ends, so a
roster read after the end follows within a second or two; a row the server patched from the
agent's own events on an older roster stays "Reading…" until then (a moment late over a row that
is already right: the safe side). It is bounded: after ten seconds the roster's own state is drawn
whatever it says. Nothing of it while OATS cannot be read (the last roster's notice says that).

**What is of an earlier moment says so.** A Stop or Retire plan is of the moment it was read: under
its Details, before **Check again**, "Read <age>." (the form of every content read earlier, by the
window's own clock from the read). Readiness is read once for the window: beside **Refresh**,
"Read <age>." once it is older than a minute, on both tabs. The activity's one line says **Last:**
before the newest recorded event.

## Outside OATS

bb's own acts reach an OATS agent without OATS: a message typed in bb's composer starts an agent
OATS stopped, bb's Archive takes a running agent's thread away and leaves its process running, and
bb's Delete ends it. The plugin cannot hide those acts. It says what happened, on the sidebar's
row, on the thread's own line and on the agent's own page, with the one act that mends it.

**The state's word comes first, and it is one of the set**: Needs you, Working, Idle, Stopped,
Failed, Unreachable, and one more, **Running outside OATS**. An agent on tmux that runs reads
**Running** in "Working"'s place, in every place that says its state (`app/roster/status.ts`
`stateWord`, the one place): the kernel knows that a tmux session runs and nothing of a turn, so
"Working" would say more than anyone knows. Its state is the same (its mark, its order, its acts,
its count). After it comes the REASON: two or
three words, on the thread's line and on the sidebar's row (a row is never three lines). A row's line is STATE · SOUL ·
REASON · glyph (`app/ui/row-facts.tsx`): when it is short of room the reason shortens with "…", then
leaves the row (it stays whole in the line's title, on the thread's line and on the agent's page),
and only then the soul shortens; a reason in the warning tone stays, and the soul gives way first.
The state's word and the glyph never shrink. The fit is measured by the line itself, so it holds at
every depth of the tree. ONE reason is said in the state's place on a row: a stopped agent whose
session was lost reads **Lost** (the kernel's own word), with no reason after it ("Lost ·
oats-maintainer · glyph"; app/outside `rowWords`): at bb's sidebar width "session lost" had to leave
every such row. Its state is untouched (it is stopped: its mark, Start, its place), and the row's
title, the thread's line and the agent's page keep "Stopped · session lost". A lost session whose
thread bb archived or deleted reads "Stopped" and that reason, in the warning tone. A sentence stands in the reason's place only where a person would otherwise do harm, and
never names the remedy: that is the button beside it. No line says a time: when OATS stopped an
agent is a fact of the instance panel's Session. "Archived in bb" and "deleted in bb" are reasons,
never states.

| What OATS says | What bb says of its thread | The thread's line | The sidebar's row | Acts |
|---|---|---|---|---|
| stopped by an operator, or stopped with no word how its session ended (`sessionEnd` "stopped" or none) | open: bb's composer is live under it | "Stopped · A message here starts it outside OATS.": the sentence in the warning tone, the mark the state's own grey (one colour for the agent's dot, the one its row in the sidebar draws). The interim warning, for as long as a stop leaves the thread open; afterwards for a home stopped before the provider archived at stop, and a thread a person unarchived. | "Stopped" | Start |
| its session lost (`sessionEnd: "lost"`: it ended without OATS stopping it) | open | "Stopped · session lost · message to continue": the reason, then the way on. No warning, no time (the kernel records none of the loss), no cause guessed, nothing promised. | "Stopped · session lost" | none on the line: a message is the way on, and Start… would begin a new conversation. Start… is in the thread's menu, the panel and the agent's page (its dialog says first to message it instead: the lifecycle's) |
| any row that does not run, where bb says the thread FAILED AT ITS START (below) | open, in "error" | "Failed", and nothing after it; bb's own reason under Details ("bb says: …") | "Failed · <soul>" | Start… on the line; Start… and Retire… on its page and in the thread's menu. No Restart, and the Start dialog has no carry-on line |
| its session lost, on TMUX (no thread in bb) | none | on its page, under the header's "Stopped": "session lost", and no sentence (the Start dialog's one line says that Start tries to continue its last conversation, else starts fresh) | "Stopped · session lost", then bb's terminal glyph, named "tmux" | the header's (the lifecycle's) |
| idle, no harness loaded (`running: false` beside `runtimeState: "unknown"`) | open | "Idle · not loaded · message to continue". Never "Stopped", and no warning: a message carries the conversation on and OATS reads it running at its next read; Start would begin a new thread, and its dialog says so first. | "Idle · not loaded" | none on the line, as for a lost session; Start… in the menu, the panel and the page |
| stopped, its session not lost | archived | "Stopped · archived in bb" (the Start dialog's one line says that Start begins a new conversation). The row opens the archived thread, which bb shows to read (no composer). | "Stopped", in the plain tone (once the provider archives at stop, this is every stopped agent) | Start…, Retire… |
| its session lost (`sessionEnd: "lost"`) | archived | "Stopped · Archived in bb while running: it may still run.", in the warning tone | "Stopped · <soul> · may still run": the mark in the warning tone, and the reason never leaves the row (the soul gives way first; the row's title says the whole sentence). The state word stays "Stopped": it is the kernel's row | Stop, Retire (Start once it is stopped) |
| still says it runs (not stopped, failed or unreachable, and not `running: false`) | archived | "<its state> · Archived in bb while running: it may still run.", in the warning tone, on the archived thread's own row: a person archived the conversation of an agent whose process goes on | "<its state> · <soul> · may still run" (for example "Idle · … · may still run"), the mark in the warning tone, and the reason never leaves the row | Stop, Retire |
| stopped, or its session lost | deleted | "Stopped · deleted in bb" on the state's line of the agent's own page's header (it has no thread): the reason in the warning tone, on the line as on the row, never alone under the tabs | "Stopped · deleted in bb", its mark in the warning tone | Start…, Retire… |
| recorded stopped, with the kernel's `outsideOats` | any | "Running outside OATS · stopped in OATS", in the warning tone, with **Stop…** and **Start…** as the line's own acts (Stop… alone for an agent that is not on bb); under the line no box and no title: one fold, **Details**, with what happened in a person's words ("Someone sent it a message in bb. Stop, then Start."), then the kernel's own code and sentence. The same drawing on the home's card, with "Stop, then Start." under its line; and on the agent's page and the instance panel, whose header's line IS the thread's line ("Running outside OATS · stopped in OATS", Stop… the primary act and first, then Start…: `pageParts`, `pageActs`), with the roster read or not: with Retire… last and plain on that line: the page's ONE row of acts (the header's own row draws none there: no act twice), and the Session card says when OATS recorded the stop as "Stopped in OATS", never "Stopped" alone beside a header that says it runs. | "Running outside OATS" | **Stop…, the primary act**: it ends the harness that runs and archives its thread, and the agent is stopped as OATS has it. Start… second: it begins a NEW conversation and does not adopt the one that runs; while the outside thread is in a turn the provider refuses it (`oats-package/capabilities/oats-bb/lib/launch.mjs`: "stop it … before starting again") |
| failed (its session ended) | open | "Failed · session ended". No warning, and nothing of a message: no fact shows a message carrying it on (no provider prints this row on a bb thread). | "Failed" | Start (the kernel's row says it does not run; Restart where its harness still runs or that is not known: the lifecycle's ONE act for a failed agent, `failedAct`) |
| unreachable | any | "Unreachable" (the kernel's own message under Details); nothing about a message | "Unreachable" | Retry |

What it reads, and nothing else (nothing is derived from words): the agent's status row, as the
snapshot's `Agent` holds it (`running`, `runtimeState`, `session.threadId`, and two fields this
feature added: `sessionEnd` and `outsideOats`), and bb's own answer for the row's thread id
(`Oats.whereOf(agent)`: open, archived, missing, none, or unknown until bb has answered). bb's
sidebar lists its active threads only, so an archived thread and a deleted one look the same
there: the plugin asks bb by id for the archived ones (`threads.list`: one request for all the
rows that need it, whatever number of places are drawn, none when bb lists every agent's thread;
asked again at each roster read and each minute), and a thread bb has neither active nor archived
is deleted. Archived is told from deleted by bb's answer, never by the kernel's message. Until bb
has answered, a row claims nothing of its thread.

**The one state function** (`state(agent, thread)`, `model/view.ts`) changed in two ways, and
every place reads it (the sidebar's row, the thread's line, the instance panel's header, the count
of who needs a person):
- **"Running outside OATS"** is a state of its own, before every other: a row with the kernel's
  `outsideOats`. The row's other fields stay what OATS recorded (stopped, not running) and would
  say "Stopped" of an agent that runs: there is ONE statement about it. Such an agent is counted
  among those that need a person (`view().needing`: bb's badge on the plugin's entry, and the home's heading), since only a
  person can stop or start it again. What OATS recorded is a fact after the state.
- **Stopped is said of a row only when the kernel calls it stopped** (`recordedStopped`, for
  every backend; the claim's gate reads the same predicate): the row does not run, and says that
  an operator stopped it or that its session was lost (`sessionEnd`, beside any word: a tmux agent
  stopped with OATS reads "shell"), or says nothing of how it ended beside the word "stopped" or
  no word at all. A harness that ended by itself (`sessionEnd: "exited"`) failed. A row that is
  not running beside `runtimeState: "unknown"` has its session there and no harness loaded (a
  reboot on a host that does not run `oats host run`, or bb let the harness exit): it is idle, and
  keeps a question it asked. A session the kernel cannot reach is never called stopped. That
  not-loaded row is recorded live (`test/fixtures/outside/status-not-loaded.json`: the real run
  ends the thread's harness process and reads the row), on the provider that scans its harness
  (oats-bb #40); with a provider before it an idle bb thread reads `running: null` and says "Idle"
  with nothing after it. A message is invited ("message to continue", the home's card, the Start
  dialog's line) only for that recorded row exactly (`runtimeState: "unknown"` and no word how its
  session ended) and for a lost session, on an agent of the bb provider: a row with a word this
  plugin does not know reads "Idle · not loaded" too, and is invited nothing (`messageResumes`
  fails closed).

**Three rows read "not running", and they are never drawn alike**: an operator's stop (Start, and
never a message), a session that was lost (nobody stopped it: a message carries it on), and no
harness loaded (a message; Start begins a new conversation). The state word tells the third from the first two;
the tone tells the first from the others (the line's `tone="warning"`: the sentence,
`data-tone="warning"`; the mark is the row's, the state's own grey); and the rows' words differ. One live scene draws the three side
by side and asserts the word and the tone, not only the text. The tone never carries the meaning
alone: the sentence does.

**One reading of a row that does not run** (`model/rest.ts`: `rest`, `messageResumes`; and
`recordedStopped`, `model/view.ts`), which the state, the claim's gate, this feature's reasons,
the home's card and the Start dialog all read. Where the row says how its session ended
(`sessionEnd`), that decides, for every backend: "stopped" is an operator's stop and "lost" a
lost session, both Stopped beside any word (a tmux agent stopped with OATS reads "shell": the
stop leaves its window at a shell); "exited" is a harness that ended by itself: Failed. Where it
does not say: the word "stopped", or no word at all, is a stop. THE RULE for a message: it is
refused only for a stop (an operator's, or one that does not say that its session was lost: a
message in bb would start a harness OATS does not expect) and where nobody can tell (the kernel
cannot reach its session); everything else that does not run, on bb, with a thread bb lists,
carries on by a message (the kernel's contract for a provider home, `docs/desktop-cli-api.md` at
v0.70.5: a session that a message started reads running at the next status, and `outsideOats` is
reported only against a recorded stop). So **the warning fails closed**: a stopped agent on an
open thread gets the operator's sentence unless its row says "lost" or "exited", and the home's
card of such an agent offers no answer and no reply, and Start. `test/outside/table.test.ts`
prints the table of every row. The spec's author's rulings of 23 Nov 2026.

`outsideOats` is read by the roster's parser (`kernel/roster.ts`, with `kernel/outside.ts`) only
where the status document's own `features` lists `provider-outside-oats` (OATS 0.70.5; `features`
on `oats status --json` is the kernel's own list, as `oats version --json` answers it), only in
the kernel's exact shape (`code: "running-outside-oats"`, `backend`, a one-line `message`), and
only on a row OATS recorded stopped. On an OATS without the feature nothing is said of it: its
absence there says nothing.

**The acts are the lifecycle's own**, never a second path to `oats`: every button of this feature
opens that act's dialog (`openAct`, `app/lifecycle`), which asks the kernel first; nothing runs on
one press. The thread's menu offers Stop for an agent that runs outside OATS too. An agent the
roster draws on no thread has none of the menu's entries, so its row leads to its acts: to the
ARCHIVED thread, whose own row (`OutsideThreadRow`) has them; or, for a thread that is deleted, to
the agent's own page, whose header has them (the panel's `AgentActs`) under its state's line, which
says what happened after the state's word, as the row does ("Stopped · session lost"; `pageParts`),
for every reason a row can say: one that is only where the thread is stands after the roster's own
words ("Failed · session ended · archived in bb", "Stopped · no bb thread"), so a reason that left
a narrow row is whole on the page.
The kernel's report's Details is in the header too, under the state it explains
(`OutsideAgentDetails`: one closed fold, the same place as under a thread's line and the home
card's line; the lead's read of 24 Nov 2026, P19); only an act the header lacks stands first on the
Instance tab (`OutsideAgent`). The acts are the lifecycle's buttons for the agent's state
(`AgentActs`: Start… and Retire… for a stopped agent), but where a process runs, or may, with no
thread a person can see: a session lost to bb's Archive and an agent archived while it ran have
Stop and Retire on the archived thread's row (Start comes once it is stopped), and the kernel's
report has its Stop and Start in its notice, each with what it does there. On the agent's page
no act is drawn twice, act by act: one the header has is the header's, and the notice there says
what it does; one the header lacks keeps its own button in the notice (while no roster is read
the header has none, and the notice has both: "Stop" and "Start" are never named with nothing to
press). For an agent whose session provider is neither bb nor tmux the lifecycle has no Start (and the
report is never a tmux agent's), and the notice
names none: Stop alone, and its sentence does not say to start it. And this feature adds one act the header never offers: Stop for a session OATS lost,
which reads stopped.

The words are in `app/outside/words.ts`, with the fact each rests on in `WORDS.md`. Beside the
state, the feature is one pure function (`said`, `app/outside/say.ts`: an agent, bb's answer and
whether the tree draws it on its thread in; the reason, its tone, the row's words, its acts and
the kernel's report out), `outsideOf(oats)` that gives it its inputs from the caller's own roster,
and its drawings (`OutsideWarning`: the notice; `OutsideThreadRow`: the thread's own row on a
thread bb has archived; `OutsideDetails`: its one fold, and `OutsideAgentDetails`: that fold for the agent's page's header; `OutsideAgent`: the block on the agent's page, for an act the header lacks; `lineParts` and `lineActs`:
what a status line says and offers; `rowParts`: what a sidebar's row says after its state, only
where the reason follows that state). It registers no slot and has no read and no `oats` verb of
its own: the roster's row and line (`app/roster/Sidebar.tsx`, `IdentityRow.tsx`) and the instance
panel (`app/panel/Panel.tsx`) call it. Whether the provider archives a stopped home's thread
(`stopArchivesThread`, the lifecycle dialogs') changes no word here (an open thread under a
stopped agent gets the same sentence before and after): `say.ts` marks the place and says why.

On the home, an agent that runs outside OATS is one of those that need you: its card
(`OutsideCard`, `app/home/Home.tsx`) holds this feature's notice with its Stop and Start, and no
choice and no reply, and the badge, the heading and the count line's "N need you" (Home › Agents) count it among those
that need a person (`view.needing`; the sidebar has no line that counts them: its rows are marked).

Not there yet: the line of a thread that belonged to a RETIRED agent.
The rows are recorded live and proven against the real run's kernel (0.70.5, the provider at
oats-bb #40): `container/real/parts/outside.mjs` makes each state, keeps the kernel's row
(`test/fixtures/outside/README.md`) and checks what the plugin says and that its Stop mends it.

### A provider home's row, case by case

One table for the two sides that must agree on it: the bb session provider, which answers
`running` and the state of a home's thread (`inspectAnswer`,
`oats-package/capabilities/oats-bb/lib/threads.mjs`, from bb's status of the thread and from the
harness process it finds in the home), and the plugin, which says the state from the kernel's row
and from bb's own word on the thread (`state` and `threadWorks`, `model/view.ts`). `running` is
endpoint activity: true while a harness is loaded, an idle agent's too; it never says that an
agent works. Each row below that names a recording is the kernel's row as printed: the five
of `outside/` on that provider (OATS 0.70.5, the provider at oats-bb #40), the row of a thread
that failed at its start from the pi run (`outside/status-failed-at-start.json`: OATS 0.70.5, pi
1.5.2, the provider of the checkout that recorded it; `container/real/pi/README.md`, P6), the two of
`roster/status-recorded.json` on the earlier recording (OATS 0.70.0, the provider before #40:
those two rows read the same on both). A test reads every recorded row against this table (`test/model/cases.test.ts`): the row's four fields, and the state the plugin says of
it with the thread as the column gives it. That test holds the plugin's side alone: the
provider's `inspectAnswer` is named here, not checked: no test of the plugin calls it (the
provider's own tests hold its side). A dash is a field the row does not carry, or carries as null.

| Case | `running` | `runtimeState` | `sessionEnd` | `outsideOats` | bb's thread | The plugin says | Recorded as |
|---|---|---|---|---|---|---|---|
| in a turn | true | unknown | - | - | in a turn | Working | `roster/status-recorded.json#working` |
| a turn bb holds in line (a message waits to start: `queuedWork: "waiting"`) | true | unknown | - | - | at rest, a turn in line | Working | (no recording here: the real run's B1b makes it and shows the kernel's row) |
| at rest, its harness loaded | true | unknown | - | - | at rest | Idle | `outside/status-at-rest.json` |
| at rest, with a word for its queue the provider does not know | - | unknown | - | - | at rest | Idle | (no recording: bb 0.50.1 has no such word) |
| at rest, no harness loaded (its process ended; a reboot without `oats host run`) | false | unknown | - | - | at rest | Idle | `outside/status-not-loaded.json` |
| stopped with OATS; the provider archived its thread | false | stopped | stopped | - | archived | Stopped | `outside/status-stopped-archived.json` |
| stopped with OATS, then started again by a message in bb | false | stopped | stopped | running-outside-oats | in a turn | Running outside OATS | `outside/status-outside.json` |
| its thread archived in bb while it ran | false | stopped | lost | - | archived | Stopped | `outside/status-archived-while-running.json` |
| its thread deleted in bb | false | stopped | lost | - | deleted | Stopped | `roster/status-recorded.json#threadDeleted` |
| its session lost, its thread open | false | stopped | lost | - | at rest | Stopped | (no recording) |
| its session ended in a shell | false | shell | - | - | at rest | Failed | (no recording) |
| its thread failed at its start in bb (it never ran: "A thread that failed at its start", below) | false | stopped | lost | - | in "error", failed at its start | Failed | `outside/status-failed-at-start.json` |
| the kernel cannot reach its session | - | unreachable | - | - | any | Unreachable | (no recording) |

**One read behind** (`model/view.ts` `state`, the outside feature's `messageResumes`). An agent that does not run and that nobody stopped can carry on by a message in its own listed bb thread; which rows those are is the outside feature's one answer (`model/rest.ts` `messageResumes`: a lost session and a home with no harness loaded are among them). From the moment a person sends it bb runs a turn, and the kernel's row says the old thing until OATS is read again. Where bb says such a thread works, bb's word stands: **Working**, never "Stopped · session lost" over bb's own turn. Not after an operator's stop (there the kernel's report, "Running outside OATS", or the warning says it), not on tmux, not where bb lists no thread, and not for a row that answer says no to: it reads as it does on a thread at rest.

What comes after the state's word (the reason, the tone, the acts) is the table at the head of
this section; this one holds only what the two functions must agree on. One row is the plugin's
own reading: "its thread failed at its start in bb" has the kernel's four fields of "its session
lost, its thread open" (its recording shows it: a real kernel prints a lost session's row for it),
and is told apart from it by bb's events of the thread, not by the row. An agent on tmux is not
in it: its row has no `runtimeState` while it runs, and the kernel's `running` is its own word
for whether it works.

### A thread that failed at its start

A spawn whose thread fails at its start inside bb (a model the harness cannot resolve, a harness
that is not installed) is refused by nobody: OATS reads the home `running: false`, `runtimeState:
"stopped"`, `sessionEnd: "lost"`, which is the row of a session that ran and was lost, and bb's
record of the thread and its sidebar say `status: "error"`, which is also what they say of a thread
whose later turn failed. Only bb's EVENTS of the thread tell them apart, so for each agent whose
listed thread is in "error" the plugin asks bb for them (`sdk.threads.events.list`, from the page;
app/outside/threads.ts): **a `system/error` event and never a `turn/started`** is a thread that
failed at its start (`startFailureOf`). The answer is joined on the thread (`BbThread.startFailure`,
in `useOats()`), and every place reads that one fact: the state is "Failed" (`state`), how it is at
rest is "never-started" (`rest(agent, thread)`: no message carries it on, the home's card does not
answer it, the Start dialog has no carry-on line), bb's reason (the event's `data.detail`, else its
`data.message`) is under Details, and the acts are Start and Retire, never Restart.

- The read is ALWAYS by type, one type and one event at a time (whether a turn ever started; bb's
  last error): the thread's whole log holds its environment (`provider.env-resolved`: its
  variables' values), which must not come into the page.
- It is asked again at each roster read and each minute, as the archived threads are; a thread
  that has started a turn is not asked about again in the app window.
- bb's answer rides on the thread in THREE values (`BbThread.startFailure`): the failure; `null`
  (bb answered: a turn started there, so it is a thread whose LATER turn failed); or nothing at
  all while bb has not answered. What invites a message fails CLOSED on the last (`messageResumes`,
  model/rest.ts): until bb says that a turn started, a thread in "error" may be one that never
  started, so its line says "session lost" alone and keeps Start…, the home's card does not
  answer it, and the Start dialog has no carry-on line.
- Until bb has answered, the row says what it says without the answer. Where bb cannot answer,
  what it last said of the thread stands (nothing, if it never answered): a row that said
  "Failed" does not go back to "Stopped · session lost" for a read that failed.
- Never of an agent the kernel says runs (one started again since), nor of an agent on tmux.
- Proven against a real kernel by the pi run's step P6 (`container/real/pi/README.md`): a pi agent
  spawned through the form with a model id that ends in a date (the provider lets it go, bb's pi
  cannot resolve it). The kernel's row of that home is recorded
  (`test/fixtures/outside/status-failed-at-start.json`): a lost session's row.

## The Agents page

Where bb's own thread list stays (the default: the setting `threadList` is off), the top tab
**Agents** has two views, each a route of its own: **Running** (`/plugins/oats/oats`,
`/plugins/oats/home`) and **Automations** (`/plugins/oats/automations`). Both are laid out as a
quiet dashboard. They replace the home and the Automations list there; with `threadList` on, both
are as "The home" and "Automations" describe them. Without `automations` in the setting `pages`
there is Running alone; without `home`, Automations alone (the entry then opens it).

**Running**, top to bottom:

| Part | What it shows |
| --- | --- |
| the figures | four, over the page: **Running** ("of 14 agents"), **Need you** ("Longest wait 2 h", or "Nothing waits for you"), **Runs today** ("31 in the last 7 days"; a dash and "No run reports" where no capability keeps them) and **Failed** ("2 automations · 1 agent", or "Nothing failed"). A small label, a large light number, one muted line; hairlines between them, no box; two by two on a phone. Runs today leads to Automations with a press, and so does Failed while an automation failed. **New agent** is over them, at the right |
| **Needs you** N | only what a PERSON must answer. Each agent that waits for you: a dot, its name, its soul in words, how long it has waited, and the question under it. **Answer** opens the answer in place (the choices, the reply box, the board's question); where it can only be answered in its thread, Answer leads there. The first 6, then "Show all N" |
| **Running** N | the agents that work now, all of them. A row: the state's dot, the name, one line under it (what it does now), its soul and how long it has worked at the row's end. With agents and none at work: "No agent is running." |
| **Not running** N | every other agent, so none is out of reach. The ones in trouble are always shown, each saying what happened on its own row: "Lost: its session ended and nobody stopped it", "Lost while it waited for an answer: <its question>", "Failed: <what the kernel says>", "Cannot be reached"; **Start…** is on that row where a message cannot carry it on. The ones at rest (idle, stopped) are folded behind **Show N idle** / **Hide idle** |

**Automations**, top to bottom:

| Part | What it shows |
| --- | --- |
| **Automations** N | ONE list of the schedules and the triggers, all of them, what is not right first: failed, needs you, running, on, another machine's, off. A row: a dot, the name in words with one line under it, when it runs in words ("Weekdays 09:00", "On pull request opened"; never the cron), the owner of its last reported run, then its last runs: up to 6 small dots, oldest first, each in the colour of how it ended, and when the newest was and how it ended ("Today 09:02 · Done"). The line under the name is what the automation does, or, where something is not right, what and why: "Does not run: this machine does not trust it yet", "Did not start: <the kernel's reason>", "Last run failed: <what the run said>", "Last run was blocked", "Last run ended without a report". Its acts are plain words at the row's end (under its facts on a narrow page), always there: **Run now** and **Turn off** (or **Turn on**), muted until the pointer or the keyboard is in the row. There is no menu. From 12 rows the list has a search box. An automation that is off and could not run here anyway says why ("Off · this machine does not trust it yet"). A scheduler that is off while a schedule waits on it is one line over the rows, "Nothing scheduled runs: the scheduler is off on this machine", with **Enable scheduler**. Automations that cannot be read are one line and Retry here |
| **Recent runs** N | where the setting `reports` names a capability. The run reports, newest first: what ran, what it said in one line, when, how it ended, and its owner. The first 6, then "Show all N" |

**The owner.** A run report names the person the run belongs to (its `owner`). On every row that
has one (an agent's, a question's, a run's, an automation's) it is a quiet value in its own place
at the row's end, a column of one width on a wide page and a line under the row's text on a narrow
one; its title, and its name for a screen reader, say what it is: "Owner: Jonathan". It is never
a sentence beside the name ("for Jonathan"). A list where no row has an owner has no such column;
an automation with none shows a dash.

**Every row opens what it is about**, with a press anywhere on it: an agent's row its messages (its
bb thread; for an agent with none, its own page), an automation's row the automation's own page
(`/plugins/oats/automations/<kind>/<id>`, as "Automations" describes it, which lists its runs,
keeps Agents › Automations selected and leads back to that view), a run's row the thread of the agent that
ran it (or, when that agent is gone, its automation). The row's name is that same link for the
keyboard and a screen reader. A press on a button or a field inside a row is that control's own,
and so is one that ends a selection of the row's text. No button's only job is to lead somewhere:
there is no "Open".

Rules the page keeps: there is no section of problems, because what is not right is said on the
row of the thing it is about, and the Failed figure counts it; a name is words, never an id
("Weekly churn brief" for `acme-oats/weekly-churn-brief`; the id is the name's tooltip); colour is
the state's dot and nothing else; an unknown value is a dash, never a zero; a read that failed is
one line with Retry, and the agents stay on the page while the automations cannot be read.

What counts as failed: an agent whose session was lost, failed or cannot be reached; an automation
that is on and cannot run on this machine (its file cannot be read, its definition is not valid,
the machine does not trust it, the machine is signed in to GitHub as another account, the machine
has no name in OATS); and an automation whose newest run failed, was blocked, ended without a
report or did not start. An automation that is off, or that another machine runs, is a quiet row
at the list's end.

The setting `pages` still decides what is on it: without `automations` the page shows the agents
alone (and reads no automation); without `home` it shows the automations and the runs alone, under
the two figures that are theirs; with neither, the entry opens the first tab that is shown. The
rules are `app/agents/model.ts` (pure, tested in `test/agents/model.test.ts`); the page is
`app/agents/Page.tsx` (`test/agents/page.test.tsx`).

### Sample data

With the setting `sample` on, the page draws a sample in the deployment's place, under one line
that says so. It is drawn by the page's own rules, so it shows how a fuller workspace reads.

- **The built-in sample** ("Sample data"): 14 agents in every state, 24 automations for several
  people and 47 runs, about no company (`app/agents/sample.ts`).
- **The workspace's own** ("Sample data of this workspace"): where the setting `reports` names a
  capability, the page asks it for one, `oats <namespace> sample --json`. A capability without
  that command, or an answer the plugin cannot read, gives the built-in sample: nothing is said.

Every row opens on the sample too, as a view the page draws itself (`app/agents/SampleViews.tsx`,
under `/plugins/oats/home/sample/…`): an agent's messages (its task, its notes, a question, an
answer, its result), an automation's page (what it does, when, its owner, and its runs, each of
which opens), a run's transcript. An agent's view is under Agents › Running, the other two under
Agents › Automations, and each one's way back is that view. Every act is drawn and off: "Sample data: nothing here is sent
or run." Apart from that one command, no machine is read.

The contract of the command, version 1. Its answer is one JSON object,
`{"ok": true, "sampleApi": 1, "sample": {…}}`; other keys beside `sample` are ignored:

```json
{
  "agents": [
    { "name": "desk-brief-writer", "role": "brief-writer", "state": "needs-you", "startedMinutesAgo": 30,
      "asks": { "text": "Which week should the brief cover?", "minutesAgo": 10 },
      "messages": [{ "kind": "task", "minutesAgo": 30, "text": "Write the weekly brief." }] }
  ],
  "automations": [
    { "name": "weekly-desk-brief", "what": "The brief of the week", "cron": "0 8 * * 1", "events": [],
      "role": "brief-writer", "for": "Ana", "off": false, "untrusted": false,
      "runs": [{ "outcome": "waiting", "minutesAgo": 30, "summary": "Which week should the brief cover?",
                 "agent": "desk-brief-writer", "messages": [] }] }
  ],
  "runs": [
    { "agent": "desk-brief-writer", "for": "Ana", "outcome": "ok", "minutesAgo": 600, "summary": "Done.", "messages": [] }
  ]
}
```

- A name (`name`, `role`, `agent`) is lower-case words joined by hyphens (`^[a-z][a-z0-9-]{0,60}$`);
  the page says it as words. `state` is `needs-you`, `working`, `idle`, `stopped`, `lost` or `failed`;
  `outcome` is `ok`, `failed`, `blocked`, `waiting`, `running` or `unreported`; a message's `kind` is
  `task`, `note`, `question`, `answer` or `result`.
- A schedule has `cron` (five fields) and no `events`; a trigger has `cron: null` and `events` of a
  pull request (`opened`, `ready_for_review`, `synchronize`, `reopened`, `labeled`, `closed`).
  An automation's `runs` are newest first; the top-level `runs` are runs a person started by hand.
- Times are minutes before now (`minutesAgo`, at most a year), so the sample reads the same
  whenever it is opened.
- Bounds: at most 40 agents, 60 automations, 12 runs an automation, 40 runs by hand, 12 messages
  a conversation; a text is 1 to 400 characters.
- It is all or nothing, and only ever drawn: an answer of another version, with a field the
  contract does not name, a name out of its grammar, a text too long or too many of something is
  not drawn at all. Every text passes the plugin's display filter (one line; a credential's shape
  is withheld). Nothing of a sample reaches a process: it names no command, no path and no id.
  The namespace is under the rule of "Run reports" (the same setting).

## The dock

With the setting `expert` naming a soul, every page of the plugin (under both top tabs) has one row at its
bottom, under what scrolls: a field ("Ask <name>"), **Send**, the expert's state as a dot and
**Open** for its thread. What is written goes to the newest agent of that soul that may be written
to, through the same guarded send as a reply on the page ("Sent"). With no such agent, Send starts
one with the text as its task, with the soul's own defaults ("Started <name>"). Where the expert
waits for the person, its question is one line over the field. A send that fails says "Not sent",
keeps the text, and gives the reason as its title. The name is the setting `expertName`, else the
soul's name in words.

**Alt+J**, from any page of the plugin, puts the cursor in the dock; pressed again on an empty dock it
lets go. The dock shows "Alt J" while it is at rest.

What the dock does not do: it shows no answer of the expert (the answer is in its thread, one press
away), and it does not answer a board question in place (the Agents page's Needs you does). It is
drawn only where bb's own thread list stays. The code is `app/dock/Dock.tsx`, tested in
`test/dock/dock.test.tsx`.

## The home

The OATS home (with `threadList` on: the **Agents** tab of the plugin's pages, `/plugins/oats/home`; by default the Agents page above takes its place; the plugin's entry in
bb's navigation carries its count when agents need you; where the plugin draws the sidebar's thread
list, the same view is the plugin's tab of a thread that is no agent's) is
the OATS Desktop's Home: what needs you first, then what you have.

| Part | What it shows |
|---|---|
| **Needs you** | one card per agent that waits on you: those you can answer here (they have a thread in bb) first, then those answered elsewhere; within each, the newest claim first. Eight, then **Show all N**. A card says who (the instance's name as words; under it, on one line, its soul, the reason for an agent with no thread in bb ("deleted in bb", "session lost"), and for one on tmux bb's terminal glyph named "tmux"), its state on the shared status line with how long it has waited ("4 d"), what it asks in the agent's own words, and offers the answer its request takes (below). **Open** and the name lead to the agent's thread (to its own page, for an agent with none). With none: "Nothing needs you." |
| the tiles | **Agents** (Home › Agents) and the plugin's pages, each with its count; "Counting…" while a page is read, "Couldn't count" when that failed (the tile still leads to its page, which says why). A page's tile carries the mark its row in the sidebar carries (Automations, while a run failed), read only while the home is seen |
| **Running** | the agents that run (a bb agent that works; a tmux agent that runs: the heading is true of every row), five, then **Show all N** / **Show fewer**; each row is the agent's name (the heading says the state) and opens its agent; a row is ONE line at every width (the soul gives way, then is not drawn), and takes a second only where a reason that warns or the tmux glyph cannot stand whole beside the name: neither is ever clipped (P20; THE FIT in `app/home/Home.tsx`, the one measure a card's first line uses too) |
| **Lost** | the agents whose session was lost (their roster row says "Lost"; not the ones a person stopped), in the roster's order, one line each: the name, the soul, where it runs, and its act: **Start…**, which opens that agent's Start dialog (off while the roster shown is the last one read, and behind a done Start until the roster is read again); or, for an agent on bb whose thread bb lists, **Open**, which opens that thread: a message there is the way on (one rule with the thread's line: Start… would begin a new conversation). Headed with the roster's own word and their count ("Lost 8"); not drawn with none. The one place where eight lost agents are eight presses in one list |
| **Unread** | idle agents whose thread holds something you have not read; not drawn with none |
| **Home › Agents** | `/plugins/oats/home/agents`, reached by that address alone (nothing on the home, the page or the tab, leads to it: the home has no tile for the agents, and the sidebar lists every one), headed **Agents N**: **every** agent OATS has in the sidebar's order, the stopped ones, the failed ones, the ones the kernel cannot reach, the ones on tmux and the ones whose bb thread is gone among them, each with its state in words and, beside its name on one line, its soul, the reason where it has no thread (what became of it: "deleted in bb", "archived in bb", …; "session lost"), and for one on tmux bb's terminal glyph named "tmux" (the row's one order; the reason gives way first); over them the home's one count line, "3 running · 3 need you · 1 idle · 1 stopped" (the word of the list's heading for those that work): every agent counted once, by the state every place says for it (`app/roster/status.ts`), so the numbers are the sidebar's (working and need you are always said; another state only when it has agents); and **‹ Home** (Esc does the same). Its machine and who started it are on an agent's own page |
| **New agent** | first on every home (the page, Home › Agents, and the tab), where New agent has somewhere to open; off behind the CLI card and while the roster shown is the last one read, with no reason beside it: the card, or the roster's notice, is on the same screen (the card is drawn on Home › Agents too) |
| an empty workspace | "No agents yet."; **New agent**, over it, is drawn as the one thing to press |

The page has no heading of its own (bb's bar over it names it) and no summary line: its headings
count who needs you and who works. It has no tile for the agents (the sidebar lists every one):
its tiles are the Workspace page's tabs (Souls, Capabilities, Teams, Machines: each with its count) and a feature's own page, where the release shows them.

**The installed `oats`.** The home says where the installed `oats` stands against what the plugin
is built for (`kernel/compat.ts`: the oldest OATS it works with, the newest minor it was tested
with, the version of the kernel's JSON answers it reads), and only the home says it:

| The installed `oats` | The home shows |
|---|---|
| from the floor up to the tested minor | nothing |
| older than the floor, or its version cannot be read | a card, **Compatible oats CLI required**: what was detected, what is required, and the command to copy (`npm install -g @awebai/oats@<tested minor>`); the home's New agent is off behind it (the card is why) |
| its JSON answers are of a later version than the plugin reads (`desktopApi`) | a card, **This plugin is older than the installed oats CLI**, "Update the OATS plugin.", the version detected, with no npm command and no "Required" row (the floor is not the bound that is broken) |
| of a later minor than the plugin was tested with | nothing: no act is turned off, so there is nothing to say |
| it runs (the roster reads) and its version could not be read, also at the home's one more try | nothing; New agent stays on (the roster proves `oats` runs, and the kernel refuses a spawn it cannot make) |

Each card has **Check again**: it asks the server to read `oats version` anew (the server
keeps one answer for every feature), so after an install the card goes, and New agent comes back,
with no reload. A check whose answer is the same leaves the card as it is and can be pressed
again; one that fails says so on the card ("Check failed: …")
and keeps what was read before. The version is read by a call of the home's own (`app/home/cli.ts`),
not by a kept query, so that the home knows when a check ends.

**One rule for every New agent** (`newAgentHeld`, `app/workspace/pages.ts`). The sidebar's New
agent and the home's are held by the same rule, so one is never live where the other is off: off
while the roster shown is the last one read, and off behind an `oats` the plugin does not work
with (older, a newer API, a version it cannot tell). The sidebar is on screen before any home is,
so it reads where the installed `oats` stands itself, the same way, when it is first seen; the
answer is one for the window, and the home's Check again moves the sidebar's button with the
home's. While that is not read yet, or its read failed, New agent is on: nothing is known against
it. The sidebar says nothing beside its button: the home's card, and the notice over the roster,
say why.

It is one RPC, `homeCli`, which answers picked fields (`version`, `desktopApi`, `state`) from the
`oats version --json` the server reads once for every feature: no process of its own. An `oats`
that cannot be run at all is the roster's notice, not this one.

**The pages shown.** A tile leads to a page, so the home has a tile only for a page this release
shows (the plugin's setting `pages`; with `home` alone there is no tile), and reads a page's
count only then. New agent is offered where it has somewhere to open
(the New agent form's page, once that feature names it; else the Souls tab when it is shown).

**What a card offers.** An agent is answered by the answer its request takes, and the card offers
that one, not a free-text box beside it as an equal:

| The agent | The card offers |
|---|---|
| bb lists choices for its request (a confirmation, a selection, an approval, a question with options) | the choices, as buttons: pressing one answers it in place (`threads.interactions.respond` / `resolve`). The card then says "Answered: Allow." until the agent goes on and its card leaves, or it asks again (by a request of bb's, or by a new claim of its own) |
| bb shows its request in a form the card cannot draw (a plugin's form, free text) | the card's button reads **Answer** in the place of **Open** (the same press: it opens the thread); no sentence |
| the kernel says it waits for a tool approval (its claim's reason is `permission`) and bb lists **no** request for its thread: the claim is older than bb's request, bb's request was answered in the thread and the claim not yet cleared, or the approval is asked where bb has no interaction for it | **Answer** in the place of **Open**. The card cannot grant what bb does not list, and does not pretend to |
| it asks in its own words (a question, its attention) | the **reply**, on its card, named for it ("Write to Release 070 maintainer…"), sent as the person at the screen through bb's own send. The box grows with what is written, so all of what will be sent is in view. There is no reply apart from a card: a message cannot go to another agent than the one read |
| the kernel cannot reach its session, and it needs you all the same | no choices and no message: nobody can tell where either would go. The card says "Unreachable. Nothing is sent from here." (the word only where the card does not already draw it), with **Open** and no Start (the lifecycle offers none for it) |
| the kernel calls it STOPPED (an operator's stop, or a stop with no word that its session was lost), and it needs you all the same (bb still holds a request on its thread) | no choices and no message: either would go to its thread and start its harness again outside OATS (a stopped agent stays stopped). The card says "Not running.", and offers **Start…** (the lifecycle's own act and dialog: it asks the kernel first, and starts the agent through OATS; where the kernel cannot say whether the agent runs, the dialog says so and starts nothing) beside **Open** |
| the kernel says it does not run, NOBODY STOPPED IT, and a fact shows that a message carries it on (its session was lost, or no harness is loaded), on a thread bb lists (one whose LATER turn bb calls failed included, once bb has said that a turn started there) | answered as any other agent: its choices, or the reply. A message in its thread is the provider's designed way back for such a session, and OATS reads it running at its next read; the Start dialog says the same first (`messageResumes`, `model/rest.ts`: one reading for the card, the dialog and the thread's line). NOT a harness that ended by itself (a shell, "exited"), and not a thread in "error" bb has not answered for: those cards read "Not running. Start it to answer." |
| it has no thread in bb: it runs in tmux | "tmux" on its name's line, "Answer it in its terminal.", and **Open**, which leads to its own page: the kernel's own command (`oats session attach --home <its home>`) is there, to copy |
| it has no thread bb lists | what became of it on its name's line, as far as bb's answer goes, the reason alone: "deleted in bb", "archived in bb", "no bb thread" or "thread not shown in bb" (the sidebar's own words); no reply and no sentence; **Open**, whose accessible name says where it leads: the archived thread where bb has one (the press opens it, as the sidebar's row does), else the agent's own page |

Beside choices, or a request answered in the thread, a message is still possible, behind **Message
instead**, which first says what a message does not do: "A message does not answer its
request: it grants nothing, and the request stays open."

While OATS cannot be read the home keeps the roster as last read, under the one notice every place
shows for it (what happened, how old what is shown is, "Acts are off.", Retry), and every card's
choices and reply are **held** (drawn off, under that notice): what is shown may have changed, and
a message or an answer would go on a question that may no longer be the one asked. Open still opens.

The home has no read of the roster of its own: it draws the roster every place shares (`useOats`, called once per
view and passed down), groups it with one pure function (`app/home/board.ts`: every agent in the
sidebar's order, who needs you, who works, what is finished, and the counts) and says it with
`app/home/home-words.ts`. The tiles' counts are the four pages' own reads, made only while the
home is visible. Answering is the person's act through bb's SDK (`threads.interactions.respond` /
`resolve` for a choice bb offers, `threads.send` for a reply, as the person at the screen): the
home never calls OATS to act, and never types into a session. These are the only calls in the
whole plugin that send anything to a thread (the instance panel sends nothing). **A press asks
first:** what a card offers follows the roster it was drawn from, and that roster can be seconds
old, so a pressed choice and a sent reply first read the roster the plugin's server holds at that
moment (`snapshot`, no process) and go to bb only if it reads and says the agent runs; else the
card says "OATS has stopped this agent since: nothing was sent. Start it to answer." (or that OATS
no longer lists the agent, or that OATS cannot be read now), and what was written is kept. What is left is the age of the server's own
roster (its watch and its poll). Its one way to an act of OATS is
the card of an agent that does not run: **Start…** opens the lifecycle's own dialog there, which
asks the kernel and acts on its own button.

## The instance panel

On an agent's own thread, the **OATS** tab of bb's side panel is that agent's panel, as the OATS
Desktop's instance panel: who the agent is and how it runs. On any other thread the tab is the
home. On a phone, where bb has no side panel, and for an agent with no bb thread, the same panel is
a page of its own, `/plugins/oats/agent/<instance>`, with the way back.

| Tab | Shows |
|---|---|
| **Board** | the agent's questions and facts ("The board", below). With neither: "No questions.". |
| **Instance** | the instance's name as words, with the two letters of that name in a tile beside it (the name's own initials, never its soul's), its state on the status line every place shares: the same word as its row and its thread ("Working", "Needs you · 12 min", "Stopped", "Idle", "Failed · session ended", "Unreachable"), with what the kernel itself says of an agent it cannot reach one press away, under **Details** in the header ("OATS says: …": the shared piece the thread's row draws too), the lifecycle's **acts** that apply to its state (Stop…, Start…, Restart…, Retire…: each opens its dialog, nothing runs on the press; off while the roster is the last one read, when the panel's notice says "Acts are off." beside the age of what is shown, with Retry; an agent with no thread in bb has them here, on its own page: Start… and Retire… for one whose thread is gone, Stop…, Restart… and Retire… for one that runs on tmux), and the soul's name (it opens the Soul tab). An **older build** chip when its soul or one of its capabilities moved since the spawn; it opens to what moved. While the agent waits on a person, first on the page and under no heading: its message alone (with none, "approval" for a tool approval). How long it waits is the status line's to say, once ("Needs you · 5 d"); since when, by the clock, is no second line of the page and no tooltip: the Activity's "Waiting claim" row holds the claim's instant. **Work**: the work mode as a fact ("worktree · <branch>", "shared checkout · <repo>", "<parent>'s tree", "own folder", "workspace"), with **Paths**, the card's one fold for what is wanted and not needed: the folder and the home, each with its Copy ("shared" where the folder is a link to a tree other instances use), then the session's own id, where the model came from, and what OATS says of the session when it has something to say and the status line has not said it (with no Work card the fold is the Session card's). **Session**: the harness, the model, where the session runs ("bb thread", "tmux session"; for an agent on tmux the kernel itself says runs (`running: true`: it works, or it waits on a person; not one it cannot reach, also when that one still carries a claim), also how to reach it: **Terminal**, which opens bb's own Terminal tab on its session ("A tmux agent's terminal", below), and under it "Attach:" and the kernel's own command to copy, `oats session attach --home <its home>`, for a person's own terminal), since when it was started ("Last started" for an agent that does not run), and for an agent OATS stopped when it stopped ("Stopped 14:03": the time of its last recorded stop, read from its events for this one agent, and again each time it is seen to turn stopped). **Lineage**: on the page's face the parent, the sibling and the children, each by its name as words and a link when it has a thread in bb; under its fold (**Details**, closed) the owning human and the messaging ID, with its Copy: asked for, not read on every page. |
| **Soul** | the soul's mark, key and description, and under them **Open soul page**, where the Souls tab is shown in this release (the setting `pages`; the default shows it; where a deployment hides it the button is not drawn: a link leads somewhere). It is off, with the reason beside it, for a soul OATS does not list; the soul **as this instance was spawned from it**: where it was spawned from (soul and commit), its **Core capabilities** (Knowledge, Messaging, Tasks: what fills each; a filled slot's row opens to why), its **Capabilities**, each a row that opens: its name and why it is there in a word ("workspace", "soul", "team · eng", "default", "off"), and, once opened, why in a sentence and its source; the capability **Warnings**; **Readiness** (the soul's: its fold says what was observed, the soul and the agents root). No fold stands alone at the tab's foot. The soul's description is two lines at most here, whole on the soul's page. |
| **Mail** | the mail the agent received, read-only ("An agent's mail", below). For an agent with no messaging layer: "No messaging.", and nothing is read. |

EVERY AGENT's PANEL HAS THESE FOUR TABS, ALWAYS, in this order: nothing about a tab depends on
what has been read, and a tab with nothing behind it says so.
THE PANEL NEVER CHOOSES A TAB BY ITSELF: WHAT IT SHOWS IS A FUNCTION OF THE WINDOW ALONE, at
every draw: the tab of the last press (one memory for the window); but where that is Mail and
Mail was pressed for another agent: Instance. ONLY A PRESS WRITES THE WINDOW: a tab, the thread
line's **Answer**, the palette's Board, the header's soul link. The panel holds no tab of its
own: so a screen never moves under a reader, and what bb mounts twice shows the same tab twice,
by construction (`app/panel/tab-state.ts`, `tabOf`; its truth table:
`test/panel/tab-state.test.ts`).

The Instance tab ends with two more sections. **Readiness** (`oats readiness`): one line
that says whether it is ready ("Ready", or how many checks fail), then, behind "Checks and
policy", the four checks (Installed,
Configured, Member, Providers) with their items, what a provider itself answers, and the policy
(child spawns, worktrees); **Refresh** reads it again. These are the kernel's
observations, never launch permission. **Activity** (`oats instance events`):
nothing is read until **Load** is pressed; then the last event ("Stopped · 18:23"; "No events"
for an empty record), and behind "Events" each recorded row, newest first, with its time, its
producer and its recorded facts (Spawned, Launched, Restarted, Stopped, Waiting claim, …); a
launch that was blocked at a prompt also shows where its screen first differed from the
confirmation OATS answers (what OATS expected and what the terminal showed, each under whose text it
is). **Refresh** reads it again. It is the history of the instance's address as the kernel
recorded it, not its current state. When the tab is left and come back to, what was read is shown
again, and nothing is read until Refresh. (For an agent OATS stopped the events are read by the
Session's "Stopped" fact, so its Activity shows them without a press. A session OATS lost has no
such fact and no such read: the kernel records no time of a loss, and the last "stopped" its events
hold is an earlier stop's.)

Where OATS has none of a thing for a kind of agent (`E_UNSUPPORTED_MODE`: no readiness check, no
record of what it was spawned from), that part is not drawn: there is nothing to show, and no
sentence says so. The Activity, which is read only on a press, answers the press with "No events".

A read that is refused says why in a person's words (`app/panel/refusal-words.ts`: the Desktop's
sentence where it says what happened, "The readiness read timed out."; the plugin's own where the
Desktop's is an instruction nobody can follow from here, "OATS knows more than one agent by this
name."; and "OATS refused to read …" for a refusal with no sentence), then the code. What to do
next, and the kernel's message, are under Details. It offers Retry only where reading
again can change the answer (a slow or failed `oats`, not an agent OATS no longer lists): there the
notice's Retry is the one act, and the section's own Refresh is not drawn beside it. For a refusal
that reading again cannot change as things are, the notice offers none, and the part keeps its own
way to read again for whoever mended it (Refresh; on the Soul tab, Retry). A read again
that fails keeps what was read under the same titled notice ("Readiness could not be read again"),
which says once how old what is shown is, always relative ("Read 12 min ago.").
When OATS itself cannot be read, the panel as an agent's PAGE says it, whole, in the notice every
place shows (`app/roster/unreadable.tsx` `Unreadable`, with the age of what it keeps and that the
acts are off). As the TAB beside a thread it draws no notice of the roster's over what it read:
the thread's own line says it, once on the screen, and the tab only holds its buttons. Where
nothing was ever read it shows the notice whole in either place. Its own notice ("This instance
could not be read again") is for its own read's failure.

Who the agent is and where it is (its name with the name's two letters, the status line, its soul's name, the
older-build fold) stands over the tabs and does not scroll: a page scrolled to its activity, at any
width, still names the agent and its state.

The header's claim is the roster's, and the activity is read at another moment (on Load).
After a restart and a new question the roster can be the older of the two: the header would show
the earlier question until the roster's next read (the plugin's server follows the kernel's event
log; the real run measures under a second, the standard allows 3 s). So when an activity just read
names another standing claim than the roster's, the panel asks for the roster again at once, once
per answer (`app/panel/Activity.tsx`).

The panel draws within the part of bb's side panel that is in the window
(`app/panel/Panel.tsx` `useVisibleWidth`). In the live checks up to oats-bb 84720c5, bb 0.50.1 laid
its side panel out past a 1280 px window (by up to 138 px) when its sidebar, a thread and the panel
were all open, and what was drawn there was cut; it has not done so in the runs since, and what
made it stop was not found. So the scenes move bb's panel column 120 px to the right by hand and
check that the panel then draws 120 px narrower, all of it in the window.
An instant is said in one form ("18:23" today, "Nov 21, 18:23" another day; the kernel's own text of
it is the title), an id or a commit is never broken inside, and each sentence of the kernel's in
the activity and in readiness has a plain first line over it (`plugin/WORDS.md` holds each pair).

On the Instance tab's facts and its header, a fact the kernel does not report is not drawn, and the
panel never guesses. Three places do say that the kernel reported nothing, as the Desktop does: a
core slot of an older kernel's inspection ("Not reported"), a recorded event's fact that is null
("Signal: not reported") and a row whose incarnation the kernel does not name. The words are the
Desktop's (`app/panel/words.ts`, `soul-words.ts`, `events-words.ts`, `readiness-words.ts`,
`refusal-words.ts` and `app/ui/words.ts` name where each comes from), and it is drawn with the
patterns of `app/ui.tsx`.

How it reads: `panelInstance` (`contract/panel.ts`) answers one instance's facts from what the one
status read kept, as the kernel printed it (`core.rowOf`: the instance's row, its agent group's row
and the roster's root), parsed by `kernel/panel-instance.ts`. It starts no process. The panel reads
again at every `oats/changed`; when a read fails it keeps what it read and says how old that is,
with Retry; a first read that fails is a notice in words, the kernel's code after them and its
message under Details. The other three reads each run one command on the home the kernel named: `panelSoul`
(`oats inspect --home`), read when the Soul tab first shows and again when the instance was started
again or what it was built from moved; `panelReadiness` (`oats readiness --home|--soul --policy`),
read when its tab first shows and on Refresh; `panelEvents` (`oats instance events`), read only when
asked. A tab turned back to shows what was read and runs nothing (bb's query client would read a
mounted query again once its answer is 2 s old, so each of these queries is on only until it holds
an answer: `app/panel/read.ts`). None is on a timer. One case is bb's: a first read that is still
in flight or that failed is read again by bb when the window takes focus or the network returns
while bb's own connection is down. A soul's readiness is asked by the key the roster
names, checked against `oats souls` before its process starts.
Another feature opens the panel on one of its tabs with
`showPanelTab(tab)` and the page with `openAgentPage(navigate, instance)` (`app/panel/index.ts`).

### A tmux agent's terminal

An agent on tmux has no bb thread, and its screen is a terminal's. On its own page, while the
kernel says that it runs, **Terminal** opens bb's own Terminal tab beside the page, attached to
its session: what a person sees and types there is the agent's own screen (`app/terminal/`).

- **What runs in the tab** is the kernel's own viewer of one instance, `oats session attach
  --home <its home>` (`kernel/terminal.ts`): a temporary tmux session linked to the agent's window
  alone. Closing the tab leaves the agent running. It is NOT read-only: keys typed there are
  typed to the agent. The plugin runs nothing of it: the server answers the command
  (`terminalCommand`), and bb's terminal runs it. For that reason the server treats an open as
  an ACT, as Stop and Start are: while OATS cannot be read it is refused with why, also for an
  agent of the last roster that is still shown (the page's button is off then).
- **By absolute path.** bb's terminal runs a command with the login shell's PATH, not the one
  the plugin's host entry has: `oats` by name ended there with status 127. The machine that
  holds the deployment answers where its `oats` is: the setting, else the first `oats` on its
  PATH. `--detach-key` (Ctrl+\ leaves the viewer, and bb closes the tab) and `--no-status-line`
  are passed only where `oats version --json` lists `session-attach-detach-key` and
  `session-attach-no-status-line`.
- **One tab per agent.** The tab is titled with the agent's name; a press while a terminal of
  that title, in the agent's home, still runs on that machine shows it again (also after a
  reload), never a second viewer. The title alone is no identity (two names can read the same
  as words): the home is.
- **When the tab does not come up** the page says ONE line, "Terminal did not open.", with a
  fold that says which it was: the command ended at once (the terminal is asked how it stands
  right after the open: `terminals.get`; bb's own answer to the open is no witness of a dead
  terminal), bb showed no tab, or the server's or bb's own refusal. Whatever went wrong after
  a press CREATED a terminal, that terminal is closed again (`terminals.close`) before the page
  says so: no viewer stays attached on no tab, where it would hold the agent's window to its
  size unseen. Where bb refuses that close, the fold says so last ("bb did not close it."): a
  person then knows a terminal is still there. A terminal that was found again is never closed
  by a press: it may be on its tab in another window of bb's.
- **Only from the page.** bb shows a terminal for a plugin page; a click in the sidebar or the
  app overlay is declined (the terminal probe of 21 Nov 2026). The row of an agent on tmux has
  no menu (it has no bb thread): a click on it opens this page.
- **When the agent stops while its tab is open** the tab stays and shows the window as it is:
  after a stop with OATS, a shell in the agent's home (the kernel's stop leaves the window at a
  shell); after a Start, the agent again. It is what the kernel's viewer shows in a person's own
  terminal. A session that is LOST (its window gone) ends the viewer, and bb closes the tab.
  The page's state line says what happened, and the button is gone with the state.
- **Not offered** for an agent that does not run (no session to show) and for one on a bb thread
  (the kernel has no terminal for it: `E_SESSION_NO_TERMINAL`). The roster this plugin reads
  names the agents of the machine that holds the deployment alone: none of another server of
  OATS, so there is none to refuse. THE RULE, for the day a roster names such agents: no
  Terminal button and no typing for an agent on another machine; it needs a field that says so
  (`Agent.server` is bb's server of a thread, not that). The command to copy stays under the
  button, for a person's own terminal.
- **Scrolling back:** the OATS tmux server has `mouse off`, so the wheel in bb's tab sends
  arrow keys to the agent; the viewer's own keys scroll (Shift+PageUp, or Ctrl+B then `[`).

## An agent's mail

The tab **Mail** of an agent's panel (the OATS tab of its thread; on a phone the agent's page)
shows the mail that agent RECEIVED, newest first: who each message is from, its subject, its age.
A press on a row shows the message in the list's place: its subject, who wrote it and when on one
muted line under it, then its body as plain text,
with Back. It is read-only: nothing is sent, answered, deleted or marked read, and the view has no
act but reading again.

**The read.** One command, the one the OATS Desktop's mail sheet runs
(awebai/oats `packages/desktop/docs/desktop-mail-sheet.md`):

```
oats operation run messaging:mail --home <the home the kernel named> --arg limit=50 [--arg cursor=<the last answer's>] --json
```

The agent's messaging layer answers it (`oats.aweb`, `mailApi: 1`). It runs only `aw version`,
`aw whoami`, `aw mail threads` and `aw mail show`, and says `acknowledges: false`; the plugin
refuses WHOLE an answer that does not say so, and shows nothing of it. The argv is built in
`kernel/mail.ts` and pinned by a test; the app sends an instance's name and a cursor, never a
home, a flag or a limit. The read may take long (one `aw` call per identity of the agent, over the
network; the messaging layer's own budget is 150 s), so it has a time limit of its own, 170 s,
and its host verb is the one read of the plugin that bb does NOT retry: bb cancels a retryable
host call at half its limit and sends it again, which would kill a read of a hundred seconds
twice and answer nothing (`contract/mail.ts`). A read that runs out of time says "Reading took
too long."; one that is lost says "Mail can't be read."; each has Retry.

**When it reads.** When the view is shown, on **Refresh**, and on **Older** (the page after the
last one, while the messaging layer says there is one). A page is the messaging layer's 50 newest
messages of BOTH directions, of which the received ones are shown: where a page adds none (an
agent that wrote much and was not answered), the next older page is read at once, up to three
pages a press, so that a press shows mail or says there is none; after three such pages no line
claims there is no mail, and Older reads on. Otherwise it reads at no other time: never on the roster's poll, never when
OATS changes, never on a timer. What was read is kept for the window, and is fresh for a minute:
a view mounted while it is fresh shows it and reads nothing (one press is one read, and bb itself
mounts its side panel's content a second time now and then); mounted later, or after a read of
its first page that was refused (a refusal is not forgotten by a mount), it shows it at once and
reads again behind it; shown while a read of that agent's first page is still on its
way, it takes that read's answer and starts no second one. "Read <age>." stands beside Refresh once what is shown is older
than a minute.

**Where the tab stands, and when.** The tab is there for every agent, as the panel's other
three. For an agent whose roster row gives no messaging id (the panel's `messagingId`) it says
"No messaging." from the row alone, and starts no read: an agent with no messaging layer has no
mail to read. (Where the row gives one and the read says none, the mail's view says the same
line.) And Mail is the one tab the window's memory does NOT open for another agent: showing an
agent's mail reads it, and that takes a press on that agent's own tab. Left on Mail, another
agent's panel opens on Instance; back at the first agent, its panel is on Mail again, as a
person left it. Whose press Mail's was is written by a press on Mail and replaced by the next
one, on any agent's tab; nothing else changes it. Where two agents' panels are mounted at once
(bb keeps a thread's tab mounted while it is hidden), a press on one's Mail shows Mail in that
panel alone, and Instance in the other (`app/panel/tab-state.ts`; `app/panel/Panel.tsx`,
`pressTab`). While nothing of the agent
could be read (the roster is the last one read and its instance was never read), the tab says
"Mail can't be read.".

**Mail is other people's text.** Every word of a message is untrusted. The adapter turns it into
display lines on the machine, before it leaves it (`kernel/mail.ts`, with `model/text.ts`): the
sender's alias, the subject and a team's label each as one display line; the body LINE BY LINE, so
that a line with a control character or one shaped like a credential reads "[withheld]" and the
others show. The app draws those lines as text: never markup, never a link. Only received mail,
and only what is drawn, leaves the machine, with one opaque key a message (when it was sent, and
a hash of its team and id, made on the machine: the app only compares it): no identity, no
address, no message id, nothing of the
mail the agent sent, and not the messaging layer's word for why a team's mail could not be read.
Nor does what the process printed travel in a refusal: where `oats` ends with an answer that is
no JSON (ended part-way), the plugin's other reads quote its first lines; for this read that
output is mail, so the refusal says only how the process ended (`withoutOutput`). And two of the
kernel's own refusals quote what the messaging layer's process printed (`E_OPERATION_RESULT`,
`E_OPERATION_FAILED`): each is answered as its code with a sentence of the plugin's. Nothing of a message is ever logged, and no fixture is taken from a real
workspace (`test/fixtures/mail/README.md`).

**What is said of a message.** "Unverified sender" (the messaging layer says unverified, or does
not know) and "Signature failed", in the warning tone, on the row and under the message's subject:
they are safety facts. "(no subject)" for a message with neither a subject nor a thread title.
"Shortened." under a message that was cut: by the messaging layer, which cuts a body at 16 KiB and
says so, or by the adapter: a line longer than the display filter's one line (2048 characters) is
drawn cut there, a body of more than 2000 lines is cut there, and a body over the bound is cut
(below).

**Two named differences from the Desktop's decoder** (`packages/client/mail-contract.mjs`, read at
awebai/oats 7355f353; the decoder in `kernel/mail.ts` is otherwise its rules, one for one):

1. A body over the contract's 16 KiB does not make the page unreadable: the adapter cuts it at
   16 KiB, at a character's boundary, and marks the message shortened. It also carries at most
   2000 lines of a body. `oats.aweb` cuts such a body itself, so this acts only on an answer that
   breaks the bound.
2. An identity that carries an error may have an empty `alias` and `identity`. `oats.aweb` 1.48.0
   answers both as `""` for an identity it could not read (`identity-missing`,
   `identity-unreadable`: recorded in `test/fixtures/mail/mail-identity-missing.json`), and the
   Desktop's decoder wants them non-empty: read by its rule, the answer that says one team's mail
   can't be read would be unreadable whole. The rule here is the one decided for the contract on
   oats-project/oats#2138; once the Desktop's decoder takes it, this is no difference any more.

**Why mail cannot be read.** ONE line, then Retry, and under Details the kernel's code with its
own sentence (the plugin's sentence for the two codes that quote the process, above):

| The refusal | The line |
|---|---|
| `E_OPERATION_UNKNOWN`: the agent's copy of its messaging layer has no mail operation | Its messaging is too old for mail. |
| `E_OPERATION_UNAVAILABLE`: the agent has no messaging layer | No messaging. |
| `E_AW_TOO_OLD`: the machine's `aw` is older than the read needs | aw is too old to read mail. |
| `E_MAIL_UNREADABLE`: no identity of the agent could be read | Its mail can't be read. |
| `E_MAIL_TOO_LARGE`: the answer cannot fit its bound even with no message | Too much mail to read. |
| `OATS_TIMEOUT`: the read ran past its limit | Reading took too long. |
| an answer outside the contract (`OATS_BAD_ANSWER`), and any other | Mail can't be read. |

When one team's mail cannot be read and another's can, the mail that was read shows, and one line
at the list's end names the team: "<team>: can't be read", or "<team>: <N> conversations can't be
read". The messaging layer's word for why is not drawn.

**Proof.** `test/mail/` (the adapter on the recorded answers; the server; the view), the live
scenes `container/scenes/mail.mjs`, and a real run of its own, `container/real/mail/`, which is run
BY HAND and is in neither `ci.sh all` nor CI: it needs aweb's local stack, five containers
(`container/real/mail/README.md`).

## The board

An agent's **board** is what it tells its person outside its conversation (`oats instance board`,
run by the agent in its own home): the **questions** it needs answered and the **facts** it keeps
in view. The plugin draws it as a view of its own (`app/board`, `<Board instance>`), which takes the
agent's name and nothing of the place that mounts it, on the panel's **Board** tab, which every
agent has. With neither a question nor a fact it says "No questions.", and nothing else. A board
that CANNOT BE SHOWN says so: a board in a shape the plugin does not know ("This agent's board
could not be read."), entries left out as out of the kernel's contract ("N entries of this
agent's board could not be shown."), a read that failed (the same line, with Retry), an OATS
older than the feature ("This OATS sends no board."): never the board's silence. It needs a kernel that lists the feature `instance-board`.

| Part | Shows |
|---|---|
| **Questions** (first: they are what needs the person) | one question at a time, with its place among the open ones ("2 of 3"), its age, ‹ and › and a dot per question (the arrow keys turn them too); the question, whole; its options, numbered; and **Context**, a fold, only where the agent sent one: the agent's own text, plain, in a box of at most a third of the window that scrolls alone. |
| **Facts** | bb's own section and list: three, and bb's "N more" for the rest. EVERY fact is the same two lines (ours: bb's own row keeps one line). Line 1: the **value** and unit, whole (a long one wraps: a value is never cut), the small line of its numbers' history right after it where it has one, and at the row's end its age and **×**. Line 2, small and muted: its **label** and, where it has an address, the address's host: one line, cut at its end; the label gives way first and keeps a few characters (its whole text is its title), and a long host is cut too (its whole text in its title; the whole address is one press away). **×** hides a fact on this computer alone (it comes back when its value changes; "N hidden · show" brings all back). |
| A fact's **address** | who says it is said once, on the heading's line ("<Name> says"); each fact then shows its address's host alone, as text, after its label. A press shows the whole address, still as text; only then **Open in browser**. An address that looks like it holds a secret is never shown. |

Every word of a board is the agent's: plain text through the display filter, never markup.

**Answering.** Where the agent is on a bb thread and may be written to, an option is a button, and
**a press SENDS** `<id>: <option>` to the agent's thread, at once, through the one guarded send the
home's card uses (`app/home/send.ts`): the same guards, plus two of its own. This is A NAMED
DIFFERENCE from the OATS Desktop, which puts that text in the terminal's input, unsent, for the
person to send: bb has no way to put text in a thread's composer.
- The answer is built from the server's row AT THE PRESS: the same question id, the same
  occurrence (`since`) and that very option, else nothing is sent and the place says **No longer
  asked. Nothing sent.**
- While bb itself shows a request on the thread, or the agent waits on an approval of its harness,
  no option is offered; if that is found only at the press: **It waits on an approval. Nothing sent.**
  At the press bb itself is asked, once, whether it holds a request on the thread (bb's own call,
  no process); where bb cannot say, nothing is sent. A NAMED LIMIT: of the kernel's claims the
  press reads the ONE the row shows (the newest with a message), so the board's own claim can
  stand in front of a harness's `permission` claim that has no message (the Desktop reads every
  live claim for that). For an agent on bb the harness's approval IS a request bb shows on the
  thread, which is what the press asks bb for; an agent on tmux is offered no button at all.
- While the roster is the last one read, or behind a lifecycle result ("Reading…"), no option is
  offered either. An option that is not offered is drawn as text, never as a control that is off.
- After a press the question stays until the agent clears it, with **Sent.** beside the option and
  the options off for that occurrence of the question. One press is one send: "on its way" is
  held for the window by the agent and the occurrence (`app/board/sent.ts`), so the options stay
  off while an answer travels, however often they are drawn anew (‹ ›, a tab, the home's card).
- Where the row the server answers at the press is the LAST roster's (OATS cannot be read at that
  moment), nothing is sent on it; nor where the server's row of the agent names another thread
  than the one the place was drawn for (the agent was started again on a new thread since): that
  check is the guarded send's own, so the home's card has it too.
- Options that take another question's place WITHOUT a person's turn (the agent cleared the
  question shown, and the next one stands where it stood) are off for one second: a click meant
  for the question that went answers nothing. "1 of 2" is what says the question changed.
- An agent on tmux is not typed to from bb yet: its options are text.

**One thing wherever it is drawn.** The home's needs-you card of an agent that needs the person
FOR A QUESTION OF ITS BOARD draws that question by the board's own component (`BoardAsk`), in
place of the claim's text and the free reply: the same options, the same send, the same "Sent."
mark; without a border or an age of its own, which the card has. "For a question of its board" is
the roster's row (`boardAsks`: `true` or absent): its board holds an open question AND the row's
needs-input claim is the board's own. The kernel names whose a claim is, and the agent's own
claim, or a failed turn's, can be live in front of the board's: the card then says THAT claim,
with its reply, as for any other agent (the board's question is on the Board tab). The card is
never left empty for it: while the board is read it says what is asked (the claim's text is the
question's own), and where the board cannot be read it is the card as ever, the text and the
reply. The thread line's **Answer** goes by the same fact: to Board, with the focus on the
question's ZONE, for a claim that is the board's (never on an option: the focus does not land by
itself on a control whose press sends; the arrow keys turn the questions there, and one Tab
reaches the first option); to "Needs input" for any other.
Whether an agent has a board at all (`hasBoard`) rides on the row too, for the palette's command
alone: bb asks a command whether it applies with no read to wait for. The agent's own events between two status reads do not carry the
two: a row learns them at the next status read, seconds later (for those seconds the card looks
at whose the claim is once more, in the board's own read).

**Where the panel opens.** On the tab it was left on, never on Board by itself: the rule is the
panel's (above, "The instance panel"). A question asked while the panel is open on another tab
is said by the thread's own line, "Needs you" with **Answer**, the press that leads to Board.

**The command.** bb takes a plugin's commands once, when it starts, with fixed titles: so the board
has ONE, **Board**, with no shortcut and nothing per question. It is listed only on the thread of
an agent that has a board (not on a plugin's page, and so not at the phone's width, where bb has
no side panel), and turns that agent's panel to Board: the focus on the question's zone where
the board asks, on the tab where it holds facts alone.

**What it reads and does.** Two reads, no act but the send above: the row's board comes with the
roster the server already holds (no command); the history and the contexts are one
`oats inspect --home <home> --board --json`, read when the board is in view and when the board
changes, never on a timer. On the home's card it is read only once a Context fold is opened
there: a home with eleven such cards starts no process by being shown. Of that answer the server passes on the board's part ALONE: the
inspection also holds the workspace, the souls, the launch and the identity, and a view of a
board is handed none of it (`kernel/board.ts`). The kernel's `set`, `unset`, `ask` and `ask --clear` are the agent's.

## The New agent form

**New agent** (at the roster's foot in the sidebar, and in the heading of the home) opens the form: a page of its own,
`/plugins/oats/new-agent`, or `/new-agent/<soul>` with that soul chosen. It is the OATS Desktop's
Spawn dialog, in its order and its words, and it is not one of the pages the setting `pages` can
leave out: whatever a release shows, an agent can be started.

| Field | What it is |
|---|---|
| **Soul** | the souls OATS lists, each with its description, with a filter over them from eight on. A soul that cannot be spawned is drawn apart in the list and says why under the field. |
| **Opening instruction · optional** | what the agent should do. Empty, it starts and waits for its person. |
| **Harness** | "The soul's default" (nothing is passed, and the entry says what the kernel resolved: "The soul's default: pi"), or one the bb session provider declares. A harness bb cannot run on this machine is marked at the choice ("pi · not installed in bb") and the line under the field says only the way on ("Install it in bb’s settings, or pick another."; the mark says the fault, and the soul's default carries it too when it resolves to such a harness): bb's own state of its providers (`sdk.system.providerStates`), never a guess; it can still be chosen, and the kernel and the provider decide. With one harness declared there is no field; when the list cannot be read the field says so, with Retry, and a spawn uses the soul's default: one that names no harness needs no list, so a failed read of the provider or of the kernel's version does not hold it (it goes as a bb thread, and the kernel takes or refuses it); a harness that IS named is one of a list, and with the list unread it starts no process. |
| *(a deployment with no bb session provider)* | Where the kernel knows no capability `oats.bb` (`oats capabilities show oats.bb`: `E_CAPABILITY_UNKNOWN`: the workspace does not pin the provider), that read is an ANSWER, not a failure: the form offers nothing it cannot do. No choice of where it runs (the kernel's), no red sentence and no Retry (nothing failed); the Harness field offers the harnesses the kernel launches itself; the Model field is "Default" or a typed id (bb's list of models is not asked: the agent will not be a bb thread). The preview and the spawn then name NO `--backend` and no `--yolo` (and a `--harness` only if one is chosen): the kernel decides as `oats spawn <soul>` does on that deployment, and the column says where the agent will run, once, in view, from the preview's own `backend`: **Runs in** / "tmux session" (the instance panel's Session card's words). The **Access** row follows what was asked: the kernel's own decision where its preview carries one; where it carries none (`yolo: null`, as the kernel answers a spawn with no mode named) the row is not drawn, and nothing says "no sandbox": that is what the plugin asks of bb, and it does not hold here (the harness runs as its own settings say). A spawn there makes an agent with no bb thread: bb's notice says "Created <Name>." and the agent's own page opens. The kernel answers the SAME code for a provider the workspace DOES hold, and the three are told apart by what its refusal names (`details.package`, `details.member`, or neither: OATS 0.70.5), never by its sentence (`kernel/spawn.ts` `providerAbsent`, `providerUnsynced`). **Pinned and not synced** (the provider's package is not in the lock yet: a workspace one `oats sync` behind): the form says the way on, in ONE line, "bb is not synced. Run `oats sync`." (two short sentences, the command in the code face), with the kernel's own code and sentence under its Details and a Retry that reads again; it asks no preview and holds its fields and Spawn (described by the line). Every act is refused there with the kernel's sentence before any spawn reaches the kernel: a preview, a spawn, and the Start and Restart dialogs' read. A member with no such capability, and any OTHER failure of the read, keep their sentence and their Retry. Proven by the real run on a second deployment whose catalog holds no `oats.bb` (`container/real/parts/plain.mjs`): the form, the spawn, the agent on tmux, its Stop and its Retire; the kernel's answers are kept (`test/fixtures/spawn/README.md`). |
| **Model** | "Default" (nothing is passed; it says the model the kernel resolved), one of bb's own models for the harness, or **Custom…**, which opens a field for a typed model id. Spawn is held for the model in two cases, each said in two words at most, once, as the field's mark: the off button is described by it (`aria-describedby`), with no copy beside it (`model/spawn.ts` `modelCheck`, one rule with its table in `test/spawn/model.test.ts`). **Required**: the person chose a harness that is not the soul's own (the one the kernel resolves when none is chosen: kept from that preview, or asked once where a harness was picked before the soul) and the kernel resolves no model for it (the soul's model is another harness's); the column then names the harness alone, and the field reads "Choose a model…" with no "Default" in its list: there is no default, and none is promised. While bb's list of models for the harness is being read, Spawn is off with "Reading…". A list bb has not given after 10 seconds reads as not read (Spawn goes on the kernel's answer, as where bb gives no list), and the rule is read on it if it answers later: a call of bb's that never settles does not hold the form. **Pick provider**: the model the spawn would send (picked or typed, else the one the kernel resolved from the soul) is a bare id that several of the models bb lists for the harness serve; exactly those are the ones offered, and they are the ids the bb session provider's own refusal names at the launch (the provider says the same there). Which listed models serve an id is ONE function, `model/served.ts` `served` (read by this form; written for the Restart dialog too), and it is the provider's own resolution: a model's bare id is its id minus the provider bb routes it by (so "openrouter/openai/gpt-6" has the bare id "openai/gpt-6", and "gpt-6" is served by nothing there), and a model bb lists for pi with no provider serves nothing. (That bb's list, as the plugin reads it through the SDK, names each pi model's provider was shown on the real kernel by the pi run of the Restart dialog's change, which lands after this one and keeps the step: a bare id is armed there by its provider, `echo` of `mock/echo`, and a nested one, `nested/echo2` of `mock/nested/echo2`, where its tail `echo2` is not. Where a row names none, nothing is held for it.) For a harness whose models are not resolved by provider (Claude Code) nothing is held for the list: the provider checks a model for pi alone. `test/model/served.contract.test.ts` runs one table through the provider's `piModelVerdict` (`oats-package/capabilities/oats-bb/lib/pi-model.mjs`) and through `served`, and fails on any difference. It is not held for an id that holds a slash (where bb's list is not whole such an id may be a held-back model's exact id, and the provider lets it go), nor while bb's list is not read or holds nothing: the kernel's answer then stands. One limit: for a minute after pi's configuration changed the provider does not refuse two listed models, and the form, which has the list alone, still asks for the provider. **That no listed model serves the id is not the form's to judge** ("Not found" is not said): bb's list leaves out models a thread still starts on (an id that ends in a date, a list pi's own configuration narrows, a list older than pi's configuration), and the form must never hold an agent the provider would start. Such a model is armed, the preview passes (a planned launch carries no model at this kernel), and the provider judges it at the launch: it refuses the spawn (`E_BACKEND_LAUNCH_ARG`: "pi has no model …", rolled back, nothing left behind), and the form says the kernel's whole message once under "The agent was not spawned", marks no field, holds nothing, and is editable again; or, where it cannot check the model, it lets the launch go with a warning that this kernel does not carry to the form: nothing is said, and the agent then starts, or its thread fails at its start and the form says it did not start. The soul's own harness with no model declared is not held: bb starts it on its own default, and the column says so. |
| **Relationship** | Independent, Child of, Sibling of or Parent of, then the choice of the instance ("Choose an instance…", with no label over it): one of the roster's, by its name as words with its soul. Nothing under it repeats the choice. |
| **Name · optional** | exactly what is typed, in lower case. Empty, the kernel numbers the agent (the column's Name row says so). A name that cannot be used says its fault under the field, and nothing else stands under it. |

**What will be created** stands beside the fields, and on a phone between the fields and the
buttons, so that it is read before the press. It is the kernel's own preview (`oats spawn …
--preview --json`) of exactly the values on screen, in a person's words, one fact under the other.
IN VIEW are the rows a person decides on: the name, where it works (the work mode, the branch and
its base), the harness and the model, the access it runs with ("full mode: no sandbox": said here,
in view of the button, and nowhere else on the form) and who it is started under. Under the
column's ONE fold, **Details**, closed: the home, the soul, the machine, where the harness came
from, that its session is a bb thread, the team it joins, what
sets up its work tree, the core capabilities and the capabilities. Nothing is defaulted in silence:
each line is read from the kernel's answer (the machine from the roster), and a line the answer
does not carry is not drawn. It is read again 0.4 s after the last change; meanwhile the last
facts stay, marked "Updating…" ("Reading…" before the first), and an answer for values
that are no longer on screen is never drawn. A warning is drawn only where the kernel gives one,
as a warning. A path or a branch breaks after "/" and "-", never inside a word. The form reads
`spawnPlan`, which never answers the kernel's preview whole: the host entry answers these facts
and the decision's revision (`contract/spawn.ts` `spawnFacts`, `model/spawn.ts` `formFacts`). A
preview that is no decision a spawn could apply (a launch with a problem, checks that did not
finish, a backend that is not installed) is a refusal there, with the kernel's code.

**Spawn** is held to what the screen shows:

- It is off until the preview of the values on screen is drawn. Beside it stands only "Reading…",
  while something is read. Every other hold is said once, where it is: the field that is empty
  (its placeholder) or marked (the button is described by that mark), the column's refusal, the
  roster's notice ("Acts are off."). The same holds for its key. With no soul chosen, or a value
  that cannot be asked, the column is not drawn: no heading stands over nothing.
- It applies the decision that preview showed (its revision goes with the call), so a spawn is
  refused if the decision changes before the press: a decision that moved is refused by the kernel,
  nothing is created, the preview that was on screen can no longer be pressed, and the column is
  read again and says so.
- On the press the button reads "Spawning…" and is held, with every field: one press makes one
  agent, however often the button or the key is pressed meanwhile. When the kernel answers the
  form says "Created <name>", stays held, and opens the new agent's thread; "Created <name>." is
  also told through bb's own toaster (`notify`, `app/ui/notify.ts`), with "Open <name>": it stays
  when the thread opens, and reaches a person who left the form while it spawned (a failure is
  told there the same way, and stays until dismissed).
- "Created" is said once the new thread is past its start in bb, not when the kernel answers: the
  kernel says "launched" before bb has started the thread, and a thread can fail at its start (a
  model the harness cannot resolve). So the form stays busy ("Spawning…") until bb's own status of
  the thread is no longer "starting" or "pending", for 10 s at most (`startOutcome`,
  app/outside/threads.ts: `sdk.threads.get`, then the rule of "A thread that failed at its start").
  Where the thread failed at its start the result is **<Name> did not start**, in the failed tone,
  with bb's own reason under Details and one button, **Open** (the agent's own page, whose Start
  offers the harness and the model); the form stays held (an instance exists) and its submit is
  not drawn (the result has nothing that is off: its title, Details, Open, and Close), nothing navigates,
  and nothing says "Created". A person who left the form is told the same by a notification that
  stays, with Open. Nothing is said of the model: the form does not guess. A thread still starting
  after 10 s, and one bb cannot answer for, are "Created" as before (the agent's row then says
  "Failed" by the same rule if it failed).
- After a press that did not answer "created", the form goes by what is KNOWN
  (`model/spawn.ts` `SpawnOutcome`). **Refused**, with the values free again, only where something
  says nothing was created: a refusal of the kernel's that the tables name, whose rollback the
  kernel finished, or a call that never reached the kernel. Where the kernel marks that it could
  not confirm what is left (its rollback is incomplete), part of the instance may still be there
  whatever the code: the form stays held, says so, and the kernel's message under Details names
  what to clean up. It is read from the kernel's own marker, `error.details.unconfirmed: true`,
  never from the words of its message: the envelope keeps the marker beside the code and the
  message (`kernel/envelope.ts`, `KernelError.unconfirmed`; nothing else of an error's `details`
  passes, and a `details.unconfirmed` that is not the literal `true` is no marker), and the
  server's refusal carries it to the app as the refusal's one issue (`server/core.ts` `refusal`,
  `contract/shared.ts` `isUnconfirmed`). **Created**, where the kernel says an instance exists whose start did not
  finish, or the spawn went through and named no thread: the form stays held, says so, and sends
  the person to the sidebar; this is read before the marker, which the kernel also sets on an
  instance it kept (`E_SPAWN_INCOMPLETE`). **Unknown** for everything else (the kernel's "could not confirm", a
  time limit, an `oats`, a machine or a server that ended without an answer or with one the plugin
  cannot read, a code nobody classed): rollback is never inferred. There the fields stay held and
  the one act is **Check result** (held like the acts while OATS cannot be read): it asks again under the same idempotency key, so the kernel
  replays the spawn it made or makes the one it did not, never a second.
- A refusal leads with a person's words (the Desktop's, `model/spawn.ts` `spawnProblem`); the
  kernel's code and its own message are under Details; the values are kept. A sentence names only a
  control the form has.
- A spawn goes on when its page is left: the form, opened again meanwhile, has its
  button off and reading "Spawning…", and starts no second one.

While OATS cannot be read the form is held like the acts: the roster's own notice (with the age of
what is shown and "Acts are off."), the fields and Spawn off with no second reason beside the
button, and nothing asked of the kernel.

Mod+Enter spawns from any field (⌘ on a Mac, Ctrl elsewhere), as in the Desktop's dialog; no hint
of it is drawn (the button carries it for a screen reader); Enter alone spawns nothing. The Desktop's Mod+1 to Mod+7, which go to a
field, are not built: in a browser tab the browser keeps Ctrl or ⌘ with a digit for its own tabs,
and a hint for a chord that does not fire would mislead. Tab walks the fields in the form's order.

The soul, the harness, the model and the instance are each a field that opens a list
(`app/spawn/Choice.tsx`: the WAI-ARIA combobox that only selects, in the shared look of a field;
opening it moves the page no further than it takes to show the whole list): the form's own for
now, offered to `app/ui` afterwards.

A relation names its anchor with `--relation <kind> --relative-to <instance> --relative-root <agents
root>`: the root is the anchor's home, as the roster's row names it, without its
`<agent>/instances/<instance>` (the kernel's status names no agents root on a row, and derives it
from the home the same way); a home of another shape passes none.

A spawn of a bb thread is `--backend bb --yolo`, bb's full mode with no sandbox: the form's column
says so in its Access row ("full mode: no sandbox"), with no control. A spawn that is not a bb thread
(a deployment with no bb session provider) names no mode,
and the column says only what the kernel's preview decided
([How it is built](#how-it-is-built)).

The live checks show the form in flight and count the spawns the kernel was asked for; they take no
image of the created agent's thread, because their `oats` is a fake that makes no agent (the thread
it names is one of the fixture's). The created state is shown by the unit tests and by the real
run, whose image is the new agent's own thread, new in the roster under its parent.

A soul's page has ONE button, **New agent**, which opens this form with that soul chosen (the
earlier short form that stood there, a name, a task and Preview, is gone).

Not in the form yet (a later change), by the Desktop's rows: where to run, on another machine
(D-242, D-263: the agent runs on the machine that holds the deployment, which the preview names);
teams to join (D-245); a name suggested from the task (D-247); Run in background (D-248); the
developer settings: work area, launch configuration, messaging identity (D-249 to D-253); the
session backend as a choice (D-254: it is always a bb thread, and the preview says so); a wake-up
at spawn (D-255, D-264); the Launch prompts of the preview (D-256; what sets up the work tree is
shown); "Changed: press Spawn again" (D-257: Spawn is off while the values on screen have no
preview, so a press is never for other values); the keys to a field (D-258); "Show its row" for a
spawn in flight (D-259); a failed spawn kept with Reopen (D-262); the draft kept (D-265).

## The Workspace page

Four pages: **Souls**, **Capabilities**, **Teams**, **Machines** (the Desktop's order; Souls and
Capabilities with their count in the tab). Where bb's own thread list stays (the default) they are
the sub-navigation of the top tab **Setup**; with `threadList` on they are four tabs of the
plugin's one strip, after Automations and Agents. Where the plugin draws the sidebar's thread list they are ONE row of its block,
**Workspace**, as the Desktop has it. A tab is a route of its own (`/plugins/oats/souls`, …: a link to a
tab, or to a soul, holds); `/plugins/oats/workspace` opens the first of the four that is shown. The setting
`pages` names the tabs that are shown (all by default); the Workspace route is there while one of the four is. It
was four pages, hidden by default until their text and layout met the standard: they were audited
row by row against it and against the Desktop, and built by the ruling on that audit (25 Nov 2026).

Rules of every tab: **no sentence** in the ordinary state (none of the Desktop's explaining
paragraphs came over: the tabs carry the counts; "About capabilities" is the one fold that
explains); a description is **one line** in a list, cut at a word with "…" (`OneLine`,
`app/workspace/Workspace.tsx`: the words that fit are measured), whole in the line's title and on
the thing's own page; a list of twelve or more has a search field; an empty list is two words
("No souls."), and while a search narrows a list its tab says "3 of 22"; Left and Right on the
strip go from tab to tab (each tab's page takes the focus on its own tab, so the keys go on);
while a tab is read it says "Reading…"; a read that failed is a notice in a
person's words with Retry, the kernel's or the host's message under its Details; what a tab draws
of the roster (counts of agents, a soul's agents) stands under the roster's one notice while OATS
cannot be read. Nothing on these tabs acts on the workspace yet (a team's and a machine's acts,
a capability's and a team's own page, and three more reads follow in their own change).

- **Souls.** The souls in groups by where they come from ("workspace", a member repository's
  name, a package with its version), a heading only where it tells groups apart. A row: the soul's
  own name (its key is the row's title), one line of what it does, how many of its agents RUN
  (a dot and "2 running"; nothing where none does), "Can't spawn" where a spawn would be refused.
- **A soul's page** (`/plugins/oats/souls/<key>`) opens over the list, at every width, with
  "← Souls": its key; **New agent** (off, with "Can't spawn here", for a soul that cannot be
  spawned); its group's word ("workspace", "oats.okf 6.2.0"); what it does, whole; **Harness ·
  model** (the harness by the New agent form's name for it) and **Teams** (the default first); its
  **Capabilities** as rows, the ones that fill a core place first and tagged "core", each with why
  the soul has it (the kernel's word: "workspace", "soul"); its **Agents** as the roster says them
  (the state as a mark and its word, the reason after it, the tmux mark; a row opens the agent's
  thread or its own page; one whose thread bb does not list has its acts on the row); and under
  the page's one **Details**, where it is defined (the repository and commit, the soul's file)
  where its harness was chosen (the New agent form's words for it, and the file) and why it cannot
  be spawned. An agent behind a result says "Reading…" in its state's place, its acts off. New
  agent is held wherever the roster is not the one just read. A soul the kernel could not resolve has no Capabilities section:
  the kernel answers no list for it, which is "not known", never "none".
- **Capabilities.** **Core**: Knowledge, Messaging, Tasks, each with every capability of that
  place or "none" (no Core part where the kernel's answer says nothing of places). Then each capability: its id, "core" and "repo only" where they hold, "by <source>",
  one line of what it does.
- **Teams.** Each team: its label, "Default team", how many of this deployment's agents are on it,
  what it is for; under its Details its address on the messaging provider, who may join (and whose
  default it is, where it is not the deployment's: both from each soul's teams as the kernel
  resolved them, `oats souls`; the workspace's rules for it are the kernel's to read), where it
  is declared. A team with no address yet says "No address yet"; where it is the default team it
  is a notice first, since nothing can be spawned until it has one, and the Teams tab has a mark
  (both decided on the kernel's code for it, `team-unmapped`; the notice waits while the roster's
  own notice stands: one notice on a screen). The workspace's teams and this
  computer's own stand under a heading each only where both are there. "Which teams each soul may
  join" is one fold.
- **Machines.** One list: this computer first, by its name, with its agents; then each machine
  OATS has registered, by its name; its id, ssh host and the workspace's folder under its Details.
  No check is run.

What the kernel answers and the tabs read is in `kernel/workspace.ts` (`oats souls`, `oats
capabilities`, `oats teams`, `oats server list`); a kernel that answers less draws less (no Core
part, no "by", no groups), never a guess.

## Automations

**Automations** (`/plugins/oats/automations`; by default its list is the Automations section of the Agents page, "The Agents page" above, and this page is what a row there opens; with `threadList` on it is a tab of its own, with the list below) shows OATS's
own schedules and triggers: the ones this deployment holds and the ones the workspace's members
share through Git. They are the kernel's (`oats schedule …`, `oats trigger …`): the plugin is a
front for them and never uses bb's own automations. The page is the OATS Desktop's Automations
page, in its words.

- **Two tabs, Schedules and Triggers**, each with its count. A list groups its rows by where they
  run, because the first question is what the machine that holds the deployment does: **Runs on
  <machine>** (by bb's name for it, since the browser that draws the page may be anywhere; the
  Desktop's "this computer" stands only while bb gives no name), **Needs attention here** (wrong account here, not trusted here, an invalid or unreadable definition) and
  **Runs elsewhere**. All / Workspace / Local filters by where the definition lives; the search
  reads the id, the soul, the task or wake message, the summary, the host and the account.
- **A row** says its name and where it is from, its summary (or the first line of its prompt, in
  italics), its soul, when it runs in words, where it runs and as whom, and its last and next run.
  A last run that failed is marked as a failure, one whose launch is not known as a warning, each
  with its word. A next run whose time has passed reads "Was due <age>", and while the host
  scheduler is off no row is drawn as one that runs: the group is "Set to run on <machine>", the
  mark is muted and "Scheduler off" stands where the next run would be.
  The kernel places every row (`runsHere`, `reason`, `enabledHere`); the plugin reads those facts
  and derives none.
- **A row's page** shows what it sends, whole (the prompt, the wake message, the command's argv,
  the operation), when it runs or what it watches, what it spawns, its recent runs or fires on
  that machine, what is wrong with it, its run state, where it runs and where it comes from, as
  cards of equal width; a schedule whose agent is woken again has a **Recurring wake-up** card.
  What is wrong (an invalid or unreadable definition, a source check that failed, an unknown run
  state, a failed poll) is one sentence in a person's words, with the kernel's own message, code
  and field under **Details**. A run that did not happen says why in the kernel's words. **Open file** previews the definition from
  the machine that holds the deployment, or opens its web page for a member with no clone here. A schedule's or a trigger's Prompt and a wake's message are
  the one exception to the display filter: they are drawn whole, as the Desktop draws them (their
  lines, blank lines and indentation kept, nothing withheld, nothing cut), because they are the
  definition a person or their workspace wrote and the page is there to read it. Only a character
  that is not text (a control, a bidi override, a zero-width space) is drawn as U+FFFD, so a
  definition from a shared repository cannot reorder or hide what the page shows.
- **A trigger's page** reads `oats trigger status`: what is live, what fired, what waits, the last
  poll and the last error. For a trigger on a capability's source, the trigger file's parameters
  and the source's own words (what it skipped, what OATS refused, its refusal) are shown as quoted
  text under whose text it is, never as a link or as one of the plugin's sentences. **Open
  capability** opens the Capabilities page when that page lists the source's capability once.
- **The header** says the host scheduler's state ("Scheduler on · checked … · up to N at once", or
  "Scheduler off"); when it is off and something here would run, a banner says nothing runs until
  it is enabled.
- **The sidebar's row** carries a red dot, announced "Automations, a run failed", while a
  schedule's last run is launch failed or invalid.

The lists are read together and kept beside the roster read they were made with: whatever makes
the server read OATS again (an event of the deployment, an act, Retry, the poll) renews them, and
the app asks again every 30 s while the page shows them (once a minute for the sidebar's mark
alone), since a run that fails writes no event the server watches. A trigger's state is read when its page opens, for an id the
current list names. An OATS that does not list the feature `automations` (before 0.29) is not
asked: the page says which OATS it needs. Where the setting `reports` names a capability, its run
reports are read with the lists ("Run reports", below).

**Acting on a row** goes through the kernel's own verbs, for a row the current list names:

- **The switch** (and Turn off here / Turn on here in the row's ⋯ menu) turns a row on or off on
  that machine: a local item's own switch, a workspace item's entry in this host's opt-outs.
- **Run now** (a schedule that runs here) says what the run did in words: Agent launched, Launch
  failed with the kernel's reason, Launch state unknown. **Check run state** asks the kernel about
  a run whose state is unknown.
- **Test** runs nothing and says whether the row would run here, who `gh` acts as, and what would
  fire now, with what is held and why. Its answer is on the row's page, so Test from the list's
  menu opens that page. For a trigger on a capability's source it first says what will run and
  with which parameters; only **Run test** runs that source's command, once, and only while the
  trigger is what the confirmation showed (a change of its source or parameters, Back or another
  row's page withdraws it).
- **Edit summary** (a local item) and **Delete…** (a local schedule, after a confirmation); a
  workspace item is changed and removed in its repository.
- **Enable scheduler**, where the scheduler is off: a confirmation says what it installs on this
  computer (the timer of `oats schedule host install`, for the account bb's machine runs as)
  before it does.

One act runs at a time. While it runs the page says so in words where its answer will be
("Running daily-review…"); the answer, a test's result and a confirmation take the focus when they
arrive, which brings them into view at any width. Where a row's page is one column (a phone, a
narrow panel) they come first, right under the buttons; from bb's wide layout up they lead the
second column. The lists are read again after every act. While
a list is one that could not be read again its rows stay, with their acts held (what each row is now
is not known) and the notice saying so; Open and Open file stay. An act
is refused before any process starts for an id the list does not name; the kernel's own refusal is
shown in a person's words with its code after.

### Run reports

The kernel says that a run was launched, never what it did, for whom, or whether it worked. A
workspace can have a capability that keeps that record. The setting `reports` names that
capability's command namespace, and Automations then shows its **run reports** beside the kernel's
own facts. The plugin knows the contract below and no capability; this is version 1 of it.

**The read.** With the lists (the same read, cache and cadence; a third answer beside `schedule`
and `trigger`, called `reports`), the host runs in the deployment directory, through the runner of
every other read (its own process group, the read's 20 s, the same reading of JSON), exactly:

```sh
oats <namespace> runs --json --limit 200
```

`<namespace>` is the setting, with the spaces around it dropped. It must match
`^[a-z][a-z0-9-]{0,40}$` (so it is one argv element and never an option) and must not be a command
of the kernel's own (`schedule`, `retire`, `spawn`, …: `KERNEL_COMMANDS` in
`contract/automations.ts`). A value that is neither is answered as the plugin's own
`REPORTS_SETTING_INVALID` and starts no process. While the setting is empty the answer is
`reports: null`, no process runs, and the page is as it was before this feature. An OATS that has
no automations lists, or cannot be read, is not asked for reports either: there is no row to draw
one on.

**The answer** is one JSON object on stdout:

```json
{"ok": true, "reportsApi": 1, "runs": [
  {"runId": "20261204T094142Z-brief-writer-churn",
   "automation": {"kind": "schedule", "id": "weekly-churn-brief", "qualifiedId": "acme/weekly-churn-brief"},
   "owner": {"name": "Jonathan"},
   "instance": "brief-writer-churn",
   "startedAt": "2026-12-04T09:41:42.000Z", "endedAt": "2026-12-04T09:49:00.000Z",
   "outcome": "ok", "summary": "Brief posted: 12 accounts at risk.",
   "waiting": null}
], "problems": []}
```

| Field | Is |
|---|---|
| `ok`, `reportsApi` | `true` and `1`. Anything else is no answer of this version |
| `runs[].runId` | the run's id: a text. A run without one is skipped |
| `runs[].automation` | the schedule or trigger that started the run: `kind` (`schedule` or `trigger`), `id`, `qualifiedId`. `null` for a run a person started by hand |
| `runs[].owner` | `{name}`: the person the run was for, or `null` |
| `runs[].instance` | the agent's instance name, or `null` |
| `runs[].startedAt` | when the run started, a time. A run without one is skipped |
| `runs[].endedAt` | when it ended, or `null` while it has not |
| `runs[].outcome` | `ok`, `failed`, `blocked`, or `null`. A word this version does not name is read as `null` |
| `runs[].summary` | what the run did, in the agent's words, or `null` |
| `runs[].waiting` | `{since, text}` while the run waits for a person's answer, else `null` |

Keys the table does not name are tolerated anywhere and ignored (a capability may also send a
run's `events`, `task`, `host`, `home`, `soul`, a top-level `problems`, …): the host reads the
fields above and forwards nothing else, so what the page does not draw never leaves the machine.
One run the plugin cannot read never fails the others. The order of `runs` is not trusted: they
are sorted by `startedAt`, newest first, and at most 200 are kept.

**Which row a report is of.** Its `automation.qualifiedId` equals the row's id (`<member>/<id>`,
`local/<id>`); or, when `qualifiedId` holds no slash or is missing, its `automation.id` is a local
row's (`local/<id>`). A report whose `kind` is given is never a row of the other kind (a schedule
and a trigger may share an id). A report that matches no row (a run by hand, an automation that is
no longer listed) is drawn nowhere: the page makes no row for it.

**A report's state**, in this order: its `outcome` when it has one (**Done**, **Failed**,
**Blocked**); else **Needs an answer** when `waiting` is set and the run has not ended; else
**Ended without a report** when `endedAt` is set; else **Running**.

**What is drawn.**

- **In a list**, a row with at least one report has one more line under its name: for whom ("For
  Jonathan"), the last report's state with its age ("Done · 2 h ago": the age of its end; of a run
  that waits, since it waits; else of its start), and its summary in one line (whole in its title
  and on the row's page; a run that waits and has no summary says what it asks). Failed, Blocked
  and Ended without a report are marked the way a failed last run is, Needs an answer as a
  warning, each with its word; Done and Running are not marked.
- **On a row's page**, one more card, **Reports**: the row's latest 20, newest first, each with
  when it started, its state, for whom, the instance's name and the summary whole; a run that
  waits says what it asks. With no report for the row: "No reports yet."
- **Reports that could not be read** (a missing or another `reportsApi`, `ok` that is not true, an
  answer that is not JSON, no answer within the read's time, the kernel's refusal, a setting that
  is no namespace) are ONE quiet notice above the list or the row's page, "Run reports could not be
  read" (or "The Run reports setting names no capability"), with the code after its words and the
  message under Details. It has no Retry of its own: Refresh reads the lists and the reports
  together. The lists, their acts and the sidebar's mark are exactly as without reports; reports
  that were read before stay on the rows, and the notice says they are the last read.
- **The sidebar's red dot** is as it was: the kernel's facts alone. A report adds no act.

Every text of a report (the owner's name, the summary, what a run asks, the instance) is an
agent's: the host makes each one display line through the display filter ("Text from OATS or an
agent") before it leaves the machine, and the page draws it as text, never as a link or markup.

`test/fixtures/automations/reports-runs.json` is an answer written to this contract (the fixtures'
README says what it holds); the fake `oats` answers it for any namespace (its verb `<ns> runs`).

Not there yet: creating and editing a schedule (its own change). Two of the Desktop's ways into
the page wait for a product decision and are not built: its ⌘3 / Ctrl+3 shortcut and its palette
entry (bb takes both from a plugin command registered with a default shortcut).

`test/fixtures/automations/` holds what the real kernel printed for every command the feature
runs, and `record/` there makes the recording again (its README says what was arranged).

## The act log

Every ACT the plugin asks of the kernel is written to bb's log of the plugin (bb's own logger: the
plugin's lines stand beside bb's, with bb's level and time before them): one line when the kernel
is asked, one when it ends, and one where the plugin HELD the act before it asked. It answers "what
did this bb do to that agent, and when" after the fact (a stop nobody remembers pressing; "I
pressed Stop and nothing happened").

An act is a verb that changes something: `start`, `restart`, `stopApply`, `retireApply`, `spawn`,
and the automations' `automationEnable`, `scheduleRun`, `automationDescribe`, `scheduleRemove`,
`scheduleReconcile`, `schedulerEnable`; and a trigger's TEST that RUNS its source's command on the
machine (`automationTest` on a confirmed press: an act by its argument). A read, a preview, a plan
and a test that runs nothing are not logged (the roster is read every few seconds). Nor is the
terminal of an agent on tmux: `terminalCommand` answers the viewer's command and bb's own terminal
runs it, so the plugin asks the kernel for nothing that changes; it is GUARDED like an act (refused
while OATS cannot be read), which is a rule of who may ask, not of what is logged.

The line is a contract: one act, one line, `key=value` separated by one space, in this order
(`server/act-log.ts`):

```
oats act <verb> asked <subject> caller=<c> host=<h> at=<iso> n=<k>
oats act <verb> ended <subject> caller=<c> host=<h> at=<iso> n=<k> result=ok ms=<n> [homes=<ok>/<all>] [made=<instance>]
oats act <verb> ended <subject> caller=<c> host=<h> at=<iso> n=<k> result=INCOMPLETE ms=<n> [homes=<ok>/<all>] [code=<CODE>]
oats act <verb> ended <subject> caller=<c> host=<h> at=<iso> n=<k> result=DEFERRED ms=<n> homes=<ok>/<all>
oats act <verb> ended <subject> caller=<c> host=<h> at=<iso> n=<k> result=<CODE> ms=<n>
oats act <verb> held <subject> caller=<c> host=<h> at=<iso> n=<k> result=HELD:<code> why=<word>
```

- `<subject>`: `instance=<name>`; for a spawn `soul=<soul> name=<the name asked, or ->`; for an
  automation `automation=<kind>:<id>` (the row's own id once it was found: the one the kernel is
  asked with); for the scheduler `scheduler=-`.
- `caller`: what bb says of who asked: `plugin:<id>` (another plugin), or `client`: EVERYTHING
  else: the app's window, the `bb` CLI, an agent that calls bb, bb itself. bb tells those apart no
  further: `caller=client` does not say that a person pressed it. **bb has no person to name**: a
  bb is one person's, and it gives a plugin no user.
- `host`: bb's id of the machine the act was SENT to: the same on an act's two lines, whatever the
  server reads meanwhile. `-` on a hold: no machine was asked.
- `at`: the plugin server's clock, UTC.
- `n`: the act's number in this run of the plugin's server: the lines of one act carry the same
  number, so two acts on one agent at the same time are told apart. It starts again with each run
  of the server. An `asked` with no `ended` under its number: the server ended while the act ran.
- `asked` means SENT to the machine that runs `oats`.
- `result`, of an act that was sent: `ok`; `INCOMPLETE`; `DEFERRED`; or a CODE. THE RULE for the
  first three: **the line never says more than the window says of the same answer**: an answer the
  window words as not done, not yet, failed or unknown is never `ok` ("I pressed Stop and nothing
  happened" never reads as a success). Act by act (`server/act-log.ts` `outcomeOf`):

  | act | the kernel's answer | `result` |
  |---|---|---|
  | `start`, `restart` | it started (a start that resumed nothing started fresh) | `ok` |
  | `stopApply` | every home its receipt names does not run after it (stopped, or idle already) | `ok homes=n/n` |
  | `stopApply` | a home still runs or was busy; the receipt is not ok; or it names no home | `INCOMPLETE homes=k/n` |
  | `retireApply` | the home is gone, nothing left, every child stopped | `ok homes=n+1/n+1` |
  | `retireApply` | accepted, finishes in the background | `DEFERRED homes=k/n+1` |
  | `retireApply` | the home is still there, something is left undone, or a child did not stop | `INCOMPLETE homes=k/n+1` |
  | `spawn` | a new agent | `ok made=<instance>` |
  | `automationEnable`, `automationDescribe`, `scheduleRemove` | done | `ok` |
  | `scheduleRun` | a run that launched an agent, or delivered its wake (`launched`, `active`, `running`, `delivered`) | `ok made=<the run's instance>` |
  | `scheduleRun` | no run, or any other outcome (launch failed, unknown, skipped, stopped, ended, …) | `INCOMPLETE code=<the run's code, where it has one>` |
  | `scheduleReconcile` | the run's state is still unknown | `INCOMPLETE` |
  | `scheduleReconcile` | a state, or none said ("checked") | `ok` |
  | `schedulerEnable` | the timer is installed, active, and not said to be unregistered for this deployment (a kernel that does not say is not held against it) | `ok` |
  | `schedulerEnable` | it is not installed, not active, or not registered here | `INCOMPLETE` |
  | `automationTest` (one that runs its source) | the test is ok, and its source's poll is ok or not named | `ok` |
  | `automationTest` (one that runs its source) | the test, or the poll, says not ok | `INCOMPLETE` |

  (Stricter than the window in one row, on purpose: a run that was skipped, stopped or ended
  reads "done" in the window and `INCOMPLETE` here: the log says whether what was ASKED happened.
  The retire row "a child did not stop" is an answer OATS 0.70.5 does not give: it refuses the
  whole retire then, `E_CHILDREN_RUNNING`, which the line carries as the code; the row holds for a
  kernel that answers such a receipt, and the window words it the same way: retired, not done.)
- A CODE: one that starts `E_` is the kernel's refusal (never its sentence). Any other is the
  plugin's own: `INVALID_INPUT`, `OATS_NOT_FOUND`: no `oats` ran (the host entry refused what was
  asked; the binary is not there). Every other (`OATS_TIMEOUT`, `OATS_ABORTED`, `OATS_FAILED`,
  `OATS_NOT_JSON`, `OATS_BAD_ANSWER`, `HOST_UNREACHABLE`, …): the act was sent and its outcome is
  NOT KNOWN: the command may have run: look at the agent. `FAILED`: it ended with no code.
- `homes`: of a stop, the homes its receipt says do not run after it (stopped by it, OR idle
  already: a stop of an agent that was idle reads `ok homes=1/1`), of those it names; of a retire,
  the children the same way and the retired agent with them, counted as done only once its home is
  gone. `made`: the instance a spawn made or a schedule's run launched. `code`: the kernel's code
  on a run that did not launch. `ms`: how long the kernel took, from the moment the act was sent.
- `HELD:<code>`: the kernel was NOT asked. `<code>` is `invalid` (the plugin's guard refused what
  was asked), the CODE of a read the act rests on, which was refused (the kernel's, or the plugin's
  own where OATS was not reached), `error` (the guard itself failed), or the code of an act that
  could not be sent. `why` is ONE word of a closed list, never
  a message (a refusal's message quotes what a caller sent and may hold a path: it is the window's,
  not the log's):

  | `why` | the hold |
  |---|---|
  | `agent-not-in-roster` | the agent, or a spawn's relative, is not one the roster names now |
  | `harness-not-declared` | a harness the bb session provider does not declare |
  | `resume-not-tmux` | a resume asked of a home that is not on tmux, or with a harness or a model |
  | `choice-not-bb` | a harness or a model chosen for a home that is not on bb |
  | `soul-not-listed` | a spawn's soul that `oats souls` does not list |
  | `spawn-input` | what a spawn names (its model) that is refused before any process |
  | `key-reused` | a spawn's key that belongs to another spawn |
  | `row-gone` | an automation's row that the list does not hold |
  | `no-source` | a test asked to run a source the trigger has none of |
  | `read-refused` | a read the act rests on was refused (the roster, a row's list, the provider, a spawn's decision): `HELD:<its code>` says which |
  | `machine-not-reached` | the act could not be sent: no machine, no deployment |
  | `cancelled-before-sent` | the act's call was cancelled before it left (its caller was gone; the plugin was ending) |
  | `fault` | the guard itself failed, with no refusal |
  | `refused` | a refusal of the plugin's that names no word |

  A button that is OFF in the window (while the roster is stale, or "Reading…") asks the server
  nothing: there is no line for a press that could not be made.
- `asked` and `ok` are written at bb's level `info`; `INCOMPLETE`, `DEFERRED`, a refusal and a hold
  at `warn`. A line that cannot be written never changes an act: the act goes on, and the fault is
  told to the server process's error stream.

WHERE the lines are: bb writes what a plugin logs in two places under its data directory:
`plugins/oats/logs/plugin.log` (the plugin's own file: JSON lines `{"ts","level","message"}`, every
level, written before the act goes on; it holds the plugin's other lines too, and bb rotates it at
5 MB keeping one older file), and bb's server log `logs/server.N.log` (the same message after
`[plugin:oats] `, at bb's own log level: `info` and above by default, written a moment later). To
read what bb did to an agent: `grep 'oats act' plugins/oats/logs/plugin.log | grep 'instance=<name> '`.

**A line carries no path and no sentence in ANY field:** `why` is a word of the closed list, and a
CODE is letters, digits and `_` alone. What never goes in: a spawn's opening instruction, a description's text, a message, a path, the
kernel's sentence, the plugin's own refusal's message, a secret. Every value is one word: whatever is not a letter, a digit or one of
`._:/@-` becomes `_`, cut at 120 characters; and a CODE (a result, a hold's code, a run's code) is
letters, digits and `_` alone (`-` for an empty one), whatever a kernel prints as its code.

No act can go round it: `core.act` (`server/core.ts`) is the only way a verb that changes something
reaches the kernel (`core.call` refuses one, in its types and when it runs), and every verb of the
host's contract is a read (marked `experimental_retryable`), an act, or named with why it is
neither (`NOT_ACTS`), or an act by its argument (`ACTS_BY_ARGUMENT`): a new verb fails
`test/server/act-log.test.ts` until it is one of them. (A verb that changes something and is
marked `experimental_retryable` by mistake is a read to every test: the mark is the contract's word.) A value a caller sent (an id, a name) is
never written as it came: it is one token of the line (above), so it cannot forge a line or a
result.

## How it is built

| File | Runs in | Does |
|---|---|---|
| `host.ts` (`bb.host`), `host/` | bb's host daemon, on the machine that holds the homes | runs `oats`, and watches the deployment's event log; nothing else |
| `server.ts` (`bb.server`), `server/` | bb's server process | the settings, the RPC handlers, one cached snapshot for all clients, the realtime invalidation |
| `app.tsx` (`bb.app`), `app/` | the web UI | the slots |
| `contract/` | shared | the RPC contract (app to server), the host contract (server to host), the realtime channel |
| `kernel/` | the host entry and tests | one function per `oats` command: the argv, and the answer read with a schema into the plugin's types |
| `model/` | the app and tests | pure functions from the agents and bb's threads to what each slot draws |

`kernel/` and `model/` import neither bb nor React.

### One module per feature

The plugin's features are `roster` (the sidebar's tree and the thread's header row), `home`,
`spawn` (the New agent form), `workspace` (the Workspace page and its four tabs), `lifecycle` (stop, start, restart,
retire), `automations`, `panel` (the instance panel), `board` (an agent's questions and facts), `terminal` (a tmux agent's terminal in bb's own Terminal tab; no slot: its button is on the panel's page), `mail` (an agent's incoming mail, read-only: one view, mounted by the panel, with no slot of its own) and `outside` (what is said when something
happened to an agent outside OATS; no slot, no read and no `oats` verb of its own). Each has one module, or one directory, in
every layer, and the entry of a layer only composes them:

| Layer | A feature's own | Composed by | Shared by all |
|---|---|---|---|
| contract | `contract/<feature>.ts`: its schemas, `rpc` (app to server) and `host` (server to host) | `contract/index.ts` | `contract/shared.ts` |
| server | `server/<feature>.ts`: `handlers(core)`, one per verb of its `rpc` | `server.ts` | `server/core.ts` |
| host | `host/<feature>.ts`: `handlers(core)`, one per verb of its `host` | `host.ts` | `host/core.ts` |
| kernel | `kernel/<feature>.ts` (and `kernel/<feature>-*.ts`): `verbs(oats)`, the argv and the parser of each command | `kernel/index.ts` | `kernel/runner.ts`, `run.ts`, `envelope.ts`, `input.ts`, `result.ts`, `task-file.ts` |
| app | `app/<feature>/`: its components, and `register(app)` in its `index` where it registers a slot (`app/outside` has none) | `app.tsx` | `app/ui.tsx`, `app/ui/`, `app/oats.ts`, `app/store.ts`, `app/format.ts`, `app/keys.ts` |
| model | `model/<feature>.ts` for types and pure functions of its own | | `model/types.ts`, `model/view.ts`, `model/text.ts` |
| unit tests | `test/<feature>/`, with `handlers.ts`: the slot tests' default answer of each of its RPC verbs | `test/helpers/render.ts` | `test/helpers/`, `test/support/` |
| fixtures | `test/fixtures/<feature>/`, with `verbs.json`: each `oats` verb the fake answers, and its file | `container/fake-oats.mjs` | |
| live checks | `container/scenes/<feature>.mjs` | `container/live-ui.mjs` | `container/` |
| real run | `container/real/parts/<feature>.mjs` | `container/real/scenario.mjs` | `container/real/` |

A change to a feature touches its own modules only. A new verb is one entry in the feature's
`contract/<feature>.ts`, its handler in `server/<feature>.ts`, and for a host verb its handler in
`host/<feature>.ts` and its command in `kernel/<feature>.ts`: the entries (`contract/index.ts`,
`server.ts`, `host.ts`, `kernel/index.ts`, `app.tsx`, `test/helpers/render.ts`) change only when a
feature is added, by one line each. The host contract stays a closed list (`hostVerbs` in
`contract/index.ts`): the server never sends a command, a flag or a path.

What the features share, beyond the entries:

- **One status read.** The server runs one `oats status --json` for everybody and keeps the
  kernel's own rows beside the snapshot. A feature that draws more of a row than `Agent` holds
  (`model/types.ts`, pinned) asks `core.rowOf(instance)` or `core.rowsOf()` in its
  `server/<feature>.ts` and reads with a schema of its own what the kernel printed: the
  instance's `row`, its `agent` group's row (the soul's, without the instances) and the roster's
  `root`, each with the snapshot's `at`. A raw row holds everything the kernel printed (settings of
  capabilities, paths): a feature picks the fields it draws with its schema and answers those to the
  app, never a row whole (bb's API has no login). Nobody starts a second status process. The server publishes `oats/changed` when
  anything the kernel printed changes, a field outside `Agent` included.
- **One read of the kernel's version.** `core.versionOf()` answers `oats version --json`
  (`version`, `desktopApi`, `features`, and `apis`: each `<name>Api` number), read once for every feature and client and reused like a
  page's answer. A feature that depends on a kernel feature asks there.
- **One state in words.** `agentStatus(agent, thread, now)` (`app/roster/status.ts`) answers the
  state, its word and how long the agent has waited. It is the one function for every place that
  says a state in words: the sidebar's rows, the line under a thread's header and the home's card
  read it (the instance panel has the Desktop's own words for its header). `claimOf(agent)`
  (`model/view.ts`) is the one gate for whether an agent's claim is shown, the Desktop's with one
  difference the comment there states: the sidebar, the thread's row and the instance panel all
  read it, so they say Needs you, and show the claim, together.
- **One tab on a thread.** bb gives the plugin one fixed tab on a thread, the home's. A feature
  with a view of one agent (the instance panel) names its component with `setAgentTab`
  (`app/home/agent-tab.ts`) in its `register`: the tab shows it on that agent's thread, and the home
  on every other, and while the roster cannot be read it keeps the view of the agent it showed there.
  `setAgentPage(open)` names how to open one agent's own page (by instance): the thread row's "Instance panel"
  button opens it at the phone's width, and an agent with no bb thread opens it from its row in the sidebar and from its soul's page.
  `openSoul(navigate, key)` (`app/workspace/pages.ts`) opens one soul's page.
- **Whether a page is shown** (the setting `pages`). A page's `navPanel` component is
  `shownPage("<id>", Page)` (`app/workspace/pages.ts`): it draws the page where the release shows
  it, the "not shown" line where it does not, and nothing while bb is still reading the settings.
  A place that links to a page asks `usePageShown("<id>")` (or `usePagesShown()` for several) and
  draws plain text, or nothing, where the page is not shown. A feature tests both cases: a slot
  rendered with no settings stands for every page shown (`test/helpers/render.ts`), and a test
  of a deployment that shows the home alone names `settings: { pages: "home" }` (the release's
  default, the home and the Workspace page's four tabs, is `model/pages.ts` `DEFAULT_PAGES`).
- **"New agent".** The form's feature names how to open it, once, in its `register`:
  `setNewAgent((navigate, target) => …)`, where `target.soul` is a soul's key to start with. Every
  "New agent" then opens it through `openNewAgent`; until a feature names one it opens the Souls
  tab where that tab is shown (the souls, to pick one from), and is absent where it is not.
- **A row in the sidebar's block.** A feature with a page of its own lists it under Workspace
  with `addPageLink({ path, title, useMark })` (`app/workspace/pages.ts`) in its `register`;
  `useMark` is a hook that answers a label while the row needs a look, drawn as a dot.
- **A server test of a feature's verbs** starts the whole backend with `startBackend()`
  (`test/support/backend.ts`): bb's fake plugin host, the real host entry, the fake `oats`.

### The patterns: one component each

Every screen of every feature is drawn with the components of `app/ui.tsx` (the UX standard,
section 3); a feature draws no other of its own, and asks for what one lacks. Their words are the
Desktop's (`app/ui/words.ts`; `WORDS.md` holds each word that differs, and why).

| For | Component | What it holds |
|---|---|---|
| something to open and read ("Details", "Paths", a row of a list that opens) | `Disclosure` | closed until pressed; its summary one word, or a row behind its mark, as high as a control |
| a kernel's own word in a sentence | `Code` | a code, a flag, a file's name, filtered |
| a state | `State`, `StateMark` | pass the `state`, not a word: the mark AND the word (`STATE` in `app/ui/words.ts`; the screens that are not on the patterns yet still print `agentStatus().word` and `Dot`, the older `STATE_WORD`, until the roster's piece moves them); the Desktop's "!" for an agent that waits; a mark that stands alone carries the accessible name |
| where an agent is | `StatusLine` | the state, how long it has waited, the question or the reason, the act that applies |
| a state that is not an agent's | `Toned` | a dot (ok, warn, bad, muted) AND its words |
| a fact | `Facts`, `Fact` | `label · value`, the label muted, the value whole; a fact with no value is left out; `LINK` is a link's look |
| a titled block of a page | `Section` | its heading, with a count where it lists things |
| failed, stale, not configured, cannot show | `Notice` | a title in a person's words, sentences, the age of what is still shown, the code after the words, the acts that help; under its one fold (Details) the kernel's message, or several texts in order (what to do, the code and the message) |
| nothing to list; a read in flight | `Empty`, `Loading` | a sentence (or a title alone) and the act that fills it; "Reading…", announced |
| content read earlier | `Stale` | its age, why the unsafe acts are held, a re-read in flight |
| an act on an agent | `Confirm` | the act and the agent in the title, what the act does (the lifecycle dialogs: one consequence line under no heading, and their own one Details; a dialog that is not cut to one line: what will happen, what is kept), the button named for the act, the act in progress and its result in the same dialog (done, refused, or not confirmed); while the kernel is asked, the line of the place that asks ("Checking instance…"); it shows no plan that is another agent's |
| what happened | `Result` | done, failed or not known, in words, with the code after and the next step |
| what happened, once the person has moved on | `notify` | a result or a failure through bb's own toaster (`sonner`, which bb shims for plugins: a type-only devDependency at bb's version, no Toaster of the plugin's), with "Open <agent>"; a failure stays until dismissed; `notified()` is what a slot test reads |
| a form | `Field`, `INPUT`, `DisabledReason` | the label (with "· optional"), a hint, the refusal; why a button is off |
| tabs, a filter, a search, a switch, a row's menu, a copy | `Tabs`, `Segmented`, `SearchField`, `Switch`, `Menu`, `CopyButton` | the WAI-ARIA pattern of each, with its keys |
| the rest | `Button`, `Card`, `Chip`, `Heading`, `Page`, `Modal`, `Mark`, `Lines` | `Modal` takes the focus (on `data-autofocus`), keeps it, and returns it to what opened it, or where `returnFocus` says |

A control is 32 px high, and 44 px at bb's compact width (`TARGET`).

### Text from OATS or an agent

Everything the plugin draws that OATS or an agent wrote (a name, a description, a message, a
refusal) goes through one display filter, `app/ui/text.ts` (its functions are in `model/text.ts`): the OATS Desktop's
(`packages/client/display-text.mjs`). Control characters and line breaks never reach the screen (a
character that is not text is drawn as U+FFFD), a line is cut at 2048 characters, and a text that
looks like a secret or a URL with credentials is drawn as `[withheld]`, whole. `shown(text)` is
one display line; `refusalLines(text)`, which `Lines` of `app/ui.tsx` draws, keeps a
refusal's code and gives each line of the kernel's message a line of its own. The filter is for
display only: what goes back to OATS (an instance, a soul, a revision) is what the kernel gave.
One named exception: `shownBlock(text)` draws a person's own definition text whole, in one block
that keeps its lines (a schedule's or a trigger's Prompt and Wake message, as the Desktop draws
them, and nothing else): no cut, nothing withheld, and only what is no text replaced by U+FFFD.

- **Why the host entry runs `oats`.** Only it sees the user's login-shell PATH, and only it can
  target the machine that holds the homes.
- **Children.** bb reaps no child of a plugin on reload or stop. Every `oats` runs in its own
  process group with the call's abort signal; on an abort, a timeout, the worker's lifecycle signal
  and in `dispose`, the group gets SIGTERM, then SIGKILL after a grace (`kernel/run.ts`). What an
  `oats` that finished by itself left running is the kernel's and is left alone.
- **Inputs are untrusted.** bb's API has no login, so any client of the server can call the
  plugin's RPC. No RPC takes a path, a flag or a command. A soul must be one `oats souls` lists; a
  name must match `^[a-z0-9][a-z0-9-]{0,62}$` and is one argv element; a harness must be one the bb
  session provider declares; a model is one line that cannot be read as an option; a relation is
  one of three words and an instance of the current snapshot, whose agents root the server takes
  from the roster and never from the caller; a task travels as a 0600
  file in the host worker's temporary directory, removed when the call ends; an instance must be in
  the current snapshot, and its home is the one the kernel named. The plugin adds no power a caller
  of bb's own API lacks.
- **A spawn on bb runs in bb's full mode, always.** Every spawn of a bb thread the plugin makes, the preview and the
  apply alike, is `oats spawn <soul> --backend bb --yolo`: bb's full mode, with no sandbox between
  the agent and the account bb runs as. The bb session provider launches in no other mode, so a
  spawn that named none would depend on the host having a full-mode default launch configuration
  and be refused without one (`E_BACKEND_SANDBOXED_MODE`). There is no tick box: the New agent
  form says it in one line ("Runs in bb's full mode: no sandbox."). Chosen by Joan on 2026-11-21
  ("Silent, always full"). A spawn that is NOT a bb thread (a
  deployment with no bb session provider) names no mode at all: `--yolo` is never passed for it, and
  nothing on the form says "no sandbox" unless the kernel's own preview decided so. Start and Restart name no mode: they keep the home's recorded choice,
  and a home spawned elsewhere without full mode is refused there by the kernel, shown unchanged.
- **An agent on tmux starts, restarts and comes back from bb.** Start and Restart are offered for
  an agent on tmux as for one on bb (its page, the panel): a stopped one starts plainly, a
  running one restarts, and neither opens a thread: the result says where the agent runs, with
  the command that attaches (the instance panel's words). Start of an agent on tmux whose session was LOST (the
  kernel's row at the dialog's check: backend `tmux`, `sessionEnd: "lost"`) is `oats session start
  --resume`: the harness's own last conversation, where a plain start begins fresh on its task.
  The dialog says what it tries and offers no harness or model (the kernel takes none beside
  `--resume`); the plain start stays as a choice that is off. The result says what the kernel
  answered (`resume`): back in its last conversation, started fresh and why, or back and waiting
  in its terminal, with the command that attaches. An agent on tmux has no bb thread: none is
  waited for and none opens. The app sends `resume: true` only from that dialog; the server
  refuses it for a home that is not on tmux and never turns a resume into another start; whether
  the session is still lost is the kernel's to say (`E_RESUME_NOT_LOST`: the dialog goes back to
  its check). A lost agent on bb is unchanged (a new thread; the carry-on line). No harness or
  model is offered for an agent on tmux, by a resume, a plain start or a restart: the only
  harness list and model suggestions the dialog has are the bb session provider's, which say
  nothing of a tmux home, so the kernel starts it with the launch its home recorded. The
  sentences of a resume are this plugin's own (the Desktop resumes without a screen; WORDS.md).
- **Restart does not stop what it cannot start.** The kernel's `session restart` stops the running
  session BEFORE the provider judges the MODEL it was asked for: a restart the
  provider then refuses leaves the agent stopped, its thread archived and nothing started
  (recorded on OATS 0.70.5 for a model pi does not have; a kernel gap). A refused start or spawn
  harms nothing, so only the RESTART dialog holds, for an agent on bb, by one rule
  (`model/restart-model.ts`, its table in `test/model/restart-model.test.ts`; which listed models
  serve an id is the plugin's one function, `model/served.ts`, which the New agent form reads too
  and `test/model/served.contract.test.ts` holds against the provider's own check): the model left
  blank is the agent's own and is sent as before; a model the person CHANGED arms Restart only
  when bb's list for the harness the restart would run on has been read and serves that id
  exactly once, by the bb session provider's own rule for a pi model (its `piModelVerdict`): the
  model listed under exactly that id, else the one model whose BARE id it is (its id minus the
  provider bb routes it by; a bare id may itself hold a slash, so nothing is matched by what an id
  ends in, and a model bb lists for pi with no provider serves nothing). For a harness whose list
  names no providers (Claude Code's bare ids) a changed model is armed only if listed whole.
  Otherwise it is held, the word said once, as the Model field's mark (the off button is described
  by it, `aria-describedby`, with no copy beside it): "Not found" (no listed
  model serves it; and where bb gives no list, an empty one, none within ten seconds, or a list
  the provider's own check cannot read, a model whose id does not begin with its provider among
  them: nothing can be shown to start, a listed model included), "Pick provider" (several serve it: the field then offers only those),
  "Required" (the harness was changed and no model picked). While the list is read the button is
  off with no word. A harness CHANGED to one whose bb provider is not ready on this machine is NOT
  held: the kernel runs the provider's readiness check before the stop and refuses with nothing
  stopped (`E_BACKEND_NOT_READY`, recorded on OATS 0.70.5: the agent still runs), so the dialog's
  ordinary refusal is the answer; that check is handed no model, which is why a bad model still
  stops first. "Shown to start" rests on bb's list as the app reads it (bb may serve one it kept): a model removed
  from pi since is still listed, and the provider then judges. THE HOLD IS THE APP'S: the plugin's server
  cannot read bb's model list (only the app's SDK can), so a caller past
  the app (the plugin's rpc by hand) still reaches the kernel. An agent on tmux has no harness
  and no model field, and the server refuses both for it: the trap cannot be reached there.
- **A start begins a new conversation.** A Start, and a Restart, always make a NEW bb thread; the
  launch stops and archives the one the agent had (the bb session provider's
  `oats-package/capabilities/oats-bb/lib/launch.mjs`). The Start
  dialog says so before the act, in its one line ("Starts a new conversation."; Restart says it
  under Details), and the result opens the new thread. Where the last conversation stays is no
  line of the dialog, so bb is not asked for it. For an agent that was cut off the Start
  and the Restart dialog say first that a message in its thread carries its conversation on, with a button to
  that thread; the act stays possible. Cut off is two facts, both read: the kernel's row says the
  agent does not run and that no operator stopped it (a session lost with the host or with its
  harness: `running: false`, `sessionEnd: "lost"`; or a thread at rest with no harness loaded:
  `running: false` with a runtime state that is not `stopped`), and bb has its thread in the sidebar (whatever bb says of its last turn: the one reading, `messageResumes`, `model/rest.ts`). An operator's stop never
  gets the line. Whether it is drawn is decided once, when the check answers: the launch archives
  the old thread while it runs.
- **Spawn.** The kernel takes an idempotency key only with the decision it confirms
  (`--expect-decision`), so Spawn applies exactly the decision a preview answered, with the key:
  the one the form showed (its revision comes with the call), else the one the server reads right
  before the apply; asked again with the same key, it replays the same spawn. A spawn or a retire that runs
  capability hooks can take minutes: if the client stops waiting, the act still finishes and the
  tree shows it.
- **Freshness: two roads.** What OATS itself records of ONE agent, a waiting claim set or
  cleared and a stop, reaches the screen by that agent's EVENTS; everything else (a start or a
  restart, a new or a retired agent, Failed, Unreachable, a tmux agent working or idle) by the
  status read, which also confirms what the events showed.
  **The events' road** (`server/core.ts`, "between two status reads"; `model/events.ts`). The
  watch's `changed` signal names the files of the event log that changed
  (`<agent>--<instance>.jsonl`, eight at most in one signal), and waits 75 ms (500 ms at most)
  before it tells. For each file that is ONE agent of the snapshot the server runs `oats instance
  events <instance> --home <abs> --since <the snapshot's read> --limit 50 --json` (about a tenth of
  a status read), moves that agent's row to what the answer says, and publishes: the claim from
  the answer's own `waitingOnYou` and `waitingClaims` (set only where `oats status` itself would
  name one; cleared only when the answer is whole, knows its incarnation and no producer's claim
  waits), and a stop from the newest lifecycle row the kernel wrote in this incarnation since the
  snapshot's read. Nothing else is moved: a start names no thread, and is the status read's.
  Every answer is ranked by when its read STARTED: an events answer older than the snapshot's
  status read is dropped; a status answer older than a patch keeps the patch over it; the first
  status read that started after is the truth, whole. An events read that fails, times out (5 s),
  answers a shape the plugin does not know, or is for no one agent of the snapshot changes
  nothing, and the status read carries the change. One events read per agent at a time and two
  for all agents together; the others wait in line, and a line of more than eight is dropped
  (the status read carries them). A stop by the host's own shutdown is written as any stop, so
  for the moment until the status read answers it reads "Stopped" without "session lost". The
  server says each patch and each drop in its log at debug level (the agent, what changed, the
  read's time). In the real run a claim set and a claim cleared were on the screen 344 and 277 ms
  after the kernel recorded them (OATS 0.70.5, in the run's container); by the status read alone
  they took 0.9 to 2.0 s there (seven runs). (A stop's number does not say the road by itself: the
  kernel's row says stopped from the start of the stop, seconds before it writes the "stopped"
  event the delay is counted from, so a status read under way can hold it by itself: 0.3 to
  1.4 s by the status read alone. The real run says of each change which road
  showed it, or that it cannot tell: `container/real/README.md`.)
  **The status read's road.** The server keeps one snapshot (`oats status --json`). It rereads on the host
  entry's `changed` signal (a watch on `<deployment>/.agents/events`, where the kernel appends one
  line per spawn, launch, stop, retire and waiting claim, set or cleared), after each of the
  plugin's own acts, on bb's thread created and deleted events, and every 15 s while a client
  watches the snapshot: never two reads at once, a pause between two reads of 1 s or of the time
  the last one took to answer, whichever is longer (after a read that failed, 1 s), 20 s limit. A status that hangs is ended at its limit before the
  next starts: under any burst of events one `oats status` is alive at a time. ONE read is at once: a
  read asked for while another is in flight (a change that read may not have seen) starts with no
  pause when that one ends, if it answered within 2 s (`FOLLOW_UP_WITHIN_MS`, `server/core.ts`), and
  only once: a change during that second read waits the pause again. So a change that lands in the
  FIRST read of such a pair is on screen after about two reads: 2.1 to 3.04 s on the pilot's host,
  where one `oats status` took 1.05 to 1.52 s under load (2026-11-23; with the pause it was 3.3 to
  4.3 s), so at its slow end still at the 3 s, not under it. A change that lands in the SECOND read
  (the clear after a set, the second event of one act) still waits that read, the pause and the
  next, as before: no read is later than it was, the worst case is not shorter, the common one is.
  The cost is in a sustained burst: a kernel that answers in t spends 2t of every
  2t + max(1 s, t) on status (63 % at 0.85 s, 67 % from 1 s to 2 s); a kernel slower than 2 s keeps
  the pause after every read and spends at most half its time on status (the first spec's "never
  within 5 s of the last" gave way to this). The server says in its log, at debug level, which rule
  each read asked for mid-read took. Each
  reread that differs publishes `oats/changed`, and the app refetches. One reread is published
  also when it says nothing new: the one a stop, a start, a restart or a retire asks for as it
  ends (`rereadAfterAct`), because the window holds "Reading…" over the agent until it has a
  roster read after the act's end (`app/roster/reading.tsx`): the app reads the snapshot again on
  `oats/changed` and takes the new roster's `at`, also when nothing else in it differs. A read's
  start and an act's end are ONE strictly increasing stamp of the server (`stamp()`), so the two
  are never the same instant. A window that LOADS while
  the server reads a change is given the roster from before it (the server answers from its
  cache at once) and hears the change published while that first answer is still on its way: the
  app then reads once more when the first answer is here (`app/store.ts` `useRead`), so the window
  never keeps the roster from before the change. (bb does not start again a read that has no
  answer yet; before this the event was taken as served, and the window showed the old roster
  until another agent changed.) A harness that exits by
  itself writes no event: the 15 s poll carries it. The watch dies with the host worker; it is
  asserted again at every start of the plugin's service, after a worker exit, and after any read
  that finds it gone.

## `experimental_*` names used (SDK 0.6.157)

The one list to check at a bb upgrade.

Backend and contracts: `experimental_defineHostEntry`, `experimental_signals`,
`experimental_retryable`, `context.experimental_paths.tempDir`, `context.experimental_watch`,
`context.experimental_emitSignal`, `bb.hosts.experimental_client`, `host.experimental_onSignal`,
`host.experimental_onWorkerExit`, `experimental_PluginRpcRefusal`,
`bb.rpc.experimental_whileWatched`, the RPC handler context's `experimental_signal`.

Backend tests: `experimental_createHostEntryHarness` (`experimental_call`,
`experimental_getSignals`, `experimental_dispose`, `experimental_paths`, `experimental_watch`),
`createFakePluginHost`'s `experimental_callHostRpc`, `experimental_hostRpcCalls`,
`experimental_emitHostSignal`, `experimental_watchRpc`.

App, slots: `experimental_threadList` (only with the setting `threadList` on), `experimental_threadHeaderRow`, `experimental_tab` (a fixed
thread tab, with `useVisible`: on an agent's thread only, by default), `experimental_threadAction`, `experimental_appOverlay` (draws the dialogs of Stop,
Start, Restart and Retire, which a thread action has no place
to draw), and on `navPanel`:
`experimental_useBadge`, `experimental_hideFromNavigation`.

App, hooks and components: `experimental_Icon` (one glyph of bb's own set drawn in the plugin's
rows: "Terminal", named "tmux", for an agent on tmux; `app/ui/tmux.tsx` looks once whether bb's
set holds it, and draws the word "tmux" where it does not), `experimental_useSidebarThreads`, `experimental_useRpcQuery` (the
watched reads), `experimental_useAppPanel` (`openTab`), `experimental_useTabVisible`,
`experimental_usePluginId`,
`experimental_ThreadActionsContextMenu`, `experimental_ThreadStatusGlyph`,
`experimental_resolveThreadStatus`, `useBbNavigate().experimental_openFilePreview` (Automations'
Open file: a file of the machine that holds the deployment, in bb's own preview),
`useBbNavigate().experimental_openTerminal` (a tmux agent's Terminal: if bb removes it the tab
is never shown, the terminal made for it is closed again, and the page says "Terminal did not
open."; the command to copy stays).

App tests: `renderSlot`'s `experimental_panel`, and its `inspection.experimental_panelCalls`.

Not experimental, but bb's to change: the strings of bb's thread action groups and their order
(`app/lifecycle/index.tsx` `OATS_GROUP`, "3_oats": a group of the plugin's own, which stands
between bb's "2_organize" and its "3_settings" and "4_lifecycle" by the SDK's string order), the thread rows' `data-sidebar-thread-shortcut-target` and
`data-sidebar-thread-id` attributes, the settings route `/settings/plugins/<plugin id>` (the
"Choose a machine" link), the icon names (each feature's `ICON`; `app.tsx` says how to check one), and bb's compact breakpoint
`(max-width: 767px)` (`app/roster/IdentityRow.tsx`).

## Developing

Everything runs in a container (`--cpus 2 --memory 6g`, no mounts, no Docker socket, no host home;
bb sovereign: no account, `BB_TELEMETRY=false`, loopback). Never `npm install` on the host.

From the repository's root (the scripts find the plugin by their own place, so any directory works):

```sh
plugin/container/ci.sh            # the image, the installs, typecheck, unit tests, build, live tests, the real run
plugin/container/ci.sh unit       # typecheck, unit tests and the build
plugin/container/ci.sh live       # the live tests only (bb-app, the plugin installed, a fake oats)
plugin/container/ci.sh real       # the real run only (bb-app, OATS from npm, the bb session provider)
plugin/container/ci.sh pi         # the pi run only: a pi agent launched from the New agent form (container/real/pi/README.md)
```

`plugin/container/README.md` says what each script does and how to keep a container for a session
of work. The unit tests run `kernel/`, `host.ts` and `server.ts` against a fake `oats`
(`container/fake-oats.mjs`) that prints the recorded answers in `test/fixtures/`; the live tests
run bb-app at the pinned version with the plugin installed from the checkout and the same fake.
CI runs the same three stages, as jobs side by side (`ci.sh unit`, `ci.sh live` once per theme, `ci.sh real`),
and the pi run as one more (`ci.sh pi`):
`.github/workflows/plugin.yml`.

The fake is checked against the real thing by a run of its own: `plugin/container/real/run.sh`
puts bb-app, a real OATS kernel, the bb session provider and Claude Code on a mock model in one
container, drives the plugin through its RPC (spawn, stop, start, restart, retire, and the
refusals), and records what the kernel printed; `test/fixtures/README.md` says which fixtures are
those recordings, and at which versions. It is the last stage of `ci.sh`, and a job of its own in CI
(`plugin/container/real/README.md`).

The bb version the tests run is the repository's pin: the one line of `bb-version` at the
repository's root where that file exists, else `devDependencies["bb-app"]` in `package.json`. The
two are kept equal, and `engines.bb` contains it.

`contract/`, `model/types.ts` and `test/fixtures/roster/status.json` and `threads.json` are pinned by
the spec: a change to them is agreed with the spec's author first.
