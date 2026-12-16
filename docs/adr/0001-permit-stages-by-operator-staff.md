# 0001. Operator staff advance permit stages; no permit mock

Status: Accepted, 2026-12-16

## Context

The Phase 1 scope says permit stages (LGU, PAMB, guide, cleared) are "advanced by operator staff
or a mock", and the planned repo layout listed a `PermitProvider` with a mock adapter and a
permit-mock Edge Function. Direct LGU or DENR integrations are out of v1.

Operators already move each expedition's permit through its stages from the dashboard
(`/operator/permits`), every change goes through a security definer function, and each one is
logged in `permit_events` with who made it and when. Hikers see the change live on their booking.

## Decision

Keep permits manual: operator staff advance the stages. There is no permit mock and no
`PermitProvider` interface.

## Consequences

- The pilot runs on what operators really do today: file with the park, then record the result.
- Nothing pretends to talk to a government office, so nothing can drift from what really
  happened at the park.
- If an LGU or DENR office ever offers an API, a new function can call the same stage
  functions the dashboard uses; the hiker and operator screens don't change.
