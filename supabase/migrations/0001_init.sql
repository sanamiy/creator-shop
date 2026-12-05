-- インフルエンサー（プロフィールページの持ち主）
create table influencers (
  id uuid primary key default gen_random_uuid(),
  handle text not null unique,              -- 公開URL /{handle}
  display_name text,
  bio text,
  avatar_url text,
  -- 一言目に商品が無い投稿をどう扱うか: 'show_without_link' | 'hide'
  no_product_policy text not null default 'show_without_link',
  -- 確信度がこの値以上なら自動公開、未満なら確認待ち
  auto_publish_threshold real not null default 0.8,
  rights_consented_at timestamptz,          -- 投稿転載への同意日時
  created_at timestamptz not null default now()
);

-- Instagram連携（Instagram API with Instagram Login）
create table instagram_accounts (
  influencer_id uuid primary key references influencers(id) on delete cascade,
  ig_user_id text not null unique,
  username text not null,
  account_type text,                        -- BUSINESS | MEDIA_CREATOR
  access_token text not null,               -- 長期トークン（60日）。本番では暗号化して保存
  token_expires_at timestamptz not null,
  last_synced_at timestamptz,
  last_sync_error text,
  created_at timestamptz not null default now()
);

-- アフィリエイトの認証情報
-- owner_type='influencer': インフルエンサー自身のID（Amazon/楽天で規約に沿う形）
-- owner_type='platform'  : 運営のID（もしもアフィリエイト等の代理店方式）
create table affiliate_accounts (
  id uuid primary key default gen_random_uuid(),
  provider text not null,                   -- 'rakuten' | 'amazon' | 'manual' ...
  owner_type text not null check (owner_type in ('influencer', 'platform')),
  influencer_id uuid references influencers(id) on delete cascade,
  credentials jsonb not null default '{}',  -- 例: {"affiliateId": "..."}
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  check ((owner_type = 'influencer') = (influencer_id is not null))
);
create unique index affiliate_accounts_unique
  on affiliate_accounts (provider, owner_type, coalesce(influencer_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- 取り込んだInstagram投稿
create table posts (
  id uuid primary key default gen_random_uuid(),
  influencer_id uuid not null references influencers(id) on delete cascade,
  ig_media_id text not null unique,
  media_type text not null,                 -- IMAGE | VIDEO | CAROUSEL_ALBUM
  caption text,
  first_sentence text,
  permalink text,
  image_path text,                          -- Supabase Storage上のパス（IGのURLは失効するため複製）
  posted_at timestamptz not null,
  -- pending: 処理待ち / needs_review: 確認待ち / published: 公開 / hidden: 非公開 / error
  status text not null default 'pending',
  -- AIが一言目から読み取った商品情報
  extracted jsonb,
  confidence real,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index posts_influencer_posted on posts (influencer_id, posted_at desc);
create index posts_status on posts (status);

-- 投稿に付く商品リンク（候補を含む）
create table post_products (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts(id) on delete cascade,
  provider text not null,
  external_id text,                         -- 楽天itemCode / ASIN など
  title text not null,
  price integer,
  image_url text,
  product_url text not null,
  affiliate_url text not null,
  selected boolean not null default false,  -- 公開ページに出すもの
  rank integer not null default 0,
  created_at timestamptz not null default now()
);
create index post_products_post on post_products (post_id, selected);

-- クリック計測（次の版で使う。リンクの加工にならない計測方法は規約確認後に決める）
create table link_clicks (
  id bigint generated always as identity primary key,
  post_product_id uuid not null references post_products(id) on delete cascade,
  clicked_at timestamptz not null default now(),
  referrer text
);

-- 公開ページは匿名で読めるのは公開済みのものだけ。書き込みはサーバー（service role）のみ。
alter table influencers enable row level security;
alter table instagram_accounts enable row level security;
alter table affiliate_accounts enable row level security;
alter table posts enable row level security;
alter table post_products enable row level security;
alter table link_clicks enable row level security;

create policy "public read influencers" on influencers for select using (true);
create policy "public read published posts" on posts for select using (status = 'published');
create policy "public read selected products" on post_products for select
  using (selected and exists (select 1 from posts p where p.id = post_id and p.status = 'published'));

insert into storage.buckets (id, name, public) values ('post-images', 'post-images', true)
  on conflict (id) do nothing;
