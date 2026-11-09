-- Jatin (9 Nov 2026): the Kolkata map showed far too many places. Keep only the major ones Aksh picked by hand
-- (his workbook's "Seed (manual)" rows, codes like KOL-BLT-0001) and put the effort into their quality.
-- The rest came into Aksh's workbook in bulk from Wikidata ("Auto-harvested - unverified"), plus two OSM leftovers.
-- Nothing is deleted: those places are only hidden from the website, with their photos and research kept.
-- An editor can show one again on the editor page (Places tab, Edit, "On the map").
-- Udaipur is unchanged: all of its places are Aksh's own.
ALTER TABLE heritage_places ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT false;

WITH before AS (
  SELECT id, to_jsonb(p) AS row FROM heritage_places p
  WHERE city_id = 'kolkata' AND source_type <> 'Seed (manual)' AND NOT hidden
), done AS (
  UPDATE heritage_places p SET hidden = true FROM before b WHERE p.id = b.id RETURNING p.*
)
INSERT INTO content_log (user_id, action, entity, entity_id, before, after)
SELECT NULL, 'hide', 'place', d.id::text, b.row, to_jsonb(d) FROM done d JOIN before b ON b.id = d.id;
