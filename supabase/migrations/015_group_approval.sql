-- הרפתקה קבוצתית: מי שרוצה להצטרף מחכה לאישור של מי שיצר את ההרפתקה (status: pending / approved / declined),
-- ומתי ההרפתקה הסתיימה (אחרי זה אי אפשר להצטרף או להמשיך בה)
alter table invite_members add column if not exists status text default 'approved';
alter table adventure_invites add column if not exists ended_at timestamptz;
