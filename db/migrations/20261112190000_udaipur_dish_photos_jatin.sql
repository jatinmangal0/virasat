-- Jatin's own photos for the three Udaipur dishes (12 Nov: sent in the Food thread, one per dish). They replace the
-- Wikimedia Commons photos added the same morning (20261112180000). The files live in the site's assets.
UPDATE facts f SET image = jsonb_build_object('src', v.src, 'credit', '', 'caption', v.caption)
FROM (VALUES
  ('Dal Baati Churma', 'assets/food/udaipur/dishes/dal-baati-churma.webp', 'Dal baati churma'),
  ('Gatte ki Sabzi', 'assets/food/udaipur/dishes/gatte-ki-sabzi.webp', 'Gatte ki sabzi'),
  ('Ker Sangri', 'assets/food/udaipur/dishes/ker-sangri.webp', 'Ker sangri')
) AS v(title, src, caption), sections s
WHERE s.id = f.section_id AND s.city_id = 'udaipur' AND s.slug = 'food' AND f.title = v.title;
