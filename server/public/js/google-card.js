// A link to a shop's or a place's Google Maps page, where its rating and reviews are (Jatin, 10 Nov: "the
// redirecting thing can be there but not that small map"). Live ★ numbers on our own page need the Places API
// key (server/lib/google-places.js); until then this link is the way to Google's reviews.
export function googleLinkHTML({ name, city }, esc, label = 'Reviews on Google Maps') {
  const q = encodeURIComponent(`${name}, ${city}`);
  return `<a class="g-open" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener"
    aria-label="${esc(name)}: ${esc(label)} (opens Google Maps)"><span class="g-g" aria-hidden="true">G</span>${esc(label)} <span aria-hidden="true">↗</span></a>`;
}
