import { describe, expect, it } from "vitest";
import { deviceLabel, parseSubscription, pushSetupKind } from "./push-setup";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1";
const IPHONE_FIREFOX = IPHONE_SAFARI.replace("Version/17.4", "FxiOS/125.0");
const IPHONE_EDGE = IPHONE_SAFARI.replace("Version/17.4", "EdgiOS/124.0");
const IPHONE_GOOGLE = IPHONE_SAFARI.replace("Version/17.4", "GSA/300.0");
const MAC_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
const WINDOWS_EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0";

const base = { maxTouchPoints: 5, standalone: false, supportsPush: false, permission: "default" as const };

describe("pushSetupKind", () => {
  it("iPhone in Safari → Home Screen steps for Safari", () =>
    expect(pushSetupKind({ ...base, userAgent: IPHONE_SAFARI })).toBe("ios-safari"));
  it("iPhone in Chrome → Home Screen steps for Chrome", () =>
    expect(pushSetupKind({ ...base, userAgent: IPHONE_CHROME })).toBe("ios-chrome"));
  it("iPhone in Firefox, Edge or the Google app → open in Safari or Chrome", () => {
    expect(pushSetupKind({ ...base, userAgent: IPHONE_FIREFOX })).toBe("ios-other");
    expect(pushSetupKind({ ...base, userAgent: IPHONE_EDGE })).toBe("ios-other");
    expect(pushSetupKind({ ...base, userAgent: IPHONE_GOOGLE })).toBe("ios-other");
  });
  it("iPad (reports Macintosh, has touch) → Safari steps", () =>
    expect(pushSetupKind({ ...base, userAgent: MAC_SAFARI, maxTouchPoints: 5 })).toBe("ios-safari"));
  it("a real Mac (no touch) with push → turn on", () =>
    expect(pushSetupKind({ ...base, userAgent: MAC_SAFARI, maxTouchPoints: 0, supportsPush: true })).toBe("turn-on"));
  it("iPhone Home Screen app with push → turn on", () =>
    expect(pushSetupKind({ ...base, userAgent: IPHONE_SAFARI, standalone: true, supportsPush: true })).toBe("turn-on"));
  it("permission denied → blocked", () => {
    expect(pushSetupKind({ ...base, userAgent: ANDROID_CHROME, supportsPush: true, permission: "denied" })).toBe("blocked");
    expect(pushSetupKind({ ...base, userAgent: IPHONE_SAFARI, permission: "denied" })).toBe("blocked");
  });
  it("Android Chrome with push → turn on", () =>
    expect(pushSetupKind({ ...base, userAgent: ANDROID_CHROME, supportsPush: true })).toBe("turn-on"));
  it("no push and not iOS → unsupported", () =>
    expect(pushSetupKind({ ...base, userAgent: WINDOWS_EDGE, maxTouchPoints: 0 })).toBe("unsupported"));
});

describe("deviceLabel", () => {
  it("names the device and browser", () => {
    expect(deviceLabel(IPHONE_CHROME, 5)).toBe("iPhone · Chrome");
    expect(deviceLabel(IPHONE_SAFARI, 5)).toBe("iPhone · Safari");
    expect(deviceLabel(ANDROID_CHROME, 5)).toBe("Android · Chrome");
    expect(deviceLabel(WINDOWS_EDGE, 0)).toBe("Windows · Edge");
    expect(deviceLabel(MAC_SAFARI, 5)).toBe("iPad · Safari");
    expect(deviceLabel(MAC_SAFARI, 0)).toBe("Mac · Safari");
  });
});

describe("parseSubscription", () => {
  const keys = { p256dh: "BKey", auth: "auth" };
  it("accepts a browser push service", () =>
    expect(parseSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys })).toEqual({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      p256dh: "BKey",
      auth: "auth",
    }));
  it("rejects any other host", () =>
    expect(parseSubscription({ endpoint: "https://example.com/x", keys })).toBeNull());
  it("rejects http", () =>
    expect(parseSubscription({ endpoint: "http://fcm.googleapis.com/fcm/send/abc", keys })).toBeNull());
  it("rejects missing keys", () => {
    expect(parseSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/abc" })).toBeNull();
    expect(parseSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "x" } })).toBeNull();
    expect(parseSubscription(null)).toBeNull();
  });
});
