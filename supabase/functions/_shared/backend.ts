import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
export { corsHeaders };
export { deriveTelegramWebhookSecret, safeEqual } from "./telegram-security.ts";

function environment(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  return value;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export function recoveryGuard(): Response | null {
  return Deno.env.get("BRAINPAY_SANDBOX_RECOVERY_ENABLED") === "true"
    ? null
    : jsonResponse({ error: "Recovery mode: this action is disabled pending sandbox deployment approval" }, 503);
}

export function serviceClient(): SupabaseClient {
  return createClient(environment("SUPABASE_URL"), environment("SUPABASE_SERVICE_ROLE_KEY"));
}

export async function requireAdmin(req: Request): Promise<{ userId: string; client: SupabaseClient } | Response> {
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return jsonResponse({ error: "Unauthorized" }, 401);
  const client = createClient(environment("SUPABASE_URL"), environment("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authorization } },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return jsonResponse({ error: "Unauthorized" }, 401);
  const { data: isAdmin, error: roleError } = await client.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
  if (roleError || isAdmin !== true) return jsonResponse({ error: "Forbidden: admin role required" }, 403);
  return { userId: data.user.id, client: serviceClient() };
}

export function telegramConnectionKey(): string {
  // Enable only after verifying this connection points to a genuinely dedicated sandbox bot.
  return environment("TELEGRAM_API_KEY_1");
}

export async function telegramApi(method: string, body: unknown) {
  const response = await fetch(`https://connector-gateway.lovable.dev/telegram/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${environment("LOVABLE_API_KEY")}`,
      "X-Connection-Api-Key": telegramConnectionKey(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) {
    console.error(`Telegram failed [${response.status}]: ${text}`);
    return { ok: false, status: response.status, description: text, result: undefined };
  }
  const parsed = JSON.parse(text);
  return { ok: parsed.ok === true, status: parsed.ok ? response.status : 502, description: parsed.description, result: parsed.result };
}