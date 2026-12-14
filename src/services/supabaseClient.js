import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let rememberSession = true;
let sessionPersistenceConfigured = false;

const authStorage = {
  getItem(key) {
    if (typeof window === 'undefined') return null;
    if (!sessionPersistenceConfigured) {
      const localValue = window.localStorage.getItem(key);
      if (localValue !== null) {
        rememberSession = true;
        return localValue;
      }
      const sessionValue = window.sessionStorage.getItem(key);
      if (sessionValue !== null) {
        rememberSession = false;
        return sessionValue;
      }
      return null;
    }
    const preferredStorage = rememberSession ? window.localStorage : window.sessionStorage;
    const fallbackStorage = rememberSession ? window.sessionStorage : window.localStorage;
    return preferredStorage.getItem(key) ?? fallbackStorage.getItem(key);
  },
  setItem(key, value) {
    if (typeof window === 'undefined') return;
    const preferredStorage = rememberSession ? window.localStorage : window.sessionStorage;
    const fallbackStorage = rememberSession ? window.sessionStorage : window.localStorage;
    fallbackStorage.removeItem(key);
    preferredStorage.setItem(key, value);
  },
  removeItem(key) {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  },
};

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: authStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  })
  : null;

export function setSupabaseSessionPersistence(remember) {
  rememberSession = Boolean(remember);
  sessionPersistenceConfigured = true;
}
