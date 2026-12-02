-- THV: כניסה עם אימייל וסיסמה (הקוד למייל – רק בהרשמה הראשונה ובשכחתי סיסמה)
alter table app_users add column if not exists password_hash text;
