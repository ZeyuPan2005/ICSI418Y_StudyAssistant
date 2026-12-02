# Known issues and follow-up register

This register separates observed limitations from unverified acceptance. Statuses describe the current repository baseline `a229d3f`; they do not approve proposed architecture changes.

| ID | Status | Evidence / impact | Priority | Proposed next step |
| --- | --- | --- | --- | --- |
| KI-01 | Open | No Administrator role or administration UI exists. Course, Topic and membership provisioning is trusted development data. | Medium | Obtain team approval for the proposed Administrator scope before designing routes or persistence changes. |
| KI-02 | Open | Development seed currently provides predefined Courses and Topics; the Atlas smoke dataset reported only one active Topic (`Introduction`). | Medium | Add approved fictional Topics through provisioning; do not let clients create authoritative Topics. |
| KI-03 | Open | No dynamic AI Topic identification/association workflow is implemented. Manual Topic selection and server validation are implemented. | Medium | Decide whether AI Topic suggestions are required and define review/ownership rules. |
| KI-04 | Historical divergence | M3 Question Bank and retake assumptions differ from the current material-grounded AI path and one-Attempt-per-Quiz model. | Medium | Preserve M3 as history; record any accepted retake or generation changes in the decision register. |
| KI-05 | Open | US-04 Follow-up Practice is not complete in Real Mode. | High | Implement and verify a separate targeted Quiz/Attempt/Result only after the selected M4 baseline is accepted. |
| KI-06 | Open | US-07 Teacher Result Review is not complete in Real Mode. | High | Define authorized submitted-only review DTOs and verify course/student isolation. |
| KI-07 | Open | Earlier live generation showed a tendency toward answer option A and some questions were too abstract. | Medium | Evaluate provider prompts, source grounding and question quality with a recorded sample. |
| KI-08 | Blocked | The December 1, 2026 MP3 test reached the Python Audio Processor, but the configured provider returned HTTP 503: `No available channel for model whisper-1`. Audio concept extraction and audio Quiz generation were not reached. | High | Obtain an approved audio-capable provider or evaluate local Whisper; neither option is approved or implemented. |
| KI-09 | Partially evidenced | A Windows smoke observation reported connected Atlas health and persisted records, but independent restart recovery for all entities and file references is not fully documented. | High | Repeat a controlled nonproduction restart/reconnect test and capture exact SHA, database and artifacts. |
| KI-10 | Unverified | Deadline persistence and alert recovery after Atlas restart have not been separately demonstrated. | High | Verify Teacher write, Student read, day 0/+7/+8 behavior and edit/delete recovery after restart. |
| KI-11 | Open | Original NFR-01 through NFR-06 lack complete timing, usability, keyboard and network-interruption evidence. | High | Run the original M2 evidence protocol; do not substitute unit-test counts. |
| KI-12 | Open | Local session storage is process memory; restarting Express invalidates sessions. Protected file storage is local to the server host. | Medium | Choose a deployment session store and file backup/recovery policy before shared deployment. |
| KI-13 | Open | Upload-operation lookup and ambiguous-response recovery remain deferred; conversion processing is synchronous. | Medium | Freeze operation-id and retry/reconciliation behavior, then add recovery tests. |
| KI-14 | Open | Optional AI explanations are not a complete public Result-feedback workflow and must never alter score or answers. | Low | Choose a separate versioned feedback record and expose it only after approval. |
| KI-15 | Informational | Earlier Codex runs encountered DNS and filesystem permission failures. They are environment observations, not confirmed application defects. | Low | Reproduce only when needed in an authorized environment and record the exact command/error. |
| KI-16 | Investigation pending | Three Express tests failed in an earlier local run; the latest reported baseline run passed 16/16, so the original root cause is unknown. | Medium | Reproduce in a clean, documented environment before attributing the failure to code. |
| KI-17 | Verification pending | The MP3 failure may not be sufficiently visible in the frontend processing-error state. | Medium | Verify the Real Mode error path in the browser and improve feedback only after confirming the UI behavior. |
| KI-18 | Open | AutoNote contains FFmpeg/video-to-audio and local Whisper code, but it has not been migrated into the current application. MP4 support is only a proposed enhancement. | Low | Preserve AutoNote as historical material; approve any migration or MP4 scope before implementation. |

## Acceptance interpretation

The selected delivery target remains US-01, US-02, US-03, US-05 and US-06. All seven original MVP stories remain in scope; US-04 and US-07 are not stretch stories. Code presence, mocked tests, Demo regression or one live smoke path do not by themselves mark a story Complete. See [ACCEPTANCE_MATRIX.md](requirements/ACCEPTANCE_MATRIX.md) for the evidence required per story.

## Proposed administration scope

Administrator functionality is a proposed extension: create/edit/archive Courses, manage Topics, assign/revoke CourseMemberships and perform limited account management with server-enforced authorization. It is not implemented, not part of the original MVP denominator and must not be counted toward completion until the team approves it.
