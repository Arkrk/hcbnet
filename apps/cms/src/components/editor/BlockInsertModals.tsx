'use client';

import { useState } from 'react';
import type { OgpData } from '@hcbnet/types';
import { Globe, Play } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { Input } from '@/components/arc/input/input';
import { Select } from '@/components/arc/select/select';
import { Textarea } from '@/components/arc/textarea/textarea';
import { MediaPickerDialog } from '@/components/features/media/MediaPickerDialog';
import { extractYouTubeVideoId } from '@/lib/cms/slug';
import type { CalloutVariant } from './extensions';
import type { GalleryColumns, GalleryLayout } from './gallery-types';

export type InsertModalKind =
  | null
  | 'callout'
  | 'linkCard'
  | 'youtube'
  | 'blockSpoiler'
  | 'inlineLink'
  | 'footnote'
  | 'image'
  | 'gridGallery'
  | 'carouselGallery';

export interface BlockInsertModalsProps {
  activeModal: InsertModalKind;
  onClose: () => void;
  onInsertCallout: (variant: CalloutVariant, title: string, body: string) => void;
  onInsertLinkCard: (url: string) => void;
  onInsertYouTube: (videoId: string) => void;
  onInsertBlockSpoiler: (title: string, body: string) => void;
  onInsertInlineLink: (url: string, text: string) => void;
  onInsertFootnote: (id: string, noteText: string) => void;
  onInsertImage: (url: string, alt: string) => void;
  onInsertImages?: (images: Array<{ url: string; alt: string }>) => void;
  onInsertGallery?: (
    layout: GalleryLayout,
    images: Array<{ url: string; alt: string }>,
    columns?: GalleryColumns,
  ) => void;
  suggestedFootnoteId?: string;
  mediaFolder?: string;
}

const CALLOUT_OPTIONS: Array<{ value: CalloutVariant; label: string }> = [
  { value: 'note', label: 'Note（メモ・補足）' },
  { value: 'important', label: 'Important（重要ポイント）' },
  { value: 'warning', label: 'Warning（注意・警告）' },
];

/**
 * エディタから独自ブロック（コールアウト・OGP リンクカード・YouTube・スポイラー・リンク・脚注・R2 画像・ギャラリー）を
 * 挿入するための統合モーダル群。
 *
 * @param props 表示中のモーダル種別および各種挿入コールバック
 * @returns モーダルダイアログ JSX 要素
 */
export function BlockInsertModals({
  activeModal,
  onClose,
  onInsertCallout,
  onInsertLinkCard,
  onInsertYouTube,
  onInsertBlockSpoiler,
  onInsertInlineLink,
  onInsertFootnote,
  onInsertImage,
  onInsertImages,
  onInsertGallery,
  suggestedFootnoteId = '1',
  mediaFolder = 'blog',
}: BlockInsertModalsProps) {
  // Callout 用
  const [calloutVariant, setCalloutVariant] = useState<CalloutVariant>('note');
  const [calloutTitle, setCalloutTitle] = useState('');
  const [calloutBody, setCalloutBody] = useState('');

  // Link Card 用
  const [cardUrl, setCardUrl] = useState('');
  const [ogpPreview, setOgpPreview] = useState<OgpData | null>(null);
  const [ogpLoading, setOgpLoading] = useState(false);
  const [ogpError, setOgpError] = useState<string | null>(null);

  // YouTube 用
  const [youtubeInput, setYoutubeInput] = useState('');
  const [youtubeError, setYoutubeError] = useState<string | null>(null);

  // Block Spoiler 用
  const [spoilerTitle, setSpoilerTitle] = useState('ネタバレを表示');
  const [spoilerBody, setSpoilerBody] = useState('');

  // Inline Link 用
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');

  // Footnote 用
  const [footnoteId, setFootnoteId] = useState('');
  const [footnoteBody, setFootnoteBody] = useState('');
  const [footnoteError, setFootnoteError] = useState<string | null>(null);

  /**
   * 入力された URL の OGP 情報を `/api/ogp` から取得し、挿入前プレビューを表示する。
   */
  async function handleFetchOgp() {
    if (!cardUrl.trim()) {
      setOgpError('URL を入力してください。');
      return;
    }
    setOgpLoading(true);
    setOgpError(null);
    setOgpPreview(null);

    try {
      const response = await fetch('/api/ogp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cardUrl.trim() }),
      });
      const data = (await response.json().catch(() => null)) as
        | (OgpData & { error?: string })
        | null;

      if (!response.ok || !data?.url) {
        setOgpError(data?.error ?? 'OGP 情報の取得に失敗しました。');
        return;
      }
      setOgpPreview(data);
    } catch {
      setOgpError('OGP API への接続に失敗しました。');
    } finally {
      setOgpLoading(false);
    }
  }

  /**
   * エラー状態をリセットしてモーダルを閉じる。
   */
  function closeAndReset() {
    setOgpError(null);
    setYoutubeError(null);
    setFootnoteError(null);
    onClose();
  }

  const effectiveFootnoteId = footnoteId.trim() || suggestedFootnoteId;
  const isGalleryModal =
    activeModal === 'gridGallery' || activeModal === 'carouselGallery';
  const galleryLayout: GalleryLayout =
    activeModal === 'carouselGallery' ? 'carousel' : 'grid';

  return (
    <>
      {/* コールアウト挿入モーダル */}
      <Dialog
        open={activeModal === 'callout'}
        onOpenChange={(open) => {
          if (!open) closeAndReset();
        }}
      >
        <DialogContent
          title="コールアウトを挿入"
          description=":::note / :::important / :::warning ブロックを挿入します。"
        >
          <div className="mt-4 flex flex-col gap-4">
            <Select
              label="種類"
              value={calloutVariant}
              onValueChange={(value) => setCalloutVariant(value as CalloutVariant)}
              options={CALLOUT_OPTIONS}
            />
            <Input
              label="タイトル（任意）"
              placeholder="例: 補足事項"
              value={calloutTitle}
              onChange={(event) => setCalloutTitle(event.target.value)}
            />
            <Textarea
              label="本文"
              rows={4}
              placeholder="コールアウト内に表示する内容を入力してください"
              value={calloutBody}
              onChange={(event) => setCalloutBody(event.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={closeAndReset}>
                キャンセル
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  onInsertCallout(
                    calloutVariant,
                    calloutTitle.trim(),
                    calloutBody.trim() || 'ここに内容を入力',
                  );
                  setCalloutTitle('');
                  setCalloutBody('');
                  closeAndReset();
                }}
              >
                挿入する
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* OGP リンクカード挿入モーダル */}
      <Dialog
        open={activeModal === 'linkCard'}
        onOpenChange={(open) => {
          if (!open) closeAndReset();
        }}
      >
        <DialogContent
          title="OGP リンクカードを挿入"
          description="URL の OGP 情報を取得して ::link-card[URL] ブロックとして挿入します。"
        >
          <div className="mt-4 flex flex-col gap-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <Input
                  label="URL"
                  type="url"
                  placeholder="https://example.com/article"
                  value={cardUrl}
                  onChange={(event) => {
                    setCardUrl(event.target.value);
                    setOgpError(null);
                  }}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="md"
                loading={ogpLoading}
                onClick={() => void handleFetchOgp()}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Globe size={15} aria-hidden="true" />
                  <span>OGP を取得</span>
                </span>
              </Button>
            </div>

            {ogpError ? (
              <Alert tone="danger" title="取得エラー">
                {ogpError}
              </Alert>
            ) : null}

            {ogpPreview ? (
              <div className="flex items-stretch justify-between gap-3 overflow-hidden rounded-[var(--radius-panel)] border border-(--border) bg-(--surface-muted) p-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p
                    className="truncate text-(--foreground)"
                    style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}
                  >
                    {ogpPreview.title}
                  </p>
                  {ogpPreview.description ? (
                    <p
                      className="line-clamp-2 text-(--text-secondary)"
                      style={{ fontSize: 'var(--text-xs)' }}
                    >
                      {ogpPreview.description}
                    </p>
                  ) : null}
                  <p
                    className="truncate text-(--text-muted)"
                    style={{ fontSize: 'var(--text-xs)' }}
                  >
                    {ogpPreview.siteName ?? ogpPreview.url}
                  </p>
                </div>
                {ogpPreview.image ? (
                  <div className="h-20 w-32 shrink-0 overflow-hidden rounded-[calc(var(--radius-panel)-12px)] bg-(--surface)">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ogpPreview.image}
                      alt={ogpPreview.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={closeAndReset}>
                キャンセル
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={!cardUrl.trim()}
                onClick={() => {
                  const target = ogpPreview?.url ?? cardUrl.trim();
                  if (!/^https?:\/\//i.test(target)) {
                    setOgpError('http:// または https:// で始まる URL を入力してください。');
                    return;
                  }
                  onInsertLinkCard(target);
                  setCardUrl('');
                  setOgpPreview(null);
                  closeAndReset();
                }}
              >
                挿入する
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* YouTube 埋め込みモーダル */}
      <Dialog
        open={activeModal === 'youtube'}
        onOpenChange={(open) => {
          if (!open) closeAndReset();
        }}
      >
        <DialogContent
          title="YouTube 動画を埋め込む"
          description="YouTube の URL または 11 文字の動画 ID を入力すると ::youtube[id] を挿入します。"
        >
          <div className="mt-4 flex flex-col gap-4">
            <Input
              label="YouTube URL または動画 ID"
              placeholder="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
              value={youtubeInput}
              onChange={(event) => {
                setYoutubeInput(event.target.value);
                setYoutubeError(null);
              }}
            />

            {youtubeError ? (
              <Alert tone="danger" title="入力エラー">
                {youtubeError}
              </Alert>
            ) : null}

            {extractYouTubeVideoId(youtubeInput) ? (
              <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-(--border) bg-(--surface-muted) p-3">
                <Play size={18} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p
                    className="text-(--foreground)"
                    style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}
                  >
                    動画 ID: {extractYouTubeVideoId(youtubeInput)}
                  </p>
                  <p
                    className="text-(--text-muted)"
                    style={{ fontSize: 'var(--text-xs)' }}
                  >
                    ::youtube[{extractYouTubeVideoId(youtubeInput)}] として挿入されます
                  </p>
                </div>
              </div>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={closeAndReset}>
                キャンセル
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  const id = extractYouTubeVideoId(youtubeInput);
                  if (!id) {
                    setYoutubeError('有効な YouTube URL または 11 文字の動画 ID を入力してください。');
                    return;
                  }
                  onInsertYouTube(id);
                  setYoutubeInput('');
                  closeAndReset();
                }}
              >
                挿入する
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ブロックスポイラー挿入モーダル */}
      <Dialog
        open={activeModal === 'blockSpoiler'}
        onOpenChange={(open) => {
          if (!open) closeAndReset();
        }}
      >
        <DialogContent
          title="スポイラーブロックを挿入"
          description="ブロック全体にぼかしをかけて隠すネタバレブロック（:::spoiler[タイトル]）を挿入します。"
        >
          <div className="mt-4 flex flex-col gap-4">
            <Input
              label="スポイラーラベル"
              placeholder="ネタバレを表示"
              value={spoilerTitle}
              onChange={(event) => setSpoilerTitle(event.target.value)}
            />
            <Textarea
              label="隠す本文"
              rows={4}
              placeholder="ネタバレを含む内容を入力してください"
              value={spoilerBody}
              onChange={(event) => setSpoilerBody(event.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={closeAndReset}>
                キャンセル
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  onInsertBlockSpoiler(
                    spoilerTitle.trim() || 'ネタバレを表示',
                    spoilerBody.trim() || 'ここに内容を入力',
                  );
                  setSpoilerBody('');
                  closeAndReset();
                }}
              >
                挿入する
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* インラインリンク挿入モーダル */}
      <Dialog
        open={activeModal === 'inlineLink'}
        onOpenChange={(open) => {
          if (!open) closeAndReset();
        }}
      >
        <DialogContent
          title="リンクを設定"
          description="選択中のテキストにリンクを適用するか、新しいインラインリンクを挿入します。"
        >
          <div className="mt-4 flex flex-col gap-4">
            <Input
              label="リンク先 URL"
              type="url"
              placeholder="https://example.com"
              value={linkUrl}
              onChange={(event) => setLinkUrl(event.target.value)}
            />
            <Input
              label="表示テキスト（未選択時に使用）"
              placeholder="リンクのラベル"
              value={linkText}
              onChange={(event) => setLinkText(event.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={closeAndReset}>
                キャンセル
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={!linkUrl.trim()}
                onClick={() => {
                  onInsertInlineLink(linkUrl.trim(), linkText.trim());
                  setLinkUrl('');
                  setLinkText('');
                  closeAndReset();
                }}
              >
                適用する
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 脚注挿入モーダル */}
      <Dialog
        open={activeModal === 'footnote'}
        onOpenChange={(open) => {
          if (!open) closeAndReset();
        }}
      >
        <DialogContent
          title="脚注を挿入"
          description="カーソル位置に参照番号 [^id] を挿入し、記事末尾に脚注定義を追加します。"
        >
          <div className="mt-4 flex flex-col gap-4">
            {footnoteError ? (
              <Alert tone="danger" title="入力エラー">
                {footnoteError}
              </Alert>
            ) : null}
            <Input
              label="脚注 ID（未入力時は自動採番）"
              placeholder={suggestedFootnoteId}
              value={footnoteId}
              onChange={(event) => {
                setFootnoteId(event.target.value);
                setFootnoteError(null);
              }}
              description={`英数字・ハイフン・アンダースコアが使えます（現在: [^${effectiveFootnoteId}]）。`}
            />
            <Textarea
              label="脚注の説明文"
              rows={3}
              placeholder="補足説明や出典を入力してください"
              value={footnoteBody}
              onChange={(event) => {
                setFootnoteBody(event.target.value);
                setFootnoteError(null);
              }}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={closeAndReset}>
                キャンセル
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  const id = effectiveFootnoteId;
                  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
                    setFootnoteError('脚注 ID は英数字・ハイフン・アンダースコアのみで入力してください。');
                    return;
                  }
                  onInsertFootnote(id, footnoteBody.trim() || '脚注の説明を入力');
                  setFootnoteId('');
                  setFootnoteBody('');
                  closeAndReset();
                }}
              >
                挿入する
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* R2 画像選択・アップロードモーダル（本文挿入時は複数選択に対応） */}
      <MediaPickerDialog
        open={activeModal === 'image'}
        onOpenChange={(open) => {
          if (!open) closeAndReset();
        }}
        folder={mediaFolder}
        title="記事へ画像を挿入"
        multiple
        onSelect={(url, key) => {
          const fallbackAlt = key?.split('/').pop()?.replace(/\.[^.]+$/, '') ?? '画像';
          onInsertImage(url, fallbackAlt);
        }}
        onSelectMultiple={(selectedItems) => {
          const images = selectedItems.map((entry) => ({
            url: entry.url,
            alt: entry.key.split('/').pop()?.replace(/\.[^.]+$/, '') ?? '画像',
          }));
          if (onInsertImages) {
            onInsertImages(images);
          } else {
            for (const image of images) {
              onInsertImage(image.url, image.alt);
            }
          }
        }}
      />

      {/* ギャラリー（グリッド / カルーセル）用の画像選択・アップロードモーダル */}
      <MediaPickerDialog
        open={isGalleryModal}
        onOpenChange={(open) => {
          if (!open) closeAndReset();
        }}
        folder={mediaFolder}
        title={
          galleryLayout === 'carousel'
            ? 'カルーセルギャラリーへ画像を選択'
            : 'グリッドギャラリーへ画像を選択'
        }
        multiple
        onSelect={(url, key) => {
          const fallbackAlt = key?.split('/').pop()?.replace(/\.[^.]+$/, '') ?? '画像';
          onInsertGallery?.(galleryLayout, [{ url, alt: fallbackAlt }], 3);
        }}
        onSelectMultiple={(selectedItems) => {
          const images = selectedItems.map((entry) => ({
            url: entry.url,
            alt: entry.key.split('/').pop()?.replace(/\.[^.]+$/, '') ?? '画像',
          }));
          onInsertGallery?.(galleryLayout, images, 3);
        }}
      />
    </>
  );
}
