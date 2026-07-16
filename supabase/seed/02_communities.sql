-- UniHub seed 02 — starter global communities (university_id null = global).
-- Names/descriptions are jsonb i18n maps like the academic seed.

insert into public.communities (slug, name, description, icon) values
  ('general',
   '{"en":"General","ckb":"گشتی","kmr":"Giştî","ar":"عام"}',
   '{"en":"Anything student life — questions, tips, chat","ckb":"هەر شتێکی ژیانی خوێندکاری — پرسیار، ئامۆژگاری، گفتوگۆ","kmr":"Her tiştê jiyana xwendekaran — pirs, şîret, sohbet","ar":"كل ما يخص حياة الطلاب — أسئلة ونصائح ونقاش"}',
   '💬'),
  ('study-help',
   '{"en":"Study Help","ckb":"یارمەتی خوێندن","kmr":"Alîkariya Xwendinê","ar":"مساعدة دراسية"}',
   '{"en":"Ask questions, get answers from other students","ckb":"پرسیار بکە و وەڵام لە خوێندکارانی دیکە وەربگرە","kmr":"Pirsan bipirse, bersivan ji xwendekarên din bigire","ar":"اطرح أسئلتك واحصل على إجابات من طلاب آخرين"}',
   '📚'),
  ('programming',
   '{"en":"Programming","ckb":"پرۆگرامسازی","kmr":"Bernamesazî","ar":"البرمجة"}',
   '{"en":"Code, projects, debugging, careers in tech","ckb":"کۆد، پرۆژە، هەڵەدۆزینەوە، کاری تەکنەلۆژیا","kmr":"Kod, proje, debug, karên teknolojiyê","ar":"الأكواد والمشاريع وتصحيح الأخطاء ومهن التقنية"}',
   '💻'),
  ('medical',
   '{"en":"Medical","ckb":"پزیشکی","kmr":"Bijîşkî","ar":"الطب"}',
   '{"en":"Med, dentistry, pharmacy and nursing students","ckb":"خوێندکارانی پزیشکی، ددان، دەرمانسازی و پەرستاری","kmr":"Xwendekarên bijîşkî, diranan, dermansazî û nexweşvaniyê","ar":"طلاب الطب وطب الأسنان والصيدلة والتمريض"}',
   '🩺'),
  ('engineering',
   '{"en":"Engineering","ckb":"ئەندازیاری","kmr":"Endezyarî","ar":"الهندسة"}',
   '{"en":"All engineering branches — projects and coursework","ckb":"هەموو لقەکانی ئەندازیاری — پرۆژە و وانەکان","kmr":"Hemû şaxên endezyariyê — proje û dersan","ar":"جميع فروع الهندسة — مشاريع ومقررات"}',
   '⚙️'),
  ('campus-life',
   '{"en":"Campus Life","ckb":"ژیانی زانکۆ","kmr":"Jiyana Kampusê","ar":"حياة الجامعة"}',
   '{"en":"Events, clubs, housing, food and everything around campus","ckb":"چالاکی، یانە، نیشتەجێبوون، خواردن و هەموو شتێکی دەوروبەری زانکۆ","kmr":"Çalakî, klub, mal, xwarin û her tiştê derdora kampusê","ar":"فعاليات ونوادٍ وسكن وطعام وكل ما حول الحرم الجامعي"}',
   '🎉')
on conflict (slug) do nothing;
