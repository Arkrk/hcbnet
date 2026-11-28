import type { Root, Content, Paragraph, Text } from 'mdast';
import { toString as mdastToString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import type { CalloutType } from '@hcbnet/types';
import { extractYoutubeId, parseSafeHttpUrl } from '../utils/url.js';

interface DirectiveNode {
  type: 'containerDirective' | 'leafDirective' | 'textDirective';
  name: string;
  attributes?: Record<string, string | null | undefined>;
  children: Content[];
  data?: Record<string, unknown>;
}

const CALLOUT_TYPES = new Set<CalloutType>(['note', 'important', 'warning']);

const CALLOUT_DEFAULT_TITLES: Record<CalloutType, string> = {
  note: 'NOTE',
  important: 'IMPORTANT',
  warning: 'WARNING',
};

/**
 * 任意のMDASTノードが `remark-directive` によって生成されたディレクティブノードかどうかを判定する型ガード。
 *
 * @param node 判定対象のノード
 * @returns コンテナ／リーフ／テキストのいずれかのディレクティブであれば `true`
 */
function isDirectiveNode(node: unknown): node is DirectiveNode {
  if (!node || typeof node !== 'object') return false;
  const type = (node as { type?: string }).type;
  return (
    type === 'containerDirective' ||
    type === 'leafDirective' ||
    type === 'textDirective'
  );
}

/**
 * ディレクティブノードの角括弧ラベル（例: `:::note[見出し]`）または `title` 属性から見出し文字列を抽出し、
 * ラベル行を除いた本文用子ノード配列を返す。
 *
 * @param node 対象のディレクティブノード
 * @returns 抽出したラベル文字列（未指定時は `null`）と本文子ノード配列
 */
function extractDirectiveLabel(node: DirectiveNode): {
  label: string | null;
  bodyChildren: Content[];
} {
  const firstChild = node.children[0];
  if (
    firstChild &&
    firstChild.type === 'paragraph' &&
    (firstChild.data as { directiveLabel?: boolean } | undefined)?.directiveLabel
  ) {
    return {
      label: mdastToString(firstChild).trim() || null,
      bodyChildren: node.children.slice(1),
    };
  }
  const attrTitle = node.attributes?.title?.trim() || null;
  return {
    label: attrTitle,
    bodyChildren: node.children,
  };
}

/**
 * コールアウトのヘッダー部（アイコン用プレースホルダーとタイトル文字列）を表すMDASTノードを生成する。
 *
 * @param type コールアウト種別（`note` / `important` / `warning`）
 * @param title 表示するタイトル文字列
 * @returns `hName: 'div'` として変換されるヘッダー用MDASTノード
 */
function makeCalloutHeaderNode(type: CalloutType, title: string): Paragraph {
  return {
    type: 'paragraph',
    data: {
      hName: 'div',
      hProperties: {
        className: ['md-callout-header'],
      },
      hChildren: [
        {
          type: 'element',
          tagName: 'span',
          properties: {
            className: ['md-callout-icon'],
            'aria-hidden': 'true',
            'data-callout-icon': type,
          },
          children: [],
        },
        {
          type: 'element',
          tagName: 'span',
          properties: {
            className: ['md-callout-title'],
          },
          children: [{ type: 'text', value: title }],
        },
      ],
    },
    children: [],
  };
}

/**
 * 独自のMarkdownディレクティブ構文（コールアウト・ブロック/インラインネタバレ・YouTube埋め込み・リンクカード）を
 * HTML変換用の `data.hName` / `data.hProperties` 付きMDASTノードへ変換する remark プラグインを生成する。
 *
 * @returns MDASTツリーを変換するプラグイン関数
 */
export function remarkCustomDirectives() {
  return (tree: Root) => {
    visit(tree, (node, index, parent) => {
      if (!isDirectiveNode(node)) return;

      // 1. Callouts: :::note, :::important, :::warning
      if (
        node.type === 'containerDirective' &&
        CALLOUT_TYPES.has(node.name as CalloutType)
      ) {
        const calloutType = node.name as CalloutType;
        const { label, bodyChildren } = extractDirectiveLabel(node);
        const title = label ?? CALLOUT_DEFAULT_TITLES[calloutType];

        node.data = {
          hName: 'aside',
          hProperties: {
            className: ['md-callout', `md-callout-${calloutType}`],
            'data-callout': calloutType,
            role: 'note',
          },
        };

        const bodyWrapper: Content = {
          type: 'blockquote',
          data: {
            hName: 'div',
            hProperties: {
              className: ['md-callout-body'],
            },
          },
          children: bodyChildren as Paragraph[],
        };

        node.children = [
          makeCalloutHeaderNode(calloutType, title),
          bodyWrapper,
        ];
        return;
      }

      // 2. Block Spoiler: :::spoiler{title="..."} or :::spoiler[Title]
      if (node.type === 'containerDirective' && node.name === 'spoiler') {
        const { label, bodyChildren } = extractDirectiveLabel(node);
        const summaryTitle = label ?? 'ネタバレを表示';

        node.data = {
          hName: 'details',
          hProperties: {
            className: ['md-spoiler-block'],
            'data-spoiler': 'block',
          },
        };

        const summaryNode: Paragraph = {
          type: 'paragraph',
          data: {
            hName: 'summary',
            hProperties: {
              className: ['md-spoiler-summary'],
            },
          },
          children: [{ type: 'text', value: summaryTitle } satisfies Text],
        };

        const contentNode: Content = {
          type: 'blockquote',
          data: {
            hName: 'div',
            hProperties: {
              className: ['md-spoiler-content'],
            },
          },
          children: bodyChildren as Paragraph[],
        };

        node.children = [summaryNode, contentNode];
        return;
      }

      // 3. Inline Spoiler: :spoiler[text]
      if (node.type === 'textDirective' && node.name === 'spoiler') {
        node.data = {
          hName: 'span',
          hProperties: {
            className: ['md-spoiler'],
            tabIndex: 0,
            role: 'button',
            'aria-expanded': 'false',
            'data-spoiler': 'inline',
            title: 'クリックでネタバレを表示',
          },
        };
        return;
      }

      // 4. YouTube Embed: ::youtube[videoId] or ::youtube{id="videoId"}
      if (node.type === 'leafDirective' && node.name === 'youtube') {
        const rawInput =
          node.attributes?.id?.trim() || mdastToString(node).trim();
        const videoId = extractYoutubeId(rawInput);

        if (!videoId) {
          if (parent && typeof index === 'number') {
            parent.children[index] = {
              type: 'paragraph',
              data: {
                hName: 'p',
                hProperties: { className: ['md-directive-error'] },
              },
              children: [
                {
                  type: 'text',
                  value: `無効なYouTube動画IDです: ${rawInput}`,
                },
              ],
            };
          }
          return;
        }

        const embedTitle =
          node.attributes?.title?.trim() || 'YouTube video player';

        node.data = {
          hName: 'div',
          hProperties: {
            className: ['md-youtube'],
            'data-youtube-id': videoId,
          },
          hChildren: [
            {
              type: 'element',
              tagName: 'iframe',
              properties: {
                src: `https://www.youtube-nocookie.com/embed/${videoId}`,
                title: embedTitle,
                loading: 'lazy',
                allow:
                  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
                referrerPolicy: 'strict-origin-when-cross-origin',
                allowFullScreen: true,
              },
              children: [],
            },
          ],
        };
        node.children = [];
        return;
      }

      // 5. Link Card: ::link-card[https://...] or ::link-card{url="https://..."}
      if (node.type === 'leafDirective' && node.name === 'link-card') {
        const rawUrl =
          node.attributes?.url?.trim() || mdastToString(node).trim();
        const parsed = parseSafeHttpUrl(rawUrl);

        if (!parsed) {
          if (parent && typeof index === 'number') {
            parent.children[index] = {
              type: 'paragraph',
              data: {
                hName: 'p',
                hProperties: { className: ['md-directive-error'] },
              },
              children: [
                {
                  type: 'text',
                  value: `無効なリンクカードURLです: ${rawUrl}`,
                },
              ],
            };
          }
          return;
        }

        node.data = {
          hName: 'div',
          hProperties: {
            className: ['md-link-card-placeholder'],
            'data-url': parsed.href,
          },
        };
        node.children = [];
      }
    });
  };
}
