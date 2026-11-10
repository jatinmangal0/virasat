-- Traditional recipes for the dishes on the Explore page's Food option (9 Nov, Jatin: "the team adds them in the editor").
-- One recipe per dish (a fact in a city's Food section). A recipe has its own four-eyes check, separate from the
-- dish: adding or changing a recipe never takes the dish itself off the website. It shows only once a second
-- teammate has verified it. There are no recipes yet; nothing is imported.
CREATE TABLE recipes (
  id          SERIAL PRIMARY KEY,
  fact_id     INTEGER NOT NULL UNIQUE REFERENCES facts(id) ON DELETE CASCADE,
  ingredients JSONB NOT NULL DEFAULT '[]',   -- ["2 cups chhena", ...], one line each
  steps       JSONB NOT NULL DEFAULT '[]',   -- ["Knead the chhena until smooth.", ...]
  told_by     TEXT NOT NULL DEFAULT '',      -- where it comes from: "Asha's grandmother, Bhowanipore" or a book
  source_url  TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'needs_check' CHECK (status IN ('needs_check', 'verified')),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  authors     INTEGER[] NOT NULL DEFAULT '{}',
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ
);
