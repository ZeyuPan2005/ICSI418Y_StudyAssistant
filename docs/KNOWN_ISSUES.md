# Known issues and follow-up — M5 final release

Original functional baseline `a160a71`; current UI application candidate `4b1df5a`; earlier KI IDs preserved for tracking. Evidence and manual confirmations are distinguished in [final acceptance evidence](m5/FINAL_ACCEPTANCE_EVIDENCE.md).

| ID | Current status | Evidence / remaining limitation |
| --- | --- | --- |
| KI-01 | Implemented | Admin account/course/topic/membership management; reported live acceptance, not part of original MVP count |
| KI-02 | Addressed | Admin/assigned Teacher Topic provisioning; development seed remains fictional |
| KI-03 | Deferred | Manual Topic selection; automatic AI Topic identification not delivered |
| KI-04 | Historical divergence | M3 bank/retake replaced by material-grounded private snapshots, one attempt, separate practice |
| KI-05 | Implemented | US-04 targeted practice, original result retained; automated and reported live evidence |
| KI-06 | Implemented | US-07 submitted-only Teacher review and course guards; automated and reported live evidence |
| KI-07 | Open quality limitation | Option-position variation M5-075 deferred; no statistical answer distribution or question quality evaluation |
| KI-08 | Local path addressed | Earlier remote whisper-1 503; local GPU path reported successful; remote audio API not reverified |
| KI-09 | Manual pass with limits | Application restart and persisted data/files reported; Atlas server restart, backup recovery and independent integrity inventory not tested |
| KI-10 | Partial | Deadline lifecycle reported working; original deadline deletion in acceptance means surviving deadline restart not separately demonstrated |
| KI-11 | Verification pending | NFR-01/02/03/04 Unverified; NFR-05/06 reported PASS; see final evidence |
| KI-12 | Open operational limit | In-memory sessions and local protected file storage; restart login expected; durable root and backup needed for deployment |
| KI-13 | Deferred | Upload-operation lookup/ambiguous upload response recovery; conversion still synchronous with bounded worker and retry |
| KI-14 | Deferred | Separate optional AI result-explanation workflow not added; deterministic grading remains authoritative |
| KI-15 | Tool environment | Codex local Git permission failure; local Anaconda runner succeeded |
| KI-16 | Regression cleared | Earlier failures not reproduced in final 145-test run; original cause unknown |
| KI-17 | Addressed | Failed state and Retry conversion shown after live 401; successful retry reported |
| KI-18 | Implemented in part | Local Whisper + FFmpeg, MP4 audio-only; legacy AutoNote not runtime; visual analysis not implemented |
| M5-UI-001 | Addressed | Four-digit academic year validation wording, test PASS |
| M5-UI-002 | Addressed | Searchable membership selector, explicit accessible label; integrated browser regression PASS |
| M5-ENV-001 | Addressed in local setup | Matching internal key, preflight and timeout order; final startup reported working. Keep actual `.env` out of Git. |

Additional candidate limits: Admin name/email and role filters apply to the current loaded page only; theme preferences are independent per browser origin; the lecture workspace does not implement universal inline PDF/PPTX/media previews. Screenshot review found the Demo sidebar layout improved after polish; long real AI content and full device/accessibility behavior await team testing. The final independent-app regression after the Admin role-filter label fix is not yet evidenced by a complete log. macOS deployment and real AI/Atlas re-acceptance are pending. These are verification or scope limits, not newly established functional failures.

Remaining report gates: team contribution confirmation and final demo, instructor/TA access and course submission. Supplemental MVP checks and keyboard/network checks reported passing; remaining NFR limitations explicitly recorded. Review actual criteria in [acceptance matrix](requirements/ACCEPTANCE_MATRIX.md). The published course-project release is not a production security audit. Historical credential rotation must be confirmed by owners.
