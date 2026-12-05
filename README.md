# writing-tools

Japanese writing tools for coding agents: a neutral inspector and the skill that uses it.

It runs in OpenCode, Claude Code, Codex, Grok Build, Antigravity, Hermes Agent
and any other MCP host. The tools need [Node.js](https://nodejs.org/) 24 or
later.

## Install

Install from a release, never from the default branch: only a release tag
carries the built `dist/`. In the commands below, `<version>` is a release's
version (`1.2.3`).

OpenCode takes the package in `opencode.json`:

```json
{
  "plugins": [{ "package": "@craftsamo/writing-tools@<version>" }],
  "permissions": [{ "action": "writing_*", "resource": "*", "effect": "ask" }]
}
```

The other harnesses install it as a plugin:

```sh
# Claude Code
claude plugin marketplace add craft-agent/writing-tools#v<version>
claude plugin install writing-tools@writing-tools

# Codex
codex plugin marketplace add craft-agent/writing-tools --ref v<version>
codex plugin add writing-tools@writing-tools

# Grok Build
grok plugin install craft-agent/writing-tools@v<version> --trust

# Antigravity
agy plugin install https://github.com/craft-agent/writing-tools/tree/v<version>

# Hermes Agent installs a commit: <sha> is the one the release tag names
gh api repos/craft-agent/writing-tools/commits/v<version> --jq .sha
hermes plugins install craft-agent/writing-tools --ref <sha>
hermes plugins enable writing-tools
```

[`docs/install.md`](docs/install.md) covers OpenCode V1, any other MCP host, and
what each harness needs to know after installing.

## Tools and skills

Each toolset comes with a skill that tells an agent how to use its tools.
[`docs/settings.md`](docs/settings.md#skills-and-toolsets) says which skills each
harness registers.

### Text (`text`)

On by default. Inspects Japanese prose a caller passes in, and never writes.

| Tool                | What it does                                                                                                       | Class |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ | ----- |
| `writing_text_read` | `inspect` a text's notation, expression, readability, outline and terms, or `compare` a revision with its original | read  |

The skill is `japanese-writing`. The package has no house style: with no
setting, a check reports only a text that mixes two conventions, and a rule
that prefers one wording to another runs only when a setting names it (see
[Writing conventions](docs/settings.md#writing-conventions)). The checks that
need Japanese morphology run once the engine is installed:

```sh
writing-tools-cli engine install   # build the engine's venv with uv
writing-tools-cli engine status    # check it against the package's pins
```

Without it, those checks are listed as not run and the others still report.
`outline` and `terms` are inventories that draw no finding and need no engine:
the headings with their section sizes and the share of bold, list and heading
lines, and the acronyms, Latin names and katakana words with their forms,
counts and whether each is glossed.

`compare` takes the revision as `text` and the `original` it was made from. It
aligns the sentences of the two texts, then reports the numbers and names the
revision lost (`critical`) or added (`warn`), counted over the whole text, so a
sentence that only moved changes nothing. Within paired sentences it reports
obligation, conjecture and emphasis markers dropped or added (`warn`), a leading
connective or demonstrative that changed (`info`), and, when a `stance` is
given, an ending moved against it (`warn`). Each finding gives its place in the
revision, and in the original where it has one. Only the content words it
reports lost or added (`info`) need the engine, which reads both texts in one
call; without it they are listed as not run and every other rule still
reports. It takes no `checks`; `inspect` refuses `original`.

Install [uv](https://docs.astral.sh/uv/) first. The command creates
`<state_dir>/engine/venv` from the package's hash-locked requirements, on its
pinned Python. It installs wheels only and builds nothing from source; where
no wheel is available, installation fails.

### Grants (`grants`)

Off by default. Delegates bounded writes for jobs where no person can answer;
see [Writes no one is there to approve](docs/permissions.md#writes-no-one-is-there-to-approve).

| Tool                   | What it does                                             | Class          |
| ---------------------- | -------------------------------------------------------- | -------------- |
| `writing_grant_create` | ask a person to delegate one tool's writes within limits | administrative |
| `writing_grant_read`   | list grants and their use, or read the usage log         | read           |
| `writing_grant_revoke` | remove a grant so no more calls run under it             | overwrite      |

Every write tool can be granted for its targets, calls per hour and expiry.
A tool adds what a grant can also limit by declaring `bounds` and giving
`measure(args, context)` in its spec: a ceiling (`max`), a yes or no
(`allow`), values from a list (`oneOf`) or the paths a value must sit under
(`prefix`); see the
[conventions](docs/conventions.md#writes-no-one-is-there-to-approve).

## Adding a tool

1. Write the spec in `src/core/<domain>/<verb>.ts` with `defineTool`: an ID
   `<prefix>_<domain>_<verb>`, a title and description, the Zod argument and
   output schemas, its toolset and write class, and `execute(args, context)`.
   A write tool also gives `targets(args, context)`: what the call writes to,
   as a permission rule should name it. A tool whose settings can put some
   calls out of reach whatever the person answers gives
   `gate(args, context)`, which throws for such a call; it is refused before
   anyone is asked, and before `execute`.
2. Test it beside the spec (`<verb>.test.ts`), calling it through `invoke` as
   the entry points do. A tool that runs a program is tested against a fake of
   that program on `PATH`; no test reaches a real service.
3. List it in `src/tools.ts`. A new toolset goes into `toolsets` in
   `src/project.ts` (and `defaultToolsets` when it is on by default), a
   setting of the package's own into `options` (and `OPTIONS` in `project.py`
   with `config_schema` in `plugin.yaml`), and a variable the tool reads
   besides the settings into `toolVariables`.
4. Add or update the toolset's skill, `skills/<prefix>-<toolset>/SKILL.md`,
   whose frontmatter names the toolset under `metadata`.
5. Run `pnpm run build && pnpm run manifests` to list the tool in
   `plugin.yaml` and its variables in Codex's manifest, then describe it under
   "Tools and skills".

[`docs/conventions.md`](docs/conventions.md) has the rules each step follows.

A package declares each option as `text`, `boolean`, `number`, `list`, `path`
or `paths`, or as an object with `type` and optional bounds. For example, in
`src/project.ts`:

```ts
options: {
  notes_dir: "path",
  note_limit: { type: "number", integer: true, min: 1, max: 50 },
  note_order: { type: "text", values: ["newest", "oldest"] },
}
```

`integer: true` requires a whole number; `min` and `max` bound a number or
count a `list` or `paths` value's items; `values` lists the only words a `text`
option may be, compared after trimming. An object with only `type` means the
same as the type alone. Hermes's `OPTIONS` mirrors the declarations on one
line, with double quotes and Python's `True` for `integer`:

```python
OPTIONS: dict[str, str | dict[str, object]] = {"notes_dir": "path", "note_limit": {"type": "number", "integer": True, "min": 1, "max": 50}, "note_order": {"type": "text", "values": ["newest", "oldest"]}}
```

## Layout

- `src/project.ts` — the package's name, tool ID prefix, setting prefix,
  toolsets, tool options and the other variables its tools read.
- `src/core/` — the tool contract and the tools, free of any harness and of
  the project's names.
- `src/tools.ts` — the list of every tool, which each entry point registers.
- `src/words.ts` — the translations of the tools' words, per language, which
  the native plugins use in their approval prompts.
- `src/mcp/` — the MCP server, built to `dist/mcp.js` and run by
  `writing-tools`.
- `src/opencode/` — the OpenCode plugin, built to `dist/opencode.js`.
- `src/cli/` — the command line the Hermes plugin calls, built to `dist/cli.js`
  and run by `writing-tools-cli`.
- `src/hermes/`, `plugin.yaml` and `__init__.py` — the Hermes plugin.
- `skills/` — one skill per toolset, `skills/<name>/SKILL.md`, which every
  harness that takes skills loads from the package or plugin root; the native
  plugins load only those of the toolsets that are on.
- `.claude-plugin/`, `.codex-plugin/`, `.agents/plugins/`, `.mcp.json`,
  `.antigravity-plugin/` and `mcp_config.json` — the plugin manifests of the
  other harnesses. Codex reads `.codex-plugin/plugin.json`; a root
  `plugin.json` would make it load the plugin as an Agent Plugin, whose tool
  budget hides tools past a fixed size. The root `.mcp.json` is the
  configuration Grok Build reads (with `${CLAUDE_PLUGIN_ROOT}`, the variable
  both Grok Build and Claude Code expand); when working on this repository in
  Claude Code, decline the project MCP server it offers from that file.

How a release is made is in [`RELEASING.md`](RELEASING.md).

## Documentation

| Document                           | What it covers                                                                |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| [Install](docs/install.md)         | every harness's install steps and what to know after installing               |
| [Settings](docs/settings.md)       | the settings, their flags and variables, and where each harness reads them    |
| [Permissions](docs/permissions.md) | which calls each harness asks about, and grants for writes no one can approve |
| [Conventions](docs/conventions.md) | how the tools are named and how they behave                                   |
| [Releasing](RELEASING.md)          | how a release is made                                                         |
| [Contributing](CONTRIBUTING.md)    | how to propose a change and get it merged                                     |

## License

[AGPL-3.0 with Commons Clause](LICENSE)
