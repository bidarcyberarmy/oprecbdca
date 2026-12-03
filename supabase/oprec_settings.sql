-- Pengaturan dinamis Open Recruitment BDCA (diatur dari /admin)
-- Jalankan sekali di Supabase SQL Editor

create table if not exists public.oprec_settings (
  id integer primary key default 1 check (id = 1),
  is_open boolean not null default true,
  deadline_iso timestamptz not null default '2026-12-02T23:59:59+07:00',
  closed_message text not null default 'Pendaftaran Open Recruitment BDCA periode ini telah ditutup. Pantau Instagram @bidarcyberarmy atau hubungi WhatsApp panitia untuk informasi gelombang berikutnya.',
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.oprec_settings enable row level security;

-- Hanya status publik (buka/tutup & deadline) yang boleh dibaca; tidak ada data sensitif
drop policy if exists "Public can read oprec settings" on public.oprec_settings;
create policy "Public can read oprec settings"
  on public.oprec_settings
  for select
  to anon, authenticated
  using (true);

-- Insert baris default id = 1 jika belum ada
insert into public.oprec_settings (id, is_open, deadline_iso)
values (1, true, '2026-12-02T23:59:59+07:00')
on conflict (id) do nothing;
