'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/arc/skeleton/skeleton';
import type { RichEditorProps } from './RichEditor';

const LazyRichEditor = dynamic(
  () => import('./RichEditor').then((mod) => mod.RichEditor),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-[var(--radius-panel)] border border-(--border) bg-(--surface) p-5">
        <Skeleton label="エディタを読み込み中" lines={6} />
      </div>
    ),
  },
);

/**
 * Tiptap 3 を含む重いエディタバンドルを `next/dynamic` で遅延読み込みするラッパーコンポーネント。
 *
 * @param props `RichEditor` と同一のプロパティ
 * @returns 遅延ロードされる統合エディタ JSX 要素
 */
export function DynamicRichEditor(props: RichEditorProps) {
  return <LazyRichEditor {...props} />;
}
