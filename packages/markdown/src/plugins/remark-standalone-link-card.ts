import type { Root, Link, Text } from 'mdast';
import { visit } from 'unist-util-visit';
import { parseSafeHttpUrl } from '../utils/url.js';

const BARE_URL_LINE_REGEX = /^https?:\/\/\S+$/;

/**
 * 段落の子ノード配列を検査し、単独行の有効な HTTP / HTTPS URL のみで構成されている場合にそのURLを返す。
 * テキストノード単体およびGFM自動リンク（ラベルとURLが一致するリンク）の両方を対象とする。
 *
 * @param children 段落ノードの子要素配列
 * @returns 抽出された安全なURL文字列、単独URL行でない場合は `null`
 */
function getStandaloneUrl(children: Root['children'][number] extends never ? never : unknown[]): string | null {
  const significant = children.filter((child) => {
    if (
      child &&
      typeof child === 'object' &&
      (child as { type?: string }).type === 'text'
    ) {
      return ((child as Text).value ?? '').trim().length > 0;
    }
    return true;
  });

  if (significant.length !== 1) return null;
  const only = significant[0];
  if (!only || typeof only !== 'object') return null;

  const typed = only as { type?: string };

  if (typed.type === 'text') {
    const value = (only as Text).value.trim();
    if (!BARE_URL_LINE_REGEX.test(value)) return null;
    return parseSafeHttpUrl(value)?.href ?? null;
  }

  if (typed.type === 'link') {
    const link = only as Link;
    if (link.children.length === 1 && link.children[0]?.type === 'text') {
      const label = link.children[0].value.trim();
      const target = link.url.trim();
      // Convert bare autolinked URLs or explicit URL-only lines
      if (label === target && BARE_URL_LINE_REGEX.test(target)) {
        return parseSafeHttpUrl(target)?.href ?? null;
      }
    }
  }

  return null;
}

/**
 * ルート直下に配置された「URLのみが書かれた段落」を検出し、後続の `rehypeLinkCard` でカード化される
 * プレースホルダー（`.md-link-card-placeholder`）へ変換する remark プラグインを生成する。
 *
 * @returns MDASTツリーを変換するプラグイン関数
 */
export function remarkStandaloneLinkCard() {
  return (tree: Root) => {
    visit(tree, 'paragraph', (node, _index, parent) => {
      // Only convert top-level standalone paragraphs (not inside lists, blockquotes, or callouts)
      if (!parent || parent.type !== 'root') return;
      if (node.data?.hName) return;

      const url = getStandaloneUrl(node.children);
      if (!url) return;

      node.data = {
        hName: 'div',
        hProperties: {
          className: ['md-link-card-placeholder'],
          'data-url': url,
        },
      };
      node.children = [];
    });
  };
}
