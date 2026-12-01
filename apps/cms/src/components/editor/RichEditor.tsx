'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';
import {
  BlockInsertModals,
  type InsertModalKind,
} from './BlockInsertModals';
import { EditorToolbar } from './EditorToolbar';
import {
  createCmsEditorExtensions,
  getNextFootnoteId,
  type CalloutVariant,
} from './extensions';
import { FloatingSelectionToolbar } from './FloatingSelectionToolbar';
import { LivePreview } from './LivePreview';
import { MarkdownSourceEditor } from './MarkdownSourceEditor';
import {
  SLASH_COMMANDS,
  SlashCommandMenu,
  type SlashCommandItem,
  type SlashMenuAnchor,
} from './SlashCommandMenu';
import { SplitPaneLayout } from './SplitPaneLayout';
import { getActiveTableContext } from './table-actions';
import { TableControls } from './TableControls';

export type EditorViewMode = 'rich' | 'split' | 'markdown' | 'preview';

export interface RichEditorProps {
  value: string;
  onChange: (nextMarkdown: string) => void;
  label?: string;
  mediaFolder?: string;
  minHeight?: number;
  defaultMode?: EditorViewMode;
  compact?: boolean;
}

const MODE_OPTIONS = [
  { value: 'rich', label: 'リッチエディター' },
  { value: 'split', label: '分割プレビュー' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'preview', label: 'プレビュー' },
];

/**
 * Arc UI `RichTextEditor` のライティング体験（フローティング選択ツールバー＋インラインリンク入力・
 * 滑走ハイライト付きスラッシュメニュー・空行ブロックヒント・洗練されたタイポグラフィ）をベースに、
 * Tiptap 3 の堅牢な Markdown 双方向変換、テーブル操作、GFM 脚注、独自構文ブロック、
 * および分割・Markdown・ライブプレビュー切替を統合した CMS 記事エディタ。
 *
 * @param props Markdown 値・変更コールバック・ラベル・R2 保存フォルダ・表示設定
 * @returns 統合エディタ JSX 要素
 */
export function RichEditor({
  value,
  onChange,
  label = '本文',
  mediaFolder = 'uploads',
  minHeight = 360,
  defaultMode = 'rich',
  compact = false,
}: RichEditorProps) {
  const [mode, setMode] = useState<EditorViewMode>(defaultMode);
  const [activeModal, setActiveModal] = useState<InsertModalKind>(null);
  const [slashState, setSlashState] = useState<{
    query: string;
    anchor: SlashMenuAnchor;
  } | null>(null);
  const [slashSelectedIndex, setSlashSelectedIndex] = useState(0);
  const [inTable, setInTable] = useState(false);
  const [editorTick, setEditorTick] = useState(0);
  const [selectionLinkTick, setSelectionLinkTick] = useState(0);

  // Tiptap の内部更新と外部値更新の無限ループを防ぐための参照
  const lastEmittedMarkdownRef = useRef<string>(value);
  const richContainerRef = useRef<HTMLDivElement>(null);
  const extensions = useMemo(() => createCmsEditorExtensions(), []);

  /**
   * 現在のキャレット直前に `/query` があるかを検出し、ポップオーバー表示座標を更新する。
   */
  const syncSlashState = useCallback(
    (currentEditor: NonNullable<ReturnType<typeof useEditor>>) => {
      if (currentEditor.isActive('codeBlock')) {
        setSlashState(null);
        return;
      }

      const { from, empty } = currentEditor.state.selection;
      if (!empty) {
        setSlashState(null);
        return;
      }

      const textBefore = currentEditor.state.doc.textBetween(
        Math.max(0, from - 32),
        from,
        '\n',
        '\0',
      );
      const match = textBefore.match(
        /(?:^|\s)\/([a-zA-Z0-9\u3040-\u30ff\u4e00-\u9fff]*)$/,
      );
      if (!match) {
        setSlashState(null);
        return;
      }

      try {
        const coords = currentEditor.view.coordsAtPos(from);
        setSlashState({
          query: match[1] ?? '',
          anchor: {
            left: coords.left,
            top: coords.top,
            bottom: coords.bottom,
          },
        });
        setSlashSelectedIndex(0);
      } catch {
        setSlashState(null);
      }
    },
    [],
  );

  const editor = useEditor({
    extensions,
    content: value,
    contentType: 'markdown',
    immediatelyRender: false,
    onSelectionUpdate({ editor: currentEditor }) {
      setInTable(Boolean(getActiveTableContext(currentEditor)));
      setEditorTick((prev) => prev + 1);
      syncSlashState(currentEditor);
    },
    onTransaction({ editor: currentEditor }) {
      setInTable(Boolean(getActiveTableContext(currentEditor)));
      setEditorTick((prev) => prev + 1);
    },
    onUpdate({ editor: currentEditor }) {
      const nextMd = currentEditor.getMarkdown();
      lastEmittedMarkdownRef.current = nextMd;
      onChange(nextMd);
      setInTable(Boolean(getActiveTableContext(currentEditor)));
      setEditorTick((prev) => prev + 1);
      syncSlashState(currentEditor);
    },
  });

  // スクロールやリサイズ時に開いているスラッシュコマンドポップオーバー位置を追従させる
  useEffect(() => {
    if (!slashState || !editor) {
      return;
    }

    /**
     * 画面スクロール・リサイズ後にキャレット座標を再計算してポップオーバーを追従させる。
     */
    function handleReposition() {
      if (!editor || editor.isDestroyed) {
        return;
      }
      try {
        const coords = editor.view.coordsAtPos(editor.state.selection.from);
        setSlashState((prev) =>
          prev
            ? {
                ...prev,
                anchor: {
                  left: coords.left,
                  top: coords.top,
                  bottom: coords.bottom,
                },
              }
            : null,
        );
      } catch {
        setSlashState(null);
      }
    }

    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [slashState, editor]);

  // Markdown ソース編集や初期値変更から Tiptap 側を同期
  useEffect(() => {
    if (!editor) {
      return;
    }
    if (value === lastEmittedMarkdownRef.current) {
      return;
    }
    lastEmittedMarkdownRef.current = value;
    editor.commands.setContent(value, {
      contentType: 'markdown',
      emitUpdate: false,
    });
  }, [editor, value]);

  const filteredSlashItems = useMemo(() => {
    if (!slashState) {
      return [];
    }
    const baseCommands = inTable
      ? SLASH_COMMANDS.filter((item) => item.allowInTable)
      : SLASH_COMMANDS;
    const q = slashState.query.trim().toLowerCase();
    if (!q) {
      return baseCommands;
    }
    return baseCommands.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(q)),
    );
  }, [slashState, inTable]);

  /**
   * 現在のカーソル直前にある `/query` 文字列を削除してからコマンドを実行する。
   *
   * @param item 選択されたスラッシュコマンド項目
   */
  const executeSlashCommand = useCallback(
    (item: SlashCommandItem) => {
      if (!editor) {
        return;
      }

      if (slashState) {
        const { from } = editor.state.selection;
        const deleteLength = slashState.query.length + 1;
        editor
          .chain()
          .focus()
          .deleteRange({ from: Math.max(0, from - deleteLength), to: from })
          .run();
      }
      setSlashState(null);

      switch (item.id) {
        case 'paragraph':
          editor.chain().focus().setParagraph().run();
          break;
        case 'h2':
          editor.chain().focus().toggleHeading({ level: 2 }).run();
          break;
        case 'h3':
          editor.chain().focus().toggleHeading({ level: 3 }).run();
          break;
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
        case 'table':
          editor
            .chain()
            .focus()
            .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
            .run();
          break;
        case 'footnote':
          setActiveModal('footnote');
          break;
        case 'hr':
          editor.chain().focus().setHorizontalRule().run();
          break;
        case 'image':
          setActiveModal('image');
          break;
        case 'callout':
          setActiveModal('callout');
          break;
        case 'linkCard':
          setActiveModal('linkCard');
          break;
        case 'youtube':
          setActiveModal('youtube');
          break;
        case 'blockSpoiler':
          setActiveModal('blockSpoiler');
          break;
      }
    },
    [editor, slashState],
  );

  /**
   * Markdown ソース編集モードの末尾にブロック構文を追記するヘルパー。
   *
   * @param markdownBlock 追記する Markdown 文字列
   */
  function appendMarkdownInSourceMode(markdownBlock: string) {
    const next = value.trim()
      ? `${value.trimEnd()}\n\n${markdownBlock}\n`
      : `${markdownBlock}\n`;
    onChange(next);
  }

  /**
   * コールアウトブロックを現在のモードに応じて挿入する。
   */
  function handleInsertCallout(
    variant: CalloutVariant,
    title: string,
    body: string,
  ) {
    if (mode === 'markdown' || !editor) {
      const header = title ? `:::${variant}[${title}]` : `:::${variant}`;
      appendMarkdownInSourceMode(`${header}\n${body}\n:::`);
      return;
    }
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'callout',
        attrs: { variant, title },
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: body }],
          },
        ],
      })
      .run();
  }

  /**
   * OGP リンクカードブロックを挿入する。
   */
  function handleInsertLinkCard(url: string) {
    if (mode === 'markdown' || !editor) {
      appendMarkdownInSourceMode(`::link-card[${url}]`);
      return;
    }
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'linkCard',
        attrs: { url },
      })
      .run();
  }

  /**
   * YouTube 埋め込みブロックを挿入する。
   */
  function handleInsertYouTube(videoId: string) {
    if (mode === 'markdown' || !editor) {
      appendMarkdownInSourceMode(`::youtube[${videoId}]`);
      return;
    }
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'youtubeEmbed',
        attrs: { videoId },
      })
      .run();
  }

  /**
   * ブロックスポイラーを挿入する。
   */
  function handleInsertBlockSpoiler(title: string, body: string) {
    if (mode === 'markdown' || !editor) {
      appendMarkdownInSourceMode(`:::spoiler[${title}]\n${body}\n:::`);
      return;
    }
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'blockSpoiler',
        attrs: { title },
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: body }],
          },
        ],
      })
      .run();
  }

  /**
   * インラインリンクを適用または挿入する。
   */
  function handleInsertInlineLink(url: string, text: string) {
    if (mode === 'markdown' || !editor) {
      const labelText = text || url;
      appendMarkdownInSourceMode(`[${labelText}](${url})`);
      return;
    }
    const { empty } = editor.state.selection;
    if (empty) {
      editor
        .chain()
        .focus()
        .insertContent(`<a href="${url}">${text || url}</a>`)
        .run();
    } else {
      editor.chain().focus().setLink({ href: url }).run();
    }
  }

  /**
   * 本文カーソル位置へ脚注参照 `[^id]` を挿入し、ドキュメント末尾へ対応する脚注定義
   * `[^id]: noteText` が未存在であれば自動で追加する。
   *
   * @param id 脚注 ID
   * @param noteText 脚注の説明テキスト
   */
  function handleInsertFootnote(id: string, noteText: string) {
    if (mode === 'markdown' || !editor) {
      const refAndDef = `[^${id}]\n\n[^${id}]: ${noteText}`;
      appendMarkdownInSourceMode(refAndDef);
      return;
    }

    // 1. 現在のカーソル位置にインライン脚注参照を挿入
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'footnoteRef',
        attrs: { id },
      })
      .run();

    // 2. 同一 ID の脚注定義が既に存在しない場合のみドキュメント末尾へ追加
    let hasExistingDef = false;
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'footnoteDef' && node.attrs?.id === id) {
        hasExistingDef = true;
      }
    });

    if (!hasExistingDef) {
      const endPos = editor.state.doc.content.size;
      editor
        .chain()
        .insertContentAt(endPos, {
          type: 'footnoteDef',
          attrs: { id },
          content: [{ type: 'text', text: noteText }],
        })
        .run();
    }
  }

  /**
   * Cloudflare R2 画像を挿入する。
   */
  function handleInsertImage(url: string, alt: string) {
    if (mode === 'markdown' || !editor) {
      appendMarkdownInSourceMode(`![${alt}](${url})`);
      return;
    }
    editor.chain().focus().setImage({ src: url, alt }).run();
  }

  /**
   * リッチエディタ内のキーボード操作でスラッシュコマンドメニューを制御する。
   * ProseMirror の改行・カーソル移動より先にキャプチャフェーズで横取りする。
   */
  function handleRichKeyDownCapture(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!slashState || filteredSlashItems.length === 0) {
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      setSlashSelectedIndex((prev) => (prev + 1) % filteredSlashItems.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      setSlashSelectedIndex(
        (prev) => (prev - 1 + filteredSlashItems.length) % filteredSlashItems.length,
      );
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      const target = filteredSlashItems[slashSelectedIndex];
      if (target) {
        executeSlashCommand(target);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setSlashState(null);
    }
  }

  const availableModes = compact
    ? MODE_OPTIONS.filter((opt) => opt.value !== 'split')
    : MODE_OPTIONS;

  const suggestedFootnoteId = useMemo(() => getNextFootnoteId(value), [value]);
  const slashOpen = Boolean(slashState && filteredSlashItems.length > 0);

  const richPane = (
    <div
      ref={richContainerRef}
      className="cms-tiptap-editor relative flex flex-col"
      onKeyDownCapture={handleRichKeyDownCapture}
    >
      <EditorToolbar
        editor={editor}
        inTable={inTable}
        editorTick={editorTick}
        onOpenModal={setActiveModal}
        onOpenSelectionLink={() => setSelectionLinkTick((prev) => prev + 1)}
      />
      <TableControls editor={editor} containerRef={richContainerRef} />
      <EditorContent editor={editor} style={{ minHeight }} />
      <FloatingSelectionToolbar
        editor={editor}
        containerRef={richContainerRef}
        inTable={inTable}
        hidden={slashOpen}
        linkTriggerTick={selectionLinkTick}
      />
      {slashOpen && slashState ? (
        <SlashCommandMenu
          items={filteredSlashItems}
          selectedIndex={slashSelectedIndex}
          anchor={slashState.anchor}
          onSelect={executeSlashCommand}
          onHighlightIndex={setSlashSelectedIndex}
          onClose={() => setSlashState(null)}
        />
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span
          className="text-(--foreground)"
          style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}
        >
          {label}
        </span>
        <SegmentedControl
          label="エディタ表示モード"
          options={availableModes}
          value={mode}
          onValueChange={(next) => setMode(next as EditorViewMode)}
        />
      </div>

      <div className="rounded-[var(--radius-panel)] border border-(--border) bg-(--surface)">
        {mode === 'rich' ? richPane : null}

        {mode === 'markdown' ? (
          <MarkdownSourceEditor
            value={value}
            onChange={onChange}
            onOpenModal={setActiveModal}
            minHeight={minHeight}
          />
        ) : null}

        {mode === 'preview' ? (
          <LivePreview markdown={value} minHeight={minHeight} />
        ) : null}

        {mode === 'split' ? (
          <SplitPaneLayout
            editorPane={richPane}
            previewPane={<LivePreview markdown={value} minHeight={minHeight} />}
          />
        ) : null}
      </div>

      <BlockInsertModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        onInsertCallout={handleInsertCallout}
        onInsertLinkCard={handleInsertLinkCard}
        onInsertYouTube={handleInsertYouTube}
        onInsertBlockSpoiler={handleInsertBlockSpoiler}
        onInsertInlineLink={handleInsertInlineLink}
        onInsertFootnote={handleInsertFootnote}
        onInsertImage={handleInsertImage}
        suggestedFootnoteId={suggestedFootnoteId}
        mediaFolder={mediaFolder}
      />
    </div>
  );
}
