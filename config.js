// Paste your Google Maps API key between the quotes.
// It needs "Maps JavaScript API", "Geocoding API" and "Places API (New)" turned on.
// You can also leave this empty and paste the key into the app itself.
window.GOOGLE_MAPS_API_KEY = "";

// Optional sign-in (Supabase Auth). Leave both empty and the app works exactly as before, signed out.
// From Supabase: Project Settings > API Keys. Use the project URL and the PUBLISHABLE key
// (starts with sb_publishable_, or the legacy "anon" key). NEVER the secret / service_role key:
// it bypasses all security rules. The app refuses to start sign-in if it sees one.
// Setup steps: docs/setup-supabase-auth.md
window.SUPABASE_URL = "";
window.SUPABASE_PUBLISHABLE_KEY = "";
