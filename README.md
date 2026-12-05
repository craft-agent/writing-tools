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

## Documentation

| Document                           | What it covers                                                                |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| [Install](docs/install.md)         | every harness's install steps and what to know after installing               |
| [Settings](docs/settings.md)       | the settings, their flags and variables, and where each harness reads them    |
| [Permissions](docs/permissions.md) | which calls each harness asks about, and grants for writes no one can approve |
| [Development](docs/development.md) | adding a tool, declaring its options, and the repository's layout             |
| [Conventions](docs/conventions.md) | how the tools are named and how they behave                                   |
| [Releasing](RELEASING.md)          | how a release is made                                                         |
| [Contributing](CONTRIBUTING.md)    | how to propose a change and get it merged                                     |

## License

[AGPL-3.0 with Commons Clause](LICENSE)
