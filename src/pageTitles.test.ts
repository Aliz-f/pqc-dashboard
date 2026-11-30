import { describe, expect, it } from "vitest";
import { PAGE_TITLES } from "./pageTitles";

describe("canonical dashboard page titles", () => {
  it("defines one unique Title Case label for every view", () => {
    expect(Object.keys(PAGE_TITLES)).toHaveLength(10);
    expect(new Set(Object.values(PAGE_TITLES)).size).toBe(10);
    expect(PAGE_TITLES).toEqual({
      overview: "Executive Overview",
      connections: "Connections",
      vulnerability: "Vulnerability & Remediation",
      migration: "Migration Coverage",
      blockers: "Migration Blockers",
      exceptions: "Migration Exceptions",
      "customer-report": "Customer PQC Readiness Report",
      alerts: "Security Alerts",
      guide: "Prototype Guide",
      system: "System Information",
    });
  });
});
