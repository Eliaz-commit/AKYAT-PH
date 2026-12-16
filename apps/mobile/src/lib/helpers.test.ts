/// <reference types="node" />
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { authErrorMessage, errorMessage, UserFacingError } from './errors';
import { countdown, dateRange, peso, plural, timeAgo, tripLength } from './format';

test('peso shows centavos only when there are some', () => {
  assert.equal(peso(5500), '₱5,500');
  assert.equal(peso(5500.5), '₱5,500.50');
});

test('trip lengths and date ranges read like a poster', () => {
  assert.equal(tripLength('2026-12-20', '2026-12-20'), 'Day hike');
  assert.equal(tripLength('2026-12-20', '2026-12-21'), '2D1N');
  assert.equal(dateRange('2026-10-24', '2026-10-25'), 'Oct 24–25, 2026');
  assert.equal(dateRange('2026-10-31', '2026-11-01'), 'Oct 31 – Nov 1, 2026');
  assert.equal(dateRange('2026-12-31', '2027-01-01'), 'Dec 31, 2026 – Jan 1, 2027');
});

test('small counters', () => {
  assert.equal(plural(1, 'seat'), '1 seat');
  assert.equal(plural(3, 'seat'), '3 seats');
  assert.equal(countdown(845), '14:05');
  assert.equal(countdown(-3), '0:00');
  const now = Date.parse('2026-12-16T10:00:00Z');
  assert.equal(timeAgo('2026-12-16T09:59:40Z', now), 'Just now');
  assert.equal(timeAgo('2026-12-16T09:48:00Z', now), '12 min ago');
  assert.equal(timeAgo('2026-12-16T07:00:00Z', now), '3 h ago');
});

test('database errors map by hint, with a fallback', () => {
  assert.equal(errorMessage({ hint: 'seats_unavailable' }), 'Not enough seats are left on this trip.');
  assert.equal(errorMessage({ hint: 'something_new' }), 'Something went wrong. Try again.');
  assert.equal(errorMessage(new UserFacingError('Pick a photo.')), 'Pick a photo.');
});

test('sign-in errors keep "no connection" apart from "wrong password"', () => {
  assert.match(authErrorMessage(new AuthRetryableFetchError('Failed to fetch', 0)), /connection/);
  assert.equal(
    authErrorMessage(new AuthApiError('Invalid login credentials', 400, 'invalid_credentials')),
    "That email and password don't match an account.",
  );
});
