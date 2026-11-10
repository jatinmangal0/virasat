// Heritage places: Aksh's researched list of sites, crafts and food spots, each with a map position.
// Editing and verifying go through the shared routes in admin.js (/api/admin/places/...); this file
// only lists them. The public list holds verified places only, like facts, and never hidden ones.
import { json, err } from './router.js';

// A place's big card on the Explore map shows a few more of the research columns (details), each under a
// plain label. Only these columns, and only values that are not research notes ("verify", "to research", ...).
export const MORE_COLUMNS = [
  ['Neighbourhood', 'Neighbourhood'],
  ['Region_Zone', 'Part of the city'],
  ['Royal_Patron', 'Patron'],
  ['Architect_Builder', 'Architect or builder'],
  ['Key_Historical_Figures', 'People linked to it'],
  ['Defensive_Typology', 'Kind of fort'],
  ['Associated_Festivals', 'Festivals'],
  ['Artisanal_Community_Name', 'Who keeps it alive'],
  ['Transmission_Mode', 'Passed down by'],
  ['Primary_Materials_Used', 'Materials'],
  ['Tags', 'Known for'],
  ['UNESCO_ICH_Domain', 'Kind of heritage'],
  ['Adaptive_Reuse_Status', 'Today'],
];
const NOTE = /verif|requires|unknown|not yet|to research|tbd|not applicable|assess|\?/i;
export function moreOf(details, style) {
  const d = details || {}, out = [];
  if (style && !NOTE.test(style)) out.push(['Style', style]);
  for (const [k, label] of MORE_COLUMNS) {
    const v = typeof d[k] === 'string' ? d[k].trim() : '';
    if (v && !NOTE.test(v)) out.push([label, v]);
  }
  return out;
}

// food shops (Explore > Food) are the places in the culinary group, same test as the page uses
export const isFoodPlace = (p) => /culinary|foodways|food/i.test(`${p.category || ''} ${p.subcategory || ''}`);

export default function places(r, { db, googlePlaces }) {
  // Google rating and number of ratings for each food shop, live from Google (see server/lib/google-places.js).
  // Without a GOOGLE_PLACES_KEY: { on: false }. A shop Google can't find, or a failed call, just has no rating.
  r.get('/api/cities/:id/ratings', { cache: 600 }, async ({ params }) => {
    if (!googlePlaces) return json(200, { on: false, ratings: {} });
    const rows = (await db.query(`SELECT p.id, p.name, p.category, p.subcategory, p.latitude, p.longitude, p.google_place_id, c.name AS city
      FROM heritage_places p JOIN cities c ON c.id = p.city_id
      WHERE p.city_id = $1 AND c.published AND p.status = 'verified' AND NOT p.hidden`, [params.id])).rows.filter(isFoodPlace);
    const ratings = {};
    await Promise.all(rows.slice(0, 40).map(async (p) => {
      try {
        const g = await googlePlaces.lookup({ placeId: p.google_place_id, name: p.name, city: p.city, lat: p.latitude, lng: p.longitude });
        if (!g) return;
        if (g.placeId !== p.google_place_id) await db.query('UPDATE heritage_places SET google_place_id = $1 WHERE id = $2', [g.placeId, p.id]);
        if (g.rating != null) ratings[p.id] = { rating: g.rating, count: g.count, url: g.url };
      } catch (e) { console.error('google rating', p.id, e.message); }
    }));
    return json(200, { on: true, ratings });
  });

  r.get('/api/cities/:id/places', { cache: 60 }, async ({ params }) => {
    const rows = (await db.query(`SELECT p.id, p.name, p.native_name, p.category, p.subcategory, p.description,
        p.latitude, p.longitude, p.year, p.image_url, p.image_license, p.source_url,
        p.details->>'image_original' AS image_original, p.style, p.details
      FROM heritage_places p JOIN cities c ON c.id = p.city_id
      WHERE p.city_id = $1 AND c.published AND p.status = 'verified' AND NOT p.hidden ORDER BY p.sort_order, p.id`, [params.id])).rows;
    const places = rows.map(({ details, style, ...p }) => ({ ...p, more: moreOf(details, style) }));
    return json(200, { places });
  });

  r.get('/api/admin/cities/:id/places', { role: 'editor' }, async ({ params }) => {
    if (!(await db.query('SELECT 1 FROM cities WHERE id = $1', [params.id])).rows.length) return err(404, 'No such city.');
    const rows = (await db.query(`SELECT x.*, cu.name AS created_by_name, uu.name AS updated_by_name, vu.name AS verified_by_name
      FROM heritage_places x LEFT JOIN users cu ON cu.id = x.created_by LEFT JOIN users uu ON uu.id = x.updated_by
      LEFT JOIN users vu ON vu.id = x.verified_by WHERE x.city_id = $1 ORDER BY x.sort_order, x.id`, [params.id])).rows;
    return json(200, { places: rows });
  });
}
