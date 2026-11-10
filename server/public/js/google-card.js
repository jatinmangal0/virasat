// Google's own place card for a shop or a place (Jatin, 10 Nov): the rating and the number of reviews, shown by
// Google itself in its free "Embed a map" frame. No key, no billing and nothing copied into our database, so it
// stays inside Google's terms. vercel.json lets www.google.com frames in (frame-src).
export function googleCardHTML({ name, city }, esc) {
  const q = encodeURIComponent(`${name}, ${city}`);
  return `<div class="g-card">
    <iframe src="https://www.google.com/maps?q=${q}&z=16&hl=en&output=embed" title="${esc(name)} on Google Maps: rating and reviews"
      loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
    <a class="g-open" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">Reviews on Google Maps ↗</a>
  </div>`;
}
