import { describe, expect, it } from "vitest";
import { recordsForScenario, standardConnections } from "./data";
import { calculateIncidentMetrics, componentsForLifecycle } from "./incident";

describe("incident fixtures and assurance", () => {
  it("preserves the three required component fixtures", () => {
    const components = componentsForLifecycle("reported");
    expect(components.map((component) => component.id)).toEqual(["SIM-01", "SIM-02", "SIM-03"]);
    expect(components[0]).toMatchObject({
      connectionIds: ["CN-001", "CN-002", "CN-006"],
      libraryName: "liboqs",
      installedVersion: "0.9.0",
      originalApplicability: "Affected",
    });
    expect(components[1]).toMatchObject({
      installedVersion: "Version unverified — SBOM pending",
      originalApplicability: "Unknown",
      verificationStatus: "Insufficient evidence",
    });
    expect(components[2]).toMatchObject({
      installedVersion: "0.10.1",
      originalApplicability: "Unaffected",
    });
  });

  it.each([
    ["baseline", "Not assessed"],
    ["reported", "Red"],
    ["partial", "Red"],
    ["verified", "Amber"],
    ["incomplete", "Amber"],
  ] as const)("calculates %s assurance", (lifecycle, assurance) => {
    const components = componentsForLifecycle(lifecycle);
    expect(calculateIncidentMetrics(components, standardConnections, lifecycle).assurance).toBe(
      assurance,
    );
  });

  it("preserves standard distinct component and connection counts", () => {
    const result = calculateIncidentMetrics(
      componentsForLifecycle("reported"),
      standardConnections,
      "reported",
    );
    expect(result).toMatchObject({
      total: 3,
      relevantComponents: 3,
      affected: 1,
      unaffected: 1,
      unknown: 1,
      relevantMlKem: 8,
      potentiallyAffectedConnections: 3,
      furtherAssessmentConnections: 2,
      assessedUnaffectedConnections: 3,
    });
  });

  it("applies affected precedence to overlapping associations", () => {
    const components = componentsForLifecycle("reported");
    components[1].connectionIds.push("CN-001");
    const result = calculateIncidentMetrics(components, standardConnections, "reported");
    expect(result.potentiallyAffectedConnections).toBe(3);
    expect(result.furtherAssessmentConnections).toBe(2);
  });

  it("treats newly relevant ML-KEM connections as unknown", () => {
    const result = calculateIncidentMetrics(
      componentsForLifecycle("verified"),
      recordsForScenario("all-mlkem"),
      "verified",
    );
    expect(result.relevantMlKem).toBe(12);
    expect(result.furtherAssessmentConnections).toBe(6);
    expect(result.assurance).toBe("Amber");
  });

  it("excludes classical-only connections from advisory counts", () => {
    const result = calculateIncidentMetrics(
      componentsForLifecycle("reported"),
      recordsForScenario("all-classical"),
      "reported",
    );
    expect(result.relevantMlKem).toBe(0);
    expect(result.potentiallyAffectedConnections).toBe(0);
    expect(result.assurance).toBe("Not assessed");
  });

  it("does not infer safety from empty or unavailable scope", () => {
    const result = calculateIncidentMetrics(
      componentsForLifecycle("verified"),
      [],
      "verified",
      false,
    );
    expect(result.assurance).toBe("Not assessed");
  });

  it.each(["Failed", "Insufficient evidence"] as const)(
    "keeps assurance Red when verification is %s",
    (verificationStatus) => {
      const components = componentsForLifecycle("verified");
      components[0].verificationStatus = verificationStatus;
      expect(calculateIncidentMetrics(components, standardConnections, "verified").assurance).toBe(
        "Red",
      );
    },
  );

  it("keeps applied patch with incomplete rotation Red", () => {
    const components = componentsForLifecycle("partial");
    expect(components[0]).toMatchObject({ patchStatus: "Applied", rotationStatus: "Planned" });
    expect(calculateIncidentMetrics(components, standardConnections, "partial").assurance).toBe(
      "Red",
    );
  });

  it("keeps completed rotation with pending verification Red", () => {
    const components = componentsForLifecycle("verified");
    components[0].verificationStatus = "Pending";
    expect(calculateIncidentMetrics(components, standardConnections, "verified").assurance).toBe(
      "Red",
    );
  });

  it("supports advisory-specific Green only with complete evidence", () => {
    const components = componentsForLifecycle("verified");
    components[1] = {
      ...components[1],
      originalApplicability: "Unaffected",
      currentAssessment: "Unaffected by this advisory",
      verificationStatus: "Not applicable",
    };
    expect(calculateIncidentMetrics(components, standardConnections, "verified").assurance).toBe(
      "Green",
    );
  });

  it("retains original applicability after remediation", () => {
    expect(componentsForLifecycle("partial")[0].originalApplicability).toBe("Affected");
    expect(componentsForLifecycle("verified")[0].originalApplicability).toBe("Affected");
  });
});
