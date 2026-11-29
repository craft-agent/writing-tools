import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { anchorsOf, headingsOf } from "../core/text/headings.testing"
import { writingTextRead } from "../core/text/read"
import { readSkills } from "./skills"

const SKILLS_DIR = fileURLToPath(new URL("../../skills/", import.meta.url))
const SKILL_NAME = "japanese-writing"
const SKILL_TOOLSET = "text"
const METHODS_NAMED = ["inspect", "compare"]

/**
 * Names that tie a skill to one harness, consumer or machine. The skills are
 * delivered to every harness, so none of them says where it runs.
 */
const FORBIDDEN = [
  "hermes",
  "opencode",
  "claude",
  "codex",
  "grok",
  "antigravity",
  "dotconfig",
  "craftsamo",
  "subagent",
  "サブエージェント",
  "/users/",
  "~/",
]

/** A link target outside the package: a scheme (`https:`, `mailto:`) or a protocol-relative URL. */
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i
const LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g
const INLINE_CODE = /(`+)[^`]*?\1/g

const files = readdirSync(SKILLS_DIR, { recursive: true, encoding: "utf8" })
  .map((name) => join(SKILLS_DIR, name))
  .filter((path) => statSync(path).isFile())

/** The Markdown text without fenced code and inline code, where a link is not a link. */
function proseOf(markdown: string): string {
  let fenced = false
  const lines = markdown.split("\n").filter((line) => {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced
      return false
    }
    return !fenced
  })
  return lines.join("\n").replace(INLINE_CODE, "")
}

/** What is wrong with each relative link of a Markdown file: a missing file, or a missing heading in it. */
function brokenLinks(path: string): string[] {
  const links = [...proseOf(readFileSync(path, "utf8")).matchAll(LINK)].map((match) => match[1])
  return links.flatMap((link) => {
    if (EXTERNAL.test(link)) return []
    const [file, anchor] = link.split("#")
    const target = file === "" ? path : resolve(dirname(path), decodeURI(file))
    if (!existsSync(target)) return [`${link}: no such file`]
    if (anchor === undefined || !target.endsWith(".md")) return []
    const anchors = anchorsOf(headingsOf(readFileSync(target, "utf8")))
    return anchors.includes(decodeURI(anchor)) ? [] : [`${link}: no such heading`]
  })
}

describe("the japanese-writing skill", () => {
  test("ships under its own name and documents the text toolset", async () => {
    const found = (await readSkills(SKILLS_DIR)).find(({ skill }) => skill.id === SKILL_NAME)
    expect(found?.toolset).toBe(SKILL_TOOLSET)
    expect(basename(dirname(found?.skill.path ?? ""))).toBe(SKILL_NAME)
    expect(readFileSync(join(SKILLS_DIR, SKILL_NAME, "SKILL.md"), "utf8")).toMatch(
      new RegExp(`^name: ${SKILL_NAME}$`, "m"),
    )
  })

  test("routes to the tool and names its methods", async () => {
    const found = (await readSkills(SKILLS_DIR)).find(({ skill }) => skill.id === SKILL_NAME)
    expect(writingTextRead.toolset).toBe(SKILL_TOOLSET)
    for (const name of [writingTextRead.id, ...METHODS_NAMED]) expect(found?.skill.content).toContain(`\`${name}\``)
  })
})

describe("every file of the skills", () => {
  test("keeps its links to files and headings", () => {
    const markdown = files.filter((path) => path.endsWith(".md"))
    expect(markdown.length).toBeGreaterThan(0)
    const broken = markdown.flatMap((path) =>
      brokenLinks(path).map((problem) => `${relative(SKILLS_DIR, path)}: ${problem}`),
    )
    expect(broken).toEqual([])
  })

  test("names no harness, consumer or machine path", () => {
    const named = files.flatMap((path) => {
      const text = readFileSync(path, "utf8").toLowerCase()
      return FORBIDDEN.filter((name) => text.includes(name.toLowerCase())).map(
        (name) => `${relative(SKILLS_DIR, path)}: ${name}`,
      )
    })
    expect(named).toEqual([])
  })
})

describe("the link check", () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "skill-links-"))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  test("reads links outside code only", () => {
    expect(proseOf("[a](b.md)\n```md\n[c](d.md)\n```\n`[e](f.md)` [g](h.md#i)")).toBe("[a](b.md)\n [g](h.md#i)")
  })

  test("finds a missing file and a missing heading, and lets the others pass", () => {
    writeFileSync(join(dir, "other.md"), "# Other\n\n### `rule_id`\n")
    const page = join(dir, "page.md")
    writeFileSync(
      page,
      [
        "# Page",
        "[ok](other.md#rule_id) [same](#page) [web](https://example.com/x.md#y)",
        "[gone](missing.md) [wrong](other.md#nope) [self](#nowhere)",
      ].join("\n"),
    )
    expect(brokenLinks(page)).toEqual([
      "missing.md: no such file",
      "other.md#nope: no such heading",
      "#nowhere: no such heading",
    ])
  })
})
