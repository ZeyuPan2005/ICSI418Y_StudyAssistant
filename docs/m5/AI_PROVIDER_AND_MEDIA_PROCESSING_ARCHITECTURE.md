# Milestone 5 — AI Provider and Media Processing Architecture

| Document control | Value |
| --- | --- |
| Task | M5-P2-04 |
| Project | Study Assistant — Team 01 |
| Baseline | `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1` |
| Status | Proposed technical design; prepared for team review |
| Inputs | [M5 scope](REQUIREMENTS_AND_SCOPE.md), [frontend](MULTIPLE_FRONTEND_ARCHITECTURE.md), [authentication](AUTHENTICATION_AND_SESSION_ARCHITECTURE.md), [administration](ADMINISTRATION_BACKEND_ARCHITECTURE.md), P0-05 source audit |

## 1. Authority and scope

M5-D08 retains bounded synchronous HTTP with controlled concurrency; M5-D09 confirms transcription, available authentic timestamps and structured content display. ER-AI-01–06 define the planned extensions. Retain Express as the sole browser-facing authorization and persistence boundary; Python performs media extraction, transcription and model inference only. Keep US-01/02 regression and US-04 delivery ahead of optional polish. No video-frame understanding, complete AutoNote note system, timestamp-linked playback, GNN, queue or additional service. Mechanisms below are engineering proposals, not additional approved requirements.

## 2. Baseline and reuse

- `ai/services/conversion_service.py` dispatches PDF/PPTX extraction or `transcribeAudio`, then calls `extractConcepts`. `ai/processors/audio_processor.py` uses synchronous OpenAI SDK transcription and returns a list containing source/text; no timestamps. `ai/services/concept_service.py` and `quiz_service.py` use AsyncOpenAI and Pydantic validation. Preserve document extraction and current regular-quiz behavior.
- `ai/routes/conversion.py` reads bounded multipart bytes and returns `data` and `requestId`; `ai/main.py` checks the internal service key. `server/ai-client.js` sends private HTTP requests with a timeout. `server/materials-router.js` owns conversion state changes; the persistent material adapter stores converted content via repositories. No Python MongoDB access.
- Current formats MP3/WAV/PDF/PPTX; Express and Python each maintain allowlists; Python service also hardcodes a 25 MiB cap independently of the route's environment limit. The MP3 smoke failure was a provider 503, not evidence of a broken upload route.
- Legacy `legacy/AutoNote/recordAPI_helper.py` contains FFmpeg extraction, device detection, local Whisper, timestamp segments and topic/abstract calls. `transcriber_Wang.py` forces CUDA and runs at import. Reuse ideas, not legacy entry points, unsafe shell commands, automatic dependency installation, fixed temporary filenames, credentials, `eval`, or per-request model loads. Keep historical source unchanged.
- Current dependencies are in `ai/req.txt` (not requirements.txt); they are unpinned and do not include Torch/Whisper. `ai/test_model_configuration.py` has mocked provider-configuration tests. No current hardware/runtime verification is implied.

## 3. Target component boundaries

```mermaid
flowchart TD
    Browser[Student or Teacher App] --> Express[Express material API]
    Express --> Convert[Private Python conversion endpoint]
    Convert --> Dispatch[Conversion service]
    Dispatch --> Docs[PDF / PPTX extractors]
    Dispatch --> Media[Audio / MP4 media handling]
    Media --> Select[Transcription provider selector]
    Select --> Local[Local Whisper]
    Select --> Remote[Remote audio API]
    Local --> Transcript[Normalized transcript]
    Remote --> Transcript
    Docs --> Structure[Structured content service]
    Transcript --> Structure
    Structure --> Validate[Validated conversion response]
    Validate --> Express
    Express --> Store[Repository and protected file storage]
```

Suggested new modules: `ai/processors/transcription/provider.py`, `local_whisper.py`, `api_provider.py`, `ai/processors/media_processor.py`; keep `audio_processor.py` as a compatible facade until callers and tests migrate. A small typed result and provider factory are sufficient; avoid a large plugin framework. Keep `extractConcepts` separate from transcription. Local transcription does not mean local LLM inference: the existing text provider still receives extracted educational text for structured conversion and quiz generation.

## 4. Configuration and provider selection

| Proposed variable | Default / behavior |
| --- | --- |
| `AUDIO_TRANSCRIPTION_PROVIDER` | `api` for compatibility; explicit `local` selects Whisper; reject unknown values |
| `LOCAL_WHISPER_MODEL` | `base`; optionally configure supported model names |
| `LOCAL_WHISPER_DEVICE` | `auto` (CUDA if available, otherwise CPU); explicit unavailable CUDA fails clearly |
| `FFMPEG_PATH` | `ffmpeg`; resolve executable without invoking a shell |
| `AUDIO_API_BASE_URL` | Independent audio endpoint, when dedicated audio configuration is selected |
| `AUDIO_API_KEY` | Independent credential; never log or return it |
| `AUDIO_API_MODEL` | `whisper-1` for dedicated API mode |
| `AUDIO_API_TIMEOUT_SECONDS` | Proposed 120, subject to measured provider behavior |
| `AI_MEDIA_MAX_DURATION_SECONDS` | Proposed 600 seconds initial bounded media scope |
| `AI_MEDIA_CONCURRENCY` | Proposed 1 active media inference per Python process |

Preserve `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_AUDIO_MODEL`, `OPENAI_CONCEPT_MODEL`, `OPENAI_QUIZ_MODEL`, `OPENAI_TIMEOUT_SECONDS`. If no dedicated audio configuration is supplied, API mode uses the existing audio configuration exactly as before. If dedicated audio endpoint/key configuration is supplied, validate them as a separate credential set; do not inherit a key across endpoints. Validate positive finite timeouts and allowed enum values; do not require local dependencies in API/document-only mode. Configure at process startup; restart to change provider. No silent provider fallback, especially local-to-remote. Never send actual credentials in browser code, docs or tests. Proposed variables and defaults require Phase 3 agreement before implementation.

## 5. Local Whisper strategy

Lazy-import Torch and Whisper only for local use. Cache one model per configured model/device in the process; guard first load and inference with a bounded concurrency mechanism. Use FP16 on supported CUDA, FP32 on CPU. Explicit device errors are not silently swallowed. Load model weights in a controlled setup step or authorized first use; document cache path, initial download and cold-start latency. Do not download models or install dependencies during automated tests. Use an isolated Conda environment compatible with the existing `icsi418y` setup; document tested Python/Torch/CUDA/Whisper versions after actual verification. Start with `base`, then evaluate `turbo` on the available RTX 4060 Laptop GPU; no speed or memory guarantee before testing.

## 6. Remote strategy and normalized transcript

Maintain remote API behavior for MP3/WAV and extracted audio. Request timestamp-capable output only when the configured provider supports it; document capability and do not assume arbitrary OpenAI-compatible endpoints implement it. An ordinary text response remains valid. Normalize both providers into an internal transcript object:

```json
{
  "text": "Example lecture transcript.",
  "segments": [{"segmentId": "seg-1", "startSeconds": 0.0, "endSeconds": 3.5, "text": "Example lecture transcript."}]
}
```

Example values are synthetic. `text` must be nonblank. Segment IDs unique; offsets finite and nonnegative, end >= start, ordered by start; validate against measured duration when available with a defined tolerance. Do not demand nonoverlap from all providers. Use empty segments when timestamps are unavailable; do not invent offsets, duration, or provenance. Raw transcript remains distinct from LLM-condensed `plainText`. Preserve original segment text and numeric precision. A compatibility adapter supplies source/text records to the existing concept service; provider-specific objects do not escape the provider layer.

## 7. Media extraction, validation and resource bounds

Support MP4 audio only, first usable audio track (proposed), reject no-audio/corrupt/unsupported media clearly. Use FFmpeg and FFprobe as configured external dependencies, not auto-installed tools. Validate the existing extension/MIME allowlist and actual decodability; MIME hints alone are not proof. Use server-generated paths in unique per-request temporary directories, no shell, bounded subprocess timeout and sanitized diagnostic output. Extract a supported mono audio representation (proposed 16 kHz PCM WAV for local processing; remote format chosen to meet provider limits). Always clean up derived temporary files; never remove the Express-owned original upload. Do not expose arbitrary file paths or URLs to subprocess arguments. Bound media duration, decoded output bytes, concurrent jobs and request bytes; do not silently truncate a long lecture. Check derived audio size separately from original upload size. An MP4 with no audio is not a successful conversion.

Keep 25 MiB initial input cap, unify the Python route/service limit and document alignment with Express `MATERIAL_MAX_BYTES`. A larger limit is a later measured decision, not an automatic consequence of supporting MP4. Express currently buffers uploads and Python accumulates request bytes; do not promise full-length video support. Add MP4 only once client validation, server allowlist/MIME mapping, Python dispatch and tests are aligned. Existing PDF/PPTX/MP3/WAV paths must continue working.

## 8. Synchronous HTTP and execution budget

Retain `/internal/v1/convert` and explicit public Process operation. Offload blocking local inference, remote synchronous SDK calls and media subprocess work from the FastAPI event loop (bounded worker execution). A per-process capacity gate must cover actual work until it finishes, including when the HTTP caller disconnects. Prefer reject-busy with a safe retryable response rather than an unbounded queue; keep one worker process for the initial local GPU setup. Do not assume cancelling a coroutine or timing out Express terminates a running thread/GPU inference. Enforce subprocess and remote-call timeouts; measure local inference and reserve capacity until completion. No unsafe forced thread termination.

Use a coherent budget across extraction, transcription, structured-content inference and Express `AI_INTERNAL_TIMEOUT_MS`; proposed initial conversion budget 180 seconds, subject to smoke results. Per-stage timeouts must fit within total budget; use monotonic elapsed time and remaining budgets for operations that support cancellation. If local inference exceeds the request deadline, discard its late output and release capacity only after it stops. Do not persist late results through an expired request. Keep quiz-generation latency target NFR-01 independent of conversion timeout. No background job or polling API is introduced.

## 9. Conversion state and failure recovery

```text
notStarted --claim--> processing --validated content commit--> ready
                         |
                         +--failure / timeout--> failed --retry claim--> processing
```

Express owns state; Python returns data/errors only. Allow atomic claims from notStarted or failed, reject concurrent claim and ready reprocessing in first release. Add a processing-attempt token (proposed) so stale completions cannot overwrite newer work; conditional persistence and finalization must verify the token. Resolve atomic content/state publication in Phase 3: never expose partial/stale ConvertedContent as Ready. On Express restart, reconcile abandoned processing claims with bounded age and safe ownership checks; do not blindly reset active jobs. Keep upload bytes on conversion failure. On lost response the client reloads authoritative status before retrying. Retry is explicit, not silent fallback. UI displays safe error even while failed, clears busy state, refreshes status, and offers retry when allowed. Error envelope must map unsupported media, no speech, invalid response, provider unavailable, busy and timeout consistently; do not expose SDK stack traces, transcripts or credentials. Exact codes and state fields remain Phase 3 work.

## 10. Persistence and educational content display

Preserve existing `ConversionResponse` fields `language`, `plainText`, `sections`, `warnings`. Proposed optional transcript field for media conversions contains validated raw text and segments; attach it after LLM output validation, never ask the LLM to regenerate source timestamps. Keep section IDs and text compatible with current Quiz validation. Express validates the response before persistence, and stores through the existing ConvertedContent repository; no additional collection needed in initial design. Bound transcript/section size and avoid exposing protected storage paths. Legacy document records without transcript remain valid. If provenance links from sections to segments are introduced later, validate every referenced segment ID; no invented timing. Exact DTO and storage schema are Phase 3 decisions.

Student/Teacher with current course membership may view shared processed content. Admin has no implicit material-content access. Shared course-features package renders Overview, Content and role-appropriate Quiz actions; show sections and optional raw transcript/time labels, not a fake player. Student-only generation remains guarded by backend. Never render model HTML unsafely; render as escaped text or sanitized supported Markdown. For failed/unprocessed files show truthful state rather than stale content. No extra full-note model call in M5. Course Topic management remains independent from automatically extracted sections.

## 11. Integration with Quiz and Practice

Regular and Practice retain exactly ten validated candidates, Express-owned answer keys, Start-time Attempt and immutable Result. US-04 uses a separate generation task and contract; use the missed question snapshots, topic IDs and available source references to target content. Do not make Practice dependent on timestamps or MP4 support. Existing PDF-based flow must work independently. Source question exclusion, idempotency and exact candidate validation are Phase 3 decisions; no automatic recursive practice or grade changes. Topic archive behavior remains coordinated with the administration design.

## 12. Small implementation tasks (proposed)

| ID | Single objective | Acceptance gate |
| --- | --- | --- |
| AI-01 | Parse provider configuration | Legacy API defaults and explicit separate credentials tested; invalid values rejected |
| AI-02 | Define normalized transcript and compatibility adapter | Text-only and timestamp fixtures validated |
| AI-03 | Extract remote provider | Existing four configuration tests preserved or equivalently migrated; no live calls |
| AI-04 | Implement local Whisper provider | Mocked loader/device tests; lazy import, cache and failure semantics |
| AI-05 | Implement FFmpeg/FFprobe helper | Synthetic media tests, safe arguments, timeout and cleanup |
| AI-06 | Bound media execution | Event loop responsive; concurrency held until actual work completes |
| AI-07 | Integrate media transcription into conversion | Existing document path unchanged; valid audio reaches concept service |
| AI-08 | Unify size/duration checks | Boundary and oversized input/derived output tests |
| AI-09 | Align MP4 support across layers | MP4 upload/process contract tests; no-audio failure |
| AI-10 | Repair conversion claim/retry lifecycle | Concurrent and stale requests cannot publish invalid content |
| AI-11 | Persist raw transcript and optional timestamps | Old records remain readable; exact metadata retained |
| AI-12 | Render structured content and processing errors | Both authorized roles see content; retry and empty states correct |
| AI-13 | Controlled environment and live smoke verification | Record dependency versions, provider, device, duration, timings and result |

Split cross-layer tasks further if needed. Each task requires a narrow file allowlist, tests, diff review and explicit commit approval. Prioritize failure recovery and original audio/document workflow over optional MP4 or presentation polish if time is limited.

## 13. Verification and open decisions

Mock API success/failure/empty response and provider config; mock CPU/CUDA model loading and inference; test timestamp validation, no-audio/corrupt video, limits, missing FFmpeg, path handling, temporary cleanup, busy/timeout/late completion and failed-to-processing retries. Test actual supported PDF/PPTX and approved short MP3/WAV/MP4 fixtures through Express and persistent storage; verify displayed content after refresh/restart and correct role/course authorization. Test local and remote independently; if remote provider unavailable, record Blocked/Unverified with reason rather than claiming success. Use fictional or authorized educational content; remote processing may transmit audio or extracted text, even with local Whisper. Document cost/privacy and obtain authorization before live calls. Never use private recordings or log raw content in tests.

Phase 3 must finalize exact env defaults, duration/output bounds, error envelope, processing token/state reconciliation, transcript DTO and persistence validation, and quiz/practice contracts. Hardware capability, runtime latency, provider availability and dependency compatibility remain unverified. Full team approval remains outstanding. This document is a static design; no source code, repository, service, database or provider was modified or executed.
