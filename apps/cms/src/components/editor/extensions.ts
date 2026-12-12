import { Mark, Node, mergeAttributes, type AnyExtension } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from '@tiptap/extension-table';
import { Markdown } from '@tiptap/markdown';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { CellSelection, cellAround } from '@tiptap/pm/tables';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { ReactNodeViewRenderer } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { GalleryNodeView } from './GalleryNodeView';
import {
  normalizeGalleryColumns,
  serializeGalleryMarkdown,
  type GalleryColumns,
  type GalleryImageItem,
  type GalleryLayout,
} from './gallery-types';

export type { GalleryColumns, GalleryImageItem, GalleryLayout };

export type CalloutVariant = 'note' | 'important' | 'warning';

const CALLOUT_DEFAULT_LABEL: Record<CalloutVariant, string> = {
  note: 'メモ',
  important: '重要',
  warning: '注意',
};

const activeTableCellPluginKey = new PluginKey('cmsActiveTableCell');

/**
 * ギャラリーディレクティブの属性文字列（例: `cols="3"`）から有効な列数を抽出する。
 *
 * @param attrString `{...}` 内部の属性文字列
 * @returns 正規化済みの列数（`2` / `3` / `4`）
 */
function parseGalleryColumnsAttr(attrString: string | undefined): GalleryColumns {
  if (!attrString) {
    return 3;
  }
  const match = attrString.match(/(?:cols|columns)\s*=\s*(?:"(\d+)"|'(\d+)'|(\d+))/i);
  const raw = match?.[1] ?? match?.[2] ?? match?.[3];
  return normalizeGalleryColumns(raw);
}

/**
 * ギャラリーディレクティブ本文に含まれる Markdown 画像記法（`![alt](url)`）をすべて抽出する。
 * 安全なプロトコル（`http:` / `https:` / 先頭単独 `/`）を持つ画像のみを保持する。
 *
 * @param body ディレクティブ内部のテキスト
 * @returns 抽出された画像アイテム配列
 */
function parseGalleryImagesFromBody(body: string): GalleryImageItem[] {
  const images: GalleryImageItem[] = [];
  const pattern =
    /!\[((?:\\.|[^\]])*)\]\(\s*(?:<([^>\r\n]+)>|([^\s)\r\n]+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
  for (const match of body.matchAll(pattern)) {
    const rawAlt = match[1] ?? '';
    const rawSrc = (match[2] ?? match[3] ?? '').trim();
    const isSafeUrl =
      /^https?:\/\//i.test(rawSrc) ||
      (rawSrc.startsWith('/') && !rawSrc.startsWith('//'));
    if (!isSafeUrl) {
      continue;
    }
    const alt = rawAlt.replace(/\\([\]\\])/g, '$1').trim();
    images.push({ src: rawSrc, alt });
  }
  return images;
}

/**
 * HTML 属性 `data-gallery-images` にシリアライズされた JSON 文字列を画像配列へ安全に復元する。
 *
 * @param raw JSON 文字列または `null`
 * @returns 復元された画像アイテム配列
 */
function parseGalleryImagesJson(raw: string | null): GalleryImageItem[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (entry): entry is { src: string; alt?: string } =>
          typeof entry === 'object' &&
          entry !== null &&
          typeof (entry as { src?: unknown }).src === 'string' &&
          (entry as { src: string }).src.trim().length > 0,
      )
      .map((entry) => ({
        src: entry.src.trim(),
        alt: typeof entry.alt === 'string' ? entry.alt : '',
      }));
  } catch {
    return [];
  }
}

/**
 * フォーカス中セルの視覚的ハイライト（`.activeTableCell`）を
 * ProseMirror Decoration で軽量に付与する CMS 向けテーブル拡張。
 */
export const CmsTable = Table.extend({
  addProseMirrorPlugins() {
    const parentPlugins = this.parent?.() ?? [];
    const activeCellPlugin = new Plugin({
      key: activeTableCellPluginKey,
      props: {
        decorations(state) {
          const { selection } = state;
          if (selection instanceof CellSelection) {
            return DecorationSet.empty;
          }
          const $cell = cellAround(selection.$from);
          if (!$cell) {
            return DecorationSet.empty;
          }
          const cellNode = state.doc.nodeAt($cell.pos);
          if (!cellNode) {
            return DecorationSet.empty;
          }
          return DecorationSet.create(state.doc, [
            Decoration.node($cell.pos, $cell.pos + cellNode.nodeSize, {
              class: 'activeTableCell',
            }),
          ]);
        },
      },
    });
    return [...parentPlugins, activeCellPlugin];
  },
});

/**
 * テキスト（単一段落・インライン装飾）のみを許可するテーブル通常セル拡張。
 * 引用ブロック・コードブロック・見出し・リスト等のブロック要素がテーブル内に入ることをスキーマレベルで禁止する。
 */
export const RestrictedTableCell = TableCell.extend({
  content: 'paragraph',
});

/**
 * テキスト（単一段落・インライン装飾）のみを許可するテーブル見出しセル拡張。
 */
export const RestrictedTableHeader = TableHeader.extend({
  content: 'paragraph',
});

/**
 * 独自 Markdown 構文のコールアウト（`:::note` / `:::important` / `:::warning`）を
 * Tiptap 3 リッチエディタ上で編集・双方向変換するためのカスタムブロックノード。
 */
export const CalloutExtension = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      variant: {
        default: 'note' as CalloutVariant,
        parseHTML: (element) =>
          (element.getAttribute('data-callout') as CalloutVariant | null) ?? 'note',
        renderHTML: (attributes) => ({
          'data-callout': attributes.variant,
        }),
      },
      title: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-callout-title') ?? '',
        renderHTML: (attributes) => {
          const variant = (attributes.variant as CalloutVariant) || 'note';
          const title = typeof attributes.title === 'string' ? attributes.title.trim() : '';
          return {
            'data-callout-title': title,
            'data-callout-label': title
              ? `${CALLOUT_DEFAULT_LABEL[variant]}: ${title}`
              : CALLOUT_DEFAULT_LABEL[variant],
          };
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes), 0];
  },

  markdownTokenName: 'callout',

  markdownTokenizer: {
    name: 'callout',
    level: 'block',
    start(src: string) {
      const match = src.match(/^:::(?:note|important|warning)\b/m);
      return match?.index ?? -1;
    },
    tokenize(src, _tokens, lexer) {
      const match = src.match(
        /^:::(note|important|warning)(?:\[([^\]]*)\])?[ \t]*\r?\n([\s\S]*?)\r?\n:::(?:[ \t]*(?:\r?\n|$))/,
      );
      if (!match) {
        return undefined;
      }
      const [raw, variant, title, inner] = match;
      return {
        type: 'callout',
        raw,
        variant,
        title: title?.trim() ?? '',
        tokens: lexer.blockTokens(inner ?? ''),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const rawVariant = typeof token.variant === 'string' ? token.variant : 'note';
    const variant: CalloutVariant =
      rawVariant === 'important' || rawVariant === 'warning' ? rawVariant : 'note';
    const title = typeof token.title === 'string' ? token.title : '';
    const children = helpers.parseChildren(token.tokens ?? []);
    return helpers.createNode(
      'callout',
      { variant, title },
      children.length > 0 ? children : [helpers.createNode('paragraph')],
    );
  },

  renderMarkdown(node, helpers) {
    const variant =
      typeof node.attrs?.variant === 'string' ? node.attrs.variant : 'note';
    const title =
      typeof node.attrs?.title === 'string' ? node.attrs.title.trim() : '';
    const header = title ? `:::${variant}[${title}]` : `:::${variant}`;
    const body = helpers.renderChildren(node.content ?? [], '\n\n').trim();
    return `${header}\n${body}\n:::`;
  },
});

/**
 * 独自 Markdown 構文のブロックスポイラー（`:::spoiler[タイトル]` / `:::spoiler{title="..."}`）を
 * Tiptap 3 で編集・双方向変換するためのカスタムブロックノード。
 */
export const BlockSpoilerExtension = Node.create({
  name: 'blockSpoiler',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      title: {
        default: 'ネタバレを表示',
        parseHTML: (element) =>
          element.getAttribute('data-spoiler-title') ?? 'ネタバレを表示',
        renderHTML: (attributes) => ({
          'data-block-spoiler': 'true',
          'data-spoiler-title':
            typeof attributes.title === 'string' && attributes.title.trim()
              ? attributes.title.trim()
              : 'ネタバレを表示',
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-block-spoiler]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes), 0];
  },

  markdownTokenName: 'blockSpoiler',

  markdownTokenizer: {
    name: 'blockSpoiler',
    level: 'block',
    start(src: string) {
      const match = src.match(/^:::spoiler\b/m);
      return match?.index ?? -1;
    },
    tokenize(src, _tokens, lexer) {
      const match = src.match(
        /^:::spoiler(?:\[([^\]]*)\]|\{title="([^"]*)"\})?[ \t]*\r?\n([\s\S]*?)\r?\n:::(?:[ \t]*(?:\r?\n|$))/,
      );
      if (!match) {
        return undefined;
      }
      const [raw, bracketTitle, attrTitle, inner] = match;
      return {
        type: 'blockSpoiler',
        raw,
        title: (bracketTitle ?? attrTitle ?? 'ネタバレを表示').trim(),
        tokens: lexer.blockTokens(inner ?? ''),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const title =
      typeof token.title === 'string' && token.title.trim()
        ? token.title.trim()
        : 'ネタバレを表示';
    const children = helpers.parseChildren(token.tokens ?? []);
    return helpers.createNode(
      'blockSpoiler',
      { title },
      children.length > 0 ? children : [helpers.createNode('paragraph')],
    );
  },

  renderMarkdown(node, helpers) {
    const title =
      typeof node.attrs?.title === 'string' && node.attrs.title.trim()
        ? node.attrs.title.trim()
        : 'ネタバレを表示';
    const body = helpers.renderChildren(node.content ?? [], '\n\n').trim();
    return `:::spoiler[${title}]\n${body}\n:::`;
  },
});

/**
 * 独自 Markdown 構文のインラインスポイラー（`:spoiler[テキスト]`）を
 * Tiptap 3 でマーク適用・解除・双方向変換するためのカスタムマーク。
 */
export const InlineSpoilerExtension = Mark.create({
  name: 'inlineSpoiler',

  parseHTML() {
    return [{ tag: 'span[data-inline-spoiler]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { 'data-inline-spoiler': 'true' }),
      0,
    ];
  },

  markdownTokenName: 'inlineSpoiler',

  markdownTokenizer: {
    name: 'inlineSpoiler',
    level: 'inline',
    start(src: string) {
      return src.indexOf(':spoiler[');
    },
    tokenize(src, _tokens, lexer) {
      const match = src.match(/^:spoiler\[([^\]]+)\]/);
      if (!match) {
        return undefined;
      }
      const [raw, text] = match;
      return {
        type: 'inlineSpoiler',
        raw,
        text,
        tokens: lexer.inlineTokens(text ?? ''),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const content = helpers.parseInline(token.tokens ?? []);
    return helpers.applyMark('inlineSpoiler', content);
  },

  renderMarkdown(node, helpers) {
    return `:spoiler[${helpers.renderChildren(node.content ?? [])}]`;
  },
});

/**
 * GFM 脚注参照（`[^1]` 等）を本文中にインライン表示・双方向変換するカスタムノード。
 */
export const FootnoteRefExtension = Node.create({
  name: 'footnoteRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      id: {
        default: '1',
        parseHTML: (element) => element.getAttribute('data-footnote-ref') ?? '1',
        renderHTML: (attributes) => ({
          'data-footnote-ref': String(attributes.id ?? '1'),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'sup[data-footnote-ref]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const id = String(HTMLAttributes['data-footnote-ref'] ?? '1');
    return ['sup', mergeAttributes(HTMLAttributes), `[${id}]`];
  },

  markdownTokenName: 'footnoteRef',

  markdownTokenizer: {
    name: 'footnoteRef',
    level: 'inline',
    start(src: string) {
      return src.indexOf('[^');
    },
    tokenize(src) {
      const match = src.match(/^\[\^([A-Za-z0-9_-]+)\](?!:)/);
      if (!match) {
        return undefined;
      }
      return {
        type: 'footnoteRef',
        raw: match[0],
        id: match[1],
      };
    },
  },

  parseMarkdown(token, helpers) {
    return helpers.createNode('footnoteRef', {
      id: typeof token.id === 'string' && token.id ? token.id : '1',
    });
  },

  renderMarkdown(node) {
    const id = typeof node.attrs?.id === 'string' && node.attrs.id ? node.attrs.id : '1';
    return `[^${id}]`;
  },
});

/**
 * GFM 脚注定義ブロック（`[^1]: 脚注テキスト`）をリッチエディタ上で直接編集・双方向変換するカスタムブロックノード。
 */
export const FootnoteDefExtension = Node.create({
  name: 'footnoteDef',
  group: 'block',
  content: 'inline*',
  defining: true,

  addAttributes() {
    return {
      id: {
        default: '1',
        parseHTML: (element) => element.getAttribute('data-footnote-def') ?? '1',
        renderHTML: (attributes) => ({
          'data-footnote-def': String(attributes.id ?? '1'),
          'data-footnote-label': `[^${String(attributes.id ?? '1')}]`,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-footnote-def]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes), 0];
  },

  markdownTokenName: 'footnoteDef',

  markdownTokenizer: {
    name: 'footnoteDef',
    level: 'block',
    start(src: string) {
      const match = src.match(/^\[\^[A-Za-z0-9_-]+\]:/m);
      return match?.index ?? -1;
    },
    tokenize(src, _tokens, lexer) {
      const match = src.match(
        /^\[\^([A-Za-z0-9_-]+)\]:[ \t]+([^\r\n]+(?:\r?\n(?: {2,}|\t)[^\r\n]+)*)(?:\r?\n|$)/,
      );
      if (!match) {
        return undefined;
      }
      const [raw, id, body] = match;
      const normalizedBody = (body ?? '').replace(/\r?\n(?: {2,}|\t)/g, ' ').trim();
      return {
        type: 'footnoteDef',
        raw,
        id,
        text: normalizedBody,
        tokens: lexer.inlineTokens(normalizedBody),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const id = typeof token.id === 'string' && token.id ? token.id : '1';
    const inlineContent = helpers.parseInline(token.tokens ?? []);
    return helpers.createNode('footnoteDef', { id }, inlineContent);
  },

  renderMarkdown(node, helpers) {
    const id = typeof node.attrs?.id === 'string' && node.attrs.id ? node.attrs.id : '1';
    const text = helpers.renderChildren(node.content ?? []).trim();
    return `[^${id}]: ${text}`;
  },
});

/**
 * 独自 Markdown 構文の YouTube 埋め込み（`::youtube[videoId]`）を扱うカスタムアトムノード。
 */
export const YouTubeEmbedExtension = Node.create({
  name: 'youtubeEmbed',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      videoId: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-youtube-id') ?? '',
        renderHTML: (attributes) => ({
          'data-youtube-embed': 'true',
          'data-youtube-id': attributes.videoId,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-youtube-embed]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const videoId = String(HTMLAttributes['data-youtube-id'] ?? '');
    return [
      'div',
      mergeAttributes(HTMLAttributes),
      `YouTube 埋め込み: https://youtu.be/${videoId}`,
    ];
  },

  markdownTokenName: 'youtubeEmbed',

  markdownTokenizer: {
    name: 'youtubeEmbed',
    level: 'block',
    start(src: string) {
      const match = src.match(/^::youtube\[/m);
      return match?.index ?? -1;
    },
    tokenize(src) {
      const match = src.match(/^::youtube\[([A-Za-z0-9_-]{6,32})\][ \t]*(?:\r?\n|$)/);
      if (!match) {
        return undefined;
      }
      return {
        type: 'youtubeEmbed',
        raw: match[0],
        videoId: match[1],
      };
    },
  },

  parseMarkdown(token, helpers) {
    return helpers.createNode('youtubeEmbed', {
      videoId: typeof token.videoId === 'string' ? token.videoId : '',
    });
  },

  renderMarkdown(node) {
    const videoId = typeof node.attrs?.videoId === 'string' ? node.attrs.videoId : '';
    return `::youtube[${videoId}]`;
  },
});

/**
 * 独自 Markdown 構文の OGP ブロックリンクカード（`::link-card[URL]`）を扱うカスタムアトムノード。
 */
export const LinkCardExtension = Node.create({
  name: 'linkCard',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      url: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-link-card-url') ?? '',
        renderHTML: (attributes) => ({
          'data-link-card': 'true',
          'data-link-card-url': attributes.url,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-link-card]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const url = String(HTMLAttributes['data-link-card-url'] ?? '');
    return ['div', mergeAttributes(HTMLAttributes), `リンクカード: ${url}`];
  },

  markdownTokenName: 'linkCard',

  markdownTokenizer: {
    name: 'linkCard',
    level: 'block',
    start(src: string) {
      const match = src.match(/^::link-card\[/m);
      return match?.index ?? -1;
    },
    tokenize(src) {
      const match = src.match(/^::link-card\[(https?:\/\/[^\]\s]+)\][ \t]*(?:\r?\n|$)/);
      if (!match) {
        return undefined;
      }
      return {
        type: 'linkCard',
        raw: match[0],
        url: match[1],
      };
    },
  },

  parseMarkdown(token, helpers) {
    return helpers.createNode('linkCard', {
      url: typeof token.url === 'string' ? token.url : '',
    });
  },

  renderMarkdown(node) {
    const url = typeof node.attrs?.url === 'string' ? node.attrs.url : '';
    return `::link-card[${url}]`;
  },
});

/**
 * 独自 Markdown 構文の画像ギャラリー（`:::gallery{cols="3"}` / `:::carousel`）を
 * Tiptap 3 リッチエディタ上で視覚的に編集・並べ替え・双方向変換するためのカスタムアトムノード。
 */
export const ImageGalleryExtension = Node.create({
  name: 'imageGallery',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      layout: {
        default: 'grid' as GalleryLayout,
        parseHTML: (element) =>
          element.getAttribute('data-gallery-layout') === 'carousel'
            ? 'carousel'
            : 'grid',
        renderHTML: (attributes) => ({
          'data-gallery-layout':
            attributes.layout === 'carousel' ? 'carousel' : 'grid',
        }),
      },
      columns: {
        default: 3 as GalleryColumns,
        parseHTML: (element) =>
          normalizeGalleryColumns(element.getAttribute('data-gallery-cols')),
        renderHTML: (attributes) => ({
          'data-gallery-cols': String(normalizeGalleryColumns(attributes.columns)),
        }),
      },
      images: {
        default: [] as GalleryImageItem[],
        parseHTML: (element) =>
          parseGalleryImagesJson(element.getAttribute('data-gallery-images')),
        renderHTML: (attributes) => ({
          'data-gallery-images': JSON.stringify(
            Array.isArray(attributes.images) ? attributes.images : [],
          ),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-image-gallery]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-image-gallery': 'true' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(GalleryNodeView, {
      stopEvent: ({ event }) => {
        const type = event.type;
        if (
          type === 'dragenter' ||
          type === 'dragover' ||
          type === 'dragleave' ||
          type === 'drop'
        ) {
          return true;
        }
        return false;
      },
    });
  },

  markdownTokenName: 'imageGallery',

  markdownTokenizer: {
    name: 'imageGallery',
    level: 'block',
    start(src: string) {
      const match = src.match(/^:::(?:gallery|carousel)\b/m);
      return match?.index ?? -1;
    },
    tokenize(src) {
      const match = src.match(
        /^:::(gallery|carousel)(?:\{([^}]*)\})?[ \t]*\r?\n((?:(?!:::[ \t]*(?:\r?\n|$))[^\r\n]*\r?\n)*):::(?:[ \t]*(?:\r?\n|$))/,
      );
      if (!match) {
        return undefined;
      }
      const [raw, kind, attrString, body] = match;
      const layout: GalleryLayout = kind === 'carousel' ? 'carousel' : 'grid';
      const columns = parseGalleryColumnsAttr(attrString);
      const images = parseGalleryImagesFromBody(body ?? '');
      return {
        type: 'imageGallery',
        raw,
        layout,
        columns,
        images,
      };
    },
  },

  parseMarkdown(token, helpers) {
    const layout: GalleryLayout =
      token.layout === 'carousel' ? 'carousel' : 'grid';
    const columns = normalizeGalleryColumns(token.columns);
    const images: GalleryImageItem[] = Array.isArray(token.images)
      ? (token.images as GalleryImageItem[])
      : [];
    return helpers.createNode('imageGallery', { layout, columns, images });
  },

  renderMarkdown(node) {
    const layout: GalleryLayout =
      node.attrs?.layout === 'carousel' ? 'carousel' : 'grid';
    const columns = normalizeGalleryColumns(node.attrs?.columns);
    const images: GalleryImageItem[] = Array.isArray(node.attrs?.images)
      ? (node.attrs.images as GalleryImageItem[])
      : [];
    return serializeGalleryMarkdown(layout, images, columns);
  },
});

/**
 * Markdown 文字列に含まれる既存の脚注番号（`[^1]` 等）を解析し、
 * 次に使う連番の脚注 ID を返す。
 *
 * @param markdown 現在の Markdown 文字列
 * @returns 次の連番脚注 ID 文字列（例: `'1'`, `'2'`）
 */
export function getNextFootnoteId(markdown: string): string {
  const usedNumbers = new Set<number>();
  const matches = markdown.matchAll(/\[\^(\d+)\]/g);
  for (const match of matches) {
    const num = Number(match[1]);
    if (Number.isInteger(num) && num > 0) {
      usedNumbers.add(num);
    }
  }
  let candidate = 1;
  while (usedNumbers.has(candidate)) {
    candidate += 1;
  }
  return String(candidate);
}

/**
 * Tiptap 3 リッチエディタ用の全拡張機能配列を生成する。
 * 標準の GFM / StarterKit に加え、Arc `RichTextEditor` 準拠の空行ブロックヒント、
 * テキスト限定テーブルセル、GFM 脚注、画像ギャラリー、および独自 Markdown 構文を登録する。
 *
 * @param placeholder エディタ全体が空のときのプレースホルダー文言
 * @param blockHint 本文入力中に空行へカーソルがあるときのブロック挿入ヒント文言
 * @returns Tiptap 拡張配列
 */
export function createCmsEditorExtensions(
  placeholder = '本文を入力してください（"/" でブロックを挿入）',
  blockHint = '"/" でブロックを挿入',
): AnyExtension[] {
  return [
    StarterKit.configure({
      heading: {
        levels: [2, 3, 4, 5],
      },
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
      },
    }),
    Image.configure({
      inline: false,
      allowBase64: false,
    }),
    CmsTable.configure({
      resizable: false,
    }),
    TableRow,
    RestrictedTableHeader,
    RestrictedTableCell,
    Placeholder.configure({
      includeChildren: false,
      showOnlyCurrent: true,
      placeholder: ({ editor, node }) => {
        if (editor.isEmpty) {
          return placeholder;
        }
        return node.type.name === 'paragraph' ? blockHint : '';
      },
    }),
    CalloutExtension,
    BlockSpoilerExtension,
    InlineSpoilerExtension,
    FootnoteRefExtension,
    FootnoteDefExtension,
    YouTubeEmbedExtension,
    LinkCardExtension,
    ImageGalleryExtension,
    Markdown.configure({
      indentation: {
        style: 'space',
        size: 2,
      },
      markedOptions: {
        gfm: true,
        breaks: false,
      },
    }),
  ];
}
