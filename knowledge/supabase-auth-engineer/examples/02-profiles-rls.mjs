// Runs the real migration (supabase/migrations/*_profiles.sql) in a throwaway local Postgres with a
// stand-in auth schema (auth-standin.sql), then checks the Row Level Security rules as each role:
// own row only, role can never be changed from the app, no inserts or deletes, signed-out sees nothing.
// No network. If Postgres isn't installed, it says SKIP and exits 0.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, chmodSync, rmSync, copyFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT, ok, done } from "../../_tools/app.mjs";

const pgRoot = "/usr/lib/postgresql";
const ver = existsSync(pgRoot) ? readdirSync(pgRoot).sort().pop() : null;
const bin = ver && path.join(pgRoot, ver, "bin");
if (!bin || !existsSync(path.join(bin, "initdb"))) { console.log("SKIP no local Postgres; install postgresql to run this check"); process.exit(0); }

const asRoot = process.getuid?.() === 0;
const dir = mkdtempSync(path.join(os.tmpdir(), "pgtest-"));
chmodSync(dir, 0o777);
// stdio "ignore": the server started by pg_ctl keeps any pipe open, which would make this wait forever.
const run = (cmd, args) => asRoot ? execFileSync("runuser", ["-u", "postgres", "--", cmd, ...args], { stdio: "ignore" }) : execFileSync(cmd, args, { stdio: "ignore" });
const migration = path.join(ROOT, "supabase/migrations", readdirSync(path.join(ROOT, "supabase/migrations")).find((f) => f.endsWith("_profiles.sql")));
const standin = new URL("./auth-standin.sql", import.meta.url).pathname;
// Copy the SQL where the postgres user can read it.
copyFileSync(migration, path.join(dir, "m.sql")); copyFileSync(standin, path.join(dir, "s.sql"));
chmodSync(path.join(dir, "m.sql"), 0o644); chmodSync(path.join(dir, "s.sql"), 0o644);

run(path.join(bin, "initdb"), ["-D", path.join(dir, "data"), "-A", "trust", "-U", "postgres"]);
run(path.join(bin, "pg_ctl"), ["-D", path.join(dir, "data"), "-l", path.join(dir, "log"), "-o", `-k ${dir} -c listen_addresses=''`, "-w", "start"]);
const psql = (sql) => {
  const args = ["-h", dir, "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qtA", "-c", sql];
  const r = asRoot ? spawnSync("runuser", ["-u", "postgres", "--", path.join(bin, "psql"), ...args], { encoding: "utf8" }) : spawnSync(path.join(bin, "psql"), args, { encoding: "utf8" });
  return { ok: r.status === 0, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
};
const file = (f) => psql(`\\i ${path.join(dir, f)}`);
const as = (role, sub, sql) => psql(`begin; set local role ${role}; select set_config('request.jwt.claim.sub', '${sub}', true); ${sql}; commit;`);
const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222";

try {
  ok(file("s.sql").ok, "stand-in auth schema loads");
  const m = file("m.sql"); ok(m.ok, "migration runs" + (m.ok ? "" : " " + m.err));
  ok(file("m.sql").ok, "migration can be run again safely");

  psql(`insert into auth.users (id, email, raw_user_meta_data) values
    ('${A}', 'ana@example.com', '{"full_name":"Ana","role":"super_admin"}'),
    ('${B}', 'ben@example.com', '{}')`);
  ok(psql(`select role || ',' || display_name from public.profiles where id='${A}'`).out === "user,Ana",
    "sign-up trigger creates the profile with role 'user' (sign-up data can't set role)");

  const mine = as("authenticated", A, "select count(*) from public.profiles");
  ok(mine.ok && mine.out.split("\n").pop() === "1", "a signed-in user sees only their own row");
  ok(as("authenticated", A, "update public.profiles set display_name='Ana R' where id='" + A + "'").ok, "a user can change their display name");
  const role = as("authenticated", A, `update public.profiles set role='super_admin' where id='${A}'`);
  ok(!role.ok && /permission denied/.test(role.err), "a user can't change their role (permission denied)");
  ok(!as("authenticated", A, `update public.profiles set email='x@y.z' where id='${A}'`).ok, "a user can't change the email column");
  as("authenticated", A, `update public.profiles set display_name='hacked' where id='${B}'`);
  ok(psql(`select coalesce(display_name,'') from public.profiles where id='${B}'`).out === "", "a user can't change someone else's row");
  ok(!as("authenticated", A, `insert into public.profiles (id) values ('${A}')`).ok, "no inserts from the app");
  ok(!as("authenticated", A, `delete from public.profiles where id='${A}'`).ok, "no deletes from the app");
  ok(!as("anon", "", "select * from public.profiles").ok, "signed-out requests can't read profiles");

  // Second lock: even with a widened grant, the trigger still blocks role changes from the app roles.
  psql("grant update on public.profiles to authenticated");
  const widened = as("authenticated", A, `update public.profiles set role='super_admin' where id='${A}'`);
  ok(!widened.ok && /administrator/.test(widened.err), "trigger blocks role changes even if the grant is widened by mistake");
  psql("revoke update on public.profiles from authenticated; grant update (display_name) on public.profiles to authenticated");

  ok(psql(`update public.profiles set role='super_admin' where email='ana@example.com'`).ok &&
     psql(`select role from public.profiles where id='${A}'`).out === "super_admin", "the SQL Editor (postgres) can make someone super_admin");
  ok(!psql(`update public.profiles set role='owner' where id='${A}'`).ok, "role must be 'user' or 'super_admin'");
  psql(`delete from auth.users where id='${B}'`);
  ok(psql(`select count(*) from public.profiles where id='${B}'`).out === "0", "deleting the user deletes the profile");
} finally {
  try { run(path.join(bin, "pg_ctl"), ["-D", path.join(dir, "data"), "-m", "immediate", "stop"]); } catch {}
  rmSync(dir, { recursive: true, force: true });
}
done();
