-- הזמנת משתתפים להרפתקה: מי שהזמין, ההרפתקה (צילום מצב: תחנות, זמנים, תאריך), ומי הצטרף.
-- seen – האם מי שהזמין כבר ראה שהמצטרף הצטרף (לחץ "קיבלתי" על ההתראה)
create table if not exists adventure_invites (
  id text primary key,
  owner_email text not null,
  owner_name text,
  title text,
  trip_date text,
  adventure jsonb not null,
  created_at timestamptz default now()
);
create index if not exists adventure_invites_owner on adventure_invites (owner_email);

create table if not exists invite_members (
  invite_id text references adventure_invites(id) on delete cascade,
  email text not null,
  name text,
  joined_at timestamptz default now(),
  seen boolean default false,
  primary key (invite_id, email)
);

alter table adventure_invites enable row level security;
alter table invite_members enable row level security;
