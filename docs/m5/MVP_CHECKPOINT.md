# Original MVP checkpoint — M5-021

> M5 final-release reference (2026-12-04): this document preserves its earlier checkpoint/plan. See [final evidence and current status](FINAL_ACCEPTANCE_EVIDENCE.md) and [current architecture](../CURRENT_ARCHITECTURE.md). Earlier proposed/deferred labels may have been superseded by implemented M5 features; original requirement IDs are unchanged.

Status: candidate; final real-mode regression and tag approval pending. Evidence recorded from the team member's reported local execution on December 3, 2026. Last previously verified implementation commit: `8462811` on `development/m5`. The candidate includes M5-020 conversion feedback; record its actual commit and test outcomes after local verification. Do not interpret this document as a final submission report.

## Original story evidence matrix

| Story | Evidence before M5-020 | Final checkpoint action |
|---|---|---|
| US-01 Material upload | M4 reported completed; UC-01 Demo browser PASS; prior PDF live flow. | Real Student/Teacher supported upload, validation, status and conversion failure; MP3/PPTX not assumed verified. |
| US-02 Quiz generation | M4 reported completed; UC-02 Demo browser PASS; real generation previously reported. | Real ready material, ten-question preview, unavailable content and failure feedback. |
| US-03 Submission and results | M4 reported completed; UC-03 Demo browser PASS; M5-019 real Practice submission and original preservation. | Real regular attempt, incomplete validation, saved result, reload. |
| US-04 Follow-up practice | M5-019 user-reported real acceptance 11/11 PASS. | Recheck if affected by changes; retain independent original and practice records. |
| US-05 Teacher deadlines | M4 reported completed; UC-05 Demo browser PASS. | Real teacher create/edit/delete, invalid values, student denial. |
| US-06 Student deadlines | M4 reported completed; UC-05 Demo browser PASS. | Real student sees current deadlines, day 0/7/8 boundary, update/delete. |
| US-07 Teacher review | M5-010: 5 live checks PASS; 3 automated checks PASS. M5-019 teacher sees new practice result. | Recheck account/course isolation, list/detail, draft exclusion (automated evidence distinguished). |

Provisional original MVP count: 7/7 (100%) based on earlier story acceptance; final regression pending. Extensions are excluded from the original denominator.

## M5-010 evidence

User confirmed AV-01 teacher course access, AV-02 real list, AV-03 answer detail, AV-04 student original comparison, AV-07 refresh/logout/account switching. AV-05 draft exclusion, AV-06 authorization isolation, AV-08 empty course supported by automated tests, not separately exercised in real browser. NFR-02 timing not measured.

## M5-019 evidence

User reported PASS for all eleven real-mode checks: source result and weak topics; successful real generation; ten questions; targeted new prompts without direct duplication; completion/submission; independent result and unchanged original; no recursive practice; another independent practice; persistence after refresh; teacher sees practice result; perfect-score alternative. Initial internal generate request returned 401; later success reported after configuration troubleshooting. Exact root cause not independently confirmed. No raw credentials recorded.

## Local regression before M5-020

Backend 43/43, frontend 33/33, Python 8/8 (mock provider), Demo browser scenarios 8/8, Demo and Real builds succeeded. User terminal records confirm commits `164a088` and `8462811`. Two React Router ignored `use client` warnings were non-blocking. These are separate latest runs, not a single joint test invocation.

## M5-020 and final checkpoint results (fill locally)

| Item | Actual result |
|---|---|
| M5-020 code commit | `fdd38aa673661d49aa97c918edab90c6c935638c` |
| Backend regression | 43/43 PASS |
| Frontend regression (expected 37 tests) | 37/37 PASS |
| Python regression | 8/8 PASS (mock provider) |
| Demo browser | 8/8 PASS |
| Demo / Real builds | Both succeeded |
| Real conversion failure Student/Teacher, reload, no misleading retry | Pending manual verification |
| Five original stories final real-mode regression | Pending manual verification |
| Candidate commit | Pending; record in external handoff after commit |
| Tag | Not created; explicit approval required |

NFR-01 through NFR-06 require their own final measurements or explicit unverified status; this checkpoint does not establish NFR compliance. No real provider credentials, Atlas test mutations, or final deployment changes are authorized solely by this document. The current conversion state machine does not permit retry of a failed material; M5-020 exposes the failure and reconciles state without altering that contract. Retry/recovery implementation is deferred to the AI extension phase.

For local startup ensure `AI_INTERNAL_SERVICE_KEY` matches in Express and Python process environments, separate from the external provider key. Restart affected processes after changing configuration. Never copy secrets into logs, Git, or acceptance evidence.
