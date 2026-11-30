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
  scope: string;
  evidence: string;
  owner: string;
  mitigationOptions: string;
  dependencies: string;
  remediationEffort: string;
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
        scope: "Selected connection dataset",
        evidence: "Unavailable, stale, or invalid input",
        owner: "Security Officer",
        mitigationOptions: "Restore and validate the current dataset.",
        dependencies: "Current connection assessment",
        remediationEffort: "Not provided",
      },
    ];
  }

  const components = componentsForLifecycle(lifecycle);
  const incident = calculateIncidentMetrics(components, records, lifecycle, true);
  const connectionMetrics = calculateMetrics(records);
  const risks: ExecutiveRisk[] = [];

  const knownAffected = components.find(
    (component) =>
      component.id === "SIM-01" &&
      component.connectionIds.some((id) =>
        records.some((record) => record.id === id && record.protocol === "ML-KEM"),
      ),
  );
  if (incident.relevantMlKem > 0 && knownAffected) {
    const incidentAssessed = knownAffected.originalApplicability === "Affected";
    const remediationComplete =
      knownAffected.patchStatus === "Applied" &&
      knownAffected.rotationStatus === "Completed" &&
      knownAffected.verificationStatus === "Passed";
    const action =
      knownAffected.originalApplicability === "Unknown"
        ? "Establish applicability using library versions, build conditions, and vendor evidence before deciding whether remediation is required."
        : knownAffected.originalApplicability === "Unaffected"
          ? "Retain assessment evidence and continue advisory monitoring."
          : remediationComplete
            ? "Obtain SIM-02 vendor SBOM evidence, assess other unknown connections, retain SIM-01 remediation evidence, and continue advisory monitoring."
            : knownAffected.patchStatus !== "Applied"
              ? "Plan the required library update, confirm service continuity and prerequisites, then plan scoped key rotation and verification."
              : knownAffected.rotationStatus !== "Completed"
                ? "Complete required scoped key rotation and obtain independent verification; the library update is already applied."
                : knownAffected.verificationStatus === "Failed"
                  ? "Correct the verification failure and reassess remediation evidence."
                  : "Obtain independent verification evidence; patching and key rotation are already complete.";
    risks.push({
      id: "R-01",
      title:
        knownAffected.originalApplicability === "Unknown"
          ? "Implementation applicability requires assessment"
          : remediationComplete
            ? "Residual applicability and historical exposure"
            : "Implementation vulnerability and possible historical key exposure",
      category: "Confidentiality exposure",
      impact: 3,
      urgency: incident.assurance === "Red" ? 3 : incident.assurance === "Amber" ? 2 : 1,
      likelihood: incidentAssessed ? 2 : undefined,
      consequence: remediationComplete
        ? "Current remediation does not prove that historical exposure did not occur."
        : "Protected traffic may require investigation; exploitation is not confirmed.",
      action,
      scope: `${incident.potentiallyAffectedConnections} known affected and ${incident.furtherAssessmentConnections} unknown relevant ML-KEM connection(s)`,
      evidence: knownAffected.evidenceReference,
      owner: knownAffected.owner,
      mitigationOptions: action,
      dependencies: knownAffected.dependencies,
      remediationEffort: "Not provided",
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
      scope: `${connectionMetrics.classical} classical connection(s) in the selected dataset`,
      evidence: "Synthetic connection and customer traffic records",
      owner: "Migration Project Manager",
      mitigationOptions:
        "Assess supported migration paths and retain required continuity controls.",
      dependencies: "Legacy compatibility and service continuity assessment",
      remediationEffort: "Not provided",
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
      scope: "Customer-scoped legacy connection with expected 2028 replacement availability",
      evidence: "Synthetic migration blocker record",
      owner: "Migration Project Manager",
      mitigationOptions: "Assess workarounds, alternative routing, and schedule escalation.",
      dependencies: "Vendor certification and customer amendment decision",
      remediationEffort: "Not provided",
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
      scope: "Classical fallback connections with recorded continuity impact",
      evidence: "Synthetic fallback exception records",
      owner: "Security Officer + Migration Project Manager",
      mitigationOptions: "Use tested service windows, rollback plans, and staged migration.",
      dependencies: "Operational continuity validation",
      remediationEffort: "Not provided",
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
  historical?: boolean;
  event?: {
    connectionId: string;
    previousProtocol: "ML-KEM" | "Classical";
    currentProtocol: "ML-KEM" | "Classical";
    eventTime: string;
    classification: "Expected" | "Unexpected";
    reason: string;
  };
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

  if (!scopeAvailable) {
    return [
      {
        id: "ALT-00",
        title: "Current assessment unavailable",
        severity: "Unknown",
        area: "Selected connection dataset",
        reason: "Empty, stale, or invalid connection data cannot establish current incident or migration conditions.",
        canResolve: false,
        resolutionRequirement: "Restore and validate a current connection assessment.",
        defaultState: "New",
      },
    ];
  }

  if (metrics.relevantMlKem > 0) {
    alerts.push({
      id: "ALT-01",
      title:
        lifecycle === "baseline"
          ? "Implementation vulnerability assessment unavailable"
          : affectedResolved
            ? "Known component remediation verified"
            : "Critical implementation vulnerability reported",
      severity: affectedResolved ? "Informational" : metrics.assurance === "Red" ? "Critical" : "High",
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

  const currentById = new Map(records.map((record) => [record.id, record]));
  const eventScopeAvailable = scopeAvailable && scenario !== "stale";
  const cn007 = currentById.get("CN-007");
  if (cn007 && eventScopeAvailable && lifecycle !== "baseline") {
    alerts.push({
      id: "DWN-01",
      title: "Historical unexpected protocol change",
      severity: "High",
      area: "CN-007",
      reason: "Separate synthetic event: ML-KEM changed to classical on 19 November; not a current snapshot observation or a confirmed attack.",
      historical: true,
      canResolve: false,
      resolutionRequirement:
        "Unknown cause requires recorded investigation evidence; acknowledgment alone cannot resolve it.",
      defaultState: "New",
      event: {
        connectionId: "CN-007",
        previousProtocol: "ML-KEM",
        currentProtocol: "Classical",
        eventTime: "19 November 2026 · synthetic",
        classification: "Unexpected",
        reason: "Unknown",
      },
    });
  }
  const cn003 = currentById.get("CN-003");
  if (cn003 && eventScopeAvailable && cn003.protocol === "Classical" && cn003.fallbackReason) {
    alerts.push({
      id: "DWN-02",
      title: "Expected documented fallback",
      severity: "Medium",
      area: "CN-003",
      reason: "Legacy dependency is documented in the historical snapshot; not a downgrade attack.",
      historical: true,
      canResolve: false,
      resolutionRequirement: "Confirm the documented exception remains valid.",
      defaultState: "New",
      event: {
        connectionId: "CN-003",
        previousProtocol: "Classical",
        currentProtocol: "Classical",
        eventTime: "14 June 2025 · synthetic snapshot",
        classification: "Expected",
        reason: cn003.fallbackReason,
      },
    });
  }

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

export function deriveMilestones(
  records: Connection[],
  lifecycle: IncidentLifecycle,
  scenario: ScenarioId = "standard",
): Milestone[] {
  const components = componentsForLifecycle(lifecycle);
  const scopeAvailable = isConnectionAssessmentAvailable(scenario);
  const relevantIds = new Set(
    records.filter((record) => record.protocol === "ML-KEM").map((record) => record.id),
  );
  const relevantComponents = components.filter((component) =>
    component.connectionIds.some((id) => relevantIds.has(id)),
  );
  const hasRelevantScope = scopeAvailable && relevantIds.size > 0;
  const sim01 = components.find((component) => component.id === "SIM-01");
  const relevantSim01 =
    hasRelevantScope && sim01?.connectionIds.some((id) => relevantIds.has(id)) ? sim01 : undefined;
  const unresolved = relevantComponents.filter(
    (component) => component.originalApplicability === "Unknown",
  );
  const incidentMetrics = calculateIncidentMetrics(components, records, lifecycle, scopeAvailable);
  const overallAssessmentStatus: MilestoneStatus =
    !hasRelevantScope || lifecycle === "baseline"
      ? "Unknown"
      : unresolved.length > 0 || incidentMetrics.furtherAssessmentConnections > 0
        ? "Awaiting evidence"
        : "Completed";
  const knownAssessmentStatus: MilestoneStatus =
    !relevantSim01 || relevantSim01.currentAssessment === "Not assessed"
      ? "Unknown"
      : relevantSim01.originalApplicability === "Affected"
        ? "Completed"
        : "Awaiting evidence";
  const verificationStatus: MilestoneStatus =
    !relevantSim01 || relevantSim01.currentAssessment === "Not assessed"
      ? "Unknown"
      : relevantSim01.verificationStatus === "Passed"
        ? "Completed"
        : relevantSim01.verificationStatus === "Failed"
          ? "Blocked"
          : relevantSim01.verificationStatus === "Insufficient evidence"
            ? "Awaiting evidence"
            : "In progress";
  const remainingClassical =
    scopeAvailable && records.some((record) => record.protocol === "Classical");
  const replacementConflict =
    scopeAvailable &&
    records.some(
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
        !hasRelevantScope || lifecycle === "baseline"
          ? "Establish a current relevant applicability assessment"
          : incidentMetrics.furtherAssessmentConnections > 0 || unresolved.length > 0
            ? "Obtain evidence for unresolved components and unassessed connections"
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
      status: hasRelevantScope ? remediationStatus(relevantSim01, "patch") : "Not applicable",
      nextAction: hasRelevantScope
        ? (relevantSim01?.nextAction ?? "Confirm the affected component")
        : "Historical remediation is outside the selected ML-KEM scope",
    },
    {
      name: "SIM-01 scoped key rotation",
      owner: "Security Officer",
      date: "Target date not provided",
      dependency: "Defined key scope",
      status: hasRelevantScope ? remediationStatus(relevantSim01, "rotation") : "Not applicable",
      nextAction: !hasRelevantScope
        ? "Historical remediation is outside the selected ML-KEM scope"
        : relevantSim01?.rotationStatus === "Completed"
          ? "Retain rotation evidence"
          : "Complete scoped rotation",
    },
    {
      name: "SIM-01 independent remediation verification",
      owner: "Security Officer",
      date: "Target date not provided",
      dependency: "Patch and key-rotation evidence",
      status: verificationStatus,
      nextAction: !hasRelevantScope
        ? "Historical remediation is outside the selected ML-KEM scope"
        : relevantSim01?.verificationStatus === "Passed"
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
        !hasRelevantScope || lifecycle === "baseline"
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
      status: !scopeAvailable
        ? "Unknown"
        : remainingClassical
          ? "In progress"
          : records.length === 0
            ? "Unknown"
            : "Completed",
      nextAction: !scopeAvailable
        ? "Restore a current valid connection assessment"
        : remainingClassical
          ? "Plan supported migration paths"
          : "Retain migration evidence",
    },
    {
      name: "Certified legacy hardware replacement",
      owner: "Migration Project Manager",
      date: "Expected availability: 2028",
      dependency: "Vendor certification",
      status: !scopeAvailable ? "Unknown" : replacementConflict ? "At risk" : "Not applicable",
      nextAction: !scopeAvailable
        ? "Restore a current valid connection assessment"
        : replacementConflict
          ? "Review the documented replacement dependency and escalate customer conflicts"
          : "No current replacement dependency is represented",
    },
  ];
}
