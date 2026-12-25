# North Star

A Christmas letter in eight screens, made for an iPhone and opened from an NFC keychain.

1. **Dear Daisy**: a lace doily with a photo of the two of you. Tapping the photo opens the question.
2. **Will you be my North Star?**: check yes or no (no gets scribbled out). The cats wait below.
3. **Our adventures**: swipe through the photos while the North Star travels the map to each place. Tap a photo to turn it over.
4. **Our adventures so far**: every photo pinned on one map. Pinch to look closer, tap a photo to see it big.
5. **…and**: zoom out past the edge of the map and California becomes the whole world.
6. **More adventures around the world with you**: spin the globe and tap a gold star for each dream trip.
7. **Merry Christmas**: the letter, the cats on top of the world, "Pick our next trip" and "One more thing".
8. **Some of my favorite memories with you**: photos and videos hanging from strings of lights. Tap one to see the photo or play the video.

## Changing words and photos (no code needed)

- All the text is in `content.json`: names, dates, memories, the dream trips and the letter.
- Photos live in `photos/`. Replace a file with one of the same name, or change its path in `content.json`.
  - Adventure photos are cropped square; about 900 × 900 px is plenty.
  - Add `"more": ["photos/…", …]` to an adventure for other photos from that day. They lie beside the first print; two or more become a pile she can tap through, and the big view lets her tap through all of them.
  - The front photo (`photos/us.jpg`) is a tall print; about 600 × 800 px.
  - The last page's prints are `memories.items` in `content.json`, three to a strand of lights (up to 12). Each has a square `photo`;
    for a video also give `video` (an .mp4 in `videos/`), `poster` (its first frame) and `length` (shown under the print).
    Keep videos small: H.264 .mp4 around 960 px on the long side, with location data stripped.
- Adding or removing an adventure: copy one of the entries in `content.json`. `lat`/`lon` place its star,
  `map` is `"bay"` or `"ca"` (which small map shows it on screen 3), `label` nudges its name on that map,
  and `pin` places its little photo on the big map (`[x offset, y offset, tilt]`).

Commit and push, and Vercel redeploys on its own.

## Changing the code

The code is in `src/` and is bundled into `js/app.js`. After editing `src/`:

```
cd tools
npm install
npm run bundle
```

Add `?fast` to the address to play every animation quickly while testing.

## Hosting

Plain static files: Vercel (framework preset "Other") serves the folder as is, with no build step.
`vercel.json` asks search engines not to index the site.
