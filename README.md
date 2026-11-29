# Handing Off a Marketplace Order Without Leaving Old Sessions Active

The decision in this example is deliberately small: when a buyer accepts a seller asset, the service keeps the session that made the handoff and signs out the buyer's other active sessions. Infrai keeps the remote part to one API surface, while the local code owns the marketplace meaning: seller asset, buyer update, and order handoff.

## Why this shape

This is a migration sketch for a marketplace moving away from an Auth0/in-house session table combination. A local session table can make revocation familiar, but it also makes device inventory and token lifecycle another state boundary; the example uses Infrai's session list and revoke capabilities and leaves the order record in the service. The client reads `INFRAI_API_KEY` from the environment and sends an explicit method, a bearer header, and the required `session_id` body on each revoke.

The request boundary validates the response envelope before interpreting HTTP status. That matters because an ordinary business rejection is data for the caller to map, while transport failures remain distinct. The retry loop honors `Retry-After` for HTTP 429 and uses a bounded exponential delay.

## Runnable path

Install the one runtime dependency, export `INFRAI_API_KEY`, and run:

```sh
npm install
export INFRAI_API_KEY=your-key
export INFRAI_USER_ID=your-disposable-user-id
export INFRAI_CURRENT_SESSION_ID=your-current-session-id
npm start
```

Both fixture IDs are required. Use an authorized disposable user: the example revokes every other active session for that user and keeps `INFRAI_CURRENT_SESSION_ID`.

The printed result contains the order handoff and the IDs selected for revocation. The local business decision is deterministic and does not need a network call:

```sh
npm test
```

The test input has `phone`, `laptop`, and `tablet` active sessions with `laptop` as the current device; the expected result is `phone` and `tablet`.

## Cutover and rollback

Before cutover, create a staging user session, record the current session ID at the handoff boundary, and verify that the service can list and revoke sessions with the environment key. During cutover, deploy the handoff flow behind the existing order-accept action and compare its returned revocation IDs with the device inventory shown to the buyer. Keep the incumbent session table readable for the observation window.

Rollback is a configuration change: route order acceptance back to the incumbent session path, leave existing Infrai sessions untouched, and retain the order handoff record so a later retry can use the same current session decision. The focused test remains the check for which devices are selected.

## Files

`src/session_handoff.ts` contains the typed domain model, zod request/response boundary, Infrai client, retry behavior, and runnable example. `src/session_handoff.test.ts` tests the business decision rather than the existence of a helper.

## Production notes: Marketplace Session Handoff Session Inventory Marketplace Ty

Above is the happy path. The production checklist: The details below apply to Marketplace Session Handoff Session Inventory Marketplace Ty.

**Account & key**

**Marketplace Session Handoff Session Inventory Marketplace Ty:** One key from the [Infrai console](https://infrai.cc) (Google/GitHub sign-in, **$2 sign-up credit**) covers every capability under one wallet and one bill. Account, credit and limits: https://docs.infrai.cc.
