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

    // Links in the header of every page
    navTrip: "Trip",
    navHowItWorks: "How it works",
    navResources: "Resources",
    navGuide: "Setup guide",
    navAgents: "Agents",

    // Agent Console (agents.html, console.js). Only for super_admin; the server checks every request.
    consoleTitle: "Agents",
    consoleIntro: "Chat with the team that builds this app. Changes they suggest are saved to GitHub only when you approve them.",
    consoleLoading: "Loading the team…",
    consoleNotSetUpTitle: "Sign-in isn't set up yet",
    consoleNotSetUp: "The Agent Console needs sign-in with an admin account. The setup guide shows how to turn it on.",
    consoleOpenGuide: "Open the setup guide",
    consoleSignedOutTitle: "Sign in to use the Agent Console",
    consoleSignedOut: "Only an admin can chat with the agents.",
    consoleSignIn: "Sign in",
    consoleNotAdminTitle: "Only an admin can use the Agent Console",
    consoleNotAdmin: ({ email }) => `You're signed in as ${email}. Ask the site owner to give your account admin access.`,
    consoleOfflineTitle: "Couldn't reach the Agent Console",
    consoleOffline: "Check your internet connection, then try again.",
    consoleTryAgain: "Try again",
    consoleServerSetup: ({ names }) => `Chat is off until these are set in Netlify's environment variables: ${names}. The setup guide shows how.`,
    consoleTeam: "The team",
    consoleChatWith: ({ name }) => `Chat with ${name}`,
    consoleKnowledge: ({ docs, examples }) => `Knowledge: ${docs} note${docs === 1 ? "" : "s"}, ${examples} example${examples === 1 ? "" : "s"}`,
    consoleSkills: ({ n }) => `${n} skill${n === 1 ? "" : "s"}`,
    consoleSource: "source",
    consoleBack: "Team",
    consoleNewChat: "New chat",
    consoleEmptyChat: ({ name }) => `Ask ${name} something. They answer with their own instructions and knowledge. If they suggest changes, you'll see them here first; nothing is saved until you approve.`,
    consoleMessageLabel: ({ name }) => `Message ${name}`,
    consolePlaceholder: "Ask a question or describe a change",
    consoleSend: "Send",
    consoleThinking: ({ name }) => `${name} is thinking… This can take up to a minute.`,
    consoleYou: "You",
    consoleReadFiles: ({ files }) => `Read: ${files}`,
    consoleNoteTime: "Ran out of time for this message. Ask again, more specifically, to continue.",
    consoleNoteLength: "The answer was cut short. Ask for a shorter answer or a smaller change.",
    consoleNoteRefusal: "The agent declined to answer that.",
    consoleSendFailed: "Your message wasn't sent.",
    consoleCancel: "Cancel",
    consoleCancelLabel: ({ name }) => `Stop waiting for ${name}'s answer`,
    consoleCancelled: "Cancelled. Your message is back in the box, so you can change it or send it again.",
    consoleTooSlow: "The answer took too long (the server stops after a minute). Try again, or ask for something smaller.",
    consoleServerError: "The server had a problem. Try again in a moment.",
    consoleBadReply: "The answer came back empty. Try again in a moment.",
    consoleHttpError: ({ status }) => `Something went wrong (error ${status}). Try again; if it keeps happening, start a new chat.`,
    consoleAuthUnavailable: "Can't reach sign-in right now. Try again in a moment.",
    consoleCommitUnknown: "The server didn't answer clearly, so the commit may or may not have gone through. Check the commit list on GitHub before you approve again.",
    consoleProposalTitle: "Proposed changes",
    consoleCommitMessage: "Commit message",
    consoleFileNew: "New",
    consoleFileChanged: "Changed",
    consoleFileDeleted: "Deleted",
    consoleLines: ({ add, del }) => `+${add} −${del}`,
    consoleSensitiveWarning: "These files control hosting, sign-in or server code. Read every line before you approve.",
    consoleSensitiveFile: "Sensitive file",
    consoleConfirmSensitive: "I've read the changes to the sensitive files",
    consoleApprove: "Approve and commit",
    consoleDiscard: "Discard",
    consoleDiscarded: "Discarded. Nothing was committed.",
    consoleCommitting: "Committing to GitHub…",
    consoleCommitted: "Committed to main. Netlify will redeploy the site in a minute or two.",
    consoleViewCommit: "View the commit on GitHub",
    consoleCommitFailed: "Not committed.",
    consoleExpires: "You can approve this for 30 minutes.",
    consoleDiffTooBig: "This file is too large to compare line by line; the whole new version is shown.",
    consoleUnchangedLines: ({ n }) => `${n} unchanged line${n === 1 ? "" : "s"}`,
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

// Fixed labels in the HTML carry data-i18n="key" (and data-i18n-attr="aria-label" for attributes),
// so they come from this table too. The English in the HTML is only a fallback.
function applyText(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n, text = t(key);
    if (text === key) return;
    if (el.dataset.i18nAttr) el.setAttribute(el.dataset.i18nAttr, text); else el.textContent = text;
  });
}
if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => applyText());
  else applyText();
}
