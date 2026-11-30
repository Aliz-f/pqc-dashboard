import { describe, expect, it } from "vitest";
import { toneForStatus } from "./Sprint3";

describe("explicit status badge mapping", () => {
  it("keeps informational and unrecognized labels neutral", () => {
    expect(toneForStatus("New")).toBe("neutral");
    expect(toneForStatus("Acknowledged")).toBe("neutral");
    expect(toneForStatus("Score 18/27")).toBe("neutral");
  });

  it("maps only known actionable, adverse, and completed labels", () => {
    expect(toneForStatus("Affected")).toBe("red");
    expect(toneForStatus("Awaiting evidence")).toBe("amber");
    expect(toneForStatus("Passed")).toBe("green");
    expect(toneForStatus("Required — pending")).toBe("amber");
    expect(toneForStatus("Completed — verified")).toBe("green");
    expect(toneForStatus("Unaffected by this advisory")).toBe("green");
    expect(toneForStatus("Investigating")).toBe("amber");
  });
});
