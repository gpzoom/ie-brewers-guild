import { describe, expect, it, vi } from "vitest";
import { updateWalletPass, walletPushConfig, type WalletPushConfig } from "./walletpush";

const vars = {
  WALLETPUSH_API_KEY: "secret-key-123",
  WALLETPUSH_BASE_URL: "https://wp.example.com/",
  WALLETPUSH_PASS_TYPE_ID: "pass.org.example",
  WALLETPUSH_SERIAL_NUMBER: "ABC 1",
  WALLETPUSH_PLACEHOLDER: "Push_Message",
};

describe("walletPushConfig", () => {
  it("builds a config when all five settings are present", () => {
    expect(walletPushConfig(vars)).toEqual({
      apiKey: "secret-key-123",
      baseUrl: "https://wp.example.com/",
      passTypeId: "pass.org.example",
      serialNumber: "ABC 1",
      placeholder: "Push_Message",
    });
  });

  it("returns null when any setting is missing or blank", () => {
    for (const k of Object.keys(vars)) {
      expect(walletPushConfig({ ...vars, [k]: undefined })).toBeNull();
      expect(walletPushConfig({ ...vars, [k]: "" })).toBeNull();
      expect(walletPushConfig({ ...vars, [k]: "   " })).toBeNull();
    }
  });
});

describe("updateWalletPass", () => {
  const cfg = walletPushConfig(vars) as WalletPushConfig;

  it("sends the exact request", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 200 }));
    await updateWalletPass(cfg, "hi", fetchFn as unknown as typeof fetch);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://wp.example.com/api/external/v1/passes/pass.org.example/ABC%201/values/Push_Message");
    expect(init.method).toBe("PUT");
    expect(init.headers).toEqual({
      Authorization: "Bearer secret-key-123",
      "Content-Type": "application/json",
    });
    expect(init.body).toBe('{"value":"hi"}');
  });

  it("throws on non-2xx without leaking the key", async () => {
    const fetchFn = vi.fn(async () => new Response("nope", { status: 401 }));
    const p = updateWalletPass(cfg, "hi", fetchFn as unknown as typeof fetch);
    await expect(p).rejects.toThrow("HTTP 401");
    await p.catch((e: Error) => expect(e.message).not.toContain("secret-key-123"));
  });

  it("sets a timeout signal", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 200 }));
    await updateWalletPass(cfg, "hi", fetchFn as unknown as typeof fetch);
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("rethrows network errors without the key", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("fetch failed secret-key-123");
    });
    const p = updateWalletPass(cfg, "hi", fetchFn as unknown as typeof fetch);
    await expect(p).rejects.toThrow("WalletPush update failed: network error");
    await p.catch((e: Error) => expect(e.message).not.toContain("secret-key-123"));
  });
});
