# NFR measurement worksheet (timing and participant trials not performed)

Use the exact procedures in [final acceptance evidence](FINAL_ACCEPTANCE_EVIDENCE.md). Record date, operator, SHA, browser/device, network, isolated dataset, provider/model, and authorized test scope. Keep secrets and actual student records out of the repository.

## NFR-01 / NFR-02 timing

| Trial | NFR-01 elapsed s | 10 questions visible? / error | NFR-02 elapsed s | Correct result visible? / error |
| --- | --- | --- | --- | --- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |
| 6 | | | | |
| 7 | | | | |
| 8 | | | | |
| 9 | | | | |
| 10 | | | | |
| 11 | | | | |
| 12 | | | | |
| 13 | | | | |
| 14 | | | | |
| 15 | | | | |
| 16 | | | | |
| 17 | | | | |
| 18 | | | | |
| 19 | | | | |
| 20 | | | | |

NFR-01 <=30 s successes: __/20 (target 18). NFR-02 <=3 s successes: __/20 (target 19). Verify <=30-slide processed source / 100 saved results respectively. Record failures, not only successes.

## NFR-04 first-time users

| Anonymous participant | Time s | Completed? | Help needed? | Notes |
| --- | --- | --- | --- | --- |
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |
| P4 | | | | |
| P5 | | | | |

Unassisted completion within 600 s: __/5 (target 4).

## NFR-03, 05, 06 and remaining acceptance checks

| Check | Actual observation / status | Evidence reference |
| --- | --- | --- |
| Student deadline POST/PATCH/DELETE denied, record unchanged | POST/PATCH 403; DELETE guard inspected, not independently executed; Unverified (partial) | E1; backend-a.js; integration.test.js |
| Student foreign private answers denied | HTTP 404 | E1; quiz.test.js |
| Keyboard-only upload and native chooser, visible focus | Operator reported no problems | E9; E1 Demo |
| Keyboard-only answers and submit, visible focus | Operator reported no problems | E9; E1 Demo |
| Browser Offline before submit, same-session reconnect retains selections | Operator reported no problems | E9; E1 Demo |
| US-01 missing/unsupported file visible error, no new material | Isolated validation evidence only | E1 |
| US-02 unprocessed material explanation, no quiz created | Operator reported no problems | E8 |
| US-05 invalid deadline validation, no saved record | Operator reported no problems with supplemental check; exact per-field observations not supplied | E8 |

Mark Pass, Fail or Unverified only from actual observation. If a test cannot be run, record reason.

Final disposition: NFR-01/02/04 Unverified (no formal trials); NFR-03 Unverified (partial); NFR-05/06 PASS by aggregate operator confirmation. See final acceptance evidence for limitations.
