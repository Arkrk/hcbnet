import type { Element, ElementContent, Root } from 'hast';
import { visit } from 'unist-util-visit';
import type { OgpData } from '@hcbnet/types';
import { getClassList } from '../utils/hast.js';
import { extractHostname, getFaviconUrl, parseSafeHttpUrl } from '../utils/url.js';

export type OgpResolver = (url: string) => Promise<OgpData | null> | OgpData | null;

export interface RehypeLinkCardOptions {
  ogpMap?: Record<string, OgpData>;
  resolveOgp?: OgpResolver;
}

/**
 * URLと取得済みのOGPメタデータから、ブロックリンクカード用の `<a>` HAST要素を構築する。
 * OGPが取得できない場合はホスト名をタイトルとしてフォールバック表示する。
 *
 * @param url リンク先の安全なURL文字列
 * @param ogp 取得済みOGPデータ（未取得の場合は `null`）
 * @returns リンクカードを表す `<a>` HAST要素ノード
 */
function buildLinkCardElement(url: string, ogp: OgpData | null): Element {
  const hostname = extractHostname(url) ?? url;
  const title = ogp?.title?.trim() || hostname;
  const description = ogp?.description?.trim() || '';
  const favicon =
    (ogp?.favicon && parseSafeHttpUrl(ogp.favicon)?.href) || getFaviconUrl(url);
  const ogImage = ogp?.image && parseSafeHttpUrl(ogp.image)?.href;

  const metaChildren: ElementContent[] = [];
  if (favicon) {
    metaChildren.push({
      type: 'element',
      tagName: 'img',
      properties: {
        className: ['md-link-card-favicon'],
        src: favicon,
        alt: '',
        width: 16,
        height: 16,
        loading: 'lazy',
        decoding: 'async',
        ariaHidden: 'true',
      },
      children: [],
    });
  }
  metaChildren.push({
    type: 'element',
    tagName: 'span',
    properties: { className: ['md-link-card-domain'] },
    children: [{ type: 'text', value: ogp?.siteName?.trim() || hostname }],
  });

  const bodyChildren: ElementContent[] = [
    {
      type: 'element',
      tagName: 'span',
      properties: { className: ['md-link-card-title'] },
      children: [{ type: 'text', value: title }],
    },
  ];

  if (description) {
    bodyChildren.push({
      type: 'element',
      tagName: 'span',
      properties: { className: ['md-link-card-description'] },
      children: [{ type: 'text', value: description }],
    });
  }

  bodyChildren.push({
    type: 'element',
    tagName: 'span',
    properties: { className: ['md-link-card-meta'] },
    children: metaChildren,
  });

  const cardChildren: ElementContent[] = [
    {
      type: 'element',
      tagName: 'span',
      properties: { className: ['md-link-card-body'] },
      children: bodyChildren,
    },
  ];

  if (ogImage) {
    cardChildren.push({
      type: 'element',
      tagName: 'span',
      properties: { className: ['md-link-card-thumb'] },
      children: [
        {
          type: 'element',
          tagName: 'img',
          properties: {
            src: ogImage,
            alt: '',
            loading: 'lazy',
            decoding: 'async',
          },
          children: [],
        },
      ],
    });
  }

  return {
    type: 'element',
    tagName: 'a',
    properties: {
      className: ['md-link-card'],
      href: url,
      target: '_blank',
      rel: ['noopener', 'noreferrer'],
    },
    children: cardChildren,
  };
}

/**
 * `.md-link-card-placeholder` 要素を検出し、事前キャッシュ（`ogpMap`）または動的リゾルバ（`resolveOgp`）で
 * OGP情報を解決してリンクカード要素へ置換する rehype プラグインを生成する。
 *
 * @param options OGPキャッシュおよび動的リゾルバのオプション
 * @returns 非同期にHASTツリーを変換するプラグイン関数
 */
export function rehypeLinkCard(options: RehypeLinkCardOptions = {}) {
  return async (tree: Root) => {
    const targets: Array<{
      node: Element;
      index: number;
      parent: Element | Root;
      url: string;
    }> = [];

    visit(tree, 'element', (node, index, parent) => {
      if (
        node.tagName === 'div' &&
        parent &&
        typeof index === 'number' &&
        getClassList(node).includes('md-link-card-placeholder')
      ) {
        const rawUrl =
          node.properties?.dataUrl ?? node.properties?.['data-url'];
        if (typeof rawUrl === 'string' && parseSafeHttpUrl(rawUrl)) {
          targets.push({ node, index, parent, url: rawUrl });
        }
      }
    });

    if (targets.length === 0) return;

    await Promise.all(
      targets.map(async ({ index, parent, url }) => {
        let ogp: OgpData | null = options.ogpMap?.[url] ?? null;
        if (!ogp && options.resolveOgp) {
          try {
            ogp = await options.resolveOgp(url);
          } catch {
            ogp = null;
          }
        }
        parent.children[index] = buildLinkCardElement(url, ogp);
      }),
    );
  };
}
