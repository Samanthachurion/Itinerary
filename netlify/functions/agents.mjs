// GET /api/agents: the team for the Agent Console (name, model, personality, knowledge, and team.json's group,
// role and examples). super_admin only. The public list without knowledge is the static /team.json.
import { settings, missing } from "../lib/env.mjs";
import { requireRole } from "../lib/guard.mjs";
import { json, fail } from "../lib/http.mjs";
import { listAgents, TEAM_GROUPS } from "../lib/agents.mjs";

export default async (req) => {
  if (req.method !== "GET") return fail(405, "Method not allowed.");
  const s = settings();
  const gate = await requireRole(req, { url: s.supabaseUrl, publishableKey: s.supabaseKey });
  if (!gate.ok) return fail(gate.status, gate.error, { code: gate.code });
  const agents = listAgents();
  if (!agents.length) return fail(500, "The agent files weren't bundled with the functions. Check included_files in netlify.toml.", { code: "no_agents" });
  return json(200, {
    ok: true,
    agents,
    groups: TEAM_GROUPS,
    you: { email: gate.user.email },
    setup: { missing: missing(s, ["claude", "github"]), repo: s.repo, branch: s.branch },
  });
};

export const config = { path: "/api/agents" };
