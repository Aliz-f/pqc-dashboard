// Canonical page titles shared by sidebar navigation, top bar and page headings.
export const PAGE_TITLES = {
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
} as const;

export type Page = keyof typeof PAGE_TITLES;
