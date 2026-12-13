// Node/native fallback: a no-op. Android plays its rest-end sound from the rest-alarm module and
// iOS from the rest notification; only web plays a tone in the page (restSound.web.ts).
// See docs/platform-dispatch.md.
export function playRestEndTone(): void {}
