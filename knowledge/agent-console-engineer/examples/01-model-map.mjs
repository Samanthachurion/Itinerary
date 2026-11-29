// Every agent maps to a Claude API model ID, and the IDs match the official models page note
// (docs/claude-models.md). Each agent's system prompt holds its own instructions, skills and knowledge.
import { readFileSync } from "node:fs";
import { ok, done, ROOT } from "../../_tools/app.mjs";
import { listAgents, systemPrompt, modelFor } from "../../../netlify/lib/agents.mjs";

const note = readFileSync(new URL("../docs/claude-models.md", import.meta.url), "utf8");
const map = JSON.parse(readFileSync(ROOT + "netlify/lib/agent-models.json", "utf8"));
for (const [tier, id] of Object.entries(map.models))
  ok(note.includes(`| \`${tier}\` |`) && note.includes(`\`${id}\``), `${tier} -> ${id} matches the models note`);
ok(map.source === "https://platform.claude.com/docs/en/models/overview" && /^\d{4}-\d{2}-\d{2}$/.test(map.retrieved), "the model map names its source and date");

const agents = listAgents(ROOT);
ok(agents.length >= 13 && agents[0].id === "orchestrator", `all ${agents.length} agents listed, orchestrator first`);
for (const a of agents) ok(a.modelId === map.models[a.model] && a.name && a.personality, `${a.id}: ${a.name}, ${a.model} -> ${a.modelId}`);

const sp = systemPrompt("security", ROOT).text;
ok(sp.includes("Your name is **Bruno**") && sp.includes("# Skill: web-security") && sp.includes("knowledge/security/docs/owasp-xss-prevention.md"),
  "Bruno's prompt: his instructions, a preloaded skill and his knowledge files");
ok(!sp.includes("Your name is **Giulia**"), "Bruno's prompt doesn't include another agent's instructions");
ok(systemPrompt("../../etc/passwd", ROOT) === null && systemPrompt("nobody", ROOT) === null, "unknown or path-like agent names are refused");

process.env.MODEL_HAIKU = "claude-haiku-test-override";
ok(modelFor("haiku") === "claude-haiku-test-override" && modelFor("gpt") === "", "MODEL_HAIKU overrides; unknown tiers map to nothing");
delete process.env.MODEL_HAIKU;
done();
