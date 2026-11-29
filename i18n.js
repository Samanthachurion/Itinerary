// Italy Itinerary: the words the app shows.
// Every message app.js writes into the page comes from this table through t(key, values).
// English only for now. A Spanish table and a language switch come later (see docs/decisions.md).
// A value is either plain text or a function of the values passed to t(), used for plurals.

const STRINGS = {
  en: {
    // Your trip
    tripSummary: ({ stops, cities }) =>
      `${stops} stop${stops > 1 ? "s" : ""} in ${cities} cit${cities > 1 ? "ies" : "y"}`,
    emptyTrip: "No stops yet. Add your first place above.",
    openInGoogleMaps: "Open in Google Maps ↗",
    removeStop: "Remove",
    removeStopNamed: ({ name }) => `Remove ${name}`,
    confirmClearAll: "Remove all stops from your itinerary?",

    // Adding a stop
    gettingAddress: "Getting the address…",
    addressFilledIn: "Address filled in. Add a note if you like, then click Add.",
    addressNotFetched: "Couldn't get that address. Please type it in.",
    findingAddress: "Finding address…",
    stopAdded: ({ name, city }) => `Added "${name}" in ${city}.`,
    addressNotFound: "Couldn't find that address in Italy. Try adding the city, e.g. \"Via Roma 1, Firenze\".",

    // Importing a Google Maps list
    importEmpty: "Paste your list first.",
    importProgress: ({ n, total }) => `Finding places… ${n} of ${total}`,
    importAdded: ({ n }) => `Added ${n} place${n === 1 ? "" : "s"}.`,
    importAlready: ({ n }) => `${n} ${n === 1 ? "was" : "were"} already in your trip.`,
    importMissing: ({ n }) => `Couldn't find ${n}; add ${n === 1 ? "it" : "them"} with the form above:`,

    // The map
    mapKeyRejected: "Google Maps rejected the API key. Check the key, that Maps JavaScript API is enabled, and that this website is allowed.",
    mapLoadFailed: "Couldn't load Google Maps. Check your internet connection.",
  },
};

let LANG = "en";

// t("stopAdded", { name, city }) -> 'Added "Trevi" in Roma.'
// Falls back to English, then to the key itself, so a missing string never breaks the page.
function t(key, values = {}) {
  const s = STRINGS[LANG]?.[key] ?? STRINGS.en[key];
  if (s === undefined) return key;
  return typeof s === "function" ? s(values) : s;
}
