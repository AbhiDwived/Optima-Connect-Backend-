# Temporary Security Exceptions

## SEC-2026-08-PPTX-IMAGE-SIZE

- **Owner:** Platform Engineering
- **Dependency:** `pptxgenjs` → `image-size`
- **Severity:** High
- **Expires:** 30 September 2026
- **Reason:** npm currently proposes downgrading `pptxgenjs` from 4.x to 1.1.5. That is not a safe remediation for the production report-export feature.
- **Exposure:** The PPTX exporter is restricted to the authenticated `marketing` role and creates slides from database text metrics. It does not accept or parse user-supplied ICNS, JXL or HEIF images, which are the vulnerable `image-size` parsers.
- **Mitigation:** Keep the endpoint role-protected; do not add user-controlled images to PPTX generation; reject any future image-bearing PPTX input until the dependency chain has a patched release.
- **Exit:** Upgrade to a patched `pptxgenjs`/`image-size` chain or replace PPTX generation, then run report-export regression tests and remove this exception.
