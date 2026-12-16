# 0003. Unit tests run on node:test with tsx

Status: Accepted, 2026-12-16

## Context

Phase 1 planned typecheck, lint and unit tests on every push. CI ran typecheck, lint and the pgTAP
database tests, but the mobile app had no tests and the website had one file. The shared
schemas and the app's helpers import with `@/` aliases and without file extensions, which plain
Node can't resolve.

## Decision

- Tests use Node's built-in `node:test` and `node:assert`, the same as the website's existing
  test, run through `tsx` (one root dev dependency) so aliases and extensionless imports resolve.
- `pnpm test` runs every package's `test` script through Turborepo, and CI runs it after lint.
- Tests cover logic without React Native: validation in `packages/schemas`, and formatting and
  error messages in `apps/mobile/src/lib`. A test file names `node` types in a
  `/// <reference types="node" />` line (mobile) or its tsconfig (schemas), since TypeScript 6
  no longer loads `@types` packages on its own.

## Consequences

- No new test framework, and tests start in well under a second.
- Screens and components aren't covered. When a team joins, the plan stays as in Phase 1:
  Playwright for the website and Maestro for the app.
