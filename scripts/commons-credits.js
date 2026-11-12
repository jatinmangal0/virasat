// Fills in the photo credit of a heritage place (or a dish, facts.image) whose photo is a Wikimedia Commons file but has no credit yet
// (10 Nov: Food shop photos were added by file name, and this sandbox could not read Commons to copy the
// photographer and licence). Vercel runs it on production builds, before the Cloudinary sync. It asks the
// Commons API for each file's author and licence and writes "Author, Licence, via Wikimedia Commons", the same
// form as the other credits. A file Commons can't answer for keeps an empty credit (the site then says
// "Photo: Wikimedia Commons" with a link to the file's page). It never stops a deploy.
import { fileURLToPath } from 'node:url';
import { makePool } from '../server/lib/db.js';

const FILE = /^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/([^?#]+)/i;
const plain = (html) => String(html || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

export async function creditFor(fileName, fetchFn = globalThis.fetch) {
  const title = 'File:' + decodeURIComponent(fileName).replace(/_/g, ' ');
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=extmetadata&titles=${encodeURIComponent(title)}`;
  const res = await fetchFn(url, { headers: { 'user-agent': 'VirasatBot/1.0 (https://www.virasatinfo.in; heritage education site)' } });
  if (!res.ok) throw new Error(`Commons answered ${res.status}`);
  const page = Object.values((await res.json()).query?.pages || {})[0];
  const m = page?.imageinfo?.[0]?.extmetadata;
  if (!m) return null;
  const who = plain(m.Artist?.value), lic = plain(m.LicenseShortName?.value);
  return lic ? `${who ? `${who}, ` : ''}${lic}, via Wikimedia Commons` : null;
}

export async function fillCredits(db, fetchFn = globalThis.fetch, log = console.log) {
  const rows = (await db.query(`SELECT id, image_url, details->>'image_original' AS original FROM heritage_places
    WHERE COALESCE(image_license, '') = '' AND COALESCE(image_url, '') <> ''`)).rows;
  let filled = 0;
  for (const p of rows) {
    const m = FILE.exec(p.original || '') || FILE.exec(p.image_url);
    if (!m) continue;
    try {
      const credit = await creditFor(m[1], fetchFn);
      if (!credit) continue;
      await db.query("UPDATE heritage_places SET image_license = $2 WHERE id = $1 AND COALESCE(image_license, '') = ''", [p.id, credit]);
      filled++;
    } catch (e) { log(`  no credit for place ${p.id}: ${e.message}`); }
  }
  // dish photos (facts.image) added the same way: { src | original: Special:FilePath link, credit: '' }
  const facts = (await db.query(`SELECT id, image FROM facts WHERE image IS NOT NULL AND COALESCE(image->>'credit', '') = ''`)).rows;
  for (const f of facts) {
    const m = FILE.exec(f.image.original || '') || FILE.exec(f.image.src || '');
    if (!m) continue;
    try {
      const credit = await creditFor(m[1], fetchFn);
      if (!credit) continue;
      await db.query("UPDATE facts SET image = image || jsonb_build_object('credit', $2::text) WHERE id = $1 AND COALESCE(image->>'credit', '') = ''", [f.id, credit]);
      filled++;
    } catch (e) { log(`  no credit for fact ${f.id}: ${e.message}`); }
  }
  log(`Commons credits: ${filled} filled in.`);
  return filled;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') { console.log(`Skipping Commons credits on a ${process.env.VERCEL_ENV} build.`); process.exit(0); }
  if (!process.env.DATABASE_URL) { console.log('No DATABASE_URL: no credits to fill.'); process.exit(0); }
  const db = makePool();
  try { await fillCredits(db); } catch (e) { console.log(`Commons credits stopped: ${e.message}`); } finally { await db.end(); }
}
