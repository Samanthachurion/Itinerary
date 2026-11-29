// Runs the real parseGoogleList() from app.js on text copied from a Google Maps saved list
// (a shortened copy of the user's Italy list, with the tricky cases).
import { grab, ok, done } from "../../_tools/app.mjs";
const parse = new Function(grab("const RATING", "async function searchGooglePlace") + "; return parseGoogleList;")();
const copied = `
Add a place


Gesù e Maria, Rome
4.8(429)
Catholic church


Note


Ponte Sisto


Note


Risoelatte Duomo
4.5(3,496)
€30–40
· Italian


Note


Sedico
Province of Belluno
Italy


Note


Basilica of Santa Maria in Trastevere
4.8(23,862)
Basilica
Lleva una carta a san antonio


Trevi Fountain
4.7(532,245)
Fountain


Note


Trevi Fountain
4.7(532,245)
Fountain
`;
const places = parse(copied);
ok(places.length === 6, `6 places found (got ${places.length}); "Add a place" and "Note" ignored; duplicate Trevi removed`);
ok(places.find((p) => p.name === "Ponte Sisto")?.address === "", "a place with no details keeps an empty address");
ok(places.find((p) => p.name === "Risoelatte Duomo")?.note === "", "price lines aren't mistaken for notes");
ok(places.find((p) => p.name === "Sedico")?.address === "Province of Belluno, Italy", "places without a rating use their lines as the address");
ok(places.find((p) => p.name.startsWith("Basilica"))?.note === "Lleva una carta a san antonio", "the user's own note is kept");
done();
