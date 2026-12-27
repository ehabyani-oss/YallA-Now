-- Arabic names for each hotel's city and country, shown in the Arabic interface and matched by search.
alter table public.hotels
  add column if not exists city_ar text check (char_length(city_ar) <= 120),
  add column if not exists country_ar text check (char_length(country_ar) <= 120);

drop index if exists public.hotels_search_text_trgm;
alter table public.hotels drop column if exists search_text;
alter table public.hotels add column search_text text generated always as (
  lower(name || ' ' || city || ' ' || coalesce(city_ar, '') || ' ' || country || ' ' || coalesce(country_ar, '') || ' ' || coalesce(address, ''))
) stored;
create index hotels_search_text_trgm on public.hotels using gin (search_text extensions.gin_trgm_ops);

update public.hotels h set country_ar = m.ar
from (values ('Egypt', 'مصر'), ('United Arab Emirates', 'الإمارات'), ('Türkiye', 'تركيا'), ('Morocco', 'المغرب'), ('Jordan', 'الأردن')) as m(en, ar)
where h.country = m.en and h.country_ar is null;

update public.hotels h set city_ar = m.ar
from (values
  ('Cairo', 'القاهرة'), ('Giza', 'الجيزة'), ('Aswan', 'أسوان'), ('Dubai', 'دبي'), ('Istanbul', 'إسطنبول'), ('Marrakech', 'مراكش'),
  ('Amman', 'عمّان'), ('Hurghada', 'الغردقة'), ('South Sinai', 'جنوب سيناء'), ('Alexandria', 'الإسكندرية'), ('El Gouna', 'الجونة'),
  ('Sharm El Sheikh', 'شرم الشيخ'), ('Dahab', 'دهب'), ('Nuweiba', 'نويبع'), ('Taba', 'طابا'), ('Saint Catherine', 'سانت كاترين'),
  ('Ras Sudr', 'رأس سدر'), ('Luxor', 'الأقصر'), ('Abu Simbel', 'أبو سمبل'), ('Edfu', 'إدفو'), ('Kom Ombo', 'كوم أمبو'),
  ('Marsa Alam', 'مرسى علم'), ('El Quseir', 'القصير'), ('Safaga', 'سفاجا'), ('Ain Sokhna', 'العين السخنة'), ('Suez', 'السويس'),
  ('Ismailia', 'الإسماعيلية'), ('Port Said', 'بورسعيد'), ('Damietta', 'دمياط'), ('Marsa Matruh', 'مرسى مطروح'), ('El Alamein', 'العلمين'),
  ('Siwa', 'سيوة'), ('Bahariya', 'الواحات البحرية'), ('Farafra', 'الفرافرة'), ('Dakhla', 'الداخلة'), ('Kharga', 'الخارجة'),
  ('Fayoum', 'الفيوم'), ('Minya', 'المنيا'), ('Asyut', 'أسيوط'), ('Sohag', 'سوهاج'), ('Qena', 'قنا'), ('Beni Suef', 'بني سويف'),
  ('Mansoura', 'المنصورة'), ('Tanta', 'طنطا'), ('Zagazig', 'الزقازيق'), ('Banha', 'بنها'), ('Damanhur', 'دمنهور'),
  ('Kafr El Sheikh', 'كفر الشيخ'), ('El Arish', 'العريش'), ('Berenice', 'برنيس')
) as m(en, ar)
where h.city = m.en and h.city_ar is null;

create or replace view public.hotel_city_counts with (security_invoker = true) as
  select city, country, count(*)::int as hotels, max(city_ar) as city_ar, max(country_ar) as country_ar
  from public.hotels
  where is_published
  group by city, country;
grant select on public.hotel_city_counts to anon, authenticated;
