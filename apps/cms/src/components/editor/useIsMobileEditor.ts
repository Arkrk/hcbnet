'use client';

import { useSyncExternalStore } from 'react';

const MOBILE_EDITOR_MEDIA_QUERY = '(max-width: 767px), (pointer: coarse)';

/**
 * モバイル環境判定用メディアクエリの変更を購読する。
 *
 * @param onStoreChange メディアクエリ状態変化時に React へ通知するコールバック
 * @returns 購読解除関数
 */
function subscribeMobileEditor(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mql = window.matchMedia(MOBILE_EDITOR_MEDIA_QUERY);
  mql.addEventListener('change', onStoreChange);
  return () => {
    mql.removeEventListener('change', onStoreChange);
  };
}

/**
 * 現在のクライアント環境がモバイル（狭幅ビューポートまたはタッチ主体のポインタ）かを返す。
 *
 * @returns モバイル環境であれば `true`
 */
function getMobileEditorSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(MOBILE_EDITOR_MEDIA_QUERY).matches;
}

/**
 * SSR 時の安全な初期スナップショット（デスクトップ基準）を返す。
 *
 * @returns 常に `false`
 */
function getMobileEditorServerSnapshot(): boolean {
  return false;
}

/**
 * エディタ UI をモバイルモード（フローティングツールバー表示・スラッシュコマンド非表示）で
 * 動作させるべきかどうかを SSR 安全に判定するフック。
 *
 * @returns モバイル環境の場合は `true`、PC 環境の場合は `false`
 */
export function useIsMobileEditor(): boolean {
  return useSyncExternalStore(
    subscribeMobileEditor,
    getMobileEditorSnapshot,
    getMobileEditorServerSnapshot,
  );
}
