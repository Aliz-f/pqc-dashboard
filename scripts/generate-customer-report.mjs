import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

// This deliberately contains only the customer-approved reporting fields. It does not import the
// dashboard dataset, incident inventory, alert queue, or internal decision-support logic.
const report = {
  customer: "The Organization",
  reportDate: "14 June 2025",
  adoption: "3 of 5 eligible customer connections use ML-KEM (60.0%).",
  traffic:
    "60 GB of 300 GB of supplied customer traffic was associated with classical connections (20.0%).",
  limitation:
    "Potential exposure is an indicator, not evidence of an attack. Internal-only records are excluded.",
  deadline:
    "The proposed 31 December 2027 target may depend on certified replacements expected in 2028.",
};

export function renderCustomerReport() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Customer PQC Readiness Report</title>
<style>body{font:16px system-ui,sans-serif;line-height:1.5;color:#152237;max-width:760px;margin:48px auto;padding:0 24px}header{border-bottom:3px solid #2463eb}h1{margin-bottom:0}article{background:#f5f8fc;border-radius:8px;margin:20px 0;padding:20px}small{color:#52647c}</style></head>
<body><header><p>Sample report · ${report.reportDate}</p><h1>Customer PQC Readiness Report</h1><p>Prepared for ${report.customer}</p></header>
<article><h2>PQC connection adoption</h2><p>${report.adoption}</p></article>
<article><h2>Customer traffic snapshot</h2><p>${report.traffic}</p><small>${report.limitation}</small></article>
<article><h2>Migration dependency</h2><p>${report.deadline}</p></article>
<footer><small>Standalone customer-safe artifact. This is not the internal dashboard bundle and requires CIO approval before external delivery.</small></footer></body></html>`;
}

const output = resolve("dist-customer-report/index.html");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, renderCustomerReport(), "utf8");
console.log(`Wrote ${output}`);
