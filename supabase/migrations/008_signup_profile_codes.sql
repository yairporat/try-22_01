-- THV: דף הרשמה מורחב וכניסה עם קוד שנשלח למייל.
-- שם משתמש ייחודי ופרטי פרופיל (שנת לידה, עיר, סוגי מקומות אהובים, תמונה)
alter table app_users add column if not exists username text unique;
alter table app_users add column if not exists profile jsonb not null default '{}'::jsonb;

-- קודי כניסה חד-פעמיים (נשמר רק "טביעת אצבע" של הקוד, לא הקוד עצמו)
create table if not exists login_codes (
  email text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  no_mail boolean not null default false
);
alter table login_codes enable row level security;
grant all on table login_codes to service_role;
