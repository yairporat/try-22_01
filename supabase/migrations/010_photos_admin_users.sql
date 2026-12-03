-- THV: תמונות בדירוג תחנה, וניהול משתמשים (חסימה, כניסה אחרונה)
alter table stop_reviews add column if not exists photos text[] not null default '{}';
alter table app_users add column if not exists blocked boolean not null default false;
alter table app_users add column if not exists last_login timestamptz;
