-- Photos for four of Kolkata's food shops on Explore > Food (Jatin, 10 Nov: "at least one image"), all
-- Wikimedia Commons files found by name. Only shops that have no photo yet get one. Their credits are filled
-- in from Commons when the site builds (scripts/commons-credits.js), and the Cloudinary sync then copies them.
UPDATE heritage_places p SET image_url = 'https://commons.wikimedia.org/wiki/Special:FilePath/' || v.file
FROM (VALUES
  ('Bhim Chandra Nag', 'Bhim_Chandra_Nag_sweet_shop_at_Bowbazar,_Kolkata,_WB.jpg'),
  ('Indian Coffee House', 'Kolkata_40,_Indian_Coffee_House_-_interior_(24793742026).jpg'),
  ('Nizam''s', 'Nizams_Kathi_Kebab.jpg'),
  ('Mitra Cafe', 'Chicken_Pakora_Mitra_Cafe.jpg')
) AS v(name, file)
WHERE p.city_id = 'kolkata' AND p.name = v.name AND COALESCE(p.image_url, '') = '';
