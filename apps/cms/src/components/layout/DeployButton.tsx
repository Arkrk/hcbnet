'use client';

import { useState } from 'react';
import { Rocket } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';

export interface DeployButtonProps {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

/**
 * 公開用 Astro 静的サイトの Deploy Hook を実行して再ビルドをトリガーするボタンコンポーネント。
 *
 * @param props ボタンバリアント・サイズ・幅オプション
 * @returns デプロイ実行ボタンの JSX 要素
 */
export function DeployButton({
  variant = 'secondary',
  size = 'sm',
  fullWidth = false,
}: DeployButtonProps) {
  const [loading, setLoading] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const { toast } = useToastStack();

  /**
   * `/api/deploy` へ POST リクエストを送信し、結果をインプレースおよびトーストで通知する。
   */
  async function handleDeploy() {
    if (loading) {
      return;
    }
    setLoading(true);
    setStatusLabel(null);

    try {
      const response = await fetch('/api/deploy', { method: 'POST' });
      const data = (await response.json().catch(() => null)) as
        | { triggered?: boolean; error?: string }
        | null;

      if (!response.ok || !data?.triggered) {
        const message = data?.error ?? 'サイトの再ビルド要求に失敗しました。';
        setStatusLabel('失敗');
        toast({
          type: 'error',
          title: 'デプロイ開始に失敗しました',
          description: message,
        });
        return;
      }

      setStatusLabel('開始しました');
      toast({
        type: 'success',
        title: 'サイト再ビルドを開始しました',
        description: '公開サイトの反映には数分かかる場合があります。',
      });
    } catch {
      setStatusLabel('失敗');
      toast({
        type: 'error',
        title: '通信エラーが発生しました',
        description: 'Deploy Hook API への接続を確認してください。',
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      loading={loading}
      onClick={handleDeploy}
      className={fullWidth ? 'w-full' : undefined}
    >
      <span className="inline-flex items-center gap-2">
        <Rocket size={16} aria-hidden="true" />
        <span>{statusLabel ? `サイト再ビルド (${statusLabel})` : 'サイト再ビルド'}</span>
      </span>
    </Button>
  );
}
