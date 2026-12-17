-- מקום שנמצא ממש ליד הרכב (תצפית מהחניה וכד') – בלי כפתור "ניווט לנקודה ברגל" ובלי מסלול הליכה
alter table places add column if not exists at_car boolean default false;
