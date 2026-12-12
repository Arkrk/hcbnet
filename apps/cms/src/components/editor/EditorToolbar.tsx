'use client';

import type { CSSProperties, MouseEvent } from 'react';
import type { Editor } from '@tiptap/react';
import { Strikethrough } from 'lucide-react';
import {
  AlertCircle,
  Bold,
  CarouselH,
  Code,
  CodeSquare,
  DocAdd,
  EyeOff,
  Gallery,
  Globe,
  Grid,
  Grid2,
  Italic,
  Link2,
  Minus,
  OrderedList,
  QuoteUp,
  Redo,
  Undo,
  UnorderedList,
  Video,
} from 'reicon-react';
import { ButtonGroup } from '@/components/arc/button-group/button-group';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@/components/arc/toggle-group/toggle-group';
import type { InsertModalKind } from './BlockInsertModals';

export interface EditorToolbarProps {
  editor: Editor | null;
  inTable?: boolean;
  /** エディタ状態変化に伴う再描画同期用カウンター */
  editorTick?: number;
  onOpenModal: (modal: InsertModalKind) => void;
  /** テキスト選択中にリンクボタンを押した際、フローティングリンク編集を開くハンドラ */
  onOpenSelectionLink?: () => void;
  /** フローティング表示のアンカー種別（全面エディタではビューポート固定、埋め込みでは sticky） */
  floating?: 'viewport' | 'sticky';
}

/**
 * ツールバーボタン押下時にエディタのテキスト選択が解除されるのを防ぐ。
 *
 * @param event マウスダウンイベント
 */
function keepSelectionOnMouseDown(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

/**
 * モバイル環境専用のフローティング横スクロール式エディタ書式ツールバー。
 * トグル群には Arc `ToggleGroup`、アクション群および独自ブロックメニューには Arc `ButtonGroup` を使用する。
 * カーソルがテーブルセル内にある間は、テキスト以外のブロック要素挿入コントロールを自動的に無効化する。
 *
 * @param props Tiptap Editor インスタンス・テーブル内フラグ・同期カウンター・各種挿入ハンドラ
 * @returns モバイル用フローティングツールバー JSX 要素
 */
export function EditorToolbar({
  editor,
  inTable = false,
  editorTick = 0,
  onOpenModal,
  onOpenSelectionLink,
  floating = 'viewport',
}: EditorToolbarProps) {
  if (!editor) {
    return null;
  }

  // editorTick 参照で選択・履歴変化時の状態再計算を明示的に購読
  void editorTick;

  const canUndo = editor.can().undo();
  const canRedo = editor.can().redo();

  const activeHeadings: string[] = [];
  if (editor.isActive('heading', { level: 2 })) activeHeadings.push('h2');
  if (editor.isActive('heading', { level: 3 })) activeHeadings.push('h3');
  if (editor.isActive('heading', { level: 4 })) activeHeadings.push('h4');

  const activeMarks: string[] = [];
  if (editor.isActive('bold')) activeMarks.push('bold');
  if (editor.isActive('italic')) activeMarks.push('italic');
  if (editor.isActive('strike')) activeMarks.push('strike');
  if (editor.isActive('code')) activeMarks.push('code');
  if (editor.isActive('inlineSpoiler')) activeMarks.push('inlineSpoiler');

  const activeBlocks: string[] = [];
  if (editor.isActive('bulletList')) activeBlocks.push('bulletList');
  if (editor.isActive('orderedList')) activeBlocks.push('orderedList');
  if (editor.isActive('blockquote')) activeBlocks.push('blockquote');
  if (editor.isActive('codeBlock')) activeBlocks.push('codeBlock');

  /**
   * 見出しトグルグループの変化から対象の見出しレベルを切り替える。
   *
   * @param next 新しい選択配列
   */
  function handleHeadingChange(next: string[]) {
    if (!editor) return;
    const changed =
      next.find((item) => !activeHeadings.includes(item)) ??
      activeHeadings.find((item) => !next.includes(item));
    if (changed === 'h2') {
      editor.chain().focus().toggleHeading({ level: 2 }).run();
    } else if (changed === 'h3') {
      editor.chain().focus().toggleHeading({ level: 3 }).run();
    } else if (changed === 'h4') {
      editor.chain().focus().toggleHeading({ level: 4 }).run();
    }
  }

  /**
   * インライン書式トグルグループの変化から対象のマークを切り替える。
   *
   * @param next 新しい選択配列
   */
  function handleMarksChange(next: string[]) {
    if (!editor) return;
    const changed =
      next.find((item) => !activeMarks.includes(item)) ??
      activeMarks.find((item) => !next.includes(item));
    switch (changed) {
      case 'bold':
        editor.chain().focus().toggleBold().run();
        break;
      case 'italic':
        editor.chain().focus().toggleItalic().run();
        break;
      case 'strike':
        editor.chain().focus().toggleStrike().run();
        break;
      case 'code':
        editor.chain().focus().toggleCode().run();
        break;
      case 'inlineSpoiler':
        editor.chain().focus().toggleMark('inlineSpoiler').run();
        break;
    }
  }

  /**
   * 構造ブロックトグルグループの変化から対象のブロック種別を切り替える。
   *
   * @param next 新しい選択配列
   */
  function handleBlocksChange(next: string[]) {
    if (!editor) return;
    const changed =
      next.find((item) => !activeBlocks.includes(item)) ??
      activeBlocks.find((item) => !next.includes(item));
    switch (changed) {
      case 'bulletList':
        editor.chain().focus().toggleBulletList().run();
        break;
      case 'orderedList':
        editor.chain().focus().toggleOrderedList().run();
        break;
      case 'blockquote':
        editor.chain().focus().toggleBlockquote().run();
        break;
      case 'codeBlock':
        editor.chain().focus().toggleCodeBlock().run();
        break;
    }
  }

  /**
   * リンク操作を実行する。テキスト選択中はフローティングリンク入力へ遷移し、
   * 未選択時はリンク挿入モーダルを開く。
   */
  function handleLinkAction() {
    if (!editor) return;
    if (!editor.state.selection.empty && onOpenSelectionLink) {
      onOpenSelectionLink();
      return;
    }
    onOpenModal('inlineLink');
  }

  const wrapperClass =
    floating === 'viewport'
      ? 'fixed inset-x-0 z-25 flex justify-center pointer-events-none'
      : 'sticky bottom-2 z-20 mx-2 mb-2 flex justify-center pointer-events-none';

  const wrapperStyle: CSSProperties | undefined =
    floating === 'viewport'
      ? {
          bottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
          paddingLeft: 'max(0.75rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(0.75rem, env(safe-area-inset-right, 0px))',
        }
      : undefined;

  return (
    <div className={wrapperClass} style={wrapperStyle}>
      <div
        role="toolbar"
        aria-label="エディタ書式ツールバー"
        className="cms-mobile-floating-toolbar pointer-events-auto flex max-w-full flex-nowrap items-center gap-2 overflow-x-auto overscroll-x-contain rounded-[var(--radius-panel)] border border-(--border) bg-(--surface-raised) px-2.5 py-2"
        style={{
          boxShadow: 'var(--shadow-floating)',
        }}
      >
        {/* Undo / Redo */}
        <div className="shrink-0">
          <ButtonGroup
            label="履歴操作"
            size="sm"
            items={[
              {
                id: 'undo',
                label: '元に戻す',
                icon: <Undo size={15} aria-hidden="true" />,
                iconOnly: true,
                disabled: !canUndo,
                onSelect: () => editor.chain().focus().undo().run(),
              },
              {
                id: 'redo',
                label: 'やり直す',
                icon: <Redo size={15} aria-hidden="true" />,
                iconOnly: true,
                disabled: !canRedo,
                onSelect: () => editor.chain().focus().redo().run(),
              },
            ]}
          />
        </div>

        <span
          role="separator"
          aria-orientation="vertical"
          className="h-5 w-px shrink-0 bg-(--border)"
        />

        {/* 見出し（テーブルセル内は無効） */}
        <div className="shrink-0">
          <ToggleGroup
            type="multiple"
            size="sm"
            label="見出しレベル"
            disabled={inTable}
            value={activeHeadings}
            onValueChange={handleHeadingChange}
          >
            <ToggleGroupItem
              value="h2"
              label="見出し 2"
              onMouseDown={keepSelectionOnMouseDown}
            >
              H2
            </ToggleGroupItem>
            <ToggleGroupItem
              value="h3"
              label="見出し 3"
              onMouseDown={keepSelectionOnMouseDown}
            >
              H3
            </ToggleGroupItem>
            <ToggleGroupItem
              value="h4"
              label="見出し 4"
              onMouseDown={keepSelectionOnMouseDown}
            >
              H4
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        {/* インライン書式（テーブルセル内でも利用可能） */}
        <div className="shrink-0">
          <ToggleGroup
            type="multiple"
            size="sm"
            label="インライン書式"
            value={activeMarks}
            onValueChange={handleMarksChange}
          >
            <ToggleGroupItem
              value="bold"
              label="太字"
              onMouseDown={keepSelectionOnMouseDown}
            >
              <Bold size={15} aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="italic"
              label="斜体"
              onMouseDown={keepSelectionOnMouseDown}
            >
              <Italic size={15} aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="strike"
              label="打ち消し線"
              onMouseDown={keepSelectionOnMouseDown}
            >
              <Strikethrough size={15} strokeWidth={1.75} aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="code"
              label="インラインコード"
              onMouseDown={keepSelectionOnMouseDown}
            >
              <Code size={15} aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="inlineSpoiler"
              label="インラインスポイラー (:spoiler)"
              onMouseDown={keepSelectionOnMouseDown}
            >
              <EyeOff size={15} aria-hidden="true" />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        {/* 構造ブロック（テーブルセル内は無効） */}
        <div className="shrink-0">
          <ToggleGroup
            type="multiple"
            size="sm"
            label="ブロック構造"
            disabled={inTable}
            value={activeBlocks}
            onValueChange={handleBlocksChange}
          >
            <ToggleGroupItem
              value="bulletList"
              label="箇条書きリスト"
              onMouseDown={keepSelectionOnMouseDown}
            >
              <UnorderedList size={15} aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="orderedList"
              label="番号付きリスト"
              onMouseDown={keepSelectionOnMouseDown}
            >
              <OrderedList size={15} aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="blockquote"
              label="引用"
              onMouseDown={keepSelectionOnMouseDown}
            >
              <QuoteUp size={15} aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="codeBlock"
              label="コードブロック"
              onMouseDown={keepSelectionOnMouseDown}
            >
              <CodeSquare size={15} aria-hidden="true" />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <span
          role="separator"
          aria-orientation="vertical"
          className="h-5 w-px shrink-0 bg-(--border)"
        />

        {/* クイック挿入（リンク・脚注・表・区切り線） */}
        <div className="shrink-0">
          <ButtonGroup
            label="クイック挿入"
            size="sm"
            items={[
              {
                id: 'inlineLink',
                label: 'リンクを挿入',
                icon: <Link2 size={15} aria-hidden="true" />,
                iconOnly: true,
                onSelect: handleLinkAction,
              },
              {
                id: 'footnote',
                label: '脚注を挿入 ([^1])',
                icon: <DocAdd size={15} aria-hidden="true" />,
                iconOnly: true,
                onSelect: () => onOpenModal('footnote'),
              },
              {
                id: 'table',
                label: '表を挿入',
                icon: <Grid2 size={15} aria-hidden="true" />,
                iconOnly: true,
                disabled: inTable,
                onSelect: () =>
                  editor
                    .chain()
                    .focus()
                    .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                    .run(),
              },
              {
                id: 'hr',
                label: '区切り線を挿入',
                icon: <Minus size={15} aria-hidden="true" />,
                iconOnly: true,
                disabled: inTable,
                onSelect: () => editor.chain().focus().setHorizontalRule().run(),
              },
            ]}
          />
        </div>

        {/* メディア・独自ブロック挿入 */}
        <div className="shrink-0">
          <ButtonGroup
            label="メディア・独自ブロック挿入"
            size="sm"
            disabled={inTable}
            items={[
              {
                id: 'image',
                label: '画像',
                icon: <Gallery size={15} aria-hidden="true" />,
                onSelect: () => onOpenModal('image'),
              },
              {
                id: 'callout',
                label: 'コールアウト',
                icon: <AlertCircle size={15} aria-hidden="true" />,
                onSelect: () => onOpenModal('callout'),
              },
            ]}
            menu={{
              label: 'その他のブロックを挿入',
              items: [
                {
                  id: 'gridGallery',
                  label: 'グリッドギャラリー',
                  icon: <Grid size={15} aria-hidden="true" />,
                  onSelect: () => onOpenModal('gridGallery'),
                },
                {
                  id: 'carouselGallery',
                  label: 'カルーセルギャラリー',
                  icon: <CarouselH size={15} aria-hidden="true" />,
                  onSelect: () => onOpenModal('carouselGallery'),
                },
                {
                  id: 'linkCard',
                  label: 'OGP リンクカード',
                  icon: <Globe size={15} aria-hidden="true" />,
                  onSelect: () => onOpenModal('linkCard'),
                },
                {
                  id: 'youtube',
                  label: 'YouTube 埋め込み',
                  icon: <Video size={15} aria-hidden="true" />,
                  onSelect: () => onOpenModal('youtube'),
                },
                {
                  id: 'blockSpoiler',
                  label: 'スポイラーブロック',
                  icon: <EyeOff size={15} aria-hidden="true" />,
                  onSelect: () => onOpenModal('blockSpoiler'),
                },
              ],
            }}
          />
        </div>
      </div>
    </div>
  );
}
