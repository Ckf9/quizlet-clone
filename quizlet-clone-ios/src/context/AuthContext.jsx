import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';

// Listen for deep links (com.armaan.quizlet://)
CapApp.addListener('appUrlOpen', async (data) => {
    if (data.url.includes('access_token') || data.url.includes('refresh_token')) {
        // Parse hash tokens
        const url = new URL(data.url);
        const hashParams = new URLSearchParams(url.hash.substring(1));
        const access_token = hashParams.get('access_token');
        const refresh_token = hashParams.get('refresh_token');

        if (access_token && refresh_token) {
            const { error } = await supabase.auth.setSession({
                access_token,
                refresh_token
            });
            if (!error) {
                // close browser if open
                Browser.close();
            }
        }
    }
});





// Listen for deep links (com.armaan.quizlet://)
App.addListener('appUrlOpen', async (data) => {
    if (data.url.includes('access_token') || data.url.includes('refresh_token')) {
        // Parse hash tokens
        const url = new URL(data.url);
        const hashParams = new URLSearchParams(url.hash.substring(1));
        const access_token = hashParams.get('access_token');
        const refresh_token = hashParams.get('refresh_token');

        if (access_token && refresh_token) {
            const { error } = await supabase.auth.setSession({
                access_token,
                refresh_token
            });
            if (!error) {
                // close browser if open
                Browser.close();
            }
        }
    }
});

import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'

// ─── Context ───────────────────────────────────────────────────────────────────
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user,    setUser]    = useState(null)
  const [loading, setLoading] = useState(true)

  // ── Bootstrap: check existing session & set up Capacitor deep links ─────────
  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    // 1. Grab current session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      setLoading(false)
    })

    // 2. Subscribe to auth changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null)
      },
    )

    // 3. Setup Capacitor App Deep Link Listener (Native iOS/Android redirect)
    let appUrlListener = null
    if (Capacitor.isNativePlatform()) {
      appUrlListener = App.addListener('appUrlOpen', async ({ url }) => {
        if (url && url.includes('google-auth')) {
          await Browser.close()

          // Parse hash fragments access_token, refresh_token
          const hashIndex = url.indexOf('#')
          if (hashIndex !== -1) {
            const hash = url.substring(hashIndex + 1)
            const params = new URLSearchParams(hash)
            const accessToken = params.get('access_token')
            const refreshToken = params.get('refresh_token')

            if (accessToken && refreshToken) {
              await supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              })
            }
          }
        }
      })
    }

    return () => {
      subscription.unsubscribe()
      if (appUrlListener) {
        appUrlListener.remove()
      }
    }
  }, [])

  // ── Sign in with Google (supports both Web and Native iOS/Capacitor) ───────
  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      console.warn('[Auth] Supabase not configured — skipping sign-in')
      return
    }

    const isNative = Capacitor.isNativePlatform()
    const redirectUrl = isNative
      ? 'com.armaan.quizlet://google-auth'
      : window.location.origin

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
        skipBrowserRedirect: isNative,
      },
    })

    if (error) {
      console.error('[Auth] Google sign-in error:', error.message)
      return
    }

    if (isNative && data?.url) {
      await Browser.open({ url: data.url })
    }
  }, [])

  // ── Sign out ──────────────────────────────────────────────────────────────
  const signOut = useCallback(async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) console.error('[Auth] Sign-out error:', error.message)
    setUser(null)
  }, [])


  const syncDataToCloud = async (state) => {
    if (!user) return;
    try {
       const { error } = await supabase
         .from('user_data')
         .upsert({ id: user.id, data: state }, { onConflict: 'id' });
       if (error) console.error("Cloud sync error:", error);
    } catch (e) {
       console.error(e);
    }
  };

  const loadDataFromCloud = async () => {
    if (!user) return null;
    try {
      const { data, error } = await supabase
        .from('user_data')
        .select('data')
        .eq('id', user.id)
        .single();

      if (data && data.data) {
         return data.data;
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  };

  const value = {
    syncDataToCloud,
    loadDataFromCloud,
    user,
    loading,
    signInWithGoogle,
    signOut,
    isAuthenticated: !!user,
    /** True when Supabase is properly configured */
    isSupabaseReady: !!supabase,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be inside <AuthProvider>')
  return ctx
}
