export type PostType = 'blog' | 'diary' | 'work';
export type PostStatus = 'draft' | 'published';
export type CategoryType = 'blog' | 'diary';
export type SeasonCour = 'winter' | 'spring' | 'summer' | 'autumn';

export interface Post {
  id: string;
  type: PostType;
  title: string;
  slug: string;
  content_md: string;
  excerpt: string | null;
  cover_image_url: string | null;
  category_id: string | null;
  status: PostStatus;
  likes_count: number;
  demo_url: string | null;
  repo_url: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  type: CategoryType;
  name: string;
  slug: string;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
}

export interface PostTag {
  post_id: string;
  tag_id: string;
}

export interface AnimeGirl {
  id: string;
  season_year: number;
  season_cour: SeasonCour;
  character_name: string;
  anime_title: string;
  image_url: string;
  description_md: string;
  sort_order: number;
  created_at: string;
}

export interface Gadget {
  id: string;
  name: string;
  category: string | null;
  image_url: string;
  description_md: string;
  product_url: string | null;
  sort_order: number;
  created_at: string;
}

export interface Page {
  slug: string;
  title: string;
  content_md: string;
  updated_at: string;
}

export interface PostWithRelations extends Post {
  category: Category | null;
  tags: Tag[];
}

export type PostInsert = Omit<Post, 'id' | 'likes_count' | 'created_at' | 'updated_at'> & {
  id?: string;
  likes_count?: number;
  created_at?: string;
  updated_at?: string;
};

export type PostUpdate = Partial<Omit<Post, 'id' | 'created_at'>>;

export type CategoryInsert = Omit<Category, 'id'> & { id?: string };
export type CategoryUpdate = Partial<Omit<Category, 'id'>>;

export type TagInsert = Omit<Tag, 'id'> & { id?: string };
export type TagUpdate = Partial<Omit<Tag, 'id'>>;

export type AnimeGirlInsert = Omit<AnimeGirl, 'id' | 'created_at'> & {
  id?: string;
  created_at?: string;
};
export type AnimeGirlUpdate = Partial<Omit<AnimeGirl, 'id' | 'created_at'>>;

export type GadgetInsert = Omit<Gadget, 'id' | 'created_at'> & {
  id?: string;
  created_at?: string;
};
export type GadgetUpdate = Partial<Omit<Gadget, 'id' | 'created_at'>>;

export type PageUpsert = Omit<Page, 'updated_at'> & { updated_at?: string };

export interface Database {
  public: {
    Tables: {
      posts: {
        Row: Post;
        Insert: PostInsert;
        Update: PostUpdate;
      };
      categories: {
        Row: Category;
        Insert: CategoryInsert;
        Update: CategoryUpdate;
      };
      tags: {
        Row: Tag;
        Insert: TagInsert;
        Update: TagUpdate;
      };
      post_tags: {
        Row: PostTag;
        Insert: PostTag;
        Update: Partial<PostTag>;
      };
      anime_girls: {
        Row: AnimeGirl;
        Insert: AnimeGirlInsert;
        Update: AnimeGirlUpdate;
      };
      gadgets: {
        Row: Gadget;
        Insert: GadgetInsert;
        Update: GadgetUpdate;
      };
      pages: {
        Row: Page;
        Insert: PageUpsert;
        Update: Partial<Omit<Page, 'slug'>>;
      };
    };
  };
}
