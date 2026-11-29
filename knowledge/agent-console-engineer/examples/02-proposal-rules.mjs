// The rules a proposed change must pass (netlify/lib/proposal.mjs): allowed paths, edits that must match exactly once,
// no secrets, and a seal that breaks if the browser changes anything.
import { ok, done } from "../../_tools/app.mjs";
import { checkPath, applyChange, buildFiles, findSecret, seal, open, blobSha, signingKey } from "../../../netlify/lib/proposal.mjs";

const allowed = ["app.js", "README.md", "docs/decisions.md", "guide/index.html", "knowledge/qa-engineer/examples/06-x.mjs"];
const sensitive = ["netlify.toml", "_headers", "netlify/functions/agent-chat.mjs", "config.js", "auth.js", "supabase/migrations/x.sql", ".claude/agents/security.md"];
const refused = ["", "/etc/passwd", "../outside.js", "docs/../../x.md", "a//b.js", ".env", "docs/.env.local", ".git/config", ".github/workflows/ci.yml",
  "vendor/supabase-js/supabase-2.119.2.js", "node_modules/x.js", ".hidden.js", "keys/server.pem", "docs/secret-notes.md", "run.sh", "image.png", "C:/x.js", "a\\b.js"];
for (const p of allowed) ok(checkPath(p).ok && !checkPath(p).sensitive, "allowed: " + p);
for (const p of sensitive) ok(checkPath(p).ok && checkPath(p).sensitive, "allowed with extra confirmation: " + p);
for (const p of refused) ok(!checkPath(p).ok, "refused: " + JSON.stringify(p));

const file = "const a = 1;\nconst b = 2;\nconst a2 = 1;\n";
ok(applyChange(file, { action: "edit", path: "x.js", find: "const b = 2;", replace: "const b = 3;" }).includes("const b = 3;"), "edit: replaces text found once");
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
ok(throws(() => applyChange(file, { action: "edit", path: "x.js", find: "= 1;", replace: "" })), "edit: text found twice is refused");
ok(throws(() => applyChange(file, { action: "edit", path: "x.js", find: "nope", replace: "" })), "edit: text not found is refused");
ok(throws(() => applyChange(null, { action: "delete", path: "x.js" })), "delete: a missing file is refused");

// Fake secrets are built at run time so this file never contains anything secret-shaped.
const fake = (prefix, n) => prefix + "x".repeat(n);
ok(findSecret("key = '" + fake("sk-" + "ant-api03-", 22) + "'") && findSecret(fake("github" + "_pat_", 24)) && findSecret(fake("sb_" + "secret_", 12))
  && findSecret("AIza" + "x".repeat(35)) && !findSecret("sb_publishable_abc"), "secrets are spotted; the publishable key is fine");

const repo = { "README.md": "# Hi\n" };
const read = async (p) => (p in repo ? { text: repo[p], sha: blobSha(repo[p]) } : null);
const files = await buildFiles([{ action: "edit", path: "README.md", find: "# Hi", replace: "# Hello" }, { action: "write", path: "docs/new.md", content: "new\n" }], read);
ok(files.length === 2 && files[0].baseSha === blobSha("# Hi\n") && files[1].baseSha === null && files[1].action === "create", "files carry their base SHA (null for new files)");
let err = "";
try { await buildFiles([{ action: "write", path: "docs/x.md", content: "token: ghp_" + "a".repeat(36) }], read); } catch (e) { err = e.message; }
ok(/looks like a GitHub token/.test(err), "a proposal containing a token is refused");
try { await buildFiles([{ action: "write", path: ".env", content: "X=1" }], read); err = ""; } catch (e) { err = e.message; }
ok(/never changed/.test(err), ".env is refused with a plain reason");

const key = signingKey({ githubToken: "ghtest_token" });
const sealed = seal({ user: "u1", files }, key);
ok(open(sealed, key).ok && open(sealed, key).data.files[0].path === "README.md", "a sealed proposal opens with the right key");
const evil = JSON.parse(Buffer.from(sealed.payload, "base64url").toString()); evil.files[0].after = "pwned";
ok(!open({ payload: Buffer.from(JSON.stringify(evil)).toString("base64url"), sig: sealed.sig }, key).ok, "changing the content breaks the seal");
ok(!open(sealed, signingKey({ githubToken: "another-token" })).ok, "a new GitHub token voids old proposals");
ok(!open(seal({ user: "u1", files }, key, Date.now() - 31 * 60 * 1000), key).ok, "proposals expire after 30 minutes");
ok(blobSha("hello\n") === "ce013625030ba8dba906f756967f9e9ca394464a", "blob SHA matches git hash-object");
done();
