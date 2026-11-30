// team.json (the public team list on the Agents page) stays in step with .claude/agents/*.md.
// Copied fields (id, name, model, color, personality, description) are rebuilt from the agent files with the server's
// own parser (netlify/lib/agents.mjs) and must match exactly. Own fields (group, role, examples) live only in team.json:
// every agent needs a known group, a role (up to 60 characters) and 2-3 examples (up to 120 characters each); a value
// may be a string or { en, es }. No extra ids, no duplicates, Giulia first.
//
// Run with --write to refresh the copied fields (and add new agents, drop removed ones) while keeping the own fields.
// It's a helper you run by hand, not a build step: nothing runs on Netlify. Then fill in any empty group/role/examples.
import { readFileSync, writeFileSync } from "node:fs";
import { ok, done, ROOT } from "../../_tools/app.mjs";
import { agentFiles } from "../../../netlify/lib/agents.mjs";

const FILE = ROOT + "team.json";
const COPIED = ["id", "name", "model", "color", "personality", "description"];
const team = JSON.parse(readFileSync(FILE, "utf8"));
const files = agentFiles(ROOT);
const copied = (a) => Object.fromEntries(COPIED.map((k) => [k, a[k]]));

if (process.argv.includes("--write")) {
  const byId = new Map(files.map((a) => [a.id, a]));
  const kept = team.agents.filter((e) => byId.has(e.id)).map((e) => ({ ...copied(byId.get(e.id)), group: e.group ?? "", role: e.role ?? "", examples: e.examples ?? [] }));
  for (const a of files) if (!kept.some((e) => e.id === a.id)) kept.push({ ...copied(a), group: "", role: "", examples: [] });
  team.agents = kept;
  writeFileSync(FILE, JSON.stringify(team, null, 2) + "\n");
  console.log(`wrote ${FILE}: ${kept.length} agents`);
}

const groups = new Set(team.groups.map((g) => g.id));
const i18n = readFileSync(ROOT + "i18n.js", "utf8");
ok(team.groups.length > 0 && team.groups.every((g) => /^[a-z0-9-]+$/.test(g.id) && i18n.includes(`${g.label}:`)), "every group has an id and an i18n.js label key");
const ids = team.agents.map((e) => e.id);
ok(new Set(ids).size === ids.length, "no agent is listed twice");
ok(ids[0] === "orchestrator", "Giulia (orchestrator) is first");
const extra = ids.filter((id) => !files.some((a) => a.id === id));
ok(!extra.length, "no entry without an agent file " + extra.join(", "));
const texts = (v) => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v) : []);
const okText = (v, max) => texts(v).length > 0 && typeof (typeof v === "string" ? v : v.en) === "string" && texts(v).every((x) => typeof x === "string" && x.trim() && x.length <= max);
for (const a of files) {
  const e = team.agents.find((x) => x.id === a.id);
  if (!e) { ok(false, `${a.id}: no entry in team.json (run with --write, then add group, role and examples)`); continue; }
  const diff = COPIED.filter((k) => e[k] !== a[k]);
  ok(!diff.length, `${a.id}: copied fields match .claude/agents/${a.id}.md` + (diff.length ? ` (differs: ${diff.join(", ")}; run with --write)` : ""));
  ok(groups.has(e.group), `${a.id}: group "${e.group}" is known`);
  ok(okText(e.role, 60), `${a.id}: has a role of up to 60 characters`);
  ok(Array.isArray(e.examples) && e.examples.length >= 2 && e.examples.length <= 3 && e.examples.every((x) => okText(x, 120)), `${a.id}: 2-3 example questions of up to 120 characters`);
  const own = Object.keys(e).filter((k) => !COPIED.includes(k) && !["group", "role", "examples"].includes(k));
  ok(!own.length, `${a.id}: no unknown fields ` + own.join(", "));
}
// Nothing in the public file that belongs behind /api/agents.
const raw = readFileSync(FILE, "utf8");
const keys = new Set(team.agents.flatMap((e) => Object.keys(e)));
ok(!/claude-(opus|sonnet|haiku)-\d/.test(raw) && !["modelId", "skills", "knowledge", "system", "prompt"].some((k) => keys.has(k)), "team.json holds no model API ids, skills, knowledge or prompts");
done();
