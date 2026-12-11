import { describe, expect, it } from "vitest";
import { adminAlertsShouldRun, alertRecipients } from "./admin-alerts-site";

describe("adminAlertsShouldRun", () => {
  it("runs only on the live site", () => {
    expect(adminAlertsShouldRun("https://iscbrewersguild.org")).toBe(true);
    expect(adminAlertsShouldRun("https://ie-brewers-guild-staging.boblelle77.workers.dev")).toBe(false);
    expect(adminAlertsShouldRun(undefined)).toBe(false);
  });
});

describe("alertRecipients", () => {
  it("splits, trims and drops blanks", () => {
    expect(alertRecipients(" a , ,b ")).toEqual(["a", "b"]);
    expect(alertRecipients(undefined)).toEqual([]);
  });
});
