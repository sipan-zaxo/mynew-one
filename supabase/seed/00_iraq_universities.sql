-- UniHub seed — Iraq & Kurdistan Region launch data
-- Run after migrations: psql -f supabase/seed/00_iraq_universities.sql

insert into public.countries (code, name) values
  ('IQ', '{"en":"Iraq","ckb":"عێراق","kmr":"Îraq","ar":"العراق"}')
on conflict (code) do nothing;

with iq as (select id from public.countries where code = 'IQ')
insert into public.universities (country_id, name, slug, city) values
  ((select id from iq), '{"en":"Salahaddin University-Erbil","ckb":"زانکۆی سەڵاحەدین-هەولێر","ar":"جامعة صلاح الدين-أربيل"}', 'salahaddin-university', 'Erbil'),
  ((select id from iq), '{"en":"University of Sulaimani","ckb":"زانکۆی سلێمانی","ar":"جامعة السليمانية"}', 'university-of-sulaimani', 'Sulaymaniyah'),
  ((select id from iq), '{"en":"University of Duhok","ckb":"زانکۆی دهۆک","ar":"جامعة دهوك"}', 'university-of-duhok', 'Duhok'),
  ((select id from iq), '{"en":"University of Kurdistan Hewlêr","ckb":"زانکۆی کوردستان هەولێر","ar":"جامعة كردستان أربيل"}', 'ukh', 'Erbil'),
  ((select id from iq), '{"en":"Erbil Polytechnic University","ckb":"زانکۆی پۆلیتەکنیکی هەولێر","ar":"جامعة أربيل التقنية"}', 'erbil-polytechnic', 'Erbil'),
  ((select id from iq), '{"en":"Sulaimani Polytechnic University","ckb":"زانکۆی پۆلیتەکنیکی سلێمانی","ar":"جامعة السليمانية التقنية"}', 'sulaimani-polytechnic', 'Sulaymaniyah'),
  ((select id from iq), '{"en":"Duhok Polytechnic University","ckb":"زانکۆی پۆلیتەکنیکی دهۆک","ar":"جامعة دهوك التقنية"}', 'duhok-polytechnic', 'Duhok'),
  ((select id from iq), '{"en":"Koya University","ckb":"زانکۆی کۆیە","ar":"جامعة كويه"}', 'koya-university', 'Koya'),
  ((select id from iq), '{"en":"Soran University","ckb":"زانکۆی سۆران","ar":"جامعة سوران"}', 'soran-university', 'Soran'),
  ((select id from iq), '{"en":"University of Zakho","ckb":"زانکۆی زاخۆ","ar":"جامعة زاخو"}', 'university-of-zakho', 'Zakho'),
  ((select id from iq), '{"en":"University of Baghdad","ckb":"زانکۆی بەغدا","ar":"جامعة بغداد"}', 'university-of-baghdad', 'Baghdad'),
  ((select id from iq), '{"en":"University of Mosul","ckb":"زانکۆی موسڵ","ar":"جامعة الموصل"}', 'university-of-mosul', 'Mosul'),
  ((select id from iq), '{"en":"University of Basrah","ckb":"زانکۆی بەسرە","ar":"جامعة البصرة"}', 'university-of-basrah', 'Basrah'),
  ((select id from iq), '{"en":"Al-Mustansiriya University","ckb":"زانکۆی موستەنسریە","ar":"الجامعة المستنصرية"}', 'mustansiriya', 'Baghdad'),
  ((select id from iq), '{"en":"University of Technology, Iraq","ckb":"زانکۆی تەکنەلۆژیا","ar":"الجامعة التكنولوجية"}', 'uot-iraq', 'Baghdad')
on conflict (slug) do nothing;

insert into public.interests (slug, name, icon) values
  ('programming', '{"en":"Programming","ckb":"پرۆگرامسازی","ar":"البرمجة"}', 'code'),
  ('engineering', '{"en":"Engineering","ckb":"ئەندازیاری","ar":"الهندسة"}', 'wrench'),
  ('medicine',    '{"en":"Medicine","ckb":"پزیشکی","ar":"الطب"}', 'stethoscope'),
  ('business',    '{"en":"Business","ckb":"بازرگانی","ar":"الأعمال"}', 'briefcase'),
  ('law',         '{"en":"Law","ckb":"یاسا","ar":"القانون"}', 'scale'),
  ('agriculture', '{"en":"Agriculture","ckb":"کشتوکاڵ","ar":"الزراعة"}', 'sprout'),
  ('languages',   '{"en":"Languages","ckb":"زمانەکان","ar":"اللغات"}', 'languages'),
  ('design',      '{"en":"Design","ckb":"دیزاین","ar":"التصميم"}', 'palette'),
  ('sports',      '{"en":"Sports","ckb":"وەرزش","ar":"الرياضة"}', 'dumbbell'),
  ('music',       '{"en":"Music","ckb":"مۆسیقا","ar":"الموسيقى"}', 'music'),
  ('gaming',      '{"en":"Gaming","ckb":"یاری","ar":"الألعاب"}', 'gamepad-2'),
  ('photography', '{"en":"Photography","ckb":"وێنەگرتن","ar":"التصوير"}', 'camera'),
  ('volunteering','{"en":"Volunteering","ckb":"خۆبەخشی","ar":"التطوع"}', 'heart-handshake'),
  ('research',    '{"en":"Research","ckb":"توێژینەوە","ar":"البحث العلمي"}', 'microscope'),
  ('ai',          '{"en":"AI & Data","ckb":"ژیریی دەستکرد","ar":"الذكاء الاصطناعي"}', 'bot')
on conflict (slug) do nothing;
