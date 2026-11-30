import { describe, expect, it } from "vitest";
import { renderCustomerReport } from "./generate-customer-report.mjs";

describe("standalone customer report", () => {
  it("includes the standard snapshot, exposure by class and pending amendment", () => {
    const html = renderCustomerReport();
    for (const value of [
      "40 GB of 100 GB (40.0%)",
      "20 GB of 200 GB (10.0%)",
      "31 December 2027",
      "31 December 2030",
      "Contract amendment pending",
      "requires CIO review",
    ]) {
      expect(html).toContain(value);
    }
  });

  it("does not distribute internal records or the application bundle", () => {
    const html = renderCustomerReport();
    expect(html).not.toMatch(/SIM-0[123]|SCEN-MLKEM|CVE-2024-36405|Vendor-PQC-SDK|liboqs/i);
    expect(html).not.toMatch(/key rotation|internal remediation|organizational risk ranking/i);
    expect(html).not.toMatch(/<script\b/i);
  });
});
