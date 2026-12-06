-- דירוג פנימי של המקומות (רק המנהל רואה): 10 קריטריונים, 1–5
alter table places add column if not exists admin_scores jsonb;
