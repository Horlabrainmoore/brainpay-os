import { describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { deriveTelegramWebhookSecret, safeEqual } from "../../supabase/functions/_shared/telegram-security";

describe("Telegram webhook authentication", () => {
  it("accepts only the secret derived from the configured connection", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const expected = await deriveTelegramWebhookSecret("test-dedicated-connection");
    expect(safeEqual(await deriveTelegramWebhookSecret("test-dedicated-connection"), expected)).toBe(true);
    expect(safeEqual(await deriveTelegramWebhookSecret("test-other-connection"), expected)).toBe(false);
    vi.unstubAllGlobals();
  });
  it("rejects missing and altered signatures", () => {
    expect(safeEqual(null, "expected")).toBe(false);
    expect(safeEqual("expecteD", "expected")).toBe(false);
    expect(safeEqual("", "expected")).toBe(false);
  });
});