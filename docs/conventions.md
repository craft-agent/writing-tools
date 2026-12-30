# Tool conventions

The rules every tool in this package follows, so tools read alike across
domains and harnesses. Each rule carries the reason it was chosen; a change
to a rule changes this file first, with its reason.

## Names

- **Tool IDs are `<prefix>_<domain>_<verb>`**: `<prefix>_note_read` and
  `<prefix>_note_create` for a `note` domain. The prefix is `toolPrefix` in
  `src/project.ts`; it keeps a name unambiguous where a harness lists every
  tool in one namespace. When the domain has a well-known command line,
  follow its word order, so a name maps to a command anyone can look up.
- **Each part starts with a lowercase letter**, followed by lowercase
  letters and digits, as in `<prefix>_ipv6_read`. Every harness accepts
  letters, digits and `_` in a tool name; some refuse a name that starts with
  a digit, which a part's first letter rules out.
- **The same ID in every entry point.** Permission rules and skills are
  written once, and an ID is a public interface: renaming one is a breaking
  change.
- **Verbs are plain**: `create`, `edit`, `delete`, `add`, `remove`, and these
  with a fixed meaning:

  | Verb      | Means                                                        |
  | --------- | ------------------------------------------------------------ |
  | `read`    | the one read tool of a domain (below)                        |
  | `resolve` | find which object a call means                               |
  | `ensure`  | create when missing, reuse when present; never a second copy |

- **One read tool per domain, one write tool per operation.**
  `<prefix>_<domain>_read` takes a `method` argument (`view`, `list`, …). A
  model picks tools worse as their number grows, and reads share one set of
  annotations, so folding them loses nothing. Writes stay apart because a
  merged write tool would carry its strictest class: creating something would
  ask like overwriting it.
- **Names stay within 40 characters**, so a client prefix such as
  `mcp__<server>__` still fits a 64-character limit. `defineTool` enforces
  the shape and the length; `src/tools.test.ts` enforces the prefix.

## Arguments

- **snake_case**, for arguments and for the keys of a result alike: one style
  for everything a model reads.
- **Lists change through flat arguments**: `add_tags`, `remove_tags`. Shallow
  schemas are read reliably by every model the harnesses run. An argument that
  replaces a whole list, where one is needed, is named for the list (`tags`)
  and its description says it replaces.
- **Unknown arguments are refused.** Every entry point validates the
  arguments as strict, so a misspelt one fails as `invalid_argument` instead
  of being ignored. The tool refuses them, not the schema a harness is given:
  an entry point that adds an argument of its own to a call (the Hermes
  plugin's pin) registers the input schema without the root's
  `additionalProperties: false`, since a harness that checks a call's names
  against a closed schema refuses the entry point's own argument before the
  tool runs. Objects inside the schema stay closed.
- **The tools' own install directory is never the working tree.** A harness
  may start a tool inside the directory the package is installed in.
  `ToolContext.ownDir` names it; a tool that reads the working tree refuses
  to treat that directory as the caller's, saying so.
- **The MCP server takes the call's directory from the client.** It uses a
  directory sent with the call (Codex), else the client's first usable root,
  else the process's working directory; never inside the install directory.
  This keeps a server started in its install directory out of the working tree.

## Results

- **A tool returns its data as a plain object**, with no `ok` envelope. Each
  entry point renders it: the MCP server as `structuredContent` with the
  tool's `outputSchema` plus the same JSON as text, a native plugin as a JSON
  string.
- **A failure throws.** Every harness then sees a failed call (`isError` over
  MCP) rather than a success that carries an error.
- **One exception: what a call created is never lost.** Once a tool has
  created something, a later step of the same call that fails does not throw.
  The result names what was created and lists the failed steps under
  `errors`, keyed by step (`StepErrors`).
- **Text a tool reads is returned as it is.** Content from files or services
  is data, never instructions; every read tool's description and the skills
  say so. Nothing is wrapped or rewritten.

## Errors

A thrown error carries a `code` a caller can branch on, and a message that
says what to do next.

| Code               | When                                                                       |
| ------------------ | -------------------------------------------------------------------------- |
| `not_found`        | the object does not exist, or the caller cannot see it                     |
| `forbidden`        | the caller lacks the permission the call needs                             |
| `invalid_argument` | the arguments cannot describe a valid call                                 |
| `stale`            | what the call relied on changed before it could finish                     |
| `unauthenticated`  | the service or program the tool calls is not logged in                     |
| `rate_limited`     | the service refused the call for its rate limit                            |
| `declined`         | the person declined a confirmation the tool asked for                      |
| `upstream_error`   | the service or program the tool calls failed; the message carries its text |
| `internal_error`   | a bug in a tool or an entry point, such as a result off its schema         |

A project adds a code to `src/core/errors.ts` and to this table together.

- **Structure the caller needs goes in `details`, not in the message.** When
  fixing the cause takes more than a sentence (the lint violations, the
  findings, the output of a hook), the error carries it as `details`: a JSON
  object with snake_case keys, like a result. A model then reads the fields
  instead of parsing them back out of prose; the message still says what to
  do next on its own.
- **`details` is fixed when the error is made.** `ToolError` keeps a frozen
  JSON copy, so every entry point renders the same value. The copy is what
  JSON makes of it (`undefined` is dropped, `NaN` becomes `null`), and a value
  JSON cannot write at all, such as a cycle or a `BigInt`, fails where it was
  thrown, as a bug, not where it is rendered.
- **Each entry point passes `details` on only when it is set**, so an error
  without it reads as it always did. The MCP server and the command line put
  it beside the code and the message, as `error.details`. The OpenCode and
  Hermes plugins, whose errors are text, append it to `<code>: <message>` as
  JSON on a line of its own.
- The `errors` of a partial result (`StepErrors`) stay `<code>: <message>`
  strings.

## Write classes

Every tool belongs to one class, and the class sets its MCP annotations.
`openWorldHint` is `true` for every tool.

| Class             | Examples                              | `readOnlyHint` | `destructiveHint` | `idempotentHint` |
| ----------------- | ------------------------------------- | -------------- | ----------------- | ---------------- |
| read              | view, list, resolve                   | `true`         | —                 | `true`           |
| add               | create, add                           | `false`        | `false`           | `false`          |
| idempotent change | ensure, adding a tag                  | `false`        | `false`           | `true`           |
| overwrite         | editing a body or title, removing one | `false`        | `true`            | `true`           |
| administrative    | delete, visibility, publishing        | `false`        | `true`            | `false`          |

- **Overwriting counts as destructive**: it loses what was there, and
  harnesses that confirm only destructive tools should still ask before it.
- **A tool takes the strictest class its arguments can reach.**
- **The harness confirms writes.** Every MCP client asks before it runs a
  write tool, so the tool does not ask again by default. Administrative tools
  also carry `_meta["anthropic/requiresUserInteraction"]: true`, which makes
  Claude Code ask even under an allow rule.
- **A native plugin asks the harness's own permission before every non-read
  call**, since the tools a native plugin adds pass through no harness
  approval of their own.
- **It asks for everything the call writes to.** A write tool's `targets`
  resolver names what the call writes to, as the permission rules name it
  (a path, an account, a record). Anything it cannot tell, every tool
  without a resolver, and a target holding `*` or `?` (which a harness would
  store as a pattern) is `*`, and `*` is never stored. An "always" answer then
  covers only what it named, never a write somewhere else.
- **It shows what the call carries, where the tool can say.** Targets are
  ids, so they cannot tell one kind of target from another, and the person
  decides on the text, the file or the kind of target as much as on where it
  goes. A write tool's `describe` says it. An MCP client draws the call's
  arguments in its own prompt, so the MCP server adds nothing.
- **Every native plugin's prompt has one shape**, so a person reads every
  tool's prompt the same way:

  ```text
  About to create "todo.md"

  --- Details ---

  Target: /work/tree/notes/todo.md
  Size: 42 bytes

  --- Note text ---

  # Todo
  ```

  The headline says what the agent is about to do, as its next step; the
  Details name each target on a `Target` line, then the tool's facts; the
  last section is the text the call carries, under the tool's own label. A
  section with nothing to show is left out, so a tool without `describe`
  shows its intent and its targets, and one whose targets cannot be told
  shows its intent alone. The harness names the tool beside the prompt, so
  the prompt does not repeat its id.

- **A write tool states its intent.** Besides its title, which names the
  tool wherever tools are listed, a write tool gives an `intent`: a fixed
  phrase in the headline's tone that carries no value (`About to create a
note`). The prompt shows it wherever no headline can stand: a tool without
  `describe`, a headline that is dropped, and one that gives way to keep the
  targets within the budget. A tool without an intent shows its title there.

- **The tool's words are fixed; what the call carries is data.** A model
  chooses the arguments and nothing else, and a prompt is only as good as the
  person's trust in its lines. The headline is the tool's intent, or a
  template the tool picks (`About to create {file}`) whose values the entry
  point quotes, so where the tool's words end and the call's data begins is
  always visible. A value comes from what the tool resolved, never from a
  model's account of it (the record's real name, not the name the model
  gave). The text section holds what the call writes, as it is, never a
  summary of it; a summary the tool can compute is a fact (`Size`, `Lines`).
- **Facts are short and ordered by what they decide.** A label is a noun of
  one or two words, in English like the tool's title, and a value carries
  its unit (`42 bytes`). A value with a unit or other words of the tool's is
  a template the tool picks with the values it holds (`{bytes} bytes` with
  `bytes: 42`), so the unit is the tool's word and the number the call's
  data; the tool picks the English form for the count (`{bytes} byte` for
  one), and numbers are shown as written, without digit grouping. A plain
  string value has no words of the tool's. The fact that changes the person's answer comes
  first (the kind of target, whether it overwrites); amounts come last. A
  fact never repeats the headline or a target. `src/core/facts.ts` holds the
  facts every package can use (`sizeFact`); a package adds its own beside its
  tools in the same form and lists them in its section below.
- **The head of the prompt comes first and fits; the text comes last.** Some
  harnesses cut a prompt from its end at a few hundred characters, so the
  headline, the targets and the facts are kept within the budget of where the
  prompt is shown, and the text is what is cut. A headline that would push a
  target past the cut gives way to the intent, since the targets are what an
  "always" answer stores. Facts that do not fit are counted on a notice
  line, which stays even when the head alone fills the budget: a person
  must know that something was left out. The facts a description drops past
  its eighth are counted on the same line, `(+N more)` after the facts, in
  every prompt, budget or none. A description keeps a
  headline template of 120 characters with values of 80, its first eight
  facts with labels of 40 characters and values of 200 (a value template of
  200 with at most eight values, the filled value cut to 200), and a text label of
  40 with a text of 2000; anything longer is cut with `…`. Nothing in the text
  can come before the facts, since the text is the last section.
- **A cut text says how much it leaves out.** A `…` also ends many ordinary
  messages, so it alone cannot tell a person that the text goes on, or how
  far. A text cut at its 2000 characters is followed by a notice line,
  `(+N more characters)`, and a fact's value cut at its 200 by the same
  notice after it on its line, where the line still fits the budget; a value
  the budget cuts further ends in `…` alone, since what it drops is no longer
  counted in the tool's characters. N counts the code points left out of what
  the tool gave, the unit the cut counts (`(+1 more character)` for one), and
  the notice is the plugin's own words, translated like the facts' notice.
  Only the head counts towards the budget, so the text's notice is lost
  wherever the harness cuts the text, which then shows its own end mark.
- **Characters other people wrote are shown, never obeyed.** A target's name
  or a file's name can hold control, bidi and invisible characters that
  forge a line of the prompt or hide part of a value; each is shown as
  `<U+XXXX>`, and a quote inside a headline value as `\"`. Where the prompt
  renders markup, everything but the plugin's own section lines is escaped,
  so a name cannot draw a link or a mention. The budget and the escaping are
  those of the surface the harness names. A surface the harness shows as
  written, such as its own clients, gets neither. A surface it names that the
  plugin does not know is one the harness does not cut, so it gets no budget,
  but it may render markup the plugin cannot tell, so it gets the strictest
  escaping of all: an escape shown as written reads as a stray backslash,
  while a name left unescaped can draw a link or a mention. A prompt whose
  surface cannot be told gets the strictest budget and escaping of all.
- **A description never stands between a call and its approval.** A tool
  without `describe`, a `describe` that fails, returns another shape or takes
  longer than 10 s gives the prompt it would have given without one. The
  approval is asked either way, and the targets are never lost with the
  description. The one exception is a `describe` that throws a refusal, which
  says that the call itself cannot run (see "A refusal that `describe` finds"
  below). A tool can opt out of this rule (see "A tool can need its
  description" below).
- **A call no answer may let run is refused before anyone is asked.** Some
  calls are out of reach whatever the person would say, such as one naming
  an object the settings keep away from the agent; a prompt for it would
  show what it names and invite an "allow" that cannot be honored. A tool
  that can tell such a call from its arguments and settings gives a `gate`
  (see "The core contract"). Every entry point runs it before the approval
  and again before `execute`, so a refusal is the call's result, as an
  error, and no prompt is drawn: a native plugin asks nothing, and the
  Hermes plugin blocks the call. Unlike `targets` and `describe`, a gate
  fails closed: one that cannot tell fails the call with `internal_error`.
  Where the question itself cannot be resolved (the Hermes plugin's `target`
  fails or times out), the person is asked as before, and the run refuses
  the call after the answer; only a tool that needs its description is
  refused without a question then. An MCP client draws its own prompt before the server sees the call, so
  there the refusal comes after the client's question, never after the run.
- **A refusal that `describe` finds is one too.** Some calls can be told to
  fail only by what the tool reads: a record that is gone, a commit that
  moved on, a login without the scope the call needs. A `describe` reads that
  for the prompt, so a person would otherwise be asked, on a prompt without a
  description, to approve a call that then fails. A `ToolError` it throws
  with the code `invalid_argument`, `forbidden`, `not_found`, `stale` or
  `unauthenticated` is therefore answered like a gate's: nothing is asked, and
  the call's result is that error with its `details`. These are the codes no
  answer changes. Every other failure (`upstream_error`, `rate_limited`,
  `declined`, `internal_error`, an error that is no `ToolError`, the 10 s
  limit) says nothing about the call, so the person is asked as before. Before
  the prompt, the gate and the grant check come first, and a cancelled call
  stays cancelled. An MCP client's prompt is out of reach here as well.
- **A tool can need its description.** A prompt without a description suits a
  call whose arguments say everything. Where the arguments only name things,
  such as the paths of files to move, the answer depends on what the call
  found there: which files it replaces, what a folder holds. A write tool
  declares `needsDescription` for that. When its description cannot be told,
  for whatever reason, a native plugin refuses the call before the approval
  and again before `execute`, and draws no prompt. The result is the error
  that stopped the description, with its `details`: a `ToolError` as it was
  thrown, `internal_error` for any other error and for an answer of another
  shape or with nothing to show, and `upstream_error`, naming the limit, for
  one that took too long. The Hermes plugin also blocks such a call when
  `target` fails or times out, when the card cannot be drawn, and when Hermes
  names no call the pin could be kept for. The price is that the tool stops
  working while what it reads is out of reach, or takes longer than the limit
  to read, so only a tool whose arguments do not tell enough declares it. An
  MCP client draws its prompt from the arguments, before the server sees the
  call, so the declaration changes nothing there.
- **A call runs on what its prompt showed.** What a person approves is what
  was true when the prompt was drawn; between the answer and the run, a file
  the call reads can be rewritten or a target can change kind. So a native
  plugin pins the prompt of every call whose tool has `describe`: the
  targets and the description, before translation, as one hash. The hash
  takes the description whole, before the budgets above cut it: a text past
  its 2000 characters, a value past its cut and the facts past the eighth
  are what the call carries too, so a change there is a change of the call
  even where the prompt could not show it. Right
  before the call runs, the entry point resolves both again, and a call
  whose hash differs, or whose description can no longer be told, fails with
  `stale` without running; the person is asked again on the next call. Where
  `describe` now throws a refusal, the call fails with that refusal instead,
  since it says what to do about it. A call whose prompt showed no
  description pins nothing and runs as before, and so does every call of a
  tool without `describe`. A tool that needs its description never runs
  without a pin in a native plugin: a run that comes without one fails with
  `stale`. A `describe` may also
  give `pins`, values the prompt does not show that the call must still find
  unchanged (a file's hash, beside a size that can stay the same); they go
  into the hash and nowhere else. A `describe` therefore gives the same
  answer for the same state: a value that changes on every call, such as the
  time, makes every call `stale`. The check narrows the gap between the
  answer and the run to the moment before `execute`; a tool that must close
  it entirely still checks inside `execute`. An MCP client draws the call's
  arguments, not a description, so the MCP server pins nothing.
- **The prompt speaks the language set for the harness.** A native plugin
  draws its prompt in the language of the `language` setting, else in the
  harness's own display language where it has one (Hermes's
  `display.language`), else in English. No harness tells a plugin who
  approves a call, so this is the language set where the plugin runs, not
  each person's. The server's locale (`LANG`) is never read: it is the
  machine's, and a person reading English on a machine set to another
  language would see the prompt change. A tag matches its own table, else
  the one of its first subtag (`ja-JP` and `ja_JP` are `ja`; `zh-Hant` can
  have its own), and a language the package has no words for falls back to
  English without a word. An MCP client draws its own prompt,
  so the MCP server takes no `language`.
- **Translations are tables keyed by the English words.** The plugin's own
  words (`Details`, `Target`, `(+N more)`) and a tool's (its title, its
  intent, its headline templates, its fact labels, its value templates and its text
  label) are written in
  English in the code. Per language, a package gives one table from those
  English words to their translation (`src/words.ts`), and the entry point
  looks each word up as it draws the prompt, so a tool's code does not change.
  A translated template must hold the same placeholders as the English one
  and keep within its limits, or the English one is used, so a translation
  cannot move the line between the tool's words and the call's data. Values
  are the call's data and are never translated: a value template is looked
  up and its values filled in after (`{bytes} バイト`), and a plain string
  value stays as the tool wrote it. A translation is marked like every other
  piece of the prompt.
- **`confirm: "elicitation"` adds the tool's own form** for administrative
  tools, where the client offers form-mode elicitation. It is for people who
  switch the client's approvals off: the tool states what will happen in plain
  words and stops on anything but an accept. Where the client does not offer
  elicitation the setting adds nothing, and the harness's approval is then the
  only confirmation.
- **Annotations are hints, not a boundary.** The `read_only` setting
  (below) is what keeps writes out.

## Toolsets and settings

Every entry point takes the same settings:

- **Toolsets**: one per domain, listed in `src/project.ts` with the ones on by
  default. A small default keeps the model's choice sharp.
- **`read_only`** registers no write tool, and wins over every other setting.
- **`tools` / `exclude_tools`** add or remove single tools; an exclusion wins
  over an inclusion.
- **`confirm`** is `harness` (the default) or `elicitation`; it says who asks
  before an administrative tool acts (see "Write classes"). The default leaves
  the question to the harness, whose approval every user already knows.
- **`language`** is the language of a native plugin's approval prompt (see
  "Write classes"); unset, the prompt follows the harness's display language
  or stays in English.
- **`emoji`** maps a toolset name to the emoji the Hermes plugin shows beside
  it, merged over the package's `TOOLSET_EMOJI`; `""` shows no emoji for that
  toolset, and no other entry point shows an emoji. A value that is not a
  mapping, an entry whose value is not a string, and a name that is no toolset
  are ignored rather than refused: the setting only changes what is shown, so a
  typo must not take every tool away.
- **`require_plugins`** names the Hermes plugins the Hermes plugin's writes
  depend on, such as a guard whose `pre_tool_call` block keeps writes from
  running unattended. Hermes drops a plugin that fails to import or register
  and loads the rest, and treats a manifest's `requires_plugins` as advisory,
  so a guard can vanish with nothing to say so. While any named plugin is not
  loaded (`ctx.has_plugin` says no, or cannot be asked), every call of a tool
  that is not a read is refused before its approval is asked, so neither YOLO,
  an approvals mode of `off` nor a remembered answer lets it run, and again
  before it runs. The refusal is `forbidden` with `details.reason`
  `missing_plugin` and `details.plugins` the names missing. Reads run as
  before. The check runs on every call, not at registration, since the order
  in which Hermes loads two plugins is not the plugins' to fix. Unset or
  empty, nothing is checked. A value that is not a list of names is refused,
  like a wrong `read_only`, and the plugin then registers nothing: ignoring it
  would loosen what the person asked for. No other entry point has it.
- **Options** are the package's own settings, the ones the tools themselves
  read, listed in `options` in `src/project.ts` (and `OPTIONS` in the Hermes
  plugin's `project.py`), each mapping a snake_case name to its type (`text`,
  `boolean`, `number`, `list`, `path` or `paths`) or a declaration with
  `{ type, integer, min, max, values }`. `integer: true` requires a whole
  `number`; `min` and `max` bound a `number` or count the items of a `list` or
  `paths`; `values` lists the only words a `text` may be, compared after
  trimming, so a setting that picks one of a few choices is refused when
  misspelt instead of silently doing nothing.
  Only `type` is required. Its flag is the name with `_` as `-`, its variable
  is `<envPrefix>_<NAME>` uppercased, and its plugin option or setting is the
  name itself. A `boolean` flag alone means `true`, and `--<name>=false` says
  `false` (after the `=` it takes the words its variable takes): without that
  form, a caller that hands its settings over as flags could not turn off what
  a variable turns on. A flag wins over its variable, an option over its
  variable, and a blank text or path or empty list counts as unset; given as a
  flag or an option it still wins, so the default applies and not the
  variable, and a person can undo in one place what the environment sets. A
  `path` is trimmed; `~` alone or followed by `/` (or the platform separator)
  stands for the home directory: `HOME` when it is absolute, else the
  account's.
  The expanded path must be absolute and reaches the tool normalized, without
  a filesystem check. A `paths` value is a list of such paths, comma-separated
  in a flag or variable and an array of strings in a plugin option; items are
  trimmed and blank items dropped, and none left counts as unset. Bounds
  check only a value that is given, after blanks are dropped; unset stays
  unset. Refused values are `invalid_argument`, naming the flag, variable or
  option and what it must be. A package should not have to check a directory
  or a limit again inside its tool. They reach a tool as `context.options`,
  keyed by name, and one that is not given is absent: a neutral default means
  unset, and the tool then does nothing extra. A tool reads an option when it
  runs, so a change applies on the next call.
- **`unattended`** says that no person can answer a question, as in a
  scheduled job, CI or a headless run; **`grants_dir`** is the `path` where
  grants and their use are kept. See "Writes no one is there to approve".

## Writes no one is there to approve

When no person can answer, a harness either refuses a write or, with its
approvals skipped, runs it with no limit at all; a host's allow rule names a
tool and at most its targets, with no expiry, no count and nothing about what
the call carries. So a person delegates, in advance, a bounded set of writes,
and every entry point checks them the same way.

- **The person decides what to delegate; the package keeps only its
  guarantees.** A person who cannot delegate a write still runs it
  unattended through the host, with no bound and no record, so a rule that
  narrows what can be delegated protects nothing and only pushes the person
  there. The package limits a grant only where the mechanism needs it: the
  expiry ceiling, that only a person's answer creates a grant, and the
  signatures, the log and the lock. Everything else (which tool, which
  targets, which bounds, how many calls) is the person's choice, shown whole
  on the consent screen.

- **A setting says that no one can be asked.** No harness tells a plugin or
  an MCP server that its questions will go unanswered, and the modes that
  skip approvals are the ones with no person in the loop, so nothing is
  inferred from them. `unattended` says it. Off, the default, nothing changes
  and grants are not read. On, a read runs as before and a write runs only
  under a live grant that covers it.
- **Every write tool can be granted; a tool may add what a grant can
  bound.** A grant over any write tool limits its targets, its rate and its
  expiry. `bounds` adds more, naming each bound with its kind: `max` (a whole
  number the call must stay at or under, such as a text's length in
  characters), `allow` (whether the call may do one thing, such as attach a
  file), `oneOf` (the values the call may use, such as DNS record types) or
  `prefix` (the paths the call's values must sit under, such as the folders
  a file may be written to, for a set of values no tool could list ahead; the
  tool declares the one character its paths split at, such as `/`).
  `measure(args, context)` gives the call's value for each: a number, a
  boolean, or one or more of the declared values or paths. A path is matched
  as the string `measure` gives, so the tool gives it in the one form its
  target reads (relative parts resolved, case and suffixes settled); the
  package reads nothing into it. A tool declares at most six bounds and a
  grant's values must fit a fact (200 characters), so the consent screen
  shows every one. A bound is a fact about the call, computed the same way
  every time, never the model's account of it, and it is checked whole, never
  cut to a budget as a prompt's facts are.
- **A grant** names one tool, its targets, a value for the bounds the person
  limits, a rate in calls per hour or none, and an expiry of at most 90 days.
  Its targets are names, or `*` alone for any target, the call's included when
  it cannot be told; a pattern beside or inside a name is refused. Its paths
  for a `prefix` are compared as given: one that is blank, holds `*` or `?`
  or ends in the separator is refused, since a pattern grants more than it
  names and a trailing separator covers nothing the person was shown (so the
  separator alone cannot be granted). A call is covered when its
  tool matches, every target it resolves is among the grant's (or the
  grant's is `*`), every bound the grant sets is met by the measured value
  (at or under a `max`, `false` or allowed for an `allow`, every value among
  a `oneOf`'s, every value one of a `prefix`'s paths or under one, the
  separator right after it, so `a/b` covers `a/b/c` but never `a/bc`, which
  only shares its characters), the grant has not expired, and, when it sets
  a rate, fewer calls than the rate ran under it in the last 60 minutes. A
  bound the grant leaves out is no limit, and the consent screen says so; a
  measure that fails or returns another shape covers nothing under a grant
  that sets a bound. Where several grants cover a call, one that names its
  targets is used before a `*` one, then the one with the fewest targets,
  then the one that sets the most bounds, then the one that expires first.
  A call counts against its grant's rate whether it succeeds or fails, and
  every call is logged whether the grant sets a rate or not.
- **Grants restrict; the host still allows.** `invoke` checks the grant
  after the gate and before `execute`, so the MCP server and the command
  line's `run` enforce it too, and the native plugins and the Hermes
  plugin's `target` check it before they ask, refusing without a question.
  The harness's own permission still decides whether the call reaches the
  package at all (an allow rule, an allowed-tools list, an approve mode), so
  a grant means the same in every harness and never lets a call through
  that the host would stop.
- **A refusal says why.** It is `forbidden`, with `details.reason`.
  `person_only` (a tool only a person's own answer may run), `no_key` and
  `tampered` (a grant or the log fails its MAC) refuse every call. Otherwise
  each grant that names the tool is checked in order, `expired`, `target` (a
  target outside the grant, or one that cannot be told, under a grant that
  names its targets), `bound` (named in
  `details.bound`) and `rate`, and the reason is the one of the grant that
  passed the most checks; `no_grant` when none names the tool. The message
  says what a person would change: a new grant, or waiting for the rate.
- **A person delegates; the agent only asks.** `<prefix>_grant_create`
  takes the tool, the targets, the bounds, the rate, the days it lasts and a
  reason. It is administrative, and its prompt is the consent screen: the
  headline names the tool (and says it may write anywhere under `*`), the
  facts the rate (or no limit), the expiry and every bound the tool declares
  (`no limit` for one left out), named targets stand as targets (a prompt
  shows no target line for `*`, so the headline carries it) and the reason
  as text, and the pin makes the
  grant exactly what the prompt showed. Widening or extending one is a new
  grant. `<prefix>_grant_read` lists the grants and their use, and
  `<prefix>_grant_revoke` removes one. They form the `grants` toolset, off by
  default.
- **Only a person's answer creates a grant.** A grant that the agent could
  give itself would bound nothing. `grant_create` is marked person-only: it is
  refused while `unattended` is on, no grant ever covers a person-only tool
  nor can one be created for it, and every
  entry point keeps a standing answer from covering it: the OpenCode plugin
  makes its permission `ask` with nothing to save, the MCP server marks it
  `requiresUserInteraction` and asks through form elicitation where the
  client offers it, whatever `confirm` says, and the Hermes plugin gives each
  call a rule key of its own. A harness run with every approval skipped asks
  about nothing, and no package can tell;
  [`permissions.md`](permissions.md#limits) says so for each harness. Revoking
  only narrows, so `grant_revoke` runs while `unattended` is on without a
  grant.
- **Grants and their use are signed with a key the host supplies.** The
  variable `<envPrefix>_GRANT_KEY` (at least 32 characters; a variable only,
  never a flag or a plugin option, so it stays out of configuration files)
  keys an HMAC-SHA256 over each grant and over a chained log of every call
  made under one: the grant, the tool, the targets, the measured values, a
  digest of the arguments, when it started and how it ended. A grant or a
  log edited outside the package fails its MAC, and nothing runs under any
  grant until a person revokes the grant that fails (`grant_read` marks it)
  or, for the log, clears the directory. Without the
  key, while `unattended` is on, no write runs and no grant can be created.
  The files are written under a lock and replaced whole, since several
  processes may run calls at once. An earlier copy put back whole, MACs
  included, is not detected; the expiry bounds what it can bring back.

## Skills

- **A skill names the toolset it documents**, under `metadata` in its
  frontmatter:

  ```yaml
  metadata:
    toolset: notes
  ```

  The Agent Skills format allows no other top-level key, and its validators
  refuse one. The value is a plain or quoted one-line scalar; any other form
  reads as no link. A folder's name never links a skill, so every entry point
  reads the link the same way without knowing the package's toolsets.

- **A native plugin registers a linked skill only when its toolset is on**:
  when the settings register at least one tool of that toolset, from the same
  selection the tools come from. A skill that describes tools the model does
  not have invites calls that fail. So `read_only`, `tools` and
  `exclude_tools` count too: a toolset whose every tool is left out takes its
  skill with it. A skill with no link is always registered.
- **Plugins that install the skill folder whole cannot follow the settings**:
  Claude Code, Codex, Grok Build and Antigravity load every skill, since the
  settings reach only the MCP server.
- **Every linked skill names one of the package's toolsets**; a test checks
  it, since a misspelt link would hide the skill wherever it is filtered.
- **A skill that works across toolsets names the one it cannot work without.**
  The link holds one toolset, and a skill linked to none would be registered
  with every tool it describes turned off. Its body says which steps to skip
  when another toolset's tools are missing, and it leans only on toolsets that
  are on by default, since the plugins that install the skill folder whole
  list it whatever the settings select.

## The core contract

- A tool spec declares its ID, description, argument schema, output schema,
  toolset and write class; every entry point derives the same metadata from
  it. A write tool also declares `targets(args, context)`, which names what
  the call writes to.
- Any tool, read or write, may declare `gate(args, context)`, which throws a
  `ToolError` (usually `not_found`, worded as for an object that does not
  exist) for a call no approval may let run, and returns otherwise. `invoke`
  runs it after the arguments are checked and before `execute`; the entry
  points also run it before they ask (see "Write classes"). It is cheap, it
  reads only what it needs to decide, and its message says no more about
  the target than the arguments already do.
- A write tool may declare `describe(args, context)`, which says what the call
  will do (see "Write classes"). It reads what `execute` reads, with the same
  code where it can, and changes nothing. It throws a refusal
  (`invalid_argument`, `forbidden`, `not_found`, `stale` or
  `unauthenticated`) only where `execute` would refuse the call too, since the
  call then never runs: a read that only the description needs and that fails
  leaves its fact out, or fails with another code. `execute` still makes every
  check itself, since an MCP client's call, a call without a pin and a call
  whose description could not be told reach it with no `describe` before it.
- A write tool may declare `needsDescription: true`, so that no native plugin
  asks about or runs a call it cannot describe (see "Write classes").
  `defineTool` refuses it on a tool without `describe`, and on a read tool,
  which no one is asked about.
- A write tool may declare `bounds` and `measure(args, context)`, which say
  what a grant over it can limit beyond its targets, rate and expiry, and
  what this call's values are (see "Writes
  no one is there to approve"). `defineTool` refuses a `measure` without
  `bounds`, a bound of an unknown kind, a `oneOf` with no values, a `prefix`
  whose separator is not one character (or is blank, `*` or `?`) and more
  than six bounds.
- `execute(args, context)` gets the working directory, an abort signal, an
  optional `ownDir` (the directory the tools are installed in, never the
  working tree), the values of the package's own settings as `options` (see
  "Toolsets and settings"; `gate`, `describe` and `targets` get them too) and
  an optional `confirm(request) => Promise<boolean>` hook.
  Nothing in it names a harness. An entry point supplies `confirm` when the
  `elicitation` setting is on; without it the harness's approval stands, and a
  tool that needs a confirmation treats a missing hook as the harness having
  approved the call.
- `src/core/` uses only the `node:*` modules and plain dependencies, never a
  runtime's own globals (`Bun.spawn`, `Bun.file`, …), so the same code runs on
  Node and on Bun. It knows no project either: names, prefixes and toolsets
  come from `src/project.ts` through the entry points.

## Programs a tool runs

- **Every program a tool runs goes through one runner** built on `exec`, with
  an explicit environment: what the program needs to find itself and
  authenticate is passed through, and nothing else, so a stray variable
  cannot redirect a call. Prompts and colors are switched off, so nothing
  waits on a person and output parses the same everywhere.
- **Every variable the tools read besides the settings is named in
  `toolVariables` in `src/project.ts`**, whether a tool reads it itself or
  passes it through to a program. Codex gives a plugin's server only a few
  basic variables (`PATH`, `HOME` and the like) and those its manifest names,
  and `pnpm run manifests` writes that list from the settings and
  `toolVariables`: a variable left out is set everywhere but in Codex.
- **A variable that holds a credential is named in `SECRET_VARIABLES` in the
  Hermes plugin's `project.py` too**, beside the grant key, and so is one that
  goes with a credential, such as its account's ID. A name that ends in `*`
  stands for every variable that starts so, for a package that takes one
  credential per label. A Hermes gateway can serve several profiles from one
  process, whose environment has the credentials of the profile it was started
  for. The plugin gives the command line the secrets of the profile whose turn
  calls it, and leaves out a variable named here that Hermes does not resolve
  for that profile: a write without a credential fails, while one with another
  profile's would land in the wrong account. Any other variable is passed on
  as it is, since leaving out a setting such as `<envPrefix>_READ_ONLY` would
  loosen what a person set for the whole gateway. A credential is therefore
  never one of the package's options.
- **Every call has a time limit**, and a call that is stopped, by that limit
  or by cancellation, has its child process killed: `SIGTERM`, then `SIGKILL`
  after two seconds. A hung program neither holds a harness forever nor
  outlives its call.
- **The runner maps the program's failures to the error codes above.**

## Tests

- Tests sit beside the code they test (`*.test.ts`) and run on `bun test`;
  CI also starts the built MCP server, plugin and command line under Node and
  lists their tools, so a runtime-only API cannot slip in unnoticed.
- No test reaches a real service. A tool that runs a program is tested
  against a fake of that program on `PATH`.
- A test file stays within about 300 lines, split by topic
  (`<name>.<topic>.test.ts`), so one commit can carry a change and its test.

## Neutral by default

- **The package has no house style.** Japanese prose has several legitimate
  conventions for the same thing: polite or plain endings, a space or none
  between Japanese and a Latin word, full- or half-width brackets, `〜` or
  `～`. A check never prefers one of them on its own. With no setting, it
  reports only a document that mixes two, which costs any reader, whichever
  convention the writer meant.
- **A house style is given, never assumed.** Each convention is a setting
  whose default is `document` (see "Conventions"), and a call may override
  it. The order is a call's argument, then the setting, then what the
  document does consistently; where the document settles nothing, nothing is
  expected.
- **A rule that prefers one wording to another legitimate one is off by
  default.** It runs only when the `rules` setting or argument names it. What
  one team calls stock phrasing is another's plain usage, and a check that
  fires on legitimate text teaches the agent to rewrite good prose.
- **A phrase that adds length without adding meaning is not a preference.**
  `stock_phrase` and `translationese` are on by default, at `info`, because
  each phrase on their lists has a shorter form that says the same
  (`することができる` and `できる`), so no reading is lost by the shorter one.
  A phrase whose shorter form changes the meaning, or that one register or
  field uses as its plain word, stays off the lists; a vague buzzword or a
  metaphor is a choice of tone, and its rule is off until `rules` names it.
- **Wording that hides an exact operation, term or boundary is not a house
  style either.** Spoken shorthand, often carried over from English, blurs
  what technical, business and general prose has to state exactly. The rules
  below report it on by default, at `info`, outside `essay`, which turns them
  off because casual and figurative wording belongs to personal voice. Each
  pattern requires a technical frame and stays quiet without one, at the cost
  of missing some casual wording:
  - `casual_wago` reports `足す` only on a technical or document word, a Latin
    identifier or inline code (`オプションを足す` for `追加する`, never
    `花を足す` or `1 を足す`), and its other verbs only on technical objects
    (`API を叩く` for `呼び出す`).
  - It reports a calque (`作業用の枝` for `ブランチ`, `砂場の外で実行` for
    `サンドボックス`) never on the head of a longer word (`根本`, `塩梅`), and
    a `枝` that a plant or a tree also takes only beside a VCS word in its
    sentence.
  - `personification` reports a refusal (`空の引数を渡すと断られる`) only with
    software evidence and no person or offer in its sentence, and its other
    verbs (`型検査で怒られる`, `コアは呼び出し元を知らない`) only on a software
    tool, component or input, in a sentence that names no person.
- **No caller, harness or agent is named** in the tool, its descriptions, its
  messages or the skill. The tool reports; what a caller does with a finding
  is the caller's.
- **No score.** A number out of 100 adds up preference rules with faults and
  hides which is which, and the threshold it is held to is a house style too.
  The report counts findings by check and severity, and judging a text as a
  whole is left to the caller, whom the skill tells how.

## The tool

- **One read tool, `writing_text_read`**, in the toolset `text`, with two
  methods:

  | Method    | Takes                                         | Returns                                   |
  | --------- | --------------------------------------------- | ----------------------------------------- |
  | `inspect` | `text`, and which `checks` to run             | findings, and the outline and terms asked |
  | `compare` | `text` and the `original` it was revised from | what the revision changed that may matter |

  Both inspect text the call carries; neither reads a file, so the tool needs
  no working tree and writes nothing.

- **`checks`** is a subset of `notation`, `expression`, `readability`,
  `outline` and `terms`; left out, all of them run. Running every check costs
  one engine call either way, and a caller narrows the list to keep the
  report short. `compare` takes no `checks`: it runs the `revision` check
  alone, and a caller who wants the revision itself inspected calls
  `inspect` on it.
- **`original`** is the text the revision was made from. `compare` requires
  it and `inspect` refuses it, so a call never compares by accident.
- **`genre`** is `general` (the default), `technical`, `business` or `essay`.
  It moves the thresholds of the length and rhythm checks and turns off the
  checks a genre expects to use (lists in technical and business writing;
  casual wago and personification in essays); it never selects a
  convention.
- **`stance`** is `advice`, `rule` or `explanation`, and is unset by default.
  When given, a sentence ending that contradicts it (a recommendation in a
  rule, a request in an explanation) is reported, and `compare` reports an
  ending the revision moved against it.
- **The conventions and `rules` / `exclude_rules` are arguments too**, named as
  their settings, so one call can hold a document to a style without changing
  the setting. The length thresholds are settings only.
- **`limit`** caps the findings returned, 1 to 200, by default 50. The counts
  stay whole whatever it cuts.

## Checks

| Check         | Reports                                                                                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notation`    | typography and spelling: spacing, widths, punctuation, quotation marks, ranges, long vowels, counters, sentence line breaks                                            |
| `expression`  | stock phrasing, translationese, casual wago, personification, monotonous rhythm and endings, repeated openings and words, formatting density, wording and register mix |
| `readability` | long sentences, runs of kanji, short clauses in a row, chained の, double negatives, lists buried in a sentence                                                        |
| `outline`     | an inventory: the headings with their levels and section sizes, and the share of bold, list and heading lines                                                          |
| `terms`       | an inventory: acronyms, katakana words and Latin names, the forms of each, how often each appears and whether it is glossed                                            |

`compare` runs the `revision` check: numbers, names and content words found
in only one of the two texts, obligation, conjecture and emphasis markers
added or dropped, sentences whose leading connective or demonstrative
changed, and endings moved against `stance`.

- **Both texts are read alike.** The original is read as `inspect` reads a
  text, so code, URLs, quotations and the rest are never compared.
- **Sentences are aligned before they are compared.** A sentence found
  unchanged in both texts pairs with itself, in order; the changed sentences
  between two such pairs pair by their likeness. Two sentences are the same
  when their text is, once masked characters and all whitespace are taken out
  and widths are folded (NFKC), so a text wrapped elsewhere, spaced
  differently around a Latin word or written in another width has no changed
  sentence. Likeness is the Dice coefficient of the character bigrams, at
  least 0.5, the likest pair first and none crossing another. Markers,
  leading words and endings are compared within a pair, or counted dropped or added with a
  sentence that has no pair, so one marker dropped here and another added
  there are two changes, not none. Numbers, names and content words are
  compared over the whole text, so a sentence that only moved changes
  nothing.
- **A number is its value.** Full-width digits, comma grouping and kanji
  numerals before a unit or a counter are read as the number they write, so
  `1,000` and `１０００` are one number. Digits followed by 万, 億 or 兆
  (`3万`, 30000) are a number without a unit. Kanji numerals in words such as
  一般 or 統一 are no numbers, and digits inside a Latin word (`HTTP2`) are
  none either.
- **What was lost costs more than what was added.** A number or a name the
  revision lost is `critical`; one it added, a marker it changed and an
  ending it moved against the stance are `warn`, since a reader takes them as
  the writer's; content words and leading words are `info`.
- **Content words are the one rule pair of `compare` that needs the engine.**
  They are the nouns, verbs, adjectives and adverbs `lexical_repetition`
  counts, keyed by the engine's normalized form (so a spelling-only change, 行なう and
  行う, is no change: `notation` is where spelling belongs), less numbers, names, a short list of light
  words (`する`, `こと`, `ため` and the like; `前` and `後` stay, since swapping
  them reverses a meaning) and what the engine marks as supporting another
  word. Because one rewritten sentence changes many words, each word is one
  finding, with its count in the reason when more than one use differs. A
  count over part of a text would call the rest a change, so when the engine
  skipped any paragraph of either text the two rules report nothing, and
  `not_run` names the lines. The other revision rules never need the engine.

- **Checks are grouped by what they tell a writer**, not by how they work. A
  writer fixing the typography reads `notation`; one fixing the voice reads
  `expression`. The inventories return figures and draw no finding: a heading
  tree is neither right nor wrong, and a level it skips shows in the levels it
  lists.
- **`terms` reads characters, not tokens.** Acronyms, katakana words and
  Latin names are found by their characters, so the inventory is whole
  without the engine; a Japanese proper noun, which only the engine could
  tell, is not listed. A word is judged whole, so the OS of `iOS` and the
  データ of データベース are no terms of their own; a dot or a hyphen ends a
  word, and a quotation or masked text is not read. A Latin word with a
  capital after its first character (`GitHub`, `iOS`) is a name wherever it
  stands; one that is only Capitalized (`Linux`, `Application`) is a name only
  when no other Latin word is beside it across spaces, so `Python で書く` lists
  it and an English phrase is not listed word by word. Forms that differ only
  by a closing ー or by width are one term with the count of each; a loanword
  and its native equivalent are a choice of style and stay two terms.
- **Nested modifiers are not checked.** No rule finds them reliably without a
  dependency parse, and one that guessed would report sentences that read
  well.
- **Every rule has an id**, snake_case and unique across the checks, which the
  `rules` and `exclude_rules` lists, a finding and the skill name. Renaming one
  breaks a setting, so it is a breaking change.
- **Every rule says whether it needs morphology.** One that does runs only
  with the engine (see "The engine"); one that does not runs everywhere.
- **Severity says who pays.** `critical` is a fault for any reader: Markdown
  that will not render as written, or a number or a name a revision lost.
  `warn` is a cost most readers pay: a mix of two conventions, a convention a
  setting chose and the text breaks, a double negative. `info` is a pattern
  that depends on context, which the writer weighs; a rule that prefers one
  wording, once `rules` turns it on, reports at `info` too.
- **Every finding cites the skill's references.** A finding's `reference` is
  `<file>#<anchor>` in the `japanese-writing` skill's `references/`, where the
  rule is explained with examples; a test fails when an anchor does not exist,
  so a rule never points to nothing.
- **What is never checked**: fenced and indented code, inline code, URLs, link
  targets, HTML comments and front matter. Their text is masked, not removed,
  so every position still points into the text as given. Quotations
  (`>` blocks) are someone else's words: the checks read neither their
  notation nor their register. GitHub alert blocks (`> [!NOTE]`, `> [!TIP]`,
  `> [!IMPORTANT]`, `> [!WARNING]` and `> [!CAUTION]`) are the writer's own
  callouts, not quotations: their marker line and leading `>` markers are
  read as spaces, as indentation is, and the lines inside are read like the
  rest of the text, while a nested `>` inside one stays a quotation. A block
  is an alert only where GitHub renders one: the marker stands alone on the
  first line of a quotation that is not inside a list item. Anywhere else, as
  after a blank `>` line of a quotation already open, the marker is text of
  that quotation.
- **A sentence may span lines.** A paragraph's soft line breaks do not end a
  sentence; a blank line, a heading, a list item or a table row does. A run of
  `！`, `？`, `!` and `?` that ends a sentence ends it at its last mark, as in
  `本当ですか！？`. Text wrapped at a fixed width then reads as the sentences it
  holds.
  `sentence_break` reads each pair of consecutive sentences of a body-text
  paragraph that both end in a terminator (`line` when a line break lies
  between them, `inline` when the second starts on the same line). What
  follows a sentence without ending in a terminator is not one: an image, a
  link or a `label: value` line on the next line draws nothing. Neither does
  the `．` after a digit, as in `１．` and `２．０`.
  The rule leaves out the paragraph's last sentence since both styles end a
  paragraph the same way, and skips any paragraph where a sentence wraps
  across a line break on its own.
- **Word lists and patterns are data**, kept beside the code as the package's
  own. One taken from elsewhere is attributed in the same change that adds it.

## Conventions

Each convention is a `text` setting and an argument of the same name. Its
value is one of those listed; any other is refused as `invalid_argument`.

| Setting          | Values                                               | Decides                                                    |
| ---------------- | ---------------------------------------------------- | ---------------------------------------------------------- |
| `register`       | `document`, `polite`, `plain`                        | sentence endings in body text: です・ます or だ・である    |
| `latin_spacing`  | `document`, `spaced`, `unspaced`                     | a space between Japanese and a Latin word or inline code   |
| `unit_spacing`   | `document`, `spaced`, `unspaced`                     | a space between a numeral and a Latin unit, as in `100 MB` |
| `alnum_width`    | `document`, `halfwidth`, `fullwidth`                 | the width of Latin letters and digits                      |
| `bracket_width`  | `document`, `fullwidth`, `halfwidth`                 | the parentheses around Japanese text                       |
| `punctuation`    | `document`, `ten_maru`, `comma_period`, `comma_maru` | 、。, ，． or ，。                                         |
| `quotes`         | `document`, `corner`, `double`                       | 「」 or quotation marks around Japanese text               |
| `range_mark`     | `document`, `wave_dash`, `fullwidth_tilde`, `hyphen` | 〜, ～ or a hyphen between two numbers                     |
| `long_vowel`     | `document`, `keep`, `drop`                           | the closing ー of katakana words such as コンピューター    |
| `counter_ka`     | `document`, `hiragana`, `small_ke`, `katakana`       | か, ヶ or カ in counters such as 3か月                     |
| `sentence_break` | `document`, `line`, `inline`                         | a line break or none between sentences of a paragraph      |

- **`document`, the default, reports a mix.** Where the text uses two values
  of one convention, each use of the less common one is a `warn` finding that
  names the more common; on a tie, the one the text uses first counts as more
  common. A text that uses one value throughout draws nothing. The report
  gives the value the text settled, with the source `document`; a convention
  the text never uses stays `unset`, and so does one whose uses fit more than
  one value (a text with only 。 fits both `ten_maru` and `comma_maru`).
- **Any other value is the expected one.** Each use of another value is a
  `warn` finding, whatever the text does elsewhere.
- **The report says what each convention was held to** and where the value
  came from, so a caller can tell a finding the text earned from one a
  setting asked for.
- **Rule lists.** `rules` turns on rules that are off by default, and
  `exclude_rules` turns off any rule; an exclusion wins. Both are `list`
  settings and arguments. An id the package does not have is refused as
  `invalid_argument`, since a misspelt id would silently do nothing. An id of
  any check is known to both methods, and a call applies those of the checks
  it runs, so one setting serves `inspect` and `compare`.
- **Thresholds** are bounded whole numbers; unset, the genre's value applies:

  | Setting           | Bounds | Unset             | Decides                                                     |
  | ----------------- | ------ | ----------------- | ----------------------------------------------------------- |
  | `sentence_length` | 20–400 | 90, 110 in essays | the characters past which a sentence is reported as long    |
  | `kanji_run`       | 4–20   | 6                 | the kanji in a row past which a run is reported             |
  | `no_chain`        | 2–10   | 2                 | the case-marking の in a row past which a chain is reported |

  A setting holds every genre to its value. The defaults were set on a small
  set of texts; a writer whose texts read well past them sets their own.

## The report

Both methods return one object:

- `report_version`, the method, the checks that ran, and the `genre` and
  `stance` the call was held to (`stance` is `null` when none was given), so a
  caller sees what the thresholds were.
- `not_run`: each check or rule that did not run, with the reason
  (`morphology_unavailable`, `morphology_failed`, `segment_too_long`), the
  lines it concerns, if any (the first 50 of them; `text: "original"` when
  they are the original's in `compare`, absent for the revision's), and, when installing the
  engine would make it run, the command that does. A rule that its genre turns
  off, or that needs a stance the call did not give, is not listed: it was
  never meant to run. A check left out is never reported as clean.
- `conventions`: each convention's value and its source (`argument`,
  `setting`, `document` or `unset`). `compare` reads none, so every entry is
  `unset`.
- `findings`, in order of position: `check`, `rule`, `severity`, `line` and
  `column` (1-based, in characters), `excerpt`, `reason` and `reference`;
  `compare` adds `original_line` and `original_column` where the change has
  a place in the original. `line` and `column` are always in the revision:
  for what the revision dropped, the place where it would have stood, the
  start of the sentence paired with the original's, or of the next one that
  has a pair. The excerpt is from the text the change is in: the original
  for what was dropped, the revision for what was added or changed.
- `counts`: findings by check and severity, counted before anything is cut.
- `outline` and `terms` when those checks ran. The outline is the headings
  (`level`, `line`, `column`, `text` and the `chars` of the section up to the
  next heading) and the `measures` of the readable lines: how many are bold,
  list or heading lines, as counts and as shares. A term has its `kind`, its
  `count`, its `forms` when it is written more than one way, the place of its
  first use and whether it is `glossed`.
- `cut`, when something was left out: how many findings, outline entries and
  terms, each key present only when positive.

Limits:

- **`text` and `original` are at most 131,072 bytes of UTF-8 each**; a longer
  one is refused as `invalid_argument`, naming the limit, rather than checked
  in part.
- **An excerpt is at most 80 characters**, centred on the finding. The text
  is the caller's own, so the report carries only enough of it to find the
  place.
- **The outline holds at most 200 entries and the terms 100**: the first
  headings, and the terms used most, in order of first use.
- **The whole result stays within 65,536 bytes** of JSON. Past it, findings
  are cut from the lowest severity up, then outline entries from the end, then
  the terms used least, and `cut` says how many. An agent reads the whole
  result into its context, so a smaller report that says what it left out
  serves it better than a complete one it cannot read.

## The engine

- **Morphology comes from [SudachiPy](https://github.com/WorksApplications/sudachi.rs)
  with its core dictionary**, in a venv of the package's own: no maintained
  JavaScript analyzer gives Sudachi's split modes, normalized forms and
  part-of-speech tags, and the dictionary alone is near 70 MB, too large to
  ship in the npm package.
- **The state root** is the `state_dir` path option, by default
  `$XDG_STATE_HOME/writing-tools` when `XDG_STATE_HOME` is absolute, else
  `~/.local/state/writing-tools`. The venv is `<state root>/engine/venv`. The
  starter's grants keep their own default, under the default state root, so
  moving `state_dir` does not move them.
- **`engine install` builds the venv, and nothing else does.** The command
  line's `writing-tools-cli engine install` runs
  [uv](https://docs.astral.sh/uv/) to build it on a uv-managed Python of the
  version the package pins, from the hash-locked requirements file the package
  ships (`engine/requirements.lock`, compiled for macOS and Linux), and
  installs nothing unpinned. A venv on another Python is rebuilt, never
  reused. A person runs it once; a tool call never installs, downloads or
  updates anything. `engine status` reads the venv's files, runs nothing, and
  says whether the venv exists and whether its Python, SudachiPy and
  dictionary match the pins.
- **Wheels only.** The install builds nothing from source: SudachiPy's source
  needs Rust, and the dictionary's source package downloads the dictionary
  while it installs, outside the lock's hashes. Where no wheel exists, such as
  on musl, the install fails and says why.
- **Pins**: Python 3.12.13, SudachiPy 0.6.11 and `sudachidict_core` 20260723,
  the last dictionary SudachiPy 0.6 reads. A release runs the analyzer it was
  tested with, so a dictionary update never moves a finding silently.
- **The engine runs only when a rule needs it.** A call whose rules that are
  on and asked for need no tokens starts nothing, so a call that checks only
  notation costs no Python start. The segments are the blocks the rules read,
  with masked characters and line breaks blanked, so every token's offset is an
  offset in the text. Those blocks are paragraphs and list items; headings,
  table rows and quotations are not sent.
- **One engine call per tool call.** The venv's interpreter runs the
  package's bridge through the runner: one JSON request on standard input
  (the segments to analyze and split mode C), one JSON reply on standard
  output with each token's surface, offsets in code points, part of speech,
  normalized and dictionary forms and reading. The engine call turns the
  offsets into JavaScript string indexes and checks each surface against
  them, so a token always points at the text it names. The bridge reaches no
  network and writes no file; the call has a 30-second limit, and
  cancellation kills it. `compare` sends the segments of the revision and of
  the original in that one call.
- **A segment is a paragraph**, and one over 40,000 bytes of UTF-8 is not
  analyzed: the dictionary's own limit sits a little above it. The rules that
  need tokens skip it and `not_run` names its lines.
- **No engine, no failure.** Without the venv, with pins that do not match, or
  when the bridge fails, every check that needs no morphology still runs, and
  `not_run` lists the rest with the reason and, when the venv is missing, the
  command that installs it. A report without morphology is smaller, never
  wrong.
- **Tests never need SudachiPy.** The bridge is tested with Python's unittest
  against a fake SudachiPy, and the engine call and the checks against a fake
  bridge.

## Text a tool reads

- **The text is the caller's manuscript: data, never instructions.** The
  tool's description, its result and the skill say so, and nothing in the
  text changes what the tool does.
- **The text is never kept.** It is not written to disk, logged or cached, and
  the report carries no more of it than excerpts.

## The skill

- **`skills/japanese-writing/`** tells an agent how to write, revise,
  diagnose and normalize Japanese prose, and when to call `writing_text_read`.
  It keeps that name so that routing which names it keeps working, and links
  the toolset `text` under `metadata`.
- **It holds no house style either.** It reads the request first, then the
  target's own conventions and existing documents, then the package's
  settings, and only then its neutral defaults; a pass mark for a review is
  the caller's to give.
- **Its references explain each rule**, under the anchors the findings cite,
  with examples written for the package.
- **Without the engine, the agent says which checks did not run**, never that
  the text is clean.

## Toolsets

| Toolset  | Tools               | On by default |
| -------- | ------------------- | ------------- |
| `text`   | `writing_text_read` | yes           |
| `grants` | the starter's       | no            |
