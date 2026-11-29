import { z } from "zod";

const sessionSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  created_at: z.string().optional(),
  last_seen_at: z.string().optional(),
  device: z.string().optional()
});

const envelopeSchema = z.object({
  ok: z.boolean(),
  data: z.unknown().optional(),
  error: z.unknown().optional(),
  metadata: z.unknown().optional()
});

export type SellerAsset = { asset_id: string; title: string; seller_id: string };
export type BuyerUpdate = { buyer_id: string; message: string; at: string };
export type OrderHandoff = { order_id: string; asset: SellerAsset; update: BuyerUpdate };

export type ActiveSession = z.infer<typeof sessionSchema>;

const handoffInputSchema = z.object({
  user_id: z.string().min(1),
  current_session_id: z.string().min(1),
  order: z.object({
    order_id: z.string().min(1),
    asset: z.object({ asset_id: z.string(), title: z.string(), seller_id: z.string() }),
    update: z.object({ buyer_id: z.string(), message: z.string(), at: z.string() })
  })
});

class InfraiError extends Error {
  code: string;
  details: unknown;
  status: number;

  constructor(code: string, details: unknown, status: number) {
    super(code);
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

class InfraiClient {
  private key: string;
  private baseUrl = "https://api.infrai.cc";

  constructor(key: string) {
    this.key = key;
  }

  async request(path: string, method: "GET" | "POST", body?: Record<string, unknown>): Promise<unknown> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
        body: method === "POST" ? JSON.stringify(body ?? {}) : undefined
      });
      const envelope = envelopeSchema.parse(await response.json());
      if (!envelope.ok) {
        const error = (envelope.error ?? {}) as { code?: string };
        if (response.status === 429 && attempt < 2) {
          const retryAfter = Number(response.headers.get("retry-after"));
          const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 250 * 2 ** attempt;
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
        throw new InfraiError(error.code ?? "REQUEST_REJECTED", envelope.error, response.status);
      }
      return envelope.data;
    }
    throw new Error("request retry budget exhausted");
  }
}

export function sessionsToRevoke(sessions: ActiveSession[], currentSessionId: string): ActiveSession[] {
  return sessions.filter((session) => session.id !== currentSessionId);
}

export async function handoffMarketplaceOrder(
  client: InfraiClient,
  input: { user_id: string; current_session_id: string; order: OrderHandoff }
): Promise<{ order: OrderHandoff; revoked_session_ids: string[] }> {
  const validInput = handoffInputSchema.parse(input);
  // The capability used for the inventory read is auth.session.list_for_user.
  const raw = await client.request(`/v1/auth/session/list_for_user/${encodeURIComponent(validInput.user_id)}`, "GET");
  const { items: sessions } = z.object({ items: z.array(sessionSchema) }).parse(raw);
  const others = sessionsToRevoke(sessions, validInput.current_session_id);
  for (const session of others) {
    await client.request(`/v1/auth/session/revoke/${encodeURIComponent(session.id)}`, "POST", { session_id: session.id });
  }
  return { order: input.order, revoked_session_ids: others.map((session) => session.id) };
}

async function main(): Promise<void> {
  const key = process.env.INFRAI_API_KEY;
  if (!key) throw new Error("Set INFRAI_API_KEY before running the example");
  const userId = process.env.INFRAI_USER_ID;
  const currentSessionId = process.env.INFRAI_CURRENT_SESSION_ID;
  if (!userId?.trim() || !currentSessionId?.trim()) {
    throw new Error("Set INFRAI_USER_ID and INFRAI_CURRENT_SESSION_ID to an authorized session fixture before running the example");
  }
  const client = new InfraiClient(key);
  const result = await handoffMarketplaceOrder(client, {
    user_id: userId,
    current_session_id: currentSessionId,
    order: {
      order_id: "order-1007",
      asset: { asset_id: "asset-9", title: "RAG evaluation guide", seller_id: "seller-8" },
      update: { buyer_id: userId, message: "Handoff accepted", at: "2026-10-25T00:00:00Z" }
    }
  });
  console.log(JSON.stringify(result, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) void main();

export { InfraiClient, InfraiError, sessionSchema };
