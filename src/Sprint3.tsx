import { useEffect, useMemo, useState } from "react";
import {
  calculateCustomerMetrics,
  calculateMetrics,
  calculateTrafficMetrics,
  type Connection,
  type ScenarioId,
} from "./data";
import {
  deriveExecutiveRisks,
  deriveMilestones,
  deriveSecurityAlerts,
  isConnectionAssessmentAvailable,
  normalizeAlertState,
  rankExecutiveRisks,
  type AlertState,
} from "./decisionSupport";
import {
  INCIDENT_DATASET_VERSION,
  calculateIncidentMetrics,
  componentsForLifecycle,
  incidentLifecycles,
  workClassification,
  type Assurance,
  type IncidentComponent,
  type IncidentLifecycle,
} from "./incident";
import { useModalDialog } from "./useModalDialog";
import { PAGE_TITLES } from "./pageTitles";

type Tone = "red" | "amber" | "green" | "neutral";
const statusTone: Record<string, Tone> = {
  Affected: "red",
  Vulnerable: "red",
  Critical: "red",
  Red: "red",
  Failed: "red",
  Blocked: "red",
  Unknown: "amber",
  Pending: "amber",
  Planned: "amber",
  Required: "amber",
  Amber: "amber",
  "Needs assessment": "amber",
  "Actionable now": "amber",
  "Insufficient evidence": "amber",
  "At risk": "amber",
  "Awaiting evidence": "amber",
  "In progress": "amber",
  Unaffected: "green",
  Passed: "green",
  Completed: "green",
  Applied: "green",
  Green: "green",
  "Remediation verified": "green",
  "Completed — verified": "green",
  "Vulnerable to this advisory": "red",
  "Advisory addressed — remediation pending": "amber",
  "Unknown — assessment required": "amber",
  "Unaffected by this advisory": "green",
  "Required — pending": "amber",
  "Not started": "amber",
  "Not assessed": "neutral",
  "Not applicable": "neutral",
  New: "neutral",
  Acknowledged: "neutral",
  Investigating: "amber",
  Resolved: "green",
  High: "amber",
  Medium: "amber",
  Informational: "neutral",
};
export const toneForStatus = (value: string): Tone => statusTone[value] ?? "neutral";
const Status = ({ children }: { children: string }) => (
  <span className={`badge badge-${toneForStatus(children)}`}>{children}</span>
);

export function IncidentControl({
  value,
  onChange,
}: {
  value: IncidentLifecycle;
  onChange: (value: IncidentLifecycle) => void;
}) {
  return (
    <div className="incident-control">
      <label htmlFor="incident-lifecycle">Incident lifecycle</label>
      <select
        id="incident-lifecycle"
        value={value}
        onChange={(event) => onChange(event.target.value as IncidentLifecycle)}
      >
        {incidentLifecycles.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
      <button type="button" onClick={() => onChange("baseline")}>
        Reset
      </button>
    </div>
  );
}

function IncidentBanner({
  lifecycle,
  assurance,
}: {
  lifecycle: IncidentLifecycle;
  assurance: Assurance;
}) {
  const message =
    lifecycle === "baseline"
      ? "No incident assessment is available"
      : assurance === "Not assessed"
        ? "The selected connection dataset cannot support incident assurance"
        : lifecycle === "verified"
          ? "Known affected component verified; unknown applicability remains"
          : lifecycle === "incomplete"
            ? "Known advisory; applicability evidence remains incomplete"
            : "ML-KEM implementation vulnerability reported — assessment and remediation required";
  const tone = assurance === "Red" ? "red" : assurance === "Amber" ? "amber" : "neutral";
  return (
    <div className={`incident-banner ${tone}`}>
      <div>
        <span>Internal use only — synthetic incident scenario</span>
        <strong>{message}</strong>
        <p>
          This concerns particular implementations and operating conditions, not a fundamental
          failure of ML-KEM. Absence of evidence is not evidence of safety.
        </p>
      </div>
      <Status>{assurance}</Status>
    </div>
  );
}

function ComponentDrawer({
  component,
  records,
  onClose,
}: {
  component: IncidentComponent;
  records: Connection[];
  onClose: () => void;
}) {
  const { dialogRef, initialFocusRef } = useModalDialog(onClose);
  const linked = records.filter((record) => component.connectionIds.includes(record.id));
  const work = workClassification(component);
  const fields = [
    [
      "Associated connections in selected dataset",
      linked.map((item) => `${item.id} · ${item.customerScope}`).join(", ") ||
        "Not present in selected dataset",
    ],
    ["Library / installed version", `${component.libraryName} · ${component.installedVersion}`],
    ["Target version", component.targetVersion],
    ["Patch status", component.patchStatus],
    ["Key rotation status", component.rotationStatus],
    ["Verification status", component.verificationStatus],
    ["Vulnerability conditions", component.conditions],
    ["Assessment rationale", component.currentAssessment],
    ["Assessment date / evidence", `${component.assessmentDate} · ${component.evidenceReference}`],
    ["Historical potential key exposure", component.potentialKeyExposure],
    ["Work classification", `${work.label} · ${work.reason}`],
    ["Dependencies / blockers", `${component.dependencies} · ${component.blockers}`],
    ["Service continuity", component.continuity],
    ["Rollback", component.rollback],
    ["Recommended action", work.nextAction],
  ];
  return (
    <div className="drawer-scrim" onClick={onClose}>
      <aside
        ref={dialogRef}
        className="detail-drawer s3-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="component-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-header">
          <div>
            <span className="eyebrow">Synthetic component</span>
            <h2 id="component-title">{component.id}</h2>
          </div>
          <button
            ref={initialFocusRef}
            className="icon-button"
            onClick={onClose}
            aria-label="Close component details"
          >
            ×
          </button>
        </div>
        <div className="drawer-body">
          <div className="state-row">
            <Status>{component.originalApplicability}</Status>
            <Status>{component.verificationStatus}</Status>
            <Status>{work.label}</Status>
          </div>
          {fields.map(([label, value]) => (
            <div className="detail-block" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
          <div className="notice notice-amber">
            <div>
              <strong>Historical exposure limitation</strong>
              <p>
                Patching and rotation do not retroactively remove possible historical exposure. No
                secret-key material is displayed.
              </p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

const lifecycleStage: Record<IncidentLifecycle, string> = {
  baseline: "No reliable incident assessment",
  reported: "Reported · 19 November 2026",
  partial: "Partial remediation · 25 November 2026",
  verified: "Verified remediation with residual risk · 30 November 2026",
  incomplete: "Known advisory · incomplete evidence",
};

export function VulnerabilityRemediation({
  records,
  scenario,
  lifecycle,
  onLifecycleChange,
}: {
  records: Connection[];
  scenario: ScenarioId;
  lifecycle: IncidentLifecycle;
  onLifecycleChange: (value: IncidentLifecycle) => void;
}) {
  const components = componentsForLifecycle(lifecycle);
  const [query, setQuery] = useState("");
  const [applicability, setApplicability] = useState("All");
  const [verification, setVerification] = useState("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const scopeAvailable = isConnectionAssessmentAvailable(scenario);
  const metrics = calculateIncidentMetrics(components, records, lifecycle, scopeAvailable);
  const connectionMetrics = calculateMetrics(records);
  const customerMetrics = calculateCustomerMetrics(records);
  const traffic = calculateTrafficMetrics(
    records.filter((record) => record.customerScope === "The Organization"),
  );
  const currentMlKemIds = new Set(
    records.filter((record) => record.protocol === "ML-KEM").map((record) => record.id),
  );
  const relevantConnectionCount = (component: IncidentComponent) =>
    new Set(component.connectionIds.filter((id) => currentMlKemIds.has(id))).size;
  const isRelevantNow = (component: IncidentComponent) =>
    scopeAvailable && relevantConnectionCount(component) > 0;
  const pendingVerification = components.filter(
    (component) =>
      isRelevantNow(component) &&
      ["Pending", "Failed", "Insufficient evidence"].includes(component.verificationStatus),
  );
  const selected = components.find((component) => component.id === selectedId) ?? null;
  useEffect(() => {
    if (selected && !isRelevantNow(selected)) setSelectedId(null);
  }, [selected, scopeAvailable, records]);
  const visible = components.filter(
    (item) =>
      `${item.id} ${item.service} ${item.libraryName} ${item.connectionIds.join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (applicability === "All" || item.originalApplicability === applicability) &&
      (verification === "All" || item.verificationStatus === verification),
  );
  const affected = components.find((item) => item.id === "SIM-01")!;
  const sim01RelevantNow = isRelevantNow(affected);
  const completedSteps =
    (affected.patchStatus === "Applied" ? 1 : 0) +
    (affected.rotationStatus === "Completed" ? 1 : 0) +
    (affected.verificationStatus === "Passed" ? 1 : 0);
  const progress = !scopeAvailable
    ? "Current progress unavailable"
    : !sim01RelevantNow
      ? "Not applicable to current scope"
      : lifecycle === "baseline" || lifecycle === "incomplete"
        ? "Not assessed"
        : `${completedSteps} of 3 required stages complete`;
  const nextLifecycle: IncidentLifecycle =
    lifecycle === "reported" ? "partial" : lifecycle === "partial" ? "verified" : "reported";
  const nextLifecycleLabel =
    lifecycle === "reported"
      ? "Simulate library update"
      : lifecycle === "partial"
        ? "Simulate verified remediation"
        : "Simulate vulnerability report";
  const organizationAdoption =
    scopeAvailable && connectionMetrics.coverage !== null
      ? `${connectionMetrics.mlkem} / ${connectionMetrics.total}`
      : "Unavailable";
  const adoptionDetail =
    scopeAvailable && connectionMetrics.coverage !== null && customerMetrics.coverage !== null
      ? `${connectionMetrics.coverage.toFixed(1)}% organizational · customer ${customerMetrics.coverage.toFixed(1)}%`
      : "A current valid connection assessment is required";
  const trafficStatement =
    scopeAvailable && traffic.classicalShare !== null
      ? `Classical-associated customer traffic remains a separate ${traffic.classicalVolume} of ${traffic.totalVolume} GB (${traffic.classicalShare.toFixed(1)}%) estimate and is not combined with this advisory.`
      : "Classical-associated customer traffic is unavailable for the selected dataset and is not inferred from incident records.";
  return (
    <>
      <div className="page-intro">
        <div>
          <span className="eyebrow">Internal security workspace</span>
          <h1>{PAGE_TITLES.vulnerability}</h1>
          <p>
            What has been done about the reported implementation vulnerability, and what the
            available evidence can establish.
          </p>
        </div>
      </div>
      <IncidentBanner lifecycle={lifecycle} assurance={metrics.assurance} />
      <section className="panel advisory-summary">
        <div className="advisory-heading">
          <div>
            <span className="eyebrow">SCEN-MLKEM-2026-01 · modeled historical advisory</span>
            <h2>ML-KEM implementation timing side-channel</h2>
            <p>
              Certain Kyber reference implementation builds in liboqs through 0.10.0 may expose
              long-term secret keys under affected compiler and implementation conditions. This is
              not a fundamental failure of ML-KEM.
            </p>
          </div>
          <div>
            <Status>{metrics.assurance}</Status>
            <small>{lifecycleStage[lifecycle]}</small>
          </div>
        </div>
        <div className="advisory-facts">
          <div>
            <span>Reference advisory</span>
            <strong>CVE-2024-36405</strong>
            <small>GHSA-f2v9-5498-2vpp</small>
          </div>
          <div>
            <span>Affected library range</span>
            <strong>liboqs through 0.10.0</strong>
            <small>Relevant build conditions apply</small>
          </div>
          <div>
            <span>Fixed version</span>
            <strong>liboqs 0.10.1</strong>
            <small>Selected advisory only</small>
          </div>
          <div>
            <span>Severity distinction</span>
            <strong>Moderate official advisory</strong>
            <small>Critical synthetic organizational incident</small>
          </div>
        </div>
        <a
          className="advisory-link"
          href="https://github.com/open-quantum-safe/liboqs/security/advisories/GHSA-f2v9-5498-2vpp"
          target="_blank"
          rel="noreferrer"
        >
          Open official advisory reference ↗
        </a>
        <p className="confidentiality-line">
          Internal and confidential — customer communication requires CIO approval. The university
          scenario is modeled on this advisory; the original report did not explicitly identify this
          CVE.
        </p>
        <div className="assessment-evidence">
          <h3>Assessment Evidence</h3>
          <div className="assessment-evidence-grid">
            <div>
              <strong>Actual frontend dependencies</strong>
              <p>
                Inspected{" "}
                <a
                  href="https://github.com/Aliz-f/pqc-dashboard/blob/c344b7b96576789727b88da25e04777a2ef40678/package.json"
                  target="_blank"
                  rel="noreferrer"
                >
                  package.json
                </a>{" "}
                and{" "}
                <a
                  href="https://github.com/Aliz-f/pqc-dashboard/blob/c344b7b96576789727b88da25e04777a2ef40678/pnpm-lock.yaml"
                  target="_blank"
                  rel="noreferrer"
                >
                  pnpm-lock.yaml
                </a>
                : no ML-KEM, Kyber or liboqs package identified. No application-level ML-KEM
                library version established.
              </p>
            </div>
            <div>
              <strong>Synthetic library and version evidence</strong>
              <p>
                {components.map((component) => (
                  <span className="assessment-evidence-line" key={component.id}>
                    {component.id}: {component.libraryName} · {component.installedVersion} —{" "}
                    {component.originalApplicability}
                  </span>
                ))}
                These are scenario records, not inspected production dependency files.
              </p>
            </div>
            <div>
              <strong>Advisory applicability and verification</strong>
              <p>
                CVE-2024-36405 · selected advisory only. Current assurance: {metrics.assurance}.{" "}
                {!scopeAvailable
                  ? "Current connection evidence unavailable."
                  : pendingVerification.length > 0
                    ? pendingVerification
                        .map((component) => `${component.id}: ${component.verificationStatus}`)
                        .join("; ") + "."
                    : "No pending verification recorded for the selected scope."}{" "}
                Actual hosting, TLS providers and key-rotation requirements remain unverified.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="connection-applicability">
        <div className="section-heading-compact">
          <div>
            <span className="eyebrow">Connection applicability</span>
            <h2>
              {scopeAvailable
                ? `${metrics.relevantMlKem} relevant ML-KEM connections in the selected dataset`
                : "Relevant connection assessment unavailable"}
            </h2>
          </div>
          <p>
            {scopeAvailable
              ? `${metrics.relevantComponents} of ${metrics.total} synthetic components map to ${metrics.associatedMlKem} distinct ML-KEM connections in this dataset. ${metrics.relevantMlKem - metrics.associatedMlKem} additional ML-KEM connections have no component mapping; ${connectionMetrics.classical} classical connections are outside this advisory's scope.`
              : "The selected connection data cannot support a current applicability conclusion."}
          </p>
        </div>
        {scopeAvailable && metrics.relevantMlKem === 0 && (
          <div className="notice notice-neutral">
            <div>
              <strong>No relevant ML-KEM connections in this selected dataset</strong>
              <p>
                The historical incident inventory remains available, but this absence does not prove
                that the wider organization is secure.
              </p>
            </div>
          </div>
        )}
        <p className="applicability-note">
          Counts classify distinct connections by original advisory applicability, not current
          patch status. Unknown means evidence is missing or incomplete. Verified remediation
          does not erase original applicability.
        </p>
        <div className="compact-metrics">
          <article>
            <span>Affected</span>
            <strong>{scopeAvailable ? metrics.potentiallyAffectedConnections : "—"}</strong>
            <small>Originally affected by this advisory</small>
          </article>
          <article>
            <span>Unaffected</span>
            <strong>{scopeAvailable ? metrics.assessedUnaffectedConnections : "—"}</strong>
            <small>For this advisory only</small>
          </article>
          <article>
            <span>Unknown</span>
            <strong>{scopeAvailable ? metrics.furtherAssessmentConnections : "—"}</strong>
            <small>Further evidence required</small>
          </article>
          <article>
            <span>ML-KEM adoption</span>
            <strong>{organizationAdoption}</strong>
            <small>{adoptionDetail}</small>
          </article>
        </div>
      </section>

      <section className="panel remediation-progress">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">
              {sim01RelevantNow
                ? "SIM-01 · conditional workflow"
                : "SIM-01 historical remediation"}
            </span>
            <h2>Conditional Remediation Plan</h2>
            <p className="applicability-note">
              Library update → key rotation → independent verification, only when applicability and
              required actions are established.
            </p>
          </div>
          <div className="progress-summary">
            <strong>{progress}</strong>
            <span>
              {!sim01RelevantNow
                ? "Historical progress is retained but does not create a current selected-scope action."
                : lifecycle === "baseline" || lifecycle === "incomplete"
                  ? "Outstanding actions not assessed"
                  : `${metrics.outstandingActions} outstanding required actions`}
            </span>
          </div>
        </div>
        <div className="remediation-stages">
          {[
            [
              "Library update",
              affected.patchStatus,
              affected.patchStatus === "Applied"
                ? `${affected.libraryName} ${affected.installedVersion} installed (simulated)`
                : affected.originalApplicability === "Affected"
                  ? `Target: ${affected.libraryName} ${affected.targetVersion}`
                  : "Confirm applicability before selecting an update",
            ],
            ["Key rotation", affected.rotationStatus, "Tracked independently from patching"],
            [
              "Independent verification",
              affected.verificationStatus,
              "Required for verified closure when remediation applies",
            ],
          ].map(([label, status, detail], index) => (
            <article key={label}>
              <b>{index + 1}</b>
              <div>
                <span>{label}</span>
                <small>{detail}</small>
              </div>
              <Status>
                {!scopeAvailable ? "Not assessed" : sim01RelevantNow ? status : "Not applicable"}
              </Status>
            </article>
          ))}
        </div>
        <div className="remediation-footer">
          <span>
            <strong>Blocker:</strong> {affected.blockers}
          </span>
          <span>
            <strong>Historical exposure:</strong> {affected.potentialKeyExposure}
          </span>
        </div>
      </section>
      <div className="simulation-actions">
        <div>
          <strong>Simulated lifecycle actions</strong>
          <span>Changes update all internal views; no production action is performed.</span>
        </div>
        <button className="button button-secondary" onClick={() => onLifecycleChange("reported")}>
          Restore reported state
        </button>
        <button className="button button-primary" onClick={() => onLifecycleChange(nextLifecycle)}>
          {nextLifecycleLabel}
        </button>
      </div>

      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <span className="eyebrow">Shared historical incident inventory</span>
            <h2>{visible.length} of {components.length} synthetic components</h2>
            <p>
              Library status, applicability, and remediation derive from incident dataset v
              {INCIDENT_DATASET_VERSION}. Current relevance derives from the selected connection
              dataset.
            </p>
          </div>
          <div className="s3-filters">
            <input
              aria-label="Search components"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search component or connection"
            />
            <select
              aria-label="Filter applicability"
              value={applicability}
              onChange={(event) => setApplicability(event.target.value)}
            >
              {["All", "Affected", "Unknown", "Unaffected"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <select
              aria-label="Filter verification"
              value={verification}
              onChange={(event) => setVerification(event.target.value)}
            >
              {["All", "Pending", "Passed", "Insufficient evidence", "Not applicable"].map(
                (value) => (
                  <option key={value}>{value}</option>
                ),
              )}
            </select>
          </div>
        </div>
        <div className="table-scroll">
          <table className="incident-inventory-table">
            <thead>
              <tr>
                <th scope="col">Component / connections</th>
                <th scope="col">Library / version</th>
                <th scope="col">Advisory status</th>
                <th scope="col">Patch</th>
                <th scope="col">Key rotation</th>
                <th scope="col">Verification</th>
                <th scope="col">Work status</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const relevantNow = isRelevantNow(item);
                const work = workClassification(item);
                return (
                  <tr key={item.id} onClick={() => relevantNow && setSelectedId(item.id)}>
                    <td>
                      <strong>{item.id}</strong>
                      <small>{item.service}</small>
                      <small>
                        {scopeAvailable
                          ? `${relevantConnectionCount(item)} of ${new Set(item.connectionIds).size} linked connections in current ML-KEM scope`
                          : "Current scope unavailable"}
                      </small>
                      <small className="incident-connection-ids">
                        {item.connectionIds.join(" · ")}
                      </small>
                    </td>
                    <td>
                      <strong>{item.libraryName}</strong>
                      <small>Installed: {item.installedVersion}</small>
                      <small>Target: {item.targetVersion}</small>
                    </td>
                    <td>
                      <Status>{item.currentAssessment}</Status>
                      <small className="incident-original-applicability">
                        Original: <Status>{item.originalApplicability}</Status>
                      </small>
                    </td>
                    <td>
                      <Status>{item.patchStatus}</Status>
                    </td>
                    <td>
                      <Status>{item.rotationStatus}</Status>
                    </td>
                    <td>
                      <Status>{item.verificationStatus}</Status>
                    </td>
                    <td>
                      <Status>{work.label}</Status>
                      <small className="incident-work-reason">{work.reason}</small>
                    </td>
                    <td>
                      <button
                        className="row-action"
                        aria-label={`View ${item.id} details`}
                        disabled={!relevantNow}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedId(item.id);
                        }}
                      >
                        →
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {visible.length === 0 && (
          <div className="empty-state">
            <h3>No matching components</h3>
            <p>Clear or change the current filters.</p>
          </div>
        )}
      </section>

      <section className="s3-two-column capability-grid">
        <article className="panel s3-panel">
          <span className="eyebrow">What the dashboard can show</span>
          <h2>Documented inventory and progress</h2>
          <ul className="plain-list">
            <li>Recorded libraries, versions, and advisory applicability</li>
            <li>Affected, unaffected, and unknown associated connections</li>
            <li>Independent patch, key rotation, and verification states</li>
            <li>Evidence, missing information, blockers, and next actions</li>
          </ul>
        </article>
        <article className="panel s3-panel">
          <span className="eyebrow">What the dashboard cannot confirm</span>
          <h2>No live exploitation evidence</h2>
          <ul className="plain-list">
            <li>Timing measurements, successful exploitation, or secret-key theft</li>
            <li>Historical interception or traffic decryption</li>
            <li>Live attack detection or absence of other vulnerabilities</li>
            <li>Implementation-related exposed traffic volume: Unknown</li>
          </ul>
        </article>
      </section>
      <p className="residual-risk-statement">
        Updating the vulnerable library and rotating potentially exposed keys addresses the known
        issue, but does not prove that historical exposure did not occur. {trafficStatement}
      </p>
      <details className="panel expandable-panel">
        <summary>
          Advisory Monitoring &amp; Prevention
          <span className="monitoring-summary">
            Proposed manual monitoring · Last documented team review: 30 Nov 2026 · Owner:
            Security Officer · Next review: 7 Dec 2026 (proposed, not scheduled)
          </span>
        </summary>
        <div className="expandable-content">
          <div className="monitoring-facts">
            <div>
              <strong>Inventory ownership</strong>
              <p>
                Security Officer owns the cryptographic dependency register. Engineering / Migration
                Project Manager maintains versions and SBOMs.
              </p>
            </div>
            <div>
              <strong>Proposed frequency</strong>
              <p>
                Weekly manual review. Urgent triage within 24 hours for high or critical PQC
                advisories.
              </p>
            </div>
            <div>
              <strong>Initial advisory review</strong>
              <p>30 November 2026 · documented team review, not an automated production scan.</p>
            </div>
            <div>
              <strong>Sources</strong>
              <p>
                NIST NVD and CVE records, OQS GitHub advisories, liboqs release notes, and relevant
                vendor bulletins.
              </p>
            </div>
          </div>
          <ol className="steps-list">
            <li>Match the advisory against the dependency inventory.</li>
            <li>Classify applicability and record evidence.</li>
            <li>Escalate relevant findings internally.</li>
            <li>Plan applicable updates and key rotation; obtain evidence for unknowns.</li>
            <li>Verify remediation independently.</li>
            <li>Route all external communication through the CIO.</li>
          </ol>
        </div>
      </details>
      <details className="panel expandable-panel">
        <summary>Prototype technical and confidentiality note</summary>
        <div className="expandable-content">
          <p>
            The inspected V3 frontend dependencies contain no identified ML-KEM, Kyber, or liboqs
            package. This inventory represents synthetic organizational components. Hosting and
            TLS-provider applicability remain unverified, and no actual application-level patching
            or key rotation has been demonstrated. The full internal frontend bundle contains
            internal scenario data; the customer preview is visual separation, not production access
            control.
          </p>
        </div>
      </details>
      {selected && (
        <ComponentDrawer
          component={selected}
          records={records}
          onClose={() => setSelectedId(null)}
        />
      )}
    </>
  );
}

export function SecurityAlerts({
  records,
  scenario,
  lifecycle,
}: {
  records: Connection[];
  scenario: ScenarioId;
  lifecycle: IncidentLifecycle;
}) {
  const [states, setStates] = useState<Record<string, AlertState>>({});
  const [filter, setFilter] = useState("All");
  const definitions = useMemo(
    () => deriveSecurityAlerts(records, lifecycle, scenario),
    [records, lifecycle, scenario],
  );
  useEffect(() => setStates({}), [lifecycle, scenario]);
  const alerts = definitions.map((alert) => ({
    ...alert,
    state: normalizeAlertState(alert, states[alert.id] ?? alert.defaultState),
  }));
  const visible = alerts.filter((alert) => filter === "All" || alert.state === filter);
  return (
    <>
      <div className="page-intro">
        <div>
          <span className="eyebrow">Internal simulated monitoring</span>
          <h1>{PAGE_TITLES.alerts}</h1>
          <p>
            Review incident warnings and secondary protocol-change signals. These alerts do not
            control connections or send notifications.
          </p>
        </div>
      </div>
      <div className="notice notice-amber">
        <div>
          <strong>Acknowledgment is not resolution</strong>
          <p>
            Alert state changes are local simulations. Resolution is available only when shared
            lifecycle evidence supports it; alert actions never override security assurance.
          </p>
        </div>
      </div>
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <span className="eyebrow">Alert queue</span>
            <h2>{visible.length} warnings</h2>
          </div>
          <div className="s3-filters">
            <select
              aria-label="Filter alert state"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              {["All", "New", "Acknowledged", "Investigating", "Resolved"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="alert-list">
          {visible.map((alert) => (
            <article key={alert.id}>
              <div>
                <Status>{alert.severity}</Status>
                <small>
                  {alert.id} · {alert.area}
                </small>
                <h3>{alert.title}</h3>
                <p>{alert.reason}</p>
                {alert.event && (
                  <small>
                    {alert.historical ? "Historical simulated event" : "Event evidence"}:{" "}
                    {alert.event.previousProtocol} → {alert.event.currentProtocol} ·{" "}
                    {alert.event.eventTime} · {alert.event.classification} · cause:{" "}
                    {alert.event.reason}
                  </small>
                )}
                {!alert.canResolve && (
                  <small>Resolution blocked: {alert.resolutionRequirement}</small>
                )}
              </div>
              <div>
                <Status>{alert.state}</Status>
                <select
                  aria-label={`Update ${alert.id} investigation state`}
                  value={alert.state}
                  onChange={(event) => {
                    const requested = event.target.value as AlertState;
                    setStates((current) => ({
                      ...current,
                      [alert.id]: normalizeAlertState(alert, requested),
                    }));
                  }}
                >
                  <option>New</option>
                  <option>Acknowledged</option>
                  <option>Investigating</option>
                  <option disabled={!alert.canResolve}>Resolved</option>
                </select>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

export function Milestones({
  records,
  lifecycle,
  scenario,
}: {
  records: Connection[];
  lifecycle: IncidentLifecycle;
  scenario: ScenarioId;
}) {
  const items = deriveMilestones(records, lifecycle, scenario);
  return (
    <section className="panel milestone-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Integrated milestones</span>
          <h2>Incident and migration timeline</h2>
        </div>
        <span className="badge badge-amber">2027 proposal ≠ 2028 dependency</span>
      </div>
      <div className="milestone-list">
        {items.map((item) => (
          <article key={item.name}>
            <i />
            <div>
              <strong>{item.name}</strong>
              <span>
                {item.owner} · {item.date}
              </span>
              <small>
                Dependency: {item.dependency} · Next action: {item.nextAction}
              </small>
            </div>
            <Status>{item.status}</Status>
          </article>
        ))}
      </div>
      <p className="muted-note">
        Overall applicability remains awaiting evidence while any relevant component is unresolved.
        Known-component remediation is tracked independently.
      </p>
    </section>
  );
}

export function ExecutiveIncident({
  records,
  scenario,
  lifecycle,
  onNavigate,
}: {
  records: Connection[];
  scenario: ScenarioId;
  lifecycle: IncidentLifecycle;
  onNavigate: (page: "vulnerability" | "alerts") => void;
}) {
  const scopeAvailable = isConnectionAssessmentAvailable(scenario);
  const metrics = calculateIncidentMetrics(
    componentsForLifecycle(lifecycle),
    records,
    lifecycle,
    scopeAvailable,
  );
  const risks = deriveExecutiveRisks(records, lifecycle, scenario);
  const { ranked, unscored } = rankExecutiveRisks(risks);
  const topRisks = ranked.slice(0, 3);
  const hasDeadlineRisk = risks.some((risk) => risk.id === "R-03");
  const hasContinuityRisk = risks.some((risk) => risk.id === "R-04");
  return (
    <section className="executive-incident">
      <IncidentBanner lifecycle={lifecycle} assurance={metrics.assurance} />
      <div className="executive-kpis">
        {[
          ["Incident assurance", metrics.assurance],
          ["Relevant ML-KEM connections", scopeAvailable ? metrics.relevantMlKem : "—"],
          ["Affected components", scopeAvailable ? metrics.affected : "—"],
          ["Unknown components", scopeAvailable ? metrics.unknown : "—"],
          ["Outstanding incident actions", scopeAvailable ? metrics.outstandingActions : "—"],
        ].map(([label, value]) => (
          <article key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>Shared synthetic incident data</small>
          </article>
        ))}
      </div>
      <div className="s3-two-column">
        <article className="panel s3-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">Synthetic decision support</span>
              <h2>Top three organizational risks</h2>
            </div>
            <span className="badge badge-blue">Impact × urgency × likelihood</span>
          </div>
          <div className="risk-list">
            {topRisks.map((risk, index) => (
              <div key={risk.id}>
                <b>{index + 1}</b>
                <span>
                  <strong>{risk.title}</strong>
                  <small>
                    {risk.category} · Score {risk.score}/27 · {risk.consequence} Action:{" "}
                    {risk.action}
                  </small>
                  <details>
                    <summary>Risk model details</summary>
                    <small>
                      Business impact: {risk.impact} · Urgency: {risk.urgency} · Likelihood:{" "}
                      {risk.likelihood} · Score: {risk.score}/27
                    </small>
                    <small>
                      Scope: {risk.scope} · Evidence: {risk.evidence} · Owner: {risk.owner} ·
                      Mitigation: {risk.mitigationOptions} · Dependencies: {risk.dependencies} ·
                      Effort: {risk.remediationEffort}
                    </small>
                  </details>
                </span>
                <Status>{`Score ${risk.score}/27`}</Status>
              </div>
            ))}
          </div>
          {unscored.length > 0 && (
            <div className="assessment-required">
              <strong>Assessment required</strong>
              <span>
                {unscored
                  .map(
                    (risk) =>
                      `${risk.title} — missing: ${[
                        risk.impact === undefined && "impact",
                        risk.urgency === undefined && "urgency",
                        risk.likelihood === undefined && "likelihood",
                      ]
                        .filter(Boolean)
                        .join(", ")}. ${risk.action}`,
                  )
                  .join("; ")}
              </span>
            </div>
          )}
          <p className="muted-note">
            Illustrative ratings only; not an approved enterprise risk assessment. Missing inputs
            remain unscored.
          </p>
        </article>
        <article className="panel s3-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">Executive early warnings</span>
              <h2>Management attention</h2>
            </div>
            <button className="text-button" onClick={() => onNavigate("alerts")}>
              Open alerts →
            </button>
          </div>
          <div className="warning-list">
            <div>
              <Status>{metrics.assurance}</Status>
              <span>
                <strong>
                  {metrics.assurance === "Not assessed"
                    ? "Incident assessment required"
                    : lifecycle === "verified"
                      ? "Unknown applicability remains"
                      : "Implementation advisory requires action"}
                </strong>
                <small>Coordinate assessment and remediation internally.</small>
              </span>
            </div>
            {hasDeadlineRisk && (
              <div>
                <Status>Amber</Status>
                <span>
                  <strong>Proposed 2027 deadline at risk</strong>
                  <small>Expected certified replacements are not available until 2028.</small>
                </span>
              </div>
            )}
            {hasContinuityRisk && (
              <div>
                <Status>Amber</Status>
                <span>
                  <strong>Continuity trade-off</strong>
                  <small>Fallback removal or library updates may interrupt services.</small>
                </span>
              </div>
            )}
          </div>
        </article>
      </div>
      <div className="s3-two-column">
        <article className="panel s3-panel">
          <span className="eyebrow">Budget and commitments</span>
          <h2>No additional budget is available in 2026</h2>
          <div className="budget-grid">
            <div>
              <span>Approved budget</span>
              <strong>Not provided</strong>
            </div>
            <div>
              <span>Committed costs</span>
              <strong>Not provided</strong>
            </div>
            <div>
              <span>Available balance</span>
              <strong>Not calculable</strong>
            </div>
            <div>
              <span>Estimated future costs</span>
              <strong>Not provided</strong>
            </div>
          </div>
          <p className="muted-note">
            Unknown amounts are not treated as zero. Additional spending, risk acceptance,
            exceptions, and customer commitments require management decisions.
          </p>
        </article>
        <article className="panel s3-panel">
          <span className="eyebrow">Business continuity decisions</span>
          <h2>Security benefits and operational consequences</h2>
          <div className="tradeoff-list">
            <div>
              <strong>Disable classical fallback</strong>
              <span>Benefit: reduced classical exposure</span>
              <small>Consequence: legacy monitoring or service interruption</small>
            </div>
            <div>
              <strong>Apply cryptographic update</strong>
              <span>Benefit: address reported implementation conditions</span>
              <small>Consequence: compatibility, downtime, rollback risk</small>
            </div>
            <div>
              <strong>Retain legacy infrastructure</strong>
              <span>Benefit: maintain availability</span>
              <small>Consequence: continued exposure and migration delay</small>
            </div>
          </div>
        </article>
      </div>
      <div className="executive-links">
        <button className="button button-primary" onClick={() => onNavigate("vulnerability")}>
          Open vulnerability &amp; remediation
        </button>
      </div>
    </section>
  );
}

export function Sprint3GuideAddendum() {
  return (
    <section className="panel s3-panel sprint3-addendum">
      <span className="eyebrow">Sprint 3 addendum</span>
      <h2>Incident interpretation and confidentiality</h2>
      <div className="guide-addendum-grid">
        <div>
          <strong>Adoption ≠ assurance</strong>
          <p>
            ML-KEM adoption is a connection protocol measure. Even 100% adoption remains Not
            assessed until incident evidence supports an assurance conclusion.
          </p>
        </div>
        <div>
          <strong>Independent states</strong>
          <p>Patching, key rotation, and verification are tracked separately.</p>
        </div>
        <div>
          <strong>Internal scenario</strong>
          <p>
            Incident details are excluded from the customer preview, but the full frontend bundle
            remains internal.
          </p>
        </div>
        <div>
          <strong>Monitoring limitations</strong>
          <p>
            No scanner, live telemetry, exploitation detection, external notification, or production
            security action is operating.
          </p>
        </div>
      </div>
    </section>
  );
}
