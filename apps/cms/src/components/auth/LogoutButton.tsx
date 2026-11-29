'use client';

import { Logout } from 'reicon-react';
import { Button } from '@/components/arc/button/button';

/**
 * CMS 管理画面からサインアウトするためのログアウトボタンコンポーネント。
 *
 * @returns `/auth/logout` へ POST 送信するログアウトフォーム
 */
export function LogoutButton() {
  return (
    <form action="/auth/logout" method="post">
      <Button type="submit" variant="ghost" size="sm">
        <span className="inline-flex items-center gap-1.5">
          <Logout size={15} />
          <span>ログアウト</span>
        </span>
      </Button>
    </form>
  );
}
