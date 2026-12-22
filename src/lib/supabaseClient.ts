import { createClient, SupabaseClient } from '@supabase/supabase-js';

// 環境変数からSupabaseの接続情報を取得する
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * Supabaseの環境変数が有効に設定されているかを判定する
 */
export const isSupabaseConfigured: boolean = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('https://') &&
    !supabaseUrl.includes('your-project-id')
);

/**
 * Supabaseクライアントのインスタンス（未設定時はnullとなりローカル保存モードで動作する）
 */
export const supabaseClient: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;
