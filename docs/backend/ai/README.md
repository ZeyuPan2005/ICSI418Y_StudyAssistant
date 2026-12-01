# Backend B — Materials + AI model integration

**Selected direction:** Build a **separate Python HTTP service** for Conversion, Quiz Generation and AI Feedback, called by Express over private HTTP. Python never handles browser sessions, course permissions or Atlas.

You own **three model-facing capabilities**: **Conversion, Quiz Generation, AI Feedback**. You also own Material/Topic upload-readiness endpoints and protected file handling, but **not** Quiz/Attempt/Result persistence or grading.

**Read in order:**
1. [Backend coordination](../README.md) + [Team responsibilities](../../team/TEAM_ASSIGNMENTS.md).
2. **[AI ↔ Express internal contract](AI_MODEL_CONTRACT.md)** and **[private Python HTTP protocol](PYTHON_HTTP_PROTOCOL.md)** — agree the wire format with Backend A and C.
3. [HTTP API](../../contracts/HTTP_API.md) Material/Topic endpoints; [Persistence contract](../../database/PERSISTENCE_CONTRACT.md).
4. [AD-01 C03/C04/C05/C10](../../design/COMPONENT_ARCHITECTURE.md#4-component-architecture); [AD-03 upload/generation design](../../design/API_CONTRACT.md#7-upload-and-generation-operation-contracts); [AD-04 IMP-02/03](../../design/IMPLEMENTATION_PLAN.md#4-small-future-codex-tasks).

**Responsibility split:** Backend A owns shared Express-side HTTP client configuration/auth/error mapping; Backend B owns the private Python service and typed Express-side conversion/quiz/feedback client wrappers; Backend C calls the wrappers, not raw Python URLs.

**First delivery:** Python HTTP stub for three `/internal/v1/*` routes with deterministic fixtures, schema/secret validation and safe errors; then test Express → Python HTTP → Express validation/persistence with no secret/answer leak. Develop Material upload/status alongside this; no live model key needed for stub tests.

**Important:** Original AD-03 selected predefined topic Question Bank for Phase 1. AI-grounded quiz generation is a **proposed scope change** to resolve the original Milestone 2 US-02 content requirement; record approval and external-model data/cost policy before live model calls.

## Local model provider configuration

The Python service reads provider settings from its process environment. Keep credentials outside source control and use placeholders in local setup notes:

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | none (required for live model calls) | Provider credential; never commit or log it. |
| `OPENAI_BASE_URL` | SDK default | Optional OpenAI-compatible provider endpoint, including its `/v1` path when required. |
| `OPENAI_CONCEPT_MODEL` | `gpt-4o-mini` | Concept/structured conversion model. |
| `OPENAI_QUIZ_MODEL` | `gpt-4o-mini` | Quiz generation model. |
| `OPENAI_AUDIO_MODEL` | `whisper-1` | Audio transcription model; the selected provider must support the audio endpoint. |
| `OPENAI_TIMEOUT_SECONDS` | `30` | Per-request SDK timeout. |

For a local custom provider, set `OPENAI_API_KEY=<development-placeholder>`, `OPENAI_BASE_URL=<provider-base-url>`, and only the model variables that differ from their defaults. Automated tests replace the SDK clients and do not make live, paid, or Atlas calls.
