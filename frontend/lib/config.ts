/** Runtime configuration from NEXT_PUBLIC_* env vars (see .env.example). */

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** true = in-browser mock data and demo accounts instead of the backend. */
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";

/**
 * Mock only /api/analyze (useful while the AI endpoint is down but the incident
 * backend is up). Defaults to USE_MOCK.
 */
const mockAnalyzeSetting = process.env.NEXT_PUBLIC_MOCK_ANALYZE;
export const MOCK_ANALYZE = mockAnalyzeSetting ? mockAnalyzeSetting === "true" : USE_MOCK;
