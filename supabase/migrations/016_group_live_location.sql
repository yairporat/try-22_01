-- הרפתקה קבוצתית: המיקום האחרון של משתתף (רק מי שבחר לשתף), כדי שהקבוצה תראה איפה כולם בזמן אמת
alter table invite_members add column if not exists loc_lat double precision;
alter table invite_members add column if not exists loc_lng double precision;
alter table invite_members add column if not exists loc_at timestamptz;
