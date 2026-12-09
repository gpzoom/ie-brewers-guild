import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { UNSUBSCRIBE_PUSH_NOTE } from "./unsubscribe-copy";

describe("unsubscribe page", () => {
  it("says phone notifications have their own switch", () => {
    expect(UNSUBSCRIBE_PUSH_NOTE).toBe(
      "This stops Guild announcement emails. Phone notifications have their own switch in your portal.",
    );
    const route = readFileSync("src/routes/unsubscribe.$token.tsx", "utf8");
    expect(route).toContain("{UNSUBSCRIBE_PUSH_NOTE}");
  });
});
