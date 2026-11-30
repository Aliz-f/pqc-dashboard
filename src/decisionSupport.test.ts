import { describe, expect, it } from "vitest";
import { recordsForScenario, standardConnections } from "./data";
import {
  deriveExecutiveRisks,
  deriveMilestones,
  deriveSecurityAlerts,
  normalizeAlertState,
  rankExecutiveRisks,
  scoreRisk,
  type ExecutiveRisk,
} from "./decisionSupport";
import { componentsForLifecycle, workClassification } from "./incident";

describe("executive risk ranking", () => {
  it("multiplies risk inputs and applies deterministic tie-breaking", () => {
    const risks: ExecutiveRisk[] = [
      {
        id: "R-03",
        title: "C",
        category: "Test",
        impact: 3,
        urgency: 2,
        likelihood: 2,
        consequence: "",
        action: "",
      },
      {
        id: "R-02",
        title: "B",
        category: "Test",
        impact: 3,
        urgency: 2,
        likelihood: 2,
        consequence: "",
        action: "",
      },
      {
        id: "R-01",
        title: "A",
        category: "Test",
        impact: 2,
        urgency: 3,
        likelihood: 2,
        consequence: "",
        action: "",
      },
    ];
    expect(scoreRisk(risks[0])).toBe(12);
    expect(rankExecutiveRisks(risks).ranked.map((risk) => risk.id)).toEqual([
      "R-02",
      "R-03",
      "R-01",
    ]);
  });

  it("keeps missing inputs unscored", () => {
    const risks = deriveExecutiveRisks(standardConnections, "baseline", "standard");
    expect(rankExecutiveRisks(risks).unscored.map((risk) => risk.id)).toContain("R-01");
  });

  it("removes irrelevant classical and dependency risks for all-ML-KEM", () => {
    const ids = deriveExecutiveRisks(recordsForScenario("all-mlkem"), "reported", "all-mlkem").map(
      (risk) => risk.id,
    );
    expect(ids).not.toContain("R-02");
    expect(ids).not.toContain("R-03");
    expect(ids).not.toContain("R-04");
  });

  it("returns an unscored evidence risk for invalid data", () => {
    const risks = deriveExecutiveRisks(standardConnections, "reported", "invalid");
    expect(risks).toHaveLength(1);
    expect(scoreRisk(risks[0])).toBeNull();
  });
});

describe("milestones, alerts, and work classification", () => {
  it("keeps overall applicability awaiting evidence after known remediation", () => {
    const milestones = deriveMilestones(standardConnections, "verified");
    expect(milestones[0].status).toBe("Awaiting evidence");
    expect(milestones.find((item) => item.name.includes("independent"))?.status).toBe("Completed");
    expect(milestones.find((item) => item.name.includes("SIM-02"))?.status).toBe(
      "Awaiting evidence",
    );
  });

  it("classifies failed and insufficient verification accurately", () => {
    const failed = componentsForLifecycle("verified")[0];
    failed.verificationStatus = "Failed";
    expect(workClassification(failed)).toMatchObject({ label: "Actionable now" });
    expect(workClassification(failed).reason).toContain("failed");
    failed.verificationStatus = "Insufficient evidence";
    expect(workClassification(failed)).toMatchObject({ label: "Needs assessment" });
    expect(workClassification(failed).reason).toContain("insufficient");
  });

  it("does not count unaffected components as completed remediation", () => {
    expect(workClassification(componentsForLifecycle("reported")[2]).label).toBe("Not applicable");
  });

  it("prevents unsupported alert resolution", () => {
    const alerts = deriveSecurityAlerts(standardConnections, "verified", "standard");
    const unknown = alerts.find((alert) => alert.id === "ALT-02")!;
    expect(unknown.canResolve).toBe(false);
    expect(normalizeAlertState(unknown, "Resolved")).toBe("Investigating");
  });

  it("allows only verified known-component remediation to resolve ALT-01", () => {
    const reported = deriveSecurityAlerts(standardConnections, "reported", "standard").find(
      (alert) => alert.id === "ALT-01",
    )!;
    const verified = deriveSecurityAlerts(standardConnections, "verified", "standard").find(
      (alert) => alert.id === "ALT-01",
    )!;
    expect(reported.canResolve).toBe(false);
    expect(verified.canResolve).toBe(true);
    expect(verified.defaultState).toBe("Resolved");
  });
});
