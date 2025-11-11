import { createClient } from "@supabase/supabase-js";

// Use environment variables for Supabase configuration
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://tcpzfkrpyjgsfrzxddta.supabase.co";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRjcHpma3JweWpnc2ZyenhkZHRhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk2NDQ3OTEsImV4cCI6MjA3NTIyMDc5MX0.6sY3WOe9GdrMbpBnEo-a3t9WaaD6zkT6NxJi3U7zAQw";

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Missing Supabase URL or Anon Key. Please check your environment variables.");
}

// Create a single supabase client for interacting with your database
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
});

// Export the initialized client as default
export default supabase;
