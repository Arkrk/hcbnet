export type PostType = 'blog' | 'diary' | 'work';
export type PostStatus = 'draft' | 'published';
export type CategoryType = 'blog' | 'diary' | 'work' | 'gadget';
export type SeasonCour = 'winter' | 'spring' | 'summer' | 'autumn';

export type Post = {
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
};

export type Category = {
  id: string;
  type: CategoryType;
  name: string;
  slug: string;
};

export type Tag = {
  id: string;
  name: string;
  slug: string;
};

export type PostTag = {
  post_id: string;
  tag_id: string;
};

export type AnimeGirl = {
  id: string;
  season_year: number;
  season_cour: SeasonCour;
  character_name: string;
  anime_title: string;
  image_url: string;
  description: string;
  sort_order: number;
  created_at: string;
};

export type Gadget = {
  id: string;
  name: string;
  manufacturer: string | null;
  model: string | null;
  category_id: string | null;
  image_url: string;
  description: string;
  quantity: number;
  is_archived: boolean;
  sort_order: number;
  created_at: string;
};

export type GadgetWithCategory = Gadget & {
  category: Category | null;
};

export type Page = {
  slug: string;
  title: string;
  content_md: string;
  updated_at: string;
};

export type PostWithRelations = Post & {
  category: Category | null;
  tags: Tag[];
};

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

export type Database = {
  public: {
    Tables: {
      posts: {
        Row: Post;
        Insert: PostInsert;
        Update: PostUpdate;
        Relationships: [
          {
            foreignKeyName: 'posts_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      categories: {
        Row: Category;
        Insert: CategoryInsert;
        Update: CategoryUpdate;
        Relationships: [];
      };
      tags: {
        Row: Tag;
        Insert: TagInsert;
        Update: TagUpdate;
        Relationships: [];
      };
      post_tags: {
        Row: PostTag;
        Insert: PostTag;
        Update: Partial<PostTag>;
        Relationships: [
          {
            foreignKeyName: 'post_tags_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'post_tags_tag_id_fkey';
            columns: ['tag_id'];
            isOneToOne: false;
            referencedRelation: 'tags';
            referencedColumns: ['id'];
          },
        ];
      };
      anime_girls: {
        Row: AnimeGirl;
        Insert: AnimeGirlInsert;
        Update: AnimeGirlUpdate;
        Relationships: [];
      };
      gadgets: {
        Row: Gadget;
        Insert: GadgetInsert;
        Update: GadgetUpdate;
        Relationships: [
          {
            foreignKeyName: 'gadgets_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      pages: {
        Row: Page;
        Insert: PageUpsert;
        Update: Partial<Omit<Page, 'slug'>>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      toggle_post_like: {
        Args: {
          target_post_id: string;
          delta: number;
        };
        Returns: number;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
