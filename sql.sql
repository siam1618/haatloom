-- =========================================================
-- 1. PRODUCTS TABLE & COLUMNS
-- =========================================================
create table if not exists public.products (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    name text not null,
    brand text default '',
    category text default '',
    material text default '',
    tags jsonb not null default '[]'::jsonb,
    trending boolean not null default false,
    size text not null default '',
    stock integer not null default 0 check (stock >= 0),
    size_stocks jsonb not null default '{}'::jsonb,
    price numeric(12, 2) not null default 0 check (price >= 0),
    mrp numeric(12, 2) check (mrp is null or mrp >= 0),
    description text default '',
    image_url text,
    active boolean not null default true
);

-- Ensure all columns exist if upgrading an existing table
alter table public.products
    add column if not exists created_at timestamptz not null default now(),
    add column if not exists name text not null default '',
    add column if not exists brand text default '',
    add column if not exists category text default '',
    add column if not exists material text default '',
    add column if not exists tags jsonb not null default '[]'::jsonb,
    add column if not exists trending boolean not null default false,
    add column if not exists size text not null default '',
    add column if not exists stock integer not null default 0,
    add column if not exists size_stocks jsonb not null default '{}'::jsonb,
    add column if not exists price numeric(12, 2) not null default 0,
    add column if not exists mrp numeric(12, 2),
    add column if not exists description text default '',
    add column if not exists image_url text,
    add column if not exists active boolean not null default true;

-- Backfill any null booleans / JSON fields on existing rows
update public.products
set
    trending = false
where trending is null;

update public.products
set
    active = true
where active is null;

update public.products
set
    tags = '[]'::jsonb
where tags is null;

update public.products
set
    size_stocks = '{}'::jsonb
where size_stocks is null;

-- Helpful indexes for storefront filtering & ordering
create index if not exists products_created_at_idx
    on public.products (created_at desc);

create index if not exists products_active_created_idx
    on public.products (active, created_at desc);

create index if not exists products_active_trending_created_idx
    on public.products (active, trending, created_at desc);

-- =========================================================
-- 2. ROW LEVEL SECURITY (RLS) FOR PRODUCTS
-- =========================================================
alter table public.products enable row level security;

-- Public visitors can read active products (and all products if needed by client filters)
drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products"
    on public.products
    for select
    using (active = true or auth.role() = 'authenticated');

-- Authenticated admin users can insert products
drop policy if exists "Authenticated users can insert products" on public.products;
create policy "Authenticated users can insert products"
    on public.products
    for insert
    to authenticated
    with check (true);

-- Authenticated admin users can update products (including trending & active)
drop policy if exists "Authenticated users can update products" on public.products;
create policy "Authenticated users can update products"
    on public.products
    for update
    to authenticated
    using (true)
    with check (true);

-- Authenticated admin users can delete products
drop policy if exists "Authenticated users can delete products" on public.products;
create policy "Authenticated users can delete products"
    on public.products
    for delete
    to authenticated
    using (true);

-- =========================================================
-- 3. STORAGE BUCKET & POLICIES FOR PRODUCT IMAGES
-- =========================================================
insert into storage.buckets (id, name, public)
values ('products', 'products', true)
on conflict (id) do update
set public = true;

-- Public read access for uploaded product images
drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images"
    on storage.objects
    for select
    using (bucket_id = 'products');

-- Authenticated admin users can upload product images
drop policy if exists "Authenticated users can upload product images" on storage.objects;
create policy "Authenticated users can upload product images"
    on storage.objects
    for insert
    to authenticated
    with check (bucket_id = 'products');

-- Authenticated admin users can update/replace product images
drop policy if exists "Authenticated users can update product images" on storage.objects;
create policy "Authenticated users can update product images"
    on storage.objects
    for update
    to authenticated
    using (bucket_id = 'products')
    with check (bucket_id = 'products');

-- Authenticated admin users can delete product images
drop policy if exists "Authenticated users can delete product images" on storage.objects;
create policy "Authenticated users can delete product images"
    on storage.objects
    for delete
    to authenticated
    using (bucket_id = 'products');
