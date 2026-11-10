// Google ratings for the food shops on Explore > Food (Jatin, 10 Nov: "ratings and no. of ratings on google
// as a small thing"). Google's terms let us show its ratings only when they come live from the Places API,
// so nothing but each shop's Google place ID is stored (heritage_places.google_place_id); the rating and
// the count are asked for again on each visit (the CDN keeps the answer for 10 minutes).
//
//   GOOGLE_PLACES_KEY=<a Places API (New) key>   (set on Vercel, never in git). With no key, no ratings show.
//
// Cost: rating + count are Google's "Enterprise" fields: about 1,000 free lookups a month, then paid.
// The first lookup of a shop is a text search by name and city; after that it is a details call by ID.
const FIELDS = 'id,rating,userRatingCount,googleMapsUri';

export function googlePlacesFromEnv(get = (k) => process.env[k], fetchFn = globalThis.fetch) {
  const key = String(get('GOOGLE_PLACES_KEY') || '').trim();
  return key ? makeGooglePlaces({ key, fetchFn }) : null;
}

export function makeGooglePlaces({ key, fetchFn = globalThis.fetch }) {
  const headers = { 'X-Goog-Api-Key': key, 'Content-Type': 'application/json' };
  const pick = (p) => (p && p.id ? { placeId: p.id, rating: p.rating ?? null, count: p.userRatingCount ?? 0, url: p.googleMapsUri || '' } : null);
  return {
    // { placeId?, name, city, lat?, lng? } -> { placeId, rating, count, url } or null when Google has no match
    async lookup({ placeId, name, city, lat, lng }) {
      if (placeId) {
        const r = await fetchFn(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, { headers: { ...headers, 'X-Goog-FieldMask': FIELDS } });
        if (r.ok) return pick(await r.json());
        if (r.status !== 404) throw new Error(`Google Places ${r.status}`);
      }
      const body = { textQuery: `${name}, ${city}`, maxResultCount: 1 };
      if (Number.isFinite(lat) && Number.isFinite(lng)) body.locationBias = { circle: { center: { latitude: lat, longitude: lng }, radius: 500 } };
      const r = await fetchFn('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST', headers: { ...headers, 'X-Goog-FieldMask': FIELDS.split(',').map((f) => `places.${f}`).join(',') }, body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`Google Places ${r.status}`);
      return pick(((await r.json()).places || [])[0]);
    },
  };
}
