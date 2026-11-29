// Validates agent and skill files the way the meta-agent should before shipping them:
// frontmatter is the first line, YAML-ish fields parse, required fields exist, skills referenced exist,
// and only the orchestrator has the Agent tool. Runs on the sample and on the real team.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { ROOT, ok, done } from "../../_tools/app.mjs";

function frontmatter(file) {
  const text = readFileSync(file, "utf8");
  if (!text.startsWith("---\n")) return null;
  const block = text.split("---\n")[1];
  const data = {}; let listKey = null;
  for (const line of block.split("\n")) {
    if (/^\s+- /.test(line) && listKey) { data[listKey].push(line.replace(/^\s+- /, "").trim()); continue; }
    const m = line.match(/^([A-Za-z-]+):\s*(.*)$/);
    if (!m) continue;
    listKey = m[2] === "" ? m[1] : null;
    data[m[1]] = m[2] === "" ? [] : m[2].replace(/^"(.*)"$/, "$1");
  }
  return data;
}
const skillsDir = path.join(ROOT, ".claude/skills");
const skillExists = (s) => existsSync(path.join(skillsDir, s, "SKILL.md"));

function checkAgent(file, { team }) {
  const d = frontmatter(file), name = path.basename(file);
  ok(!!d, `${name}: frontmatter starts on line 1`);
  if (!d) return;
  ok(/^[a-z0-9-]+$/.test(d.name || ""), `${name}: name is lowercase-with-hyphens`);
  ok(!!d.description && d.description.length < 400, `${name}: has a short description`);
  ok((d.skills || []).every(skillExists), `${name}: every listed skill exists`);
  const tools = (d.tools || "").split(",").map((t) => t.trim());
  if (team) ok(tools.includes("Agent") === (d.name === "orchestrator"), `${name}: only the orchestrator has Agent`);
  ok(/## Before you answer/.test(readFileSync(file, "utf8")), `${name}: has a "Before you answer" section`);
}

checkAgent(path.join(ROOT, "knowledge/meta-agent/examples/01-agent-file/accessibility-auditor.md"), { team: false });
for (const f of readdirSync(path.join(ROOT, ".claude/agents"))) checkAgent(path.join(ROOT, ".claude/agents", f), { team: true });
// Brains: every team agent sets a valid model, and docs/agent-brains.md lists the same name and model.
const brains = readFileSync(path.join(ROOT, "docs/agent-brains.md"), "utf8");
for (const f of readdirSync(path.join(ROOT, ".claude/agents"))) {
  const file = path.join(ROOT, ".claude/agents", f), d = frontmatter(file), text = readFileSync(file, "utf8");
  ok(["opus", "sonnet", "haiku"].includes(d.model), `${f}: model is opus, sonnet or haiku (${d.model})`);
  const name = (text.match(/Your name is \*\*(\w+)\*\*/) || [])[1];
  ok(!!name && brains.includes(`| \`${d.name}\` | **${name}** | \`${d.model}\` |`), `${f}: name ${name} and model match docs/agent-brains.md`);
}
for (const s of readdirSync(skillsDir)) {
  const d = frontmatter(path.join(skillsDir, s, "SKILL.md"));
  ok(d && d.name === s && d.description, `skill ${s}: name matches folder and has a description`);
}
done();
