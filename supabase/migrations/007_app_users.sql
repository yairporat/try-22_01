-- THV: חשבונות משתמשים שעוברים בין מכשירים.
-- לכל אימייל: השם וכל הנתונים של המשתמש (מטבעות, היסטוריה, מועדפים, מקומות שביקר בהם...) כ-JSON.
create table if not exists app_users (
  email text primary key,
  name text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table app_users enable row level security; -- רק השרת (service_role) ניגש לטבלה
grant all on table app_users to service_role;
