# Milestone 5 — Requirements and Scope

| Document control | Value |
| --- | --- |
| Task | M5-P1-01 |
| Project | Study Assistant — Team 01 |
| Baseline commit | `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1` |
| Status | Developer-confirmed scope; prepared for team review |
| Authority | Original M2 requirements and the developer's M5-D01–D10 confirmations |

## 1. Original MVP and delivery target

Preserve the original seven user stories (US-01–US-07), five critical use cases (UC-01–UC-05), and six non-functional requirements (NFR-01–NFR-06). The submitted M2 report remains the original requirements authority; see the [requirements baseline](../requirements/REQUIREMENTS_BASELINE.md) and [acceptance matrix](../requirements/ACCEPTANCE_MATRIX.md) for repository traceability.

| Story | Description | M4 reported status | M5 required work |
| --- | --- | --- | --- |
| US-01 | Upload lecture material | Complete | Regression and final acceptance evidence |
| US-02 | Generate a material-based quiz | Complete | Regression and final acceptance evidence |
| US-03 | Take and grade a quiz | Complete | Regression and final acceptance evidence |
| US-04 | Follow-up practice on missed topics | Incomplete | Real Mode implementation and acceptance |
| US-05 | Manage course deadlines | Complete | Regression and final acceptance evidence |
| US-06 | View deadlines and upcoming alerts | Complete | Regression and final acceptance evidence |
| US-07 | Teacher review of submitted quiz results | Incomplete | Real Mode implementation and acceptance |

The delivery target is **7/7 original MVP stories (100%)**, not a current completion claim. All original acceptance criteria remain applicable. A story is Complete only when its criteria are satisfied by the running final application. M4 reported 5/7; historical mock tests and demonstrations do not substitute for M5 acceptance. Extensions are tracked separately and do not change the original denominator. Preserve original NFR targets; record measured evidence, failures, or unverified conditions with reasons.

## 2. Confirmed M5 decisions

These decisions were explicitly confirmed by the project developer. Full team approval has not been established.

| ID | Confirmed policy |
| --- | --- |
| M5-D01 | Student, Teacher, and Admin applications use independent role-specific sessions. |
| M5-D02 | Retain public Student registration. Course membership is assigned through trusted administration; no self-enrollment or public privilege escalation. |
| M5-D03 | Administrators and assigned Teachers can manage Course Topics, subject to their authorized scope. |
| M5-D04 | Students and Teachers can upload course-shared learning materials within their authorized courses. |
| M5-D05 | Follow-up Practice contains exactly ten questions. This replaces only the variable 1–10 question count previously confirmed in AD03-D06 and related design records. |
| M5-D06 | Practice generation accepts submitted Regular Quiz Results only. Practice-of-Practice is excluded. |
| M5-D07 | Multiple independent Practice Quizzes may be generated from the same Regular Result. |
| M5-D08 | Retain bounded synchronous HTTP processing with controlled concurrency. |
| M5-D09 | Integrate AutoNote transcription, available authentic timestamps, and structured educational content display. |
| M5-D10 | Preserve the existing Demo Mode separately as a historical prototype. |

Existing rules not explicitly revised remain in force, including server-controlled identity and authorization, one Attempt per Quiz, Start-time Attempt creation, immutable submitted Results, operation-based generation idempotency, exclusion of source Quiz questions from Practice, and the no-practice-needed branch for perfect scores. Repeated intentional Practice generation is distinct from replaying one generation operation. Do not fabricate timestamps when a transcription provider does not return them.

## 3. Architecture direction

- Three independent React applications for Student, Teacher, and Administrator, each separately runnable and buildable. This replaces the single mixed-role application as the final Real Mode interface direction.
- Retain the shared Express modular-monolith backend and MongoDB persistence. Express remains the browser-facing API and authoritative identity, authorization, grading, and persistence boundary.
- Retain the private Python AI HTTP service; it does not serve browser sessions, grade Attempts, or access MongoDB directly.
- Shared frontend packages are proposed to avoid duplication. Workspace layout, build configuration, development ports, and session namespace mechanisms remain Phase 2 design decisions.
- Preserve the historical Demo separately; do not duplicate its fixture-based business logic across the three new applications.

## 4. Extension requirements

The following are planned M5 extensions, not additional original MVP stories. The acceptance targets are working proposals for detailed design and testing, not claims of completed implementation.

| ID | Requirement | Acceptance target |
| --- | --- | --- |
| ER-ADM-01 | User management | Authorized Admin can list, create, edit, disable, and restore supported accounts. |
| ER-ADM-02 | Course management | Authorized Admin can list, create, edit, archive, and restore Course Offerings. |
| ER-ADM-03 | Topic management | Admin and assigned Teachers can list and manage Topics in their authorized scope; active Topics are available for new uploads. |
| ER-ADM-04 | Membership management | Authorized Admin can assign, revoke, and restore course memberships; subsequent access reflects current authorization. |
| ER-AI-01 | Local Whisper transcription | Configured local transcription successfully processes supported audio in an approved environment. |
| ER-AI-02 | Remote API transcription | Configured audio-capable API provider successfully processes supported audio. |
| ER-AI-03 | Environment-controlled provider selection | Switch transcription strategies through process environment configuration without source changes; keep provider credentials isolated. |
| ER-AI-04 | MP4 processing | Extract a supported MP4 audio track and pass it through the transcription/conversion pipeline; no visual-content understanding is implied. |
| ER-AI-05 | Transcript and timestamp preservation | Retain transcript text and authentic timestamps when supplied by the provider; missing timestamps remain absent. |
| ER-AI-06 | Structured content display | Authorized course members can view converted educational content in the running application. |

Proposed management boundaries: preserve historical learning records through lifecycle states rather than destructive deletion; Admin does not automatically inherit Student/Teacher business privileges or private answer access. Exact lifecycle and DTO policies require later design review.

## 5. Scope and priority boundaries

**Required delivery:** complete US-04 and US-07 in Real Mode; regress the other five original MVP stories; enforce security boundaries; collect final use-case/NFR evidence and prepare reproducible startup documentation, report, and demonstration.

**Planned extensions:** the three independent frontends, basic administration, dual transcription strategies, bounded MP4 processing, transcript preservation, and structured content display. Prioritize original MVP acceptance and final verification if extension scope must be reduced.

**Deferred or excluded:** full AutoNote note generation, timestamp-linked playback, knowledge graphs/GNNs, video-frame understanding, asynchronous job queues, microservices migration, advanced permission editors, multiple administrator levels, Teacher/Admin self-registration, recursive Practice, hard deletion of historical learning records, and separate Demo implementations in each new application.

## 6. Open implementation decisions

Resolve in later design phases before the corresponding code changes:

- Frontend workspace and shared-package layout, independent builds, route structure, and migration strategy.
- Session namespacing, role binding, cookie lifecycle, Origin allowlist, CSRF handling, cache isolation, and session revocation.
- Admin bootstrap, precise permissions and writable fields, archive/recovery semantics, historical access, and repository/seed consistency.
- HTTP paths, DTOs, error codes, indexes, and operation-id scoping for new endpoints.
- Targeted Practice inputs, exact duplicate-detection mechanism, behavior on insufficient valid candidates, and cross-practice question reuse policy.
- Provider configuration names and compatibility, optional local dependencies, model/device selection, authentic transcript representation, media validation, file/duration limits, retry semantics, and timeout/concurrency bounds.
- Real Mode test protocols, Atlas restart verification, provider quality, performance, usability, accessibility, and network interruption evidence.

## 7. Historical alignment and change control

- [AD-03](../design/API_CONTRACT.md), [AD-01/AD-02](../design/DATA_MODEL.md), and the [traceability matrix](../requirements/REQUIREMENTS_TRACEABILITY.md) retain the earlier variable-size Practice decision. M5-D05 explicitly supersedes that count; the remaining source and immutability rules continue to apply.
- Historical trusted provisioning without enrollment-management UI is expanded by the planned Admin functionality and assigned-Teacher Topic management. Public Student registration remains permitted without self-enrollment.
- The [known issues register](../KNOWN_ISSUES.md) and [current architecture](../CURRENT_ARCHITECTURE.md) describe the historical implementation, not the completed M5 target. Their earlier unapproved-extension labels are not evidence of current implementation or full team approval.
- Preserve historical submitted reports and design documents. Reconcile affected architecture, data model, API, requirements, and README documentation after the corresponding M5 designs and implementation are verified.
- No code changes, test execution, service startup, database access, or AI calls are implied by this document.
