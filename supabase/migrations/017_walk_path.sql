-- שביל ההליכה מהחניה לנקודה (או מסלול), כשהמנהל מעלה קובץ GPX. בלי – האפליקציה מחשבת שביל לבד
alter table places add column if not exists walk_path jsonb;
