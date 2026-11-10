-- Explore > Food shows each food shop's Google rating, asked for live from the Places API.
-- Google's terms allow keeping only the place ID, so that is all we store.
ALTER TABLE heritage_places ADD COLUMN IF NOT EXISTS google_place_id TEXT;
