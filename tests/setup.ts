import "@testing-library/jest-dom/vitest";

// The theme bootstrap lives in public/theme.js and never runs under test, so
// components that read the resolved theme need the attribute to exist.
document.documentElement.dataset.theme = "dark";

// lib/auth/session.ts signs with this, and lib/env.ts refuses to read anything
// else. These are throwaway values, not credentials for anything.
// NODE_ENV itself is read-only to TypeScript, so it is left alone.
process.env.SESSION_SECRET ??= "x".repeat(48);
process.env.OWNER_EMAILS ??= "owner@example.com, backup@example.com";
