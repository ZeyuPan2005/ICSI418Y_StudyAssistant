# Backend C — Quiz / Attempt / Grading / Result

**Transport choice:** Express Quiz/Result services call the separate private Python AI service via a shared server-side HTTP client; see the [wire protocol](../ai/PYTHON_HTTP_PROTOCOL.md). Build against a Python HTTP stub first. Backend A owns HTTP client config/auth/timeouts; Backend B owns typed AI request/response wrappers; Backend C consumes those wrappers.

You own **learning-domain business state and HTTP routes**, not model integrations.

**Read in order:**
1. [Backend coordination](../README.md), [Team assignments](../../team/TEAM_ASSIGNMENTS.md).
2. [HTTP API](../../contracts/HTTP_API.md) Quiz/Attempt/Result section + **[AI internal contract](../ai/AI_MODEL_CONTRACT.md)** `generateQuiz` and `generateFeedback`.
3. [Persistence contract](../../database/PERSISTENCE_CONTRACT.md), [AD-02 Quiz/Attempt/Result](../../design/DATA_MODEL.md#3-logical-entities-and-proposed-fields), [AD-03 Sections 5–6](../../design/API_CONTRACT.md#5-proposed-request-and-response-dto-examples), [AD-04 IMP-04](../../design/IMPLEMENTATION_PLAN.md#4-small-future-codex-tasks).

**Own:** request generation orchestration, invoke B's AI Quiz provider from within Express, validate **exactly 10 distinct** questions grounded in the converted material, create immutable snapshot and safe preview, Start the one Draft, revision checked saves, full submit validation, deterministic option grading, one Result per Attempt. For AI feedback: invoke B's model adapter **after** score persistence, without changing submitted answers/grade.

**Current implementation:** scoring, question/answer validation, Quiz snapshot creation, safe previews, Attempt revisions, deterministic submission and Result retrieval are present and covered by memory/mocked tests. Material-based generation uses the shared Express AI client; live provider relevance and full persistent acceptance remain open.

**Do not:** let an AI model decide final score, expose correct option IDs in preview, overwrite a Result after late AI feedback, or silently switch to Demo if the model is unavailable.
