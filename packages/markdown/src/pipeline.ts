import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkDirective from 'remark-directive';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeShiki from '@shikijs/rehype';
import rehypeStringify from 'rehype-stringify';
import type { MarkdownRenderResult, OgpData, TocHeading } from '@hcbnet/types';
import { remarkCustomDirectives } from './plugins/remark-directives.js';
import { remarkStandaloneLinkCard } from './plugins/remark-standalone-link-card.js';
import { rehypeHeadingsToc } from './plugins/rehype-headings-toc.js';
import { rehypeCodeBlock } from './plugins/rehype-code-block.js';
import { rehypeCalloutIcons } from './plugins/rehype-callouts.js';
import { rehypeTableWrapper } from './plugins/rehype-table-wrapper.js';
import { rehypeLinkCard, type OgpResolver } from './plugins/rehype-link-card.js';
import { rehypeFootnotes } from './plugins/rehype-footnotes.js';
import { rehypeExternalLinks } from './plugins/rehype-external-links.js';

export interface RenderMarkdownOptions {
  /** Pre-resolved OGP cache keyed by URL */
  ogpMap?: Record<string, OgpData>;
  /** Async OGP resolver called when a link card URL is not in ogpMap */
  resolveOgp?: OgpResolver;
}

/**
 * Markdownテキストを共通の unified パイプラインでHTMLと目次（ToC）データへ変換する。
 * GFM・独自ディレクティブ（コールアウト／YouTube／ネタバレ／リンクカード）・Shikiハイライト・脚注・外部リンク装飾を適用する。
 *
 * @param markdown 変換対象のMarkdown文字列
 * @param options OGPキャッシュや動的リゾルバなどの変換オプション
 * @returns 変換済みHTML文字列と抽出された見出し配列を含む結果オブジェクト
 */
export async function renderMarkdown(
  markdown: string,
  options: RenderMarkdownOptions = {},
): Promise<MarkdownRenderResult> {
  const headings: TocHeading[] = [];

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkDirective)
    .use(remarkCustomDirectives)
    .use(remarkStandaloneLinkCard)
    .use(remarkRehype, {
      footnoteLabel: '脚注',
      footnoteBackLabel: '本文に戻る',
    })
    .use(rehypeSlug)
    .use(rehypeAutolinkHeadings, {
      behavior: 'append',
      properties: {
        className: ['md-heading-anchor'],
        ariaHidden: 'true',
        tabIndex: -1,
      },
      content: [{ type: 'text', value: '#' }],
    })
    .use(rehypeHeadingsToc, headings)
    .use(rehypeShiki, {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      langs: [],
      defaultColor: false,
      addLanguageClass: true,
      defaultLanguage: 'text',
      fallbackLanguage: 'text',
      lazy: true,
    })
    .use(rehypeCodeBlock)
    .use(rehypeCalloutIcons)
    .use(rehypeTableWrapper)
    .use(rehypeLinkCard, {
      ogpMap: options.ogpMap,
      resolveOgp: options.resolveOgp,
    })
    .use(rehypeFootnotes)
    .use(rehypeExternalLinks)
    .use(rehypeStringify);

  const file = await processor.process(markdown ?? '');

  return {
    html: String(file),
    headings,
  };
}
