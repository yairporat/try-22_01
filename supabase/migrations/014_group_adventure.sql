-- הרפתקה קבוצתית: מתי ההרפתקה התחילה (אחרי זה אי אפשר להצטרף), הדמות של כל משתתף,
-- לאילו תחנות הגיע, איפה הוא עכשיו, ומתי סיים. גם מי שהזמין נרשם כמשתתף (is_owner)
alter table adventure_invites add column if not exists started_at timestamptz;
alter table invite_members add column if not exists avatar text;
alter table invite_members add column if not exists reached jsonb default '[]'::jsonb;
alter table invite_members add column if not exists at_stop int;
alter table invite_members add column if not exists finished_at timestamptz;
alter table invite_members add column if not exists is_owner boolean default false;
alter table invite_members add column if not exists updated_at timestamptz default now();
