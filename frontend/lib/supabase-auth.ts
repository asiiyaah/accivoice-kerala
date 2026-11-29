import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

export type SupabaseSession = Session;

let instance: SupabaseClient | null = null;

function client(): SupabaseClient {
  if (instance) return instance;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY)
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to enable live sign-in.");
  instance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: "accivoice.supabase.auth.v1",
    },
  });
  return instance;
}

export const supabaseAuth = {
  isConfigured: () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY),

  async getSession(): Promise<SupabaseSession | null> {
    const { data, error } = await client().auth.getSession();
    if (error) throw new Error(error.message);
    return data.session;
  },

  async getAccessToken(): Promise<string | null> {
    return (await this.getSession())?.access_token ?? null;
  },

  async signIn(email: string, password: string): Promise<SupabaseSession> {
    const { data, error } = await client().auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    if (!data.session) throw new Error("Supabase did not return a signed-in session.");
    return data.session;
  },

  async signUp(email: string, password: string, name: string): Promise<SupabaseSession | null> {
    const { data, error } = await client().auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    if (error) throw new Error(error.message);
    return data.session;
  },

  async signOut(): Promise<void> {
    const { error } = await client().auth.signOut();
    if (error) throw new Error(error.message);
  },

  onChange(callback: () => void): () => void {
    const { data } = client().auth.onAuthStateChange(() => callback());
    return () => data.subscription.unsubscribe();
  },
};
