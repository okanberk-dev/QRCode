-- Hazır denetim şablonlarının adları: "quiz" ve eksik ekler düzeltildi.
-- Yalnız Buaze'nin tohumladığı ortak şablonlar (restaurant_id NULL, created_by 'seed')
-- ve yalnız eski adı taşıyanlar; işletmelerin kendi kopyalarının adı değişmez.
-- Adlar src/lib/audits/seed-runner.ts ile aynıdır (tohumlama şablonu adıyla bulur).
UPDATE "audit_templates" SET "title" = 'Yeni personel temel hizmet testi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'F&B yeni eleman temel quiz';
UPDATE "audit_templates" SET "title" = 'Şef ve kıdemli garson değerlendirmesi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'Şef / kıdemli garson değerlendirme';
UPDATE "audit_templates" SET "title" = 'Resepsiyon temel eğitim testi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'Otel resepsiyon — temel eğitim quiz';
UPDATE "audit_templates" SET "title" = 'Açık büfe kahvaltı açılış testi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'Açık büfe kahvaltı servisi açılış quiz';
UPDATE "audit_templates" SET "title" = 'Check-out süreci değerlendirmesi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'Check-out süreç değerlendirme';
UPDATE "audit_templates" SET "title" = 'Kasiyer adayı testi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'Perakende kasiyer adayı quiz';
UPDATE "audit_templates" SET "title" = 'Müşteri itirazı senaryo testi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'Müşteri itirazı senaryo değerlendirme';
UPDATE "audit_templates" SET "title" = 'Klinik karşılama deneyimi değerlendirmesi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'Klinik karşılama deneyimi değerlendirme';
UPDATE "audit_templates" SET "title" = 'Hemşire ve asistan davranış testi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'Hemşire / asistan davranış quiz';
UPDATE "audit_templates" SET "title" = 'Usta beceri öz değerlendirmesi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'Usta beceri öz-değerlendirme';
UPDATE "audit_templates" SET "title" = 'Müşteri konsültasyon akışı testi' WHERE "restaurant_id" IS NULL AND "created_by" = 'seed' AND "title" = 'Müşteri konsültasyon akışı quiz';
