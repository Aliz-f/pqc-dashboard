import { calculateMetrics, type Connection, type ScenarioId } from "./data";
import {
  calculateIncidentMetrics,
  componentsForLifecycle,
  type IncidentComponent,
  type IncidentLifecycle,
} from "./incident";

export type RiskRating = 1 | 2 | 3;

export type ExecutiveRisk = {
  id: string;
  title: string;
  category: string;
  impact?: RiskRating;
  urgency?: RiskRating;
  likelihood?: RiskRating;
  consequence: string;
  action: string;
};

export type ScoredRisk = ExecutiveRisk & { score: number };

export function isConnectionAssessmentAvailable(scenario: ScenarioId) {
  return !(["empty", "stale", "invalid"] as ScenarioId[]).includes(scenario);
}

export function scoreRisk(risk: ExecutiveRisk): number | null {
  if (risk.impact === undefined || risk.urgency === undefined || risk.likelihood === undefined) {
    return null;
  }
  return risk.impact * risk.urgency * risk.likelihood;
}

export function rankExecutiveRisks(risks: ExecutiveRisk[]) {
  const ranked = risks
    .map((risk) => ({ risk, score: scoreRisk(risk) }))
    .filter((item): item is { risk: ExecutiveRisk; score: number } => item.score !== null)
    .map(({ risk, score }) => ({ ...risk, score }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.impact ?? 0) - (a.impact ?? 0) ||
        (b.urgency ?? 0) - (a.urgency ?? 0) ||
        a.id.localeCompare(b.id),
    );
  return {
    ranked,
    unscored: risks.filter((risk) => scoreRisk(risk) === null),
  };
}

export function deriveExecutiveRisks(
  records: Connection[],
  lifecycle: IncidentLifecycle,
  scenario: ScenarioId,
): ExecutiveRisk[] {
  if (!isConnectionAssessmentAvailable(scenario)) {
    return [
      {
        id: "R-00",
        title: "Connection and incident risk assessment unavailable",
        category: "Evidence quality",
        consequence: "The selected dataset cannot support a reliable risk ranking.",
        action: "Restore a current, valid assessed dataset before drawing a risk conclusion.",
      },
    ];
  }

  const components = componentsForLifecycle(lifecycle);
  const incident = calculateIncidentMetrics(components, records, lifecycle);
  const connectionMetrics = calculateMetrics(records);
  const risks: ExecutiveRisk[] = [];

  if (incident.relevantMlKem > 0) {
    const incidentAssessed = incident.assurance !== "Not assessed";
    risks.push({
      id: "R-01",
      title:
        incident.assurance === "Green"
          ? "Historical implementation exposure requires retention"
          : "Implementation vulnerability and possible historical key exposure",
      category: "Confidentiality exposure",
      impact: 3,
      urgency: incident.assurance === "Red" ? 3 : incident.assurance === "Amber" ? 2 : 1,
      likelihood: incidentAssessed ? 2 : undefined,
      consequence:
        incident.assurance === "Green"
          ? "Current remediation does not prove that historical exposure did not occur."
          : "Protected traffic may require investigation; exploitation is not confirmed.",
      action:
        incident.assurance === "Green"
          ? "Retain evidence and continue advisory monitoring."
          : "Complete applicability, rotation, verification, and residual-risk review.",
    });
  }

  if (connectionMetrics.classical > 0) {
    risks.push({
      id: "R-02",
      title: "Classical fallback and potential HNDL exposure",
      category: "Confidentiality exposure",
      impact: 3,
      urgency: 2,
      likelihood: 2,
      consequence: "Recorded classical-associated traffic may face future decryption risk.",
      action: "Prioritize migration while preserving necessary services.",
    });
  }

  const deadlineConflict = records.some(
    (record) =>
      record.protocol === "Classical" &&
      record.customerScope === "The Organization" &&
      record.expectedReplacementAvailability === "2028",
  );
  if (deadlineConflict) {
    risks.push({
      id: "R-03",
      title: "Proposed customer deadline conflicts with replacement availability",
      category: "Migration readiness",
      impact: 3,
      urgency: 3,
      likelihood: 2,
      consequence:
        "The current plan may not satisfy the proposed 2027 amendment without alternatives.",
      action: "Route customer options through the CIO; do not accept commitments automatically.",
    });
  }

  const continuityConcern = records.some(
    (record) => record.protocol === "Classical" && Boolean(record.monitoringImpactIfDisabled),
  );
  if (continuityConcern) {
    risks.push({
      id: "R-04",
      title: "Service interruption during fallback removal or update",
      category: "Business continuity",
      impact: 3,
      urgency: 2,
      likelihood: 1,
      consequence: "Monitoring or legacy services may be interrupted.",
      action: "Approve tested service windows and rollback plans.",
    });
  }

  return risks;
}

export type AlertState = "New" | "Acknowledged" | "Investigating" | "Resolved";

export type SecurityAlert = {
  id: string;
  title: string;
  severity: string;
  area: string;
  reason: string;
  canResolve: boolean;
  resolutionRequirement: string;
  defaultState: AlertState;
};

export function deriveSecurityAlerts(
  records: Connection[],
  lifecycle: IncidentLifecycle,
  scenario: ScenarioId,
): SecurityAlert[] {
  const components = componentsForLifecycle(lifecycle);
  const scopeAvailable = isConnectionAssessmentAvailable(scenario);
  const metrics = calculateIncidentMetrics(components, records, lifecycle, scopeAvailable);
  const relevantIds = new Set(
    records.filter((record) => record.protocol === "ML-KEM").map((record) => record.id),
  );
  const relevantAffected = components.filter(
    (component) =>
      component.originalApplicability === "Affected" &&
      component.connectionIds.some((id) => relevantIds.has(id)),
  );
  const affectedResolved =
    scopeAvailable &&
    relevantAffected.length > 0 &&
    relevantAffected.every(
      (component) =>
        component.patchStatus === "Applied" &&
        component.rotationStatus === "Completed" &&
        component.verificationStatus === "Passed",
    );
  const alerts: SecurityAlert[] = [];

  if (metrics.relevantMlKem > 0) {
    alerts.push({
      id: "ALT-01",
      title:
        lifecycle === "baseline"
          ? "Implementation vulnerability assessment unavailable"
          : "Critical implementation vulnerability reported",
      severity: metrics.assurance === "Red" ? "Critical" : "High",
      area: "Core Telemetry & Dashboard API Gateway",
      reason: affectedResolved
        ? "Known affected remediation verified; historical exposure remains"
        : lifecycle === "baseline"
          ? "No reliable incident assessment is available"
          : "Assessment and required remediation remain incomplete",
      canResolve: affectedResolved,
      resolutionRequirement:
        "Resolution requires applied patching, completed key rotation, and passed independent verification.",
      defaultState: affectedResolved ? "Resolved" : "New",
    });
  }

  if (metrics.furtherAssessmentConnections > 0) {
    alerts.push({
      id: "ALT-02",
      title: "Unknown vulnerability applicability",
      severity: "High",
      area: "Third-Party Field Concentrator Module and unassessed connections",
      reason: "Vendor SBOM, installed version, or applicability evidence is missing",
      canResolve: false,
      resolutionRequirement: "Obtain and assess the missing dependency and SBOM evidence.",
      defaultState: "New",
    });
  }

  if (
    records.some(
      (record) =>
        record.protocol === "Classical" &&
        record.customerScope === "The Organization" &&
        record.expectedReplacementAvailability === "2028",
    )
  ) {
    alerts.push({
      id: "ALT-03",
      title: "Customer deadline risk",
      severity: "High",
      area: "Legacy field devices",
      reason: "Proposed 2027 target precedes expected 2028 replacement availability",
      canResolve: false,
      resolutionRequirement: "Document an approved and technically validated migration path.",
      defaultState: "New",
    });
  }

  if (
    records.some(
      (record) => record.protocol === "Classical" && Boolean(record.monitoringImpactIfDisabled),
    )
  ) {
    alerts.push({
      id: "ALT-04",
      title: "Service continuity concern",
      severity: "Medium",
      area: "Legacy monitoring",
      reason: "Disabling fallback may interrupt monitored services",
      canResolve: false,
      resolutionRequirement: "Validate continuity controls and an approved service transition.",
      defaultState: "New",
    });
  }

  alerts.push(
    {
      id: "DWN-01",
      title: "Unexpected protocol change",
      severity: "High",
      area: "CN-007",
      reason: "Synthetic downgrade with unknown cause; suspicious, not a confirmed attack",
      canResolve: true,
      resolutionRequirement: "Complete the simulated investigation.",
      defaultState: "New",
    },
    {
      id: "DWN-02",
      title: "Expected documented fallback",
      severity: "Medium",
      area: "CN-003",
      reason: "Legacy dependency is documented; not automatically malicious",
      canResolve: true,
      resolutionRequirement: "Confirm the documented exception remains valid.",
      defaultState: "New",
    },
  );

  return alerts;
}

export function normalizeAlertState(alert: SecurityAlert, requested: AlertState): AlertState {
  return requested === "Resolved" && !alert.canResolve ? "Investigating" : requested;
}

export type MilestoneStatus =
  | "Unknown"
  | "In progress"
  | "Awaiting evidence"
  | "Blocked"
  | "Completed"
  | "At risk"
  | "Not applicable";

export type Milestone = {
  name: string;
  owner: string;
  date: string;
  dependency: string;
  status: MilestoneStatus;
  nextAction: string;
};

function remediationStatus(component: IncidentComponent | undefined, field: "patch" | "rotation") {
  if (!component || component.currentAssessment === "Not assessed") return "Unknown" as const;
  if (field === "patch") {
    if (component.patchStatus === "Applied") return "Completed" as const;
    if (component.patchStatus === "Blocked") return "Blocked" as const;
    if (component.patchStatus === "Unknown") return "Awaiting evidence" as const;
    return "In progress" as const;
  }
  if (component.rotationStatus === "Completed") return "Completed" as const;
  if (component.rotationStatus === "Unknown") return "Awaiting evidence" as const;
  return "In progress" as const;
}

export function deriveMilestones(records: Connection[], lifecycle: IncidentLifecycle): Milestone[] {
  const components = componentsForLifecycle(lifecycle);
  const sim01 = components.find((component) => component.id === "SIM-01");
  const unresolved = components.filter(
    (component) => component.originalApplicability === "Unknown",
  );
  const overallAssessmentStatus: MilestoneStatus =
    lifecycle === "baseline"
      ? "Unknown"
      : unresolved.length > 0
        ? "Awaiting evidence"
        : "Completed";
  const knownAssessmentStatus: MilestoneStatus =
    !sim01 || sim01.currentAssessment === "Not assessed"
      ? "Unknown"
      : sim01.originalApplicability === "Affected"
        ? "Completed"
        : "Awaiting evidence";
  const verificationStatus: MilestoneStatus =
    !sim01 || sim01.currentAssessment === "Not assessed"
      ? "Unknown"
      : sim01.verificationStatus === "Passed"
        ? "Completed"
        : sim01.verificationStatus === "Failed"
          ? "Blocked"
          : sim01.verificationStatus === "Insufficient evidence"
            ? "Awaiting evidence"
            : "In progress";
  const remainingClassical = records.some((record) => record.protocol === "Classical");
  const replacementConflict = records.some(
    (record) =>
      record.protocol === "Classical" && record.expectedReplacementAvailability === "2028",
  );

  return [
    {
      name: "Overall vulnerability applicability assessment",
      owner: "Security Officer",
      date: "Target date not provided",
      dependency: "Complete dependency inventory and vendor evidence",
      status: overallAssessmentStatus,
      nextAction:
        unresolved.length > 0
          ? "Obtain evidence for unresolved components"
          : "Retain the completed assessment evidence",
    },
    {
      name: "SIM-01 known-component assessment",
      owner: "Security Officer",
      date: "19 November 2026 · synthetic",
      dependency: "Affected-build evidence",
      status: knownAssessmentStatus,
      nextAction: "Preserve original applicability and assessment rationale",
    },
    {
      name: "SIM-01 library update",
      owner: "Migration Project Manager",
      date: "Target date not provided",
      dependency: "Approved service window",
      status: remediationStatus(sim01, "patch"),
      nextAction: sim01?.nextAction ?? "Confirm the affected component",
    },
    {
      name: "SIM-01 scoped key rotation",
      owner: "Security Officer",
      date: "Target date not provided",
      dependency: "Defined key scope",
      status: remediationStatus(sim01, "rotation"),
      nextAction:
        sim01?.rotationStatus === "Completed"
          ? "Retain rotation evidence"
          : "Complete scoped rotation",
    },
    {
      name: "SIM-01 independent remediation verification",
      owner: "Security Officer",
      date: "Target date not provided",
      dependency: "Patch and key-rotation evidence",
      status: verificationStatus,
      nextAction:
        sim01?.verificationStatus === "Passed"
          ? "Retain verification evidence"
          : sim01?.verificationStatus === "Failed"
            ? "Correct the failure and reassess"
            : "Collect and review independent evidence",
    },
    {
      name: "SIM-02 vendor evidence investigation",
      owner: "Security + Engineering",
      date: "Target date not provided",
      dependency: "Vendor SBOM and installed version",
      status:
        lifecycle === "baseline"
          ? "Unknown"
          : unresolved.some((component) => component.id === "SIM-02")
            ? "Awaiting evidence"
            : "Completed",
      nextAction: "Obtain and assess the vendor dependency inventory",
    },
    {
      name: "Remaining PQC migration",
      owner: "Migration Project Manager",
      date: "Proposed customer target: 31 Dec 2027",
      dependency: "Legacy compatibility",
      status: remainingClassical ? "In progress" : "Completed",
      nextAction: remainingClassical
        ? "Plan supported migration paths"
        : "Retain migration evidence",
    },
    {
      name: "Certified legacy hardware replacement",
      owner: "Migration Project Manager",
      date: "Expected availability: 2028",
      dependency: "Vendor certification",
      status: replacementConflict ? "At risk" : "Not applicable",
      nextAction: replacementConflict
        ? "Escalate the 2027/2028 schedule conflict"
        : "No current replacement dependency is represented",
    },
  ];
}
