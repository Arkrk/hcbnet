export interface TocHeading {
  id: string;
  text: string;
  depth: 2 | 3 | 4 | 5;
}

export interface OgpData {
  url: string;
  title?: string;
  description?: string;
  image?: string;
  siteName?: string;
  favicon?: string;
}

export type CalloutType = 'note' | 'important' | 'warning';

export interface MarkdownRenderResult {
  html: string;
  headings: TocHeading[];
}
