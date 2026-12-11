import { describe, expect, it, vi } from "vitest";
import {
  runAdminActivityCheck,
  waitingKeys,
  walletAlertText,
  type AdminAlertDeps,
  type AlertState,
  type WaitingRows,
} from "./admin-alerts-core";

const empty: WaitingRows = { inquiries: [], help: [], alerts: [], listings: [], offers: [], joins: [] };
const NOW = new Date("2026-12-11T23:45:00Z");

function make(state: AlertState | null, waiting: Partial<WaitingRows>, o: Partial<AdminAlertDeps> = {}) {
  const deps: AdminAlertDeps = {
    now: () => NOW,
    loadState: vi.fn(async () => state),
    loadWaiting: vi.fn(async () => ({ ...empty, ...waiting })),
    saveState: vi.fn(async () => {}),
    sendPush: vi.fn(async () => {}),
    sendWallet: vi.fn(async () => {}),
    ...o,
  };
  return deps;
}
const st = (seenKeys: string[], lastAlertAt: string | null = null): AlertState => ({
  lastCheckedAt: "2026-12-11T20:00:00.000Z",
  lastAlertAt,
  seenKeys,
});

describe("waitingKeys", () => {
  it("prefixes, dedupes and sorts", () => {
    expect(
      waitingKeys({ ...empty, inquiries: ["b", "a"], alerts: ["a"], joins: ["a"] }),
    ).toEqual(["alert:a", "inquiry:a", "inquiry:b", "join:a"]);
  });
});

describe("walletAlertText", () => {
  it("formats Pacific time", () => {
    expect(walletAlertText(NOW)).toBe("New Guild site activity at 3:45 PM");
  });
});

describe("runAdminActivityCheck", () => {
  it("first run saves keys, sends nothing", async () => {
    const d = make(null, { inquiries: ["1", "2"], joins: ["3"] });
    expect(await runAdminActivityCheck(d)).toBe("first-run");
    expect(d.loadWaiting).toHaveBeenCalledWith(null);
    expect(d.sendPush).not.toHaveBeenCalled();
    expect(d.sendWallet).not.toHaveBeenCalled();
    expect(d.saveState).toHaveBeenCalledWith({
      lastCheckedAt: NOW.toISOString(),
      lastAlertAt: null,
      seenKeys: ["inquiry:1", "inquiry:2", "join:3"],
    });
  });

  it("nothing new updates lastCheckedAt only", async () => {
    const d = make(st(["inquiry:1"], "2026-12-10T00:00:00.000Z"), { inquiries: ["1"] });
    expect(await runAdminActivityCheck(d)).toBe("nothing-new");
    expect(d.loadWaiting).toHaveBeenCalledWith("2026-12-11T20:00:00.000Z");
    expect(d.sendPush).not.toHaveBeenCalled();
    expect(d.sendWallet).not.toHaveBeenCalled();
    expect(d.saveState).toHaveBeenCalledWith({
      lastCheckedAt: NOW.toISOString(),
      lastAlertAt: "2026-12-10T00:00:00.000Z",
      seenKeys: ["inquiry:1"],
    });
  });

  it("new key alerts via push and wallet", async () => {
    const d = make(st(["inquiry:1"]), { inquiries: ["1", "2"] });
    expect(await runAdminActivityCheck(d)).toBe("alerted");
    expect(d.sendPush).toHaveBeenCalledTimes(1);
    expect(d.sendWallet).toHaveBeenCalledTimes(1);
    expect(d.sendWallet).toHaveBeenCalledWith("New Guild site activity at 3:45 PM");
    expect(d.saveState).toHaveBeenCalledWith({
      lastCheckedAt: NOW.toISOString(),
      lastAlertAt: NOW.toISOString(),
      seenKeys: ["inquiry:1", "inquiry:2"],
    });
  });

  it("an item that left and came back alerts again", async () => {
    let s: AlertState | null = st([], "2026-12-01T00:00:00.000Z");
    const save = vi.fn(async (n: AlertState) => {
      s = n;
    });
    const run = (listings: string[]) =>
      runAdminActivityCheck(
        make(null, { listings }, { loadState: async () => s, saveState: save }),
      );
    // check 1: listing:x seen (alerted since new), check 2: gone, check 3: back
    await run(["x"]);
    s = { ...s!, lastAlertAt: "2026-12-01T00:00:00.000Z" };
    expect(await run([])).toBe("nothing-new");
    expect(s!.seenKeys).toEqual([]);
    expect(await run(["x"])).toBe("alerted");
  });

  it("too soon after a recent alert saves nothing", async () => {
    const d = make(st([], "2026-12-11T23:40:00.000Z"), { offers: ["9"] });
    expect(await runAdminActivityCheck(d)).toBe("too-soon");
    expect(d.sendPush).not.toHaveBeenCalled();
    expect(d.sendWallet).not.toHaveBeenCalled();
    expect(d.saveState).not.toHaveBeenCalled();
  });

  it("loadWaiting failure rejects without saving", async () => {
    const d = make(st([]), {}, { loadWaiting: vi.fn(async () => { throw new Error("db"); }) });
    await expect(runAdminActivityCheck(d)).rejects.toThrow("db");
    expect(d.saveState).not.toHaveBeenCalled();
  });

  it("wallet failure does not stop push or state save", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const d = make(st([]), { help: ["h"] }, { sendWallet: vi.fn(async () => { throw new Error("w"); }) });
    expect(await runAdminActivityCheck(d)).toBe("alerted");
    expect(d.sendPush).toHaveBeenCalledTimes(1);
    expect(d.saveState).toHaveBeenCalledTimes(1);
    err.mockRestore();
  });
});
