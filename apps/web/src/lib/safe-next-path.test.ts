import assert from "node:assert/strict";
import { test } from "node:test";
import { safeNextPath } from "./safe-next-path.ts";

test("keeps same-site paths", () => {
  assert.equal(
    safeNextPath("/trails/pulag?date=2026-12-20#seats"),
    "/trails/pulag?date=2026-12-20#seats",
  );
  assert.equal(safeNextPath("/"), "/");
});

test("rejects anything that could leave the site", () => {
  for (const value of [
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "\t//evil.example",
    "https://evil.example",
    "evil.example",
    "",
    null,
    42,
  ]) {
    assert.equal(safeNextPath(value, "/fallback"), "/fallback", JSON.stringify(value));
  }
});

test("rejects paths that become protocol-relative after normalization", () => {
  for (const value of [
    "/.//evil.example",
    "/foo/..//evil.example",
    "/%2e//evil.example",
    "/%2E%2e//evil.example",
    "/foo/%2e%2e//evil.example",
    "/.\\/evil.example",
    "/.///evil.example/path?query=1#fragment",
  ]) {
    assert.equal(safeNextPath(value, "/notifications"), "/notifications", value);
  }
});

test("normalizes valid paths while preserving query strings and fragments", () => {
  assert.equal(safeNextPath("/trails/../account?tab=saved#climbs"), "/account?tab=saved#climbs");
  assert.equal(
    safeNextPath("/account?next=https%3A%2F%2Fevil.example"),
    "/account?next=https%3A%2F%2Fevil.example",
  );
  assert.equal(safeNextPath("/trails/%2Fpulag"), "/trails/%2Fpulag");
});

test("validates fallback paths too", () => {
  assert.equal(safeNextPath(null, "/account/../notifications?unread=1"), "/notifications?unread=1");
  for (const fallback of [
    "https://evil.example",
    "//evil.example",
    "/.//evil.example",
    "/\t/evil.example",
    "invalid",
    "",
  ]) {
    assert.equal(safeNextPath(null, fallback), "/", fallback);
  }
});

test("auth query targets stay on the request origin when resolved again", () => {
  const inputs = [
    "/bookings/123?tab=details#payment",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "/.//evil.example",
    "/foo/..//evil.example",
    "/%2e//evil.example",
    "/.\\/evil.example",
    "/%2f%2fevil.example",
    "/%5cevil.example",
  ];
  for (const origin of ["https://akyatph.example", "http://localhost:3000"]) {
    for (const input of inputs) {
      const request = new URL(`/auth/callback?next=${encodeURIComponent(input)}`, origin);
      const path = safeNextPath(request.searchParams.get("next"));
      const target = new URL(path, request);
      assert.equal(target.origin, origin, input);
      assert.equal(safeNextPath(path), path, input);
    }
  }
});
