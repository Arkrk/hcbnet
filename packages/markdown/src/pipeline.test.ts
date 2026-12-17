import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './pipeline.js';
import {
  extractYoutubeId,
  isSafeHttpUrl,
  parseSafeImageUrl,
} from './utils/url.js';

describe('url helpers', () => {
  it('validates http/https URLs and rejects unsafe schemes', () => {
    expect(isSafeHttpUrl('https://example.com/path')).toBe(true);
    expect(isSafeHttpUrl('http://example.com')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>')).toBe(false);
  });

  it('validates safe image URLs including relative paths', () => {
    expect(parseSafeImageUrl('https://cdn.example.com/blog/a.webp')).toBe(
      'https://cdn.example.com/blog/a.webp',
    );
    expect(parseSafeImageUrl('/images/sample.png')).toBe('/images/sample.png');
    expect(parseSafeImageUrl('//evil.example.com/x.png')).toBeNull();
    expect(parseSafeImageUrl('javascript:alert(1)')).toBeNull();
    expect(parseSafeImageUrl('data:image/svg+xml,<svg>')).toBeNull();
  });

  it('extracts YouTube video IDs safely', () => {
    expect(extractYoutubeId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeId('invalid-id<script>')).toBeNull();
  });
});

describe('renderMarkdown (16 elements)', () => {
  it('1. renders h2-h5 headings with slugs, anchor links, and ToC extraction', async () => {
    const md = `
## セクション1
### サブセクション
#### 詳細項目
##### 補足
`;
    const result = await renderMarkdown(md);
    expect(result.headings).toEqual([
      { id: 'セクション1', text: 'セクション1', depth: 2 },
      { id: 'サブセクション', text: 'サブセクション', depth: 3 },
      { id: '詳細項目', text: '詳細項目', depth: 4 },
      { id: '補足', text: '補足', depth: 5 },
    ]);
    expect(result.html).toContain('class="md-heading-anchor"');
  });

  it('2. renders callouts (note, important, warning) with icons', async () => {
    const md = `
:::note
ノートの本文です。
:::

:::important[重要なポイント]
重要事項です。
:::

:::warning{title="注意"}
警告テキストです。
:::
`;
    const { html } = await renderMarkdown(md);
    expect(html).toContain('md-callout-note');
    expect(html).toContain('NOTE');
    expect(html).toContain('md-callout-important');
    expect(html).toContain('重要なポイント');
    expect(html).toContain('md-callout-warning');
    expect(html).toContain('注意');
    expect(html).toContain('<svg');
  });

  it('3-5. renders blockquotes, wrapped responsive tables, and horizontal rules', async () => {
    const md = `
> 引用テキスト

| 項目 | 値 |
| :--- | :--- |
| A | 100 |

---
`;
    const { html } = await renderMarkdown(md);
    expect(html).toContain('<blockquote>');
    expect(html).toContain('<div class="md-table-wrapper" tabindex="0" role="region" aria-label="データテーブル"><table>');
    expect(html).toContain('<hr>');
  });

  it('6-7. renders standalone/directive OGP link cards and inline external links with favicons', async () => {
    const md = `
https://example.com/article

::link-card[https://astro.build]

本文中の [公式サイト](https://nextjs.org) と [内部リンク](/about) です。
`;
    const { html } = await renderMarkdown(md, {
      ogpMap: {
        'https://example.com/article': {
          url: 'https://example.com/article',
          title: 'Example Article',
          description: 'OGP summary here',
          image: 'https://example.com/og.png',
        },
      },
      resolveOgp: async (url) => ({
        url,
        title: 'Astro Official',
        description: 'Build fast websites',
      }),
    });

    expect(html).toContain('class="md-link-card"');
    expect(html).toContain('Example Article');
    expect(html).toContain('OGP summary here');
    expect(html).toContain('https://example.com/og.png');
    expect(html).toContain('Astro Official');
    expect(html).toContain('class="md-external-link"');
    expect(html).toContain('class="md-inline-favicon"');
    expect(html).toContain('href="/about"');
  });

  it('8-9. renders Shiki dual-theme code blocks with copy button and inline code', async () => {
    const md = `
インライン \`const x = 1\` です。

\`\`\`ts
const hello: string = 'world';
\`\`\`
`;
    const { html } = await renderMarkdown(md);
    expect(html).toContain('<code>const x = 1</code>');
    expect(html).toContain('class="md-code-block" data-language="ts"');
    expect(html).toContain('data-code-copy="true"');
    expect(html).toContain('--shiki-light');
    expect(html).toContain('--shiki-dark');
  });

  it('10-12. renders unordered lists, ordered lists, and GFM footnotes', async () => {
    const md = `
- 親項目
  - 子項目

1. 手順1
2. 手順2

本文に脚注[^1]を付けます。

[^1]: 脚注の説明文です。
`;
    const { html } = await renderMarkdown(md);
    expect(html).toContain('<ul>');
    expect(html).toContain('<ol>');
    expect(html).toContain('md-footnote-ref');
    expect(html).toContain('md-footnotes');
    expect(html).toContain('脚注の説明文です。');
  });

  it('13. renders YouTube embeds safely and rejects invalid IDs', async () => {
    const md = `
::youtube[dQw4w9WgXcQ]

::youtube[not-valid-id!!]
`;
    const { html } = await renderMarkdown(md);
    expect(html).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('md-directive-error');
  });

  it('14. renders inline spoilers and blur-based block spoilers', async () => {
    const md = `
犯人は :spoiler[実は執事] でした。

:::spoiler{title="第10話のネタバレ"}
主人公が覚醒します。
:::
`;
    const { html } = await renderMarkdown(md);
    expect(html).toContain('class="md-spoiler"');
    expect(html).toContain('data-spoiler="inline"');
    expect(html).toContain('data-revealed="false"');
    expect(html).toContain('aria-label="ネタバレを表示"');
    expect(html).toContain('実は執事');
    expect(html).not.toContain('<details');
    expect(html).not.toContain('<summary');
    expect(html).toContain('class="md-spoiler-block"');
    expect(html).toContain('data-spoiler="block"');
    expect(html).toContain('<div class="md-spoiler-content" inert>');
    expect(html).toContain(
      '<span class="md-spoiler-overlay" aria-hidden="true">第10話のネタバレ</span>',
    );
    expect(html).toContain('主人公が覚醒します。');
  });

  it('15. renders grid gallery with configurable columns and filters unsafe URLs', async () => {
    const md = `
:::gallery{cols="4"}
![写真1](https://cdn.example.com/blog/1.webp)
![写真2](https://cdn.example.com/blog/2.webp)
![危険](javascript:alert(1))
:::

:::gallery{cols="9"}
![写真3](https://cdn.example.com/blog/3.webp)
:::

:::gallery
テキストのみで画像なし
:::
`;
    const { html } = await renderMarkdown(md);
    expect(html).toContain('class="md-gallery md-gallery-grid"');
    expect(html).toContain('data-gallery="grid"');
    expect(html).toContain('data-gallery-cols="4"');
    expect(html).toContain('--md-gallery-cols: 4;');
    expect(html).toContain('class="md-gallery-img"');
    expect(html).toContain('https://cdn.example.com/blog/1.webp');
    expect(html).toContain('https://cdn.example.com/blog/2.webp');
    expect(html).not.toContain('javascript:alert(1)');
    expect(html).toContain('class="md-directive-error"');
  });

  it('16. renders accessible continuous horizontal carousel gallery with controls and live status', async () => {
    const md = `
:::carousel
![スライド1](https://cdn.example.com/blog/a.webp)
![スライド2](https://cdn.example.com/blog/b.webp)
![スライド3](https://cdn.example.com/blog/c.webp)
:::
`;
    const { html } = await renderMarkdown(md);
    expect(html).toContain('class="md-gallery md-carousel"');
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toContain('data-direction="previous"');
    expect(html).toContain('data-direction="next"');
    expect(html).toContain('class="md-carousel-track"');
    expect(html).toContain('aria-roledescription="slide"');
    expect(html).toContain('aria-label="1 / 3"');
    expect(html).toContain('aria-label="3 / 3"');
    expect(html).toContain('class="md-gallery-img"');
    expect(html).toContain('role="status"');
    expect(html).not.toContain('md-carousel-markers');
  });
});
