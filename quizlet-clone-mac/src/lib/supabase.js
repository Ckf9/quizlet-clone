import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

let client = null

const PLACEHOLDERS = [
  'your-supabase-project-url',
  'your_supabase_url',
  'your-supabase-anon-key',
  'your_supabase_anon_key',
]

const isPlaceholder = (val) => typeof val !== 'string' || PLACEHOLDERS.includes(val.trim())

if (
  url &&
  key &&
  typeof url === 'string' &&
  typeof key === 'string' &&
  url.trim() !== '' &&
  key.trim() !== '' &&
  !isPlaceholder(url) &&
  !isPlaceholder(key) &&
  (url.startsWith('http://') || url.startsWith('https://'))
) {
  try {
    client = createClient(url, key)
  } catch (err) {
    console.warn('Failed to initialize Supabase client:', err)
    client = null
  }
}

export const supabase = client
