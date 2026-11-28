import type { Element, Root } from 'hast';
import { visit } from 'unist-util-visit';
import { getClassList } from '../utils/hast.js';
import { getFaviconUrl, parseSafeHttpUrl } from '../utils/url.js';

/**
 * 本文中のインライン外部リンク（`http:` / `https:`）に対して安全な属性（`target="_blank"`, `rel="noopener noreferrer"`）を付与し、
 * 先頭にファビコン画像要素を自動挿入する rehype プラグインを生成する。
 * `javascript:` や `data:` などの危険なスキームは `href` 属性を除去して無害化する。
 *
 * @returns HASTツリーを変換するプラグイン関数
 */
export function rehypeExternalLinks() {
  return (tree: Root) => {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'a') return;

      const classes = getClassList(node);
      if (
        classes.includes('md-link-card') ||
        classes.includes('md-heading-anchor')
      ) {
        return;
      }

      if (
        node.properties?.dataFootnoteRef !== undefined ||
        node.properties?.['data-footnote-ref'] !== undefined ||
        node.properties?.dataFootnoteBackref !== undefined ||
        node.properties?.['data-footnote-backref'] !== undefined
      ) {
        return;
      }

      const href = node.properties?.href;
      if (typeof href !== 'string') return;

      if (/^(javascript|vbscript|data):/i.test(href.trim())) {
        delete node.properties.href;
        return;
      }

      const parsed = parseSafeHttpUrl(href);
      if (!parsed) return;

      node.properties = {
        ...node.properties,
        target: '_blank',
        rel: ['noopener', 'noreferrer'],
        className: [...new Set([...classes, 'md-external-link'])],
      };

      const favicon = getFaviconUrl(parsed.href);
      if (favicon) {
        const faviconNode: Element = {
          type: 'element',
          tagName: 'img',
          properties: {
            className: ['md-inline-favicon'],
            src: favicon,
            alt: '',
            width: 16,
            height: 16,
            loading: 'lazy',
            decoding: 'async',
            ariaHidden: 'true',
          },
          children: [],
        };
        node.children = [faviconNode, ...node.children];
      }
    });
  };
}
