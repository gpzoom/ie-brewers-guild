import { describe, expect, it } from "vitest";
import { signinWantsPortalApp } from "./portal-app-head";

describe("signinWantsPortalApp", () => {
  it("portal paths", () => {
    expect(signinWantsPortalApp("/portal")).toBe(true);
    expect(signinWantsPortalApp("/portal/notifications")).toBe(true);
  });
  it("anything else", () => {
    expect(signinWantsPortalApp(undefined)).toBe(false);
    expect(signinWantsPortalApp("/guild")).toBe(false);
    expect(signinWantsPortalApp("/portalx")).toBe(false);
  });
});
