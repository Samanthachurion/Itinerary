// Checks the example manifest against the Chromium install requirements in the MDN notes:
// name/short_name, 192px and 512px icons, start_url, display, no prefer_related_applications.
import { readFileSync } from "node:fs";
import { ok, done } from "../../_tools/app.mjs";
const m = JSON.parse(readFileSync(new URL("./01-manifest.webmanifest", import.meta.url), "utf8"));
ok(!!(m.name || m.short_name), "has name or short_name");
ok(m.icons.some((i) => i.sizes === "192x192") && m.icons.some((i) => i.sizes === "512x512"), "has 192px and 512px icons");
ok(typeof m.start_url === "string", "has start_url");
ok(["standalone", "fullscreen", "minimal-ui"].includes(m.display), "display is installable (standalone on iOS)");
ok(m.prefer_related_applications !== true, "doesn't prefer a store app");
ok(m.icons.some((i) => i.purpose === "maskable"), "includes a maskable icon for Android");
done();
