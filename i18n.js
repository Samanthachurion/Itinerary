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

    // Sign-in (auth.js)
    authSignInButton: "Sign in",
    authAccountButton: "Account",
    authTitle_signIn: "Sign in",
    authTitle_signUp: "Create an account",
    authTitle_forgot: "Reset your password",
    authTitle_newPassword: "Choose a new password",
    authTitle_account: "Your account",
    authSubmit_signIn: "Sign in",
    authSubmit_signUp: "Create account",
    authSubmit_forgot: "Send reset link",
    authSubmit_newPassword: "Save new password",
    authWorking: "One moment…",
    authSignedIn: "You're signed in.",
    authSignedOut: "You're signed out. Your trip is still saved on this device.",
    authCheckEmail: ({ email }) => `Check your email (${email}) for a link to finish creating your account.`,
    authResetSent: "If an account uses that email, we've sent a link to reset the password. Open it in this browser.",
    authPasswordSaved: "Password changed. You're signed in.",
    authGoogleFailed: "Google sign-in didn't finish. Please try again.",
    authLinkFailed: "That link didn't work. It may have expired or been opened in a different browser. Ask for a new one.",
    authNeedEmail: "Enter your email address.",
    authNeedPassword: "Enter a password of at least 8 characters.",
    authError_invalid_credentials: "That email and password don't match. Try again, or reset your password.",
    authError_email_not_confirmed: "Confirm your email first. Check your inbox for the link we sent.",
    authError_weak_password: "Choose a longer password, at least 8 characters.",
    authError_same_password: "Choose a password you haven't used here before.",
    authError_over_email_send_rate_limit: "Too many emails sent. Wait a few minutes and try again.",
    authError_over_request_rate_limit: "Too many tries. Wait a few minutes and try again.",
    authError_email_address_invalid: "Check the email address and try again.",
    authError_validation_failed: "Check the email address and try again.",
    authError_signup_disabled: "New accounts can't be created right now.",
    authError_provider_disabled: "This sign-in option isn't turned on yet.",
    authError_offline: "Couldn't reach the sign-in service. Check your internet connection.",
    authError_other: "Something went wrong. Please try again.",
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
