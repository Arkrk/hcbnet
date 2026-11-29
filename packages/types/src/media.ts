export interface MediaObject {
  key: string;
  url: string;
  size: number;
  lastModified: string | null;
  etag?: string;
}

export interface MediaListResult {
  items: MediaObject[];
  nextCursor: string | null;
  isTruncated: boolean;
}

export interface MediaUploadResult {
  key: string;
  url: string;
  size: number;
  contentType: string;
}
