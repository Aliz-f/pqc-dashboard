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
    const details = {
      scope: "test scope",
      evidence: "test evidence",
      owner: "test owner",
      mitigationOptions: "test mitigation",
      dependencies: "test dependency",
      remediationEffort: "Not provided",
    };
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
        ...details,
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
        ...details,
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
        ...details,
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

  it("requires applicability assessment before recommending remediation", () => {
    for (const lifecycle of ["baseline", "incomplete"] as const) {
      const risk = deriveExecutiveRisks(standardConnections, lifecycle, "standard").find(
        (item) => item.id === "R-01",
      )!;
      expect(risk.action).toContain("Establish applicability");
      expect(scoreRisk(risk)).toBeNull();
    }
  });

  it("does not recommend completed patching or rotation after verified remediation", () => {
    const risk = deriveExecutiveRisks(standardConnections, "verified", "standard").find(
      (item) => item.id === "R-01",
    )!;
    expect(risk.action).toContain("vendor SBOM");
    expect(risk.action).not.toContain("Complete required scoped key rotation");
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

  it("shows downgrade alerts only when their current connection record is in scope", () => {
    const alerts = deriveSecurityAlerts(recordsForScenario("all-mlkem"), "reported", "all-mlkem");
    const event = alerts.find((alert) => alert.id === "DWN-01");
    expect(event).toMatchObject({
      historical: true,
      canResolve: false,
      event: { previousProtocol: "ML-KEM", currentProtocol: "Classical" },
    });
    expect(alerts.map((alert) => alert.id)).not.toContain("DWN-02");
    const stale = deriveSecurityAlerts(standardConnections, "reported", "stale");
    expect(stale.map((alert) => alert.id)).not.toContain("DWN-01");
  });

  it("marks milestones unavailable or not applicable outside the current scope", () => {
    const empty = deriveMilestones([], "verified", "empty");
    expect(empty.find((item) => item.name === "Remaining PQC migration")?.status).toBe("Unknown");
    expect(empty.find((item) => item.name === "SIM-01 library update")?.status).toBe(
      "Not applicable",
    );
  });

  it("derives alerts and milestones across every supported scenario and lifecycle", () => {
    const scenarios = [
      "standard",
      "empty",
      "all-mlkem",
      "all-classical",
      "stale",
      "invalid",
      "critical",
    ] as const;
    const lifecycles = ["baseline", "reported", "partial", "verified", "incomplete"] as const;
    for (const scenario of scenarios) {
      for (const lifecycle of lifecycles) {
        const records = recordsForScenario(scenario);
        const alerts = deriveSecurityAlerts(records, lifecycle, scenario);
        const milestones = deriveMilestones(records, lifecycle, scenario);
        expect(milestones).toHaveLength(8);
        if (scenario === "empty" || scenario === "stale" || scenario === "invalid") {
          expect(alerts.map((alert) => alert.id)).toEqual(["ALT-00"]);
          expect(milestones.find((item) => item.name === "Remaining PQC migration")?.status).toBe(
            "Unknown",
          );
          expect(milestones.find((item) => item.name.includes("hardware replacement"))?.status).toBe(
            "Unknown",
          );
        }
        if (scenario === "all-classical") {
          expect(alerts.some((alert) => alert.id === "ALT-01")).toBe(false);
          expect(milestones[0].status).toBe("Unknown");
        }
        if (scenario === "all-mlkem" && lifecycle !== "baseline") {
          expect(milestones[0].status).toBe("Awaiting evidence");
        }
      }
    }
  });
});
