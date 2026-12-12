'use client';

import type { RefObject } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorView } from '@tiptap/pm/view';
import { EditorContent, useEditor } from '@tiptap/react';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { uploadMediaFile } from '@/lib/media/folders';
import {
  BlockInsertModals,
  type InsertModalKind,
} from './BlockInsertModals';
import {
  countEditorCharacters,
  EDITOR_MODE_OPTIONS,
  type EditorViewMode,
} from './editor-types';
import { EditorToolbar } from './EditorToolbar';
import {
  createCmsEditorExtensions,
  getNextFootnoteId,
  type CalloutVariant,
} from './extensions';
import { FloatingSelectionToolbar } from './FloatingSelectionToolbar';
import {
  serializeGalleryMarkdown,
  type GalleryColumns,
  type GalleryLayout,
} from './gallery-types';
import { GalleryMediaFolderContext } from './GalleryNodeView';
import { LivePreview } from './LivePreview';
import { MarkdownSourceEditor } from './MarkdownSourceEditor';
import {
  SLASH_COMMANDS,
  SlashCommandMenu,
  type SlashCommandItem,
  type SlashMenuAnchor,
} from './SlashCommandMenu';
import { getActiveTableContext } from './table-actions';
import { TableControls } from './TableControls';
import { useIsMobileEditor } from './useIsMobileEditor';

export type { EditorViewMode };

export interface RichEditorProps {
  value: string;
  onChange: (nextMarkdown: string) => void;
  label?: string;
  mediaFolder?: string;
  minHeight?: number;
  defaultMode?: EditorViewMode;
  /** 外部（上部ヘッダーなど）から表示モードを制御する場合の現在モード */
  mode?: EditorViewMode;
  /** 外部制御時のモード切替コールバック */
  onModeChange?: (nextMode: EditorViewMode) => void;
  /** 上部のラベル＋モード切替ヘッダーを非表示にする（全面エディタ向け） */
  hideHeader?: boolean;
  /** `document` は枠線なしの全面執筆キャンバス、`embedded` はフォーム内カード表示 */
  variant?: 'embedded' | 'document';
  /** 本文の文字数変化を親へ通知するコールバック */
  onCharacterCountChange?: (count: number) => void;
  /** タイトル入力欄など外部からエディタ本文へフォーカスを移すための関数参照 */
  focusEditorRef?: RefObject<(() => void) | null>;
  compact?: boolean;
}

/**
 * ドラッグイベントがローカルファイルを運んでいるかどうかを判定する。
 *
 * @param dataTransfer ドラッグイベントの DataTransfer オブジェクト
 * @returns ファイルを含む場合は `true`
 */
function hasDraggedFiles(dataTransfer: DataTransfer | null): boolean {
  if (!dataTransfer) {
    return false;
  }
  return Array.from(dataTransfer.types).includes('Files');
}

/**
 * ドロップされた画像ファイル名から拡張子を除いた代替テキスト候補を生成する。
 *
 * @param fileName 元のファイル名
 * @returns alt 属性に設定する文字列
 */
function deriveAltFromFileName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim();
}

/**
 * ドロップ座標から画像ブロックを安全に挿入できる ProseMirror ドキュメント位置を算出する。
 * 空段落上はその段落位置、テーブル内はテーブル直後、非空ブロック上は上半分なら直前・下半分なら直後とする。
 *
 * @param view ProseMirror の EditorView
 * @param clientX ポインターの X 座標
 * @param clientY ポインターの Y 座標
 * @returns 挿入先のドキュメント位置
 */
function resolveImageDropPos(
  view: EditorView,
  clientX: number,
  clientY: number,
): number {
  const docSize = view.state.doc.content.size;
  const coords = view.posAtCoords({ left: clientX, top: clientY });
  const rawPos = coords?.pos ?? docSize;
  const clampedPos = Math.max(0, Math.min(rawPos, docSize));
  const $pos = view.state.doc.resolve(clampedPos);

  // テーブル内セルは単一段落限定のため、テーブルブロックの直後へ挿入する
  for (let depth = $pos.depth; depth >= 1; depth -= 1) {
    if ($pos.node(depth).type.name === 'table') {
      return $pos.after(depth);
    }
  }

  // 空の段落へドロップした場合はその段落位置へ直接挿入する
  if ($pos.parent.type.name === 'paragraph' && $pos.parent.content.size === 0) {
    return clampedPos;
  }

  // 非空のブロック上では上半分で直前・下半分で直後へ挿入し、文章途中を分断しない
  if ($pos.depth >= 1) {
    const blockStart = $pos.before(1);
    const blockEnd = $pos.after(1);
    const dom = view.nodeDOM(blockStart);
    if (dom instanceof HTMLElement) {
      const rect = dom.getBoundingClientRect();
      return clientY < rect.top + rect.height / 2 ? blockStart : blockEnd;
    }
    return blockEnd;
  }

  return clampedPos;
}

/**
 * Arc UI `RichTextEditor` のライティング体験（フローティング選択ツールバー＋インラインリンク入力・
 * 滑走ハイライト付きスラッシュメニュー・空行ブロックヒント・洗練されたタイポグラフィ）をベースに、
 * Tiptap 3 の堅牢な Markdown 双方向変換、テーブル操作、GFM 脚注、独自構文ブロック、
 * 画像ファイルの直接ドラッグ＆ドロップアップロード、および Markdown・ライブプレビュー切替を統合した CMS 記事エディタ。
 * PC 環境では常設ツールバーを隠しスラッシュコマンド＋選択フローティングバーで執筆でき、
 * モバイル環境ではスラッシュコマンドを無効化して下部フローティング横スクロールツールバーを表示する。
 *
 * @param props Markdown 値・変更コールバック・ラベル・R2 保存フォルダ・表示設定
 * @returns 統合エディタ JSX 要素
 */
export function RichEditor({
  value,
  onChange,
  label = '本文',
  mediaFolder = 'blog',
  minHeight = 360,
  defaultMode = 'rich',
  mode: controlledMode,
  onModeChange,
  hideHeader = false,
  variant = 'embedded',
  onCharacterCountChange,
  focusEditorRef,
}: RichEditorProps) {
  const { toast, update, dismiss } = useToastStack();
  const [internalMode, setInternalMode] = useState<EditorViewMode>(defaultMode);
  const mode = controlledMode ?? internalMode;

  const isMobile = useIsMobileEditor();
  const isMobileRef = useRef(isMobile);

  useEffect(() => {
    isMobileRef.current = isMobile;
  }, [isMobile]);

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
  const handledDropEventRef = useRef<Event | null>(null);
  const mediaFolderRef = useRef(mediaFolder);
  const onCharacterCountChangeRef = useRef(onCharacterCountChange);
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const dropImageHandlerRef = useRef<
    (view: EditorView, event: DragEvent) => boolean
  >(() => false);

  useEffect(() => {
    mediaFolderRef.current = mediaFolder;
  }, [mediaFolder]);

  useEffect(() => {
    onCharacterCountChangeRef.current = onCharacterCountChange;
  }, [onCharacterCountChange]);

  const extensions = useMemo(
    () =>
      createCmsEditorExtensions(
        '「/」でブロックを挿入',
        '「/」でブロックを挿入',
      ),
    [],
  );

  /**
   * モード変更を内部状態および外部ハンドラへ反映する。
   *
   * @param nextMode 変更後のエディタ表示モード
   */
  function handleModeChange(nextMode: EditorViewMode) {
    if (controlledMode === undefined) {
      setInternalMode(nextMode);
    }
    onModeChange?.(nextMode);
  }

  /**
   * 現在のキャレット直前に `/query` があるかを検出し、ポップオーバー表示座標を更新する。
   * モバイル環境ではスラッシュコマンドを無効化する。
   */
  const syncSlashState = useCallback(
    (currentEditor: NonNullable<ReturnType<typeof useEditor>>) => {
      if (isMobileRef.current || currentEditor.isActive('codeBlock')) {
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

  /**
   * エディタへドロップされた画像ファイル群を Cloudflare R2 へアップロードし、
   * ドロップ位置へ順番に画像ブロックとして挿入する。
   * 進行状況および完了・失敗結果は Arc `ToastStack` のインプレース更新で通知する。
   *
   * @param files ドロップされた画像ファイル配列
   * @param insertPos 挿入先ドキュメント位置
   */
  const uploadAndInsertDroppedImages = useCallback(
    async (files: File[], insertPos: number) => {
      const toastId = toast({
        type: 'loading',
        title:
          files.length === 1
            ? '画像をアップロード中...'
            : `${files.length} 件の画像をアップロード中...`,
      });
      const uploadedNodes: Array<{
        type: 'image';
        attrs: { src: string; alt: string };
      }> = [];
      let failedMessage: string | null = null;

      try {
        for (const file of files) {
          try {
            const uploaded = await uploadMediaFile(file, mediaFolderRef.current);
            uploadedNodes.push({
              type: 'image',
              attrs: {
                src: uploaded.url,
                alt: deriveAltFromFileName(file.name),
              },
            });
          } catch (err) {
            failedMessage =
              err instanceof Error
                ? err.message
                : '画像のアップロードに失敗しました。';
          }
        }

        const currentEditor = editorRef.current;
        if (
          uploadedNodes.length > 0 &&
          currentEditor &&
          !currentEditor.isDestroyed
        ) {
          const safePos = Math.max(
            0,
            Math.min(insertPos, currentEditor.state.doc.content.size),
          );
          currentEditor
            .chain()
            .focus()
            .insertContentAt(safePos, uploadedNodes)
            .run();

          if (failedMessage) {
            update(toastId, {
              type: 'warning',
              title: `${uploadedNodes.length} 件の画像を挿入しました（一部失敗）`,
              description: failedMessage,
            });
          } else {
            update(toastId, {
              type: 'success',
              title:
                uploadedNodes.length === 1
                  ? '画像をアップロードして挿入しました'
                  : `${uploadedNodes.length} 件の画像をアップロードして挿入しました`,
            });
          }
          return;
        }

        if (failedMessage) {
          update(toastId, {
            type: 'error',
            title: '画像のアップロードに失敗しました',
            description: failedMessage,
          });
          return;
        }

        dismiss(toastId);
      } catch (err) {
        update(toastId, {
          type: 'error',
          title: '画像のアップロードに失敗しました',
          description:
            err instanceof Error
              ? err.message
              : '画像のアップロード中に予期しないエラーが発生しました。',
        });
      }
    },
    [toast, update, dismiss],
  );

  // ProseMirror の handleDrop クロージャが常に最新ハンドラを呼び出せるよう同期する
  useEffect(() => {
    dropImageHandlerRef.current = (view: EditorView, event: DragEvent) => {
      // ギャラリー NodeView 上へのドロップは GalleryNodeView 側で追加処理する
      if (
        event.target instanceof Element &&
        event.target.closest('[data-gallery-node="true"]')
      ) {
        return false;
      }

      const files = Array.from(event.dataTransfer?.files ?? []).filter((file) =>
        file.type.startsWith('image/'),
      );
      if (files.length === 0) {
        return false;
      }

      handledDropEventRef.current = event;
      event.preventDefault();

      const insertPos = resolveImageDropPos(view, event.clientX, event.clientY);
      void uploadAndInsertDroppedImages(files, insertPos);
      return true;
    };
  }, [uploadAndInsertDroppedImages]);

  const editor = useEditor({
    extensions,
    content: value,
    contentType: 'markdown',
    immediatelyRender: false,
    editorProps: {
      handleDrop(view, event, _slice, moved) {
        if (moved) {
          return false;
        }
        return dropImageHandlerRef.current(view, event);
      },
    },
    onCreate({ editor: currentEditor }) {
      onCharacterCountChangeRef.current?.(
        countEditorCharacters(currentEditor.getText({ blockSeparator: '' })),
      );
    },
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
      onCharacterCountChangeRef.current?.(
        countEditorCharacters(currentEditor.getText({ blockSeparator: '' })),
      );
      setInTable(Boolean(getActiveTableContext(currentEditor)));
      setEditorTick((prev) => prev + 1);
      syncSlashState(currentEditor);
    },
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // 外部（タイトル入力欄の Enter 等）から本文へフォーカス移動できる関数を公開
  useEffect(() => {
    if (!focusEditorRef) {
      return;
    }
    focusEditorRef.current = () => {
      editor?.commands.focus('start');
    };
    return () => {
      focusEditorRef.current = null;
    };
  }, [editor, focusEditorRef]);

  // スクロールやリサイズ時に開いているスラッシュコマンドポップオーバー位置を追従させる
  useEffect(() => {
    if (!slashState || !editor || isMobile) {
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
  }, [slashState, editor, isMobile]);

  // Markdown ソース編集や初期値変更から Tiptap 側を同期し、文字数カウントも更新する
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
    onCharacterCountChangeRef.current?.(
      countEditorCharacters(editor.getText({ blockSeparator: '' })),
    );
  }, [editor, value]);

  const filteredSlashItems = useMemo(() => {
    if (isMobile || !slashState) {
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
  }, [isMobile, slashState, inTable]);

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
        case 'gridGallery':
          setActiveModal('gridGallery');
          break;
        case 'carouselGallery':
          setActiveModal('carouselGallery');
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
    variantKind: CalloutVariant,
    title: string,
    body: string,
  ) {
    if (mode === 'markdown' || !editor) {
      const header = title ? `:::${variantKind}[${title}]` : `:::${variantKind}`;
      appendMarkdownInSourceMode(`${header}\n${body}\n:::`);
      return;
    }
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'callout',
        attrs: { variant: variantKind, title },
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

    editor
      .chain()
      .focus()
      .insertContent({
        type: 'footnoteRef',
        attrs: { id },
      })
      .run();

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
   * 単一の Cloudflare R2 画像を挿入する。
   *
   * @param url 画像の公開 URL
   * @param alt 代替テキスト
   */
  function handleInsertImage(url: string, alt: string) {
    if (mode === 'markdown' || !editor) {
      appendMarkdownInSourceMode(`![${alt}](${url})`);
      return;
    }
    editor.chain().focus().setImage({ src: url, alt }).run();
  }

  /**
   * メディアピッカーで複数選択された Cloudflare R2 画像群を順番に一括挿入する。
   *
   * @param images 挿入する画像配列（URL と代替テキスト）
   */
  function handleInsertImages(images: Array<{ url: string; alt: string }>) {
    if (images.length === 0) {
      return;
    }
    if (mode === 'markdown' || !editor) {
      const block = images
        .map((image) => `![${image.alt}](${image.url})`)
        .join('\n\n');
      appendMarkdownInSourceMode(block);
      return;
    }
    editor
      .chain()
      .focus()
      .insertContent(
        images.map((image) => ({
          type: 'image',
          attrs: { src: image.url, alt: image.alt },
        })),
      )
      .run();
  }

  /**
   * グリッドギャラリーまたはカルーセルギャラリーブロックを現在のモードに応じて挿入する。
   *
   * @param layout ギャラリーの表示形式（`'grid'` または `'carousel'`）
   * @param images 挿入する画像配列（URL と代替テキスト）
   * @param columns グリッド形式時の列数（既定値: `3`）
   */
  function handleInsertGallery(
    layout: GalleryLayout,
    images: Array<{ url: string; alt: string }>,
    columns: GalleryColumns = 3,
  ) {
    if (images.length === 0) {
      return;
    }
    const galleryItems = images.map((image) => ({
      src: image.url,
      alt: image.alt,
    }));
    if (mode === 'markdown' || !editor) {
      appendMarkdownInSourceMode(
        serializeGalleryMarkdown(layout, galleryItems, columns),
      );
      return;
    }
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'imageGallery',
        attrs: {
          layout,
          columns,
          images: galleryItems,
        },
      })
      .run();
  }

  /**
   * ファイルドラッグ中にブラウザ既定のファイルオープン動作のみ抑止する。
   * 挿入位置の水平ボーダー描画は Tiptap 標準の Dropcursor に委ねる。
   *
   * @param event ドラッグオーバーイベント
   */
  function handleRichDragOver(event: React.DragEvent<HTMLDivElement>) {
    if (!hasDraggedFiles(event.dataTransfer)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  /**
   * ProseMirror 外の余白（コンテナ下端等）へ画像がドロップされた場合も取りこぼさずアップロード＆挿入する。
   *
   * @param event ドロップイベント
   */
  function handleRichDrop(event: React.DragEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      handledDropEventRef.current === event.nativeEvent ||
      (event.target instanceof Element &&
        event.target.closest('[data-gallery-node="true"]'))
    ) {
      handledDropEventRef.current = null;
      return;
    }

    const files = Array.from(event.dataTransfer.files ?? []).filter((file) =>
      file.type.startsWith('image/'),
    );
    if (files.length === 0 || !editor || editor.isDestroyed) {
      return;
    }

    event.preventDefault();
    const insertPos = resolveImageDropPos(
      editor.view,
      event.clientX,
      event.clientY,
    );
    void uploadAndInsertDroppedImages(files, insertPos);
  }

  /**
   * リッチエディタ内のキーボード操作でスラッシュコマンドメニューを制御する。
   * ProseMirror の改行・カーソル移動より先にキャプチャフェーズで横取りする。
   */
  function handleRichKeyDownCapture(event: React.KeyboardEvent<HTMLDivElement>) {
    if (isMobile || !slashState || filteredSlashItems.length === 0) {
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

  const suggestedFootnoteId = useMemo(() => getNextFootnoteId(value), [value]);
  const slashOpen = Boolean(!isMobile && slashState && filteredSlashItems.length > 0);

  const richPane = (
    <div
      ref={richContainerRef}
      data-variant={variant}
      data-mobile={isMobile ? 'true' : 'false'}
      className="cms-tiptap-editor relative flex flex-col"
      onKeyDownCapture={handleRichKeyDownCapture}
      onDragOver={handleRichDragOver}
      onDrop={handleRichDrop}
    >
      <TableControls
        editor={editor}
        containerRef={richContainerRef}
        variant={variant}
      />
      <GalleryMediaFolderContext.Provider value={mediaFolder}>
        <EditorContent editor={editor} style={{ minHeight }} />
      </GalleryMediaFolderContext.Provider>

      <FloatingSelectionToolbar
        editor={editor}
        containerRef={richContainerRef}
        inTable={inTable}
        hidden={slashOpen}
        linkTriggerTick={selectionLinkTick}
        mediaFolder={mediaFolder}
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
      {isMobile ? (
        <EditorToolbar
          editor={editor}
          inTable={inTable}
          editorTick={editorTick}
          onOpenModal={setActiveModal}
          onOpenSelectionLink={() => setSelectionLinkTick((prev) => prev + 1)}
          floating={variant === 'document' ? 'viewport' : 'sticky'}
        />
      ) : null}
    </div>
  );

  const content = (
    <>
      {mode === 'rich' ? richPane : null}

      {mode === 'markdown' ? (
        <MarkdownSourceEditor
          value={value}
          onChange={onChange}
          onOpenModal={setActiveModal}
          minHeight={minHeight}
          variant={variant}
          isMobile={isMobile}
        />
      ) : null}

      {mode === 'preview' ? (
        <LivePreview markdown={value} minHeight={minHeight} variant={variant} />
      ) : null}
    </>
  );

  return (
    <div className={variant === 'document' ? 'flex flex-col' : 'flex flex-col gap-2'}>
      {!hideHeader ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span
            className="text-(--foreground)"
            style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}
          >
            {label}
          </span>
          <SegmentedControl
            label="エディタ表示モード"
            options={EDITOR_MODE_OPTIONS}
            value={mode}
            onValueChange={(next) => handleModeChange(next as EditorViewMode)}
          />
        </div>
      ) : null}

      {variant === 'document' ? (
        content
      ) : (
        <div className="rounded-[var(--radius-panel)] border border-(--border) bg-(--surface)">
          {content}
        </div>
      )}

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
        onInsertImages={handleInsertImages}
        onInsertGallery={handleInsertGallery}
        suggestedFootnoteId={suggestedFootnoteId}
        mediaFolder={mediaFolder}
      />
    </div>
  );
}
