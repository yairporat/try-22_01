-- "האם הנסיעה הייתה שווה?" בסוף ההרפתקה (3 = מאוד, 2 = בערך, 1 = לא), וכמה זמן נסעו (הלוך + חזור, בדקות)
alter table adventure_runs add column if not exists worth_drive smallint check (worth_drive between 1 and 3);
alter table adventure_runs add column if not exists drive_minutes int;
