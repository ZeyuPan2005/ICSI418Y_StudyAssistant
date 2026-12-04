# Documentation hub — Study Assistant

Published M5 version: `v1.0.0-m5` (`dd1c3c8`). Functional regression baseline: `a160a71`. Stable pre-redesign tag: `v1.0.1-m5` (`7e3e9d2`). Current application candidate: `4b1df5a`, including frontend redesign. Main may contain later documentation-only updates; team acceptance remains pending.

## Deployment and team verification

- [Deployment and operations guide](DEPLOYMENT.md): Windows and macOS, CPU/CUDA/remote audio, configuration, data isolation and troubleshooting.
- [Team deployment checklist](TEAM_DEPLOYMENT_CHECKLIST.md): record actual results against the final candidate; macOS is not yet verified.

## Start here — final submission

1. [Root README and setup](../README.md)
2. [Current architecture](CURRENT_ARCHITECTURE.md)
3. [Original MVP acceptance matrix](requirements/ACCEPTANCE_MATRIX.md)
4. [Final acceptance evidence](m5/FINAL_ACCEPTANCE_EVIDENCE.md)
5. [Known issues and limitations](KNOWN_ISSUES.md)

## Current technical references

- [M5 document index](m5/README.md): as-built architecture, auth, administration, media, quiz and verification references.
- [Frontend](../client/README.md), [Express](../server/README.md), [AI](../ai/README.md): runnable module instructions.
- [Public HTTP contract](contracts/HTTP_API.md) and [persistence contract](database/PERSISTENCE_CONTRACT.md): shared interfaces; read M5 additions alongside older contracts.
- [Original requirements and traceability](requirements/README.md): M2 IDs remain authoritative for MVP and NFR evaluation.

## Historical development references

| Folder | Purpose |
| --- | --- |
| [design/](design/README.md) | Original AD-01–04 design and proposals |
| [team/](team/README.md) | Earlier role ownership and decisions; not final contribution statements |
| [backend/](backend/README.md) | Earlier backend coordination and wire contracts |
| [frontend/](frontend/README.md) | Earlier frontend migration guide |
| [database/](database/README.md) | Earlier database onboarding |
| [archive/](archive/README.md) | Historical architecture and AutoNote security review |
| [reviews/](reviews/) | M4 implementation alignment review |

Historical documents preserve the state of the project at their respective milestones. Where old role guides or proposed designs conflict with the final implementation, use the current architecture, M5 contracts and source code. Original M2 acceptance wording is not changed. Do not interpret old proposed endpoints or planned features as shipped functionality.
