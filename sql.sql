create table if not exists public.products (
    id bigint generated always as identity primary key,
    created_at timestamptz not null default now(),
    active boolean not null default true,
    trending boolean not null default false,
    name text not null,
    brand text,
    category text,
    size text,
    material text,
    tags text,
    description text,
    image_url text,
    price numeric(10, 2) not null default 0,
    mrp numeric(10, 2),
    stock integer not null default 0,
    size_stocks jsonb not null default '{}'::jsonb
);
