-- MyMoney: profile photo (run once, after alerts_multicurrency.sql)
-- The app stores a small 256x256 JPEG (about 20 KB) as a data URL on your own profile row.
alter table public.profiles add column if not exists avatar_url text;
