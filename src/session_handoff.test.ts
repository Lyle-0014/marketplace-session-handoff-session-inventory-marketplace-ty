import test from "node:test";
import assert from "node:assert/strict";
import { handoffMarketplaceOrder, InfraiClient, sessionsToRevoke } from "./session_handoff.ts";

test("handoff keeps the current device and selects every other active session", () => {
  const sessions = [
    { id: "phone", user_id: "buyer-42" },
    { id: "laptop", user_id: "buyer-42" },
    { id: "tablet", user_id: "buyer-42" }
  ];
  assert.deepEqual(sessionsToRevoke(sessions, "laptop").map((session) => session.id), ["phone", "tablet"]);
});

test("handoff reads the session list items and revokes only other sessions", async () => {
  const calls: unknown[] = [];
  const client = new InfraiClient("test-key");
  client.request = async (path, method, body) => {
    calls.push({ path, method, body });
    return { items: [{ id: "current", user_id: "buyer" }, { id: "other", user_id: "buyer" }] };
  };
  const order = {
    order_id: "order",
    asset: { asset_id: "asset", title: "Guide", seller_id: "seller" },
    update: { buyer_id: "buyer", message: "Accepted", at: "2026-10-25T00:00:00Z" }
  };
  const result = await handoffMarketplaceOrder(client, {
    user_id: "buyer", current_session_id: "current", order
  });
  assert.deepEqual(result, { order, revoked_session_ids: ["other"] });
  assert.deepEqual(calls, [
    { path: "/v1/auth/session/list_for_user/buyer", method: "GET", body: undefined },
    { path: "/v1/auth/session/revoke/other", method: "POST", body: { session_id: "other" } }
  ]);
});
