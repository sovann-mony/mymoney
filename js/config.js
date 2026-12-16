// ============================================================
// MyMoney — configuration
// Fill these two values from your Supabase project:
//   Supabase Dashboard -> Project Settings -> API
//   - Project URL        -> SUPABASE_URL
//   - Project API keys -> anon / public  -> SUPABASE_ANON_KEY
//
// The anon key is safe to expose in a public repo: Row Level
// Security (see db/schema.sql) is what actually protects the data.
// ============================================================

window.APP_CONFIG = {
  SUPABASE_URL: "https://gqwqwmdgacqmjeyhuhzi.supabase.co",
  // Paste the "anon public" key between the quotes below
  // (Supabase -> Project Settings -> API Keys -> anon public -> Copy)
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdxd3F3bWRnYWNxbWpleWh1aHppIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczOTIwNjYsImV4cCI6MjExMjk2ODA2Nn0.8YCzBaXqYD_YFpkFyXObxYp76QYFNlpvXrTwWr6nrZo",

  // Fallback currency until a profile is loaded.
  DEFAULT_CURRENCY: "USD"
};
