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
import StarterKit from '@tiptap/starter-kit';

export type CalloutVariant = 'note' | 'important' | 'warning';

const CALLOUT_DEFAULT_LABEL: Record<CalloutVariant, string> = {
  note: 'メモ',
  important: '重要',
  warning: '注意',
};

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
 * テキスト限定テーブルセル、GFM 脚注、および独自 Markdown 構文を登録する。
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
    Table.configure({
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
