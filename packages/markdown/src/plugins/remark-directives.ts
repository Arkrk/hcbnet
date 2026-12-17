import type { Element, ElementContent } from 'hast';
import type { Root, Content, Image, Paragraph, Text } from 'mdast';
import { toString as mdastToString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import type { CalloutType } from '@hcbnet/types';
import {
  extractYoutubeId,
  parseSafeHttpUrl,
  parseSafeImageUrl,
} from '../utils/url.js';

interface DirectiveNode {
  type: 'containerDirective' | 'leafDirective' | 'textDirective';
  name: string;
  attributes?: Record<string, string | null | undefined>;
  children: Content[];
  data?: Record<string, unknown>;
}

interface GalleryImageEntry {
  src: string;
  alt: string;
}

const CALLOUT_TYPES = new Set<CalloutType>(['note', 'important', 'warning']);

const CALLOUT_DEFAULT_TITLES: Record<CalloutType, string> = {
  note: 'NOTE',
  important: 'IMPORTANT',
  warning: 'WARNING',
};

const GALLERY_MIN_COLS = 2;
const GALLERY_MAX_COLS = 4;
const GALLERY_DEFAULT_COLS = 3;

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
 * グリッドギャラリーの列数属性を解析し、`2`〜`4` の安全な整数値へ正規化する。
 *
 * @param rawCols 属性から読み取った列数文字列
 * @returns クランプ済みの列数（既定値: `3`）
 */
function normalizeGalleryCols(rawCols?: string | null): number {
  if (!rawCols) return GALLERY_DEFAULT_COLS;
  const parsed = Number.parseInt(rawCols.trim(), 10);
  if (!Number.isFinite(parsed)) return GALLERY_DEFAULT_COLS;
  return Math.min(GALLERY_MAX_COLS, Math.max(GALLERY_MIN_COLS, parsed));
}

/**
 * ギャラリーディレクティブ配下に含まれる Markdown 画像ノード（`![alt](url)`）を出現順に抽出し、
 * 安全な URL のみを持つ配列を返す。
 *
 * @param node コンテナディレクティブノード
 * @returns 安全な画像エントリ配列
 */
function extractGalleryImages(node: DirectiveNode): GalleryImageEntry[] {
  const images: GalleryImageEntry[] = [];
  visit(node as unknown as Root, 'image', (imgNode) => {
    const typed = imgNode as Image;
    const safeSrc = parseSafeImageUrl(typed.url ?? '');
    if (!safeSrc) return;
    images.push({
      src: safeSrc,
      alt: (typed.alt ?? '').trim(),
    });
  });
  return images;
}

/**
 * カルーセルの前後ボタン内に配置するインラインシェブロン SVG の HAST 要素を生成する。
 *
 * @param direction `'previous'`（左向き）または `'next'`（右向き）
 * @returns `<svg>` HAST 要素オブジェクト
 */
function makeCarouselChevronSvg(direction: 'previous' | 'next'): Element {
  return {
    type: 'element',
    tagName: 'svg',
    properties: {
      xmlns: 'http://www.w3.org/2000/svg',
      width: '18',
      height: '18',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: '1.85',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
    },
    children: [
      {
        type: 'element',
        tagName: 'path',
        properties: {
          d: direction === 'previous' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6',
        },
        children: [],
      },
    ],
  };
}

/**
 * 独自のMarkdownディレクティブ構文（コールアウト・ブロック/インラインネタバレ・YouTube埋め込み・
 * リンクカード・グリッドギャラリー・カルーセルギャラリー）を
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

      // 2. Block Spoiler: :::spoiler{title="..."} or :::spoiler[Title] or :::spoiler
      if (node.type === 'containerDirective' && node.name === 'spoiler') {
        const { label, bodyChildren } = extractDirectiveLabel(node);
        const spoilerLabel = label ?? 'ネタバレを表示';

        node.data = {
          hName: 'div',
          hProperties: {
            className: ['md-spoiler-block'],
            tabIndex: 0,
            role: 'button',
            'aria-expanded': 'false',
            'aria-label': `${spoilerLabel}（クリックで表示）`,
            'data-spoiler': 'block',
            'data-revealed': 'false',
            title: `${spoilerLabel}（クリックで表示）`,
          },
        };

        const contentNode: Content = {
          type: 'blockquote',
          data: {
            hName: 'div',
            hProperties: {
              className: ['md-spoiler-content'],
              inert: true,
            },
          },
          children: bodyChildren as Paragraph[],
        };

        const overlayNode: Paragraph = {
          type: 'paragraph',
          data: {
            hName: 'span',
            hProperties: {
              className: ['md-spoiler-overlay'],
              'aria-hidden': 'true',
            },
          },
          children: [{ type: 'text', value: spoilerLabel } satisfies Text],
        };

        node.children = [contentNode, overlayNode];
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
            'aria-label': 'ネタバレを表示',
            'data-spoiler': 'inline',
            'data-revealed': 'false',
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
        return;
      }

      // 6. Grid Gallery: :::gallery{cols="3"}
      if (node.type === 'containerDirective' && node.name === 'gallery') {
        const images = extractGalleryImages(node);
        if (images.length === 0) {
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
                  value: 'グリッドギャラリーに表示できる有効な画像がありません。',
                },
              ],
            };
          }
          return;
        }

        const cols = normalizeGalleryCols(
          node.attributes?.cols ?? node.attributes?.columns,
        );

        const gridChildren: ElementContent[] = images.map((image) => ({
          type: 'element',
          tagName: 'figure',
          properties: {
            className: ['md-gallery-item'],
          },
          children: [
            {
              type: 'element',
              tagName: 'img',
              properties: {
                className: ['md-gallery-img'],
                src: image.src,
                alt: image.alt,
                loading: 'lazy',
                decoding: 'async',
              },
              children: [],
            },
          ],
        }));

        node.data = {
          hName: 'div',
          hProperties: {
            className: ['md-gallery', 'md-gallery-grid'],
            'data-gallery': 'grid',
            'data-gallery-cols': String(cols),
            style: `--md-gallery-cols: ${cols};`,
            role: 'region',
            'aria-label': `画像ギャラリー（${images.length}枚）`,
          },
          hChildren: gridChildren,
        };
        node.children = [];
        return;
      }

      // 7. Carousel Gallery: :::carousel
      if (node.type === 'containerDirective' && node.name === 'carousel') {
        const images = extractGalleryImages(node);
        if (images.length === 0) {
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
                  value: 'カルーセルギャラリーに表示できる有効な画像がありません。',
                },
              ],
            };
          }
          return;
        }

        const total = images.length;
        const hasMultiple = total > 1;
        const stageChildren: ElementContent[] = [];

        // 左右スクロールボタンはアクセシビリティ指針に従い DOM 順でトラックの前に配置
        if (hasMultiple) {
          stageChildren.push({
            type: 'element',
            tagName: 'div',
            properties: {
              className: ['md-carousel-controls'],
            },
            children: [
              {
                type: 'element',
                tagName: 'button',
                properties: {
                  type: 'button',
                  className: ['md-carousel-btn', 'md-carousel-btn-prev'],
                  'data-direction': 'previous',
                  'aria-label': '左へスクロール',
                },
                children: [makeCarouselChevronSvg('previous')],
              },
              {
                type: 'element',
                tagName: 'button',
                properties: {
                  type: 'button',
                  className: ['md-carousel-btn', 'md-carousel-btn-next'],
                  'data-direction': 'next',
                  'aria-label': '右へスクロール',
                },
                children: [makeCarouselChevronSvg('next')],
              },
            ],
          });
        }

        stageChildren.push({
          type: 'element',
          tagName: 'div',
          properties: {
            className: ['md-carousel-track'],
            tabIndex: 0,
            role: 'group',
            'aria-label': '画像一覧',
          },
          children: images.map((image, idx) => ({
            type: 'element',
            tagName: 'figure',
            properties: {
              className: ['md-carousel-slide'],
              role: 'group',
              'aria-roledescription': 'slide',
              'aria-label': `${idx + 1} / ${total}`,
            },
            children: [
              {
                type: 'element',
                tagName: 'img',
                properties: {
                  className: ['md-gallery-img'],
                  src: image.src,
                  alt: image.alt,
                  loading: 'lazy',
                  decoding: 'async',
                },
                children: [],
              },
            ],
          })),
        });

        const sectionChildren: ElementContent[] = [
          {
            type: 'element',
            tagName: 'div',
            properties: {
              className: ['md-carousel-stage'],
            },
            children: stageChildren,
          },
          {
            type: 'element',
            tagName: 'p',
            properties: {
              className: ['md-visually-hidden'],
              role: 'status',
              'aria-live': 'polite',
            },
            children: [],
          },
        ];

        node.data = {
          hName: 'section',
          hProperties: {
            className: ['md-gallery', 'md-carousel'],
            'data-gallery': 'carousel',
            'aria-roledescription': 'carousel',
            'aria-label': `画像カルーセル（${total}枚）`,
          },
          hChildren: sectionChildren,
        };
        node.children = [];
      }
    });
  };
}
