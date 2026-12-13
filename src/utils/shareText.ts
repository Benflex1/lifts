// Node/test fallback entry point. Metro resolves shareText.native.ts on Android/iOS and
// shareText.web.ts on web; the base file only exists for Node tooling and never selects a
// variant at runtime. See docs/platform-dispatch.md.
export { shareText, type ShareTextResult } from './shareText.web';
