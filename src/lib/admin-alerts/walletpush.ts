// WalletPush client: updates one placeholder value on a wallet pass, which
// triggers a push notification to the pass holder's phone.

export type WalletPushConfig = {
  apiKey: string;
  baseUrl: string;
  passTypeId: string;
  serialNumber: string;
  placeholder: string;
};

/** Returns null unless all five WALLETPUSH_* settings are non-blank. */
export function walletPushConfig(vars: Record<string, string | undefined>): WalletPushConfig | null {
  const get = (k: string) => (vars[k] ?? "").trim();
  const apiKey = get("WALLETPUSH_API_KEY");
  const baseUrl = get("WALLETPUSH_BASE_URL");
  const passTypeId = get("WALLETPUSH_PASS_TYPE_ID");
  const serialNumber = get("WALLETPUSH_SERIAL_NUMBER");
  const placeholder = get("WALLETPUSH_PLACEHOLDER");
  if (!apiKey || !baseUrl || !passTypeId || !serialNumber || !placeholder) return null;
  return { apiKey, baseUrl, passTypeId, serialNumber, placeholder };
}

/** Sets the pass placeholder to `value`. Throws (never mentioning the key) on non-2xx. */
export async function updateWalletPass(
  cfg: WalletPushConfig,
  value: string,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const base = cfg.baseUrl.replace(/\/+$/, "");
  const url =
    `${base}/api/external/v1/passes/${encodeURIComponent(cfg.passTypeId)}` +
    `/${encodeURIComponent(cfg.serialNumber)}/values/${encodeURIComponent(cfg.placeholder)}`;
  let res: Response;
  try {
    res = await fetchFn(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ value }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error("WalletPush update failed: network error");
  }
  if (!res.ok) throw new Error(`WalletPush update failed: HTTP ${res.status}`);
}
