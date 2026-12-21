// Node/test fallback entry point. Metro resolves saveTextFile.native.ts on Android/iOS and
// saveTextFile.web.ts on web; the base file only exists for Node tooling and never selects a
// variant at runtime. See docs/platform-dispatch.md.
export { saveTextFile } from './saveTextFile.web';
