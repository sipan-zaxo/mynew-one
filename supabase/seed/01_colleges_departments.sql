-- UniHub seed — bootstrap college/department structure
-- Generic academic structure applied to every seeded university so onboarding
-- works day one. Real per-university curation replaces/extends this later
-- (admin tooling, Phase 2+). Idempotent: skips universities that already have colleges.

do $$
declare
  uni record;
  col_id uuid;
begin
  for uni in
    select u.id from public.universities u
    where not exists (select 1 from public.colleges c where c.university_id = u.id)
  loop
    -- Engineering
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Engineering","ckb":"کۆلێژی ئەندازیاری","ar":"كلية الهندسة"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Software Engineering","ckb":"ئەندازیاری سۆفتوێر","ar":"هندسة البرمجيات"}', 4),
      (col_id, '{"en":"Civil Engineering","ckb":"ئەندازیاری شارستانی","ar":"الهندسة المدنية"}', 4),
      (col_id, '{"en":"Electrical Engineering","ckb":"ئەندازیاری کارەبا","ar":"الهندسة الكهربائية"}', 4),
      (col_id, '{"en":"Architecture","ckb":"ئەندازیاری تەلارسازی","ar":"هندسة العمارة"}', 5);

    -- Science
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Science","ckb":"کۆلێژی زانست","ar":"كلية العلوم"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Computer Science","ckb":"زانستی کۆمپیوتەر","ar":"علوم الحاسوب"}', 4),
      (col_id, '{"en":"Mathematics","ckb":"ماتماتیک","ar":"الرياضيات"}', 4),
      (col_id, '{"en":"Physics","ckb":"فیزیا","ar":"الفيزياء"}', 4),
      (col_id, '{"en":"Chemistry","ckb":"کیمیا","ar":"الكيمياء"}', 4),
      (col_id, '{"en":"Biology","ckb":"بایۆلۆجی","ar":"علوم الحياة"}', 4);

    -- Medicine
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Medicine","ckb":"کۆلێژی پزیشکی","ar":"كلية الطب"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"General Medicine","ckb":"پزیشکی گشتی","ar":"الطب العام"}', 6),
      (col_id, '{"en":"Dentistry","ckb":"پزیشکی ددان","ar":"طب الأسنان"}', 5),
      (col_id, '{"en":"Pharmacy","ckb":"دەرمانسازی","ar":"الصيدلة"}', 5),
      (col_id, '{"en":"Nursing","ckb":"پەرستاری","ar":"التمريض"}', 4);

    -- Administration & Economics
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Administration & Economics","ckb":"کۆلێژی کارگێڕی و ئابووری","ar":"كلية الإدارة والاقتصاد"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Business Administration","ckb":"کارگێڕی کار","ar":"إدارة الأعمال"}', 4),
      (col_id, '{"en":"Accounting","ckb":"ژمێریاری","ar":"المحاسبة"}', 4),
      (col_id, '{"en":"Economics","ckb":"ئابووری","ar":"الاقتصاد"}', 4);

    -- Law & Politics
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Law & Politics","ckb":"کۆلێژی یاسا و ڕامیاری","ar":"كلية القانون والسياسة"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Law","ckb":"یاسا","ar":"القانون"}', 4),
      (col_id, '{"en":"Political Science","ckb":"زانستی ڕامیاری","ar":"العلوم السياسية"}', 4);

    -- Languages
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Languages","ckb":"کۆلێژی زمان","ar":"كلية اللغات"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"English","ckb":"ئینگلیزی","ar":"اللغة الإنجليزية"}', 4),
      (col_id, '{"en":"Kurdish","ckb":"کوردی","ar":"اللغة الكردية"}', 4),
      (col_id, '{"en":"Arabic","ckb":"عەرەبی","ar":"اللغة العربية"}', 4);

    -- Education
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Education","ckb":"کۆلێژی پەروەردە","ar":"كلية التربية"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"General Education","ckb":"پەروەردەی گشتی","ar":"التربية العامة"}', 4),
      (col_id, '{"en":"Psychology","ckb":"دەروونناسی","ar":"علم النفس"}', 4);

    -- Agriculture
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Agriculture","ckb":"کۆلێژی کشتوکاڵ","ar":"كلية الزراعة"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Plant Production","ckb":"بەرهەمهێنانی ڕووەک","ar":"الإنتاج النباتي"}', 4),
      (col_id, '{"en":"Animal Production","ckb":"بەرهەمهێنانی ئاژەڵ","ar":"الإنتاج الحيواني"}', 4);
  end loop;
end $$;
