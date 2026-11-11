// Sound settings in one place. To change the background music, replace MUSIC_URL with the new file's address.
//   Best: put the file in server/public/assets/ (e.g. 'assets/music.mp3') or on Cloudinary (https://res.cloudinary.com/...).
//   Any other website also needs adding to "media-src" in vercel.json, or the browser will refuse to play it.
//   '' means no music.
// The music file is fetched only after the visitor's first click or tap, and only while sound is on.
// Track: from https://youtu.be/D6Vy7kLEXAA, chosen by Jatin (11 Nov 2026) as copyright-free background music.
export const MUSIC_URL = 'assets/music-site.mp3';

// Loudness, from 0 (silent) to 1 (full). Kept low so it sits behind the page.
export const MUSIC_VOLUME = 0.2;
