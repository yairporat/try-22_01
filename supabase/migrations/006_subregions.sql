-- THV: תת-אזור לכל מקום, וסימון "צריך לבוא עם עוד תחנה".
-- מריצים פעם אחת ב-Supabase: SQL Editor > New query > מדביקים > Run.
alter table places add column if not exists sub_region text not null default '';
alter table places add column if not exists needs_more boolean not null default false;
