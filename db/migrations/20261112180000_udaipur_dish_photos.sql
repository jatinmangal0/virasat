-- Photos for the three Udaipur dishes that had none (Jatin, 12 Nov: "Add the images for these 3 dishes").
-- All are Wikimedia Commons files found by name. The photographer and licence are filled in from Commons when
-- the site builds (scripts/commons-credits.js), and the Cloudinary sync then copies the photos. Only a dish that
-- still has no photo gets one.
UPDATE facts f SET image = jsonb_build_object(
    'src', 'https://commons.wikimedia.org/wiki/Special:FilePath/' || v.file,
    'page', 'https://commons.wikimedia.org/wiki/File:' || v.file,
    'credit', '',
    'caption', v.caption)
FROM (VALUES
  ('Dal Baati Churma', 'Rajasthani_Dal_Bati_churma.jpg', 'Dal baati churma'),
  ('Gatte ki Sabzi', 'Daal_baati_and_gatte_ki_sabji.jpg', 'Gatte ki sabzi, served with dal baati'),
  ('Ker Sangri', 'Ker_Sangri.jpg', 'Ker sangri')
) AS v(title, file, caption), sections s
WHERE s.id = f.section_id AND s.city_id = 'udaipur' AND s.slug = 'food' AND f.title = v.title AND f.image IS NULL;
