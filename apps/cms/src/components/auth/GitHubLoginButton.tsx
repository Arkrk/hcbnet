'use client';

import { useState } from 'react';
import { AlertCircle } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export interface GitHubLoginButtonProps {
  nextPath?: string;
  disabled?: boolean;
}

/**
 * GitHub OAuth によるログインフローを開始するクライアントボタンコンポーネント。
 *
 * @param props ログイン後の遷移先パスとボタン無効化状態
 * @returns GitHub ログインボタンとエラー表示を含む JSX 要素
 */
export function GitHubLoginButton({
  nextPath = '/',
  disabled = false,
}: GitHubLoginButtonProps) {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /**
   * Supabase Auth 経由で GitHub OAuth 認可画面へリダイレクトする。
   */
  const handleLogin = async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = new URL('/auth/callback', window.location.origin);
      if (nextPath && nextPath !== '/') {
        callbackUrl.searchParams.set('next', nextPath);
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'github',
        options: {
          redirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        setErrorMessage(`GitHub ログインの開始に失敗しました: ${error.message}`);
        setLoading(false);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : '予期しないエラーが発生しました。';
      setErrorMessage(message);
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="primary"
        size="lg"
        loading={loading}
        disabled={disabled}
        onClick={handleLogin}
        className="w-full"
      >
        <span className="inline-flex items-center gap-2.5">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width={18}
            height={18}
            fill="currentColor"
          >
            <path d="M12 1.27a11 11 0 0 0-3.48 21.46c.55.09.73-.24.73-.53v-1.85c-3.03.66-3.67-1.45-3.67-1.45-.5-1.26-1.21-1.6-1.21-1.6-.99-.68.07-.67.07-.67 1.09.08 1.67 1.13 1.67 1.13.97 1.66 2.54 1.18 3.16.9.1-.7.38-1.18.69-1.45-2.42-.27-4.96-1.21-4.96-5.38 0-1.19.42-2.16 1.12-2.92-.11-.28-.49-1.39.11-2.89 0 0 .92-.29 3 1.12a10.4 10.4 0 0 1 5.46 0c2.08-1.41 3-1.12 3-1.12.6 1.5.22 2.61.11 2.89.7.76 1.12 1.73 1.12 2.92 0 4.18-2.54 5.1-4.97 5.37.39.34.74 1.01.74 2.04v3.02c0 .29.19.63.74.53A11 11 0 0 0 12 1.27Z" />
          </svg>
          <span>GitHub でログイン</span>
        </span>
      </Button>

      {errorMessage ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-(--danger)/30 bg-(--danger)/10 px-3.5 py-2.5 text-sm text-(--danger)"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{errorMessage}</span>
        </p>
      ) : null}
    </div>
  );
}
