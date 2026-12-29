-- =====================================================================
-- I.N.T ĐƠN QR — SUPABASE DATABASE + ROW LEVEL SECURITY (RLS) + STORAGE
-- Đã tuân thủ Supabase Security Checklist (không dùng auth.role() cũ,
-- không dùng SECURITY DEFINER ở schema public, tách rõ TO anon/authenticated,
-- có đủ USING + WITH CHECK cho mọi thao tác ghi/sửa/xóa).
--
-- Chạy toàn bộ file này trong Supabase Dashboard -> SQL Editor -> Run
-- QUAN TRỌNG: Thay 'EMAIL_CHU_SHOP@GMAIL.COM' bằng email admin của bạn!
-- =====================================================================

-- 1. Hàm kiểm tra email Chủ shop (SECURITY INVOKER — an toàn, không bypass RLS)
create or replace function public.is_owner()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select
    lower(coalesce((select auth.jwt()) ->> 'email', '')) = lower('giavylyson@gmail.com')
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false;
$$;

revoke all on function public.is_owner() from public;
grant execute on function public.is_owner() to authenticated;

-- 2. Bảng cấu hình chung (tỉ giá mặc định)
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  global_rate numeric not null default 3950 check (global_rate > 0 and global_rate < 100000000),
  updated_at timestamptz not null default now()
);

insert into public.settings (id, global_rate)
values (1, 3950)
on conflict (id) do nothing;

-- 3. Bảng đơn hàng
create table if not exists public.orders (
  id text primary key,
  name text not null default '' check (char_length(name) <= 300),
  customer_name text not null default '' check (char_length(customer_name) <= 200),
  quantity text not null default '' check (char_length(quantity) <= 40),
  rate text not null default '3950' check (char_length(rate) <= 40),
  note text not null default '' check (char_length(note) <= 2000),
  qr_url text check (qr_url is null or qr_url ~ '^(https://|data:image/)'),
  paid boolean not null default false,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Bảng ảnh bill / chuyển khoản
create table if not exists public.bills (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  image_url text not null check (image_url ~ '^(https://|data:image/)'),
  sender_name text not null default '' check (char_length(sender_name) <= 200),
  quantity text not null default '' check (char_length(quantity) <= 40),
  note text not null default '' check (char_length(note) <= 1000),
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists bills_order_id_idx on public.bills(order_id);
create index if not exists orders_updated_at_idx on public.orders(updated_at desc);

-- 5. Bảng danh sách khách (chỉ Chủ shop đọc/ghi — KHÔNG công khai)
create table if not exists public.guests (
  id text primary key,
  name text not null check (char_length(name) <= 200),
  role text not null default 'viewer' check (role in ('viewer')),
  token text not null unique,
  created_at timestamptz not null default now()
);

-- Đảm bảo Data API quyền tối thiểu (anon CHỈ SELECT trên 3 bảng công khai; guests chỉ authenticated owner)
grant usage on schema public to anon, authenticated;
revoke all on public.settings, public.orders, public.bills, public.guests from anon, authenticated;
grant select on public.settings, public.orders, public.bills to anon, authenticated;
grant insert, update, delete on public.settings, public.orders, public.bills to authenticated;
grant select, insert, update, delete on public.guests to authenticated;

-- =====================================================================
-- 6. BẬT ROW LEVEL SECURITY (RLS) — CHỐNG HACKER GHI/SỬA/XÓA TỪ F12
-- =====================================================================
alter table public.settings enable row level security;
alter table public.orders enable row level security;
alter table public.bills enable row level security;
alter table public.guests enable row level security;

-- settings
drop policy if exists "settings_public_read" on public.settings;
create policy "settings_public_read"
  on public.settings for select
  to anon, authenticated
  using (true);

drop policy if exists "settings_owner_insert" on public.settings;
create policy "settings_owner_insert"
  on public.settings for insert
  to authenticated
  with check (public.is_owner());

drop policy if exists "settings_owner_update" on public.settings;
create policy "settings_owner_update"
  on public.settings for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

-- orders
drop policy if exists "orders_public_read" on public.orders;
create policy "orders_public_read"
  on public.orders for select
  to anon, authenticated
  using (true);

drop policy if exists "orders_owner_insert" on public.orders;
create policy "orders_owner_insert"
  on public.orders for insert
  to authenticated
  with check (public.is_owner());

drop policy if exists "orders_owner_update" on public.orders;
create policy "orders_owner_update"
  on public.orders for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "orders_owner_delete" on public.orders;
create policy "orders_owner_delete"
  on public.orders for delete
  to authenticated
  using (public.is_owner());

-- bills
drop policy if exists "bills_public_read" on public.bills;
create policy "bills_public_read"
  on public.bills for select
  to anon, authenticated
  using (true);

drop policy if exists "bills_owner_insert" on public.bills;
create policy "bills_owner_insert"
  on public.bills for insert
  to authenticated
  with check (public.is_owner());

drop policy if exists "bills_owner_update" on public.bills;
create policy "bills_owner_update"
  on public.bills for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "bills_owner_delete" on public.bills;
create policy "bills_owner_delete"
  on public.bills for delete
  to authenticated
  using (public.is_owner());

-- guests (RIÊNG TƯ — anon không có bất kỳ quyền nào)
drop policy if exists "guests_owner_select" on public.guests;
create policy "guests_owner_select"
  on public.guests for select
  to authenticated
  using (public.is_owner());

drop policy if exists "guests_owner_insert" on public.guests;
create policy "guests_owner_insert"
  on public.guests for insert
  to authenticated
  with check (public.is_owner());

drop policy if exists "guests_owner_update" on public.guests;
create policy "guests_owner_update"
  on public.guests for update
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "guests_owner_delete" on public.guests;
create policy "guests_owner_delete"
  on public.guests for delete
  to authenticated
  using (public.is_owner());

-- =====================================================================
-- 7. STORAGE BUCKET CHO ẢNH QR & BILL (Chỉ Chủ shop upload/xóa, ai cũng xem)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'qr-bills',
  'qr-bills',
  true,
  5242880, -- giới hạn tối đa 5MB mỗi ảnh
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "qr_bills_public_read" on storage.objects;
create policy "qr_bills_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'qr-bills');

drop policy if exists "qr_bills_owner_insert" on storage.objects;
create policy "qr_bills_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'qr-bills' and public.is_owner());

drop policy if exists "qr_bills_owner_update" on storage.objects;
create policy "qr_bills_owner_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'qr-bills' and public.is_owner())
  with check (bucket_id = 'qr-bills' and public.is_owner());

drop policy if exists "qr_bills_owner_delete" on storage.objects;
create policy "qr_bills_owner_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'qr-bills' and public.is_owner());

-- =====================================================================
-- 8. BẬT REALTIME (Chủ shop sửa bên trang chủ -> 50 khách tự cập nhật ngay)
-- =====================================================================
alter publication supabase_realtime add table public.orders;
alter publication supabase_realtime add table public.bills;
alter publication supabase_realtime add table public.settings;
