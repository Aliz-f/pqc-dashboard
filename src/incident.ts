import type { Connection } from "./data";

export const INCIDENT_DATASET_VERSION = "3.1";

export type IncidentLifecycle = "baseline" | "reported" | "partial" | "verified" | "incomplete";
export type Applicability = "Affected" | "Unaffected" | "Unknown";
export type PatchStatus =
  | "Not started"
  | "Planned"
  | "Applied"
  | "Blocked"
  | "Not applicable"
  | "Unknown";
export type RotationStatus =
  | "Required — pending"
  | "Planned"
  | "Completed"
  | "Not applicable"
  | "Unknown";
export type VerificationStatus =
  | "Pending"
  | "Passed"
  | "Failed"
  | "Insufficient evidence"
  | "Not applicable";
export type Assurance = "Red" | "Amber" | "Green" | "Not assessed";

export type IncidentComponent = {
  id: string;
  connectionIds: string[];
  service: string;
  advisoryReference: string;
  libraryName: string;
  installedVersion: string;
  targetVersion: string;
  conditions: string;
  originalApplicability: Applicability;
  currentAssessment: string;
  severity: "Critical" | "High" | "Medium" | "Unknown";
  potentialKeyExposure: string;
  patchStatus: PatchStatus;
  rotationStatus: RotationStatus;
  verificationStatus: VerificationStatus;
  assessmentDate: string;
  evidenceReference: string;
  owner: string;
  dependencies: string;
  blockers: string;
  continuity: string;
  rollback: string;
  nextAction: string;
};

export const incidentLifecycles: {
  id: IncidentLifecycle;
  name: string;
  shortName: string;
}[] = [
  { id: "baseline", name: "A · Original baseline", shortName: "Baseline" },
  { id: "reported", name: "B · Reported · 19 Nov 2026", shortName: "Reported" },
  { id: "partial", name: "C · Partial remediation · 25 Nov 2026", shortName: "Partial" },
  { id: "verified", name: "D · Verified with residual risk · 30 Nov 2026", shortName: "Verified" },
  { id: "incomplete", name: "E · Incomplete evidence", shortName: "Incomplete" },
];

const reportedFixture: IncidentComponent[] = [
  {
    id: "SIM-01",
    connectionIds: ["CN-001", "CN-002", "CN-006"],
    service: "Core Telemetry & Dashboard API Gateway",
    advisoryReference: "SCEN-MLKEM-2026-01 · CVE-2024-36405",
    libraryName: "liboqs",
    installedVersion: "0.9.0",
    targetVersion: "0.10.1",
    conditions:
      "Affected Kyber reference implementation and compiler/build conditions are assumed to apply in this synthetic fixture.",
    originalApplicability: "Affected",
    currentAssessment: "Vulnerable to this advisory",
    severity: "Critical",
    potentialKeyExposure: "Potential; secret-key theft is not confirmed",
    patchStatus: "Not started",
    rotationStatus: "Required — pending",
    verificationStatus: "Pending",
    assessmentDate: "19 November 2026 · synthetic demonstration",
    evidenceReference: "SCEN-MLKEM-2026-01 synthetic assessment",
    owner: "Security Officer",
    dependencies: "Approved service window and rollback plan",
    blockers: "Service window and change approval required",
    continuity: "Gateway restart may interrupt monitored services",
    rollback:
      "Restore prior build only if compatibility fails; this would restore advisory exposure",
    nextAction: "Update to liboqs 0.10.1, rotate scoped long-term keys, then verify independently",
  },
  {
    id: "SIM-02",
    connectionIds: ["CN-004", "CN-007"],
    service: "Third-Party Field Concentrator Module",
    advisoryReference: "SCEN-MLKEM-2026-01",
    libraryName: "Vendor-PQC-SDK",
    installedVersion: "Version unverified — SBOM pending",
    targetVersion: "Unknown",
    conditions:
      "Vendor dependency and build information are insufficient to compare with the selected advisory.",
    originalApplicability: "Unknown",
    currentAssessment: "Unknown — assessment required",
    severity: "Unknown",
    potentialKeyExposure: "Unknown",
    patchStatus: "Unknown",
    rotationStatus: "Unknown",
    verificationStatus: "Insufficient evidence",
    assessmentDate: "Not provided",
    evidenceReference: "Not provided",
    owner: "Security Officer + Engineering",
    dependencies: "Vendor software bill of materials",
    blockers: "Vendor software bill of materials (SBOM) pending",
    continuity: "Not assessed",
    rollback: "Not assessed",
    nextAction:
      "Obtain and review the vendor dependency inventory and confirm the installed library version and vulnerability applicability",
  },
  {
    id: "SIM-03",
    connectionIds: ["CN-009", "CN-010", "CN-012"],
    service: "Customer Portal Edge Proxy",
    advisoryReference: "SCEN-MLKEM-2026-01 · CVE-2024-36405",
    libraryName: "liboqs",
    installedVersion: "0.10.1",
    targetVersion: "0.10.1",
    conditions:
      "The installed version is outside the affected range for this selected advisory in the synthetic assessment.",
    originalApplicability: "Unaffected",
    currentAssessment: "Unaffected by this advisory",
    severity: "Medium",
    potentialKeyExposure: "Not indicated",
    patchStatus: "Not applicable",
    rotationStatus: "Not applicable",
    verificationStatus: "Not applicable",
    assessmentDate: "19 November 2026 · synthetic demonstration",
    evidenceReference: "SCEN-MLKEM-2026-01 version comparison",
    owner: "Security Officer",
    dependencies: "None recorded",
    blockers: "None recorded",
    continuity: "No change proposed",
    rollback: "Not applicable",
    nextAction:
      "Retain advisory-specific assessment evidence and continue monitoring for other vulnerabilities",
  },
];

export function componentsForLifecycle(lifecycle: IncidentLifecycle): IncidentComponent[] {
  const records = reportedFixture.map((record) => ({
    ...record,
    connectionIds: [...record.connectionIds],
  }));
  if (lifecycle === "baseline") {
    return records.map((record) => ({
      ...record,
      originalApplicability: "Unknown",
      currentAssessment: "Not assessed",
      potentialKeyExposure: "Unknown",
      patchStatus: "Unknown",
      rotationStatus: "Unknown",
      verificationStatus: "Insufficient evidence",
      assessmentDate: "Not provided",
      evidenceReference: "Not provided",
      nextAction: "Establish applicability before drawing a security conclusion",
    }));
  }
  if (lifecycle === "partial") {
    return records.map((record) =>
      record.id === "SIM-01"
        ? {
            ...record,
            installedVersion: "0.10.1",
            currentAssessment: "Advisory addressed — remediation pending",
            patchStatus: "Applied",
            rotationStatus: "Planned",
            verificationStatus: "Pending",
            assessmentDate: "25 November 2026 · synthetic demonstration",
            blockers: "Required key rotation and independent verification remain outstanding",
            nextAction: "Rotate scoped long-term keys, then verify remediation independently",
          }
        : record,
    );
  }
  if (lifecycle === "verified") {
    return records.map((record) =>
      record.id === "SIM-01"
        ? {
            ...record,
            installedVersion: "0.10.1",
            currentAssessment: "Remediation verified",
            patchStatus: "Applied",
            rotationStatus: "Completed",
            verificationStatus: "Passed",
            assessmentDate: "30 November 2026 · synthetic demonstration",
            blockers: "None for known affected component",
            nextAction:
              "Record residual historical exposure and continue assessment of unknown components",
          }
        : record,
    );
  }
  if (lifecycle === "incomplete") {
    return records.map((record) => ({
      ...record,
      originalApplicability: "Unknown",
      currentAssessment: "Insufficient evidence",
      potentialKeyExposure: "Unknown",
      installedVersion:
        record.id === "SIM-02" ? "Version unverified — SBOM pending" : "Version unverified",
      targetVersion: "Unknown",
      patchStatus: "Unknown",
      rotationStatus: "Unknown",
      verificationStatus: "Insufficient evidence",
      assessmentDate: "Not provided",
      evidenceReference: "Not provided",
      blockers: "Library and advisory evidence incomplete",
      nextAction: "Collect inventory and advisory evidence before selecting remediation",
    }));
  }
  return records;
}

export function calculateIncidentMetrics(
  components: IncidentComponent[],
  connections: Connection[],
  lifecycle: IncidentLifecycle,
  scopeAvailable = true,
) {
  const relevantIds = new Set(
    connections.filter((item) => item.protocol === "ML-KEM").map((item) => item.id),
  );
  const relevantComponents = components.filter((component) =>
    component.connectionIds.some((id) => relevantIds.has(id)),
  );
  const assessed = relevantComponents.filter((item) => item.currentAssessment !== "Not assessed");
  const affected = assessed.filter((item) => item.originalApplicability === "Affected");
  const unaffected = assessed.filter((item) => item.originalApplicability === "Unaffected");
  const unknown = assessed.filter((item) => item.originalApplicability === "Unknown");
  const idsFor = (applicability: Applicability) =>
    new Set(
      assessed
        .filter((item) => item.originalApplicability === applicability)
        .flatMap((item) => item.connectionIds)
        .filter((id) => relevantIds.has(id)),
    );
  const affectedIds = idsFor("Affected");
  const unknownIds = idsFor("Unknown");
  const unaffectedIds = idsFor("Unaffected");
  affectedIds.forEach((id) => {
    unknownIds.delete(id);
    unaffectedIds.delete(id);
  });
  unknownIds.forEach((id) => unaffectedIds.delete(id));
  const incidentAssociatedIds = new Set(
    components.flatMap((item) => item.connectionIds).filter((id) => relevantIds.has(id)),
  );
  const represented = new Set([...affectedIds, ...unknownIds, ...unaffectedIds]);
  relevantIds.forEach((id) => {
    if (!represented.has(id)) unknownIds.add(id);
  });
  const outstandingActions = affected.reduce((count, item) => {
    return (
      count +
      (item.patchStatus !== "Applied" ? 1 : 0) +
      (item.rotationStatus !== "Completed" ? 1 : 0) +
      (item.verificationStatus !== "Passed" ? 1 : 0)
    );
  }, 0);
  const assurance: Assurance =
    !scopeAvailable || lifecycle === "baseline" || relevantIds.size === 0
      ? "Not assessed"
      : affected.some(
            (item) =>
              item.patchStatus !== "Applied" ||
              item.rotationStatus !== "Completed" ||
              item.verificationStatus !== "Passed",
          )
        ? "Red"
        : unknown.length > 0 || unknownIds.size > 0
          ? "Amber"
          : "Green";
  return {
    total: components.length,
    relevantComponents: relevantComponents.length,
    assessed: assessed.length,
    affected: affected.length,
    unaffected: unaffected.length,
    unknown: lifecycle === "baseline" ? relevantComponents.length : unknown.length,
    relevantMlKem: relevantIds.size,
    associatedMlKem: incidentAssociatedIds.size,
    potentiallyAffectedConnections: affectedIds.size,
    furtherAssessmentConnections: unknownIds.size,
    assessedUnaffectedConnections: unaffectedIds.size,
    outstandingActions,
    assurance,
  };
}

export function workClassification(component: IncidentComponent) {
  if (component.originalApplicability === "Unknown") {
    return {
      label: "Needs assessment",
      reason: component.blockers,
      nextAction: component.nextAction,
    };
  }
  if (component.originalApplicability === "Unaffected") {
    return {
      label: "Not applicable",
      reason: "No remediation is required for this selected advisory",
      nextAction: component.nextAction,
    };
  }
  if (
    component.patchStatus === "Applied" &&
    component.rotationStatus === "Completed" &&
    component.verificationStatus === "Passed"
  ) {
    return {
      label: "Completed — verified",
      reason: "Required simulated steps were independently verified",
      nextAction: component.nextAction,
    };
  }
  if (component.verificationStatus === "Failed") {
    return {
      label: "Actionable now",
      reason: "Independent verification failed; corrective action and reassessment are required",
      nextAction: component.nextAction,
    };
  }
  if (component.verificationStatus === "Insufficient evidence") {
    return {
      label: "Needs assessment",
      reason: "Verification evidence is insufficient to close remediation",
      nextAction: component.nextAction,
    };
  }
  if (
    component.patchStatus === "Applied" &&
    (component.rotationStatus !== "Completed" || component.verificationStatus !== "Passed")
  ) {
    return {
      label: "Actionable now",
      reason:
        component.rotationStatus !== "Completed"
          ? "Patch applied; required key rotation remains pending"
          : "Remediation completed but independent verification remains pending",
      nextAction: component.nextAction,
    };
  }
  if (component.blockers && !component.blockers.startsWith("None")) {
    return {
      label: "Blocked",
      reason: component.blockers,
      nextAction: component.nextAction,
    };
  }
  return {
    label: "Actionable now",
    reason: "Known affected component with a synthetic target release",
    nextAction: component.nextAction,
  };
}
