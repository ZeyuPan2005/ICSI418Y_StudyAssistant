# M5-P3-05 — AI Conversion and Internal HTTP Contract

Status: proposed implementation contract, pending review. Baseline `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1`. Inputs: [AI architecture](AI_PROVIDER_AND_MEDIA_PROCESSING_ARCHITECTURE.md), [Data](DATA_MODEL_AND_PERSISTENCE.md), [Quiz API](QUIZ_AND_TARGETED_PRACTICE_API.md), [Auth API](AUTHENTICATION_AND_ADMINISTRATION_API.md). Preserve existing Express/Python boundary and M5-D08/D09.

## 1. Public material surface

Preserve GET/POST `/api/courses/:courseId/materials`, GET `.../materials/topics`, GET `.../materials/:materialId`, GET `.../materials/:materialId/file`, POST `.../materials/:materialId/process` and existing quiz generation route. Student/Teacher only, active course membership; shared course material, not personal uploads. Upload validates multipart file and topicIds JSON array of unique nonempty active same-course IDs, file type and limits. Reuse Upload-Operation-Id, compare canonical inputs and content digest when available on new writes; same operation returns same material, conflicting reuse 409. No storage keys/path in DTO. File download through authenticated fetch with app context, safe filename/content disposition and no-store; browser must revoke blob URL. No arbitrary client file paths/URLs. Add MP4 (`video/mp4`) only after all layers support it; retain PDF/PPTX/MP3/WAV MIME allowlists (WAV also audio/x-wav). Validate actual decodability; declared MIME not proof. No new material format claim until tests pass.

Processing POST empty body; server claims operation from notStarted/failed; processing conflict 409 CONVERSION_CONFLICT; ready returns current ready DTO idempotently (no reprocessing); not ready returns no content. Success 200 `{data:MaterialView}`; existing material fields remain, additive safe conversionErrorCode and convertedContent only when ready/consistent. `convertedContent` retains materialId,language,plainText,sections,warnings, optional transcript. Do not expose token/lease/storage paths. On error return safe envelope, refresh detail to authoritative state; UI shows failure regardless of ready condition. Client never supplies claim token. Retry explicit, one click at a time; reload after uncertain outcome, not unconditional replay.

## 2. Internal HTTP

Express only -> Python loopback `127.0.0.1:8001`, existing X-Internal-Service-Key and X-Request-Id, constant-time key check, no browser access or Atlas credentials. POST `/internal/v1/convert` multipart `file` and JSON `metadata` containing materialId,filename,mimeType; server-owned bytes. Validate object shape, required fields, filename and metadata/file consistency; no raw paths or credentials. Proposed optional `budgetMs` (bounded server-to-server), never browser-supplied authority. Success envelope `{data:{materialId,language,plainText,sections,warnings,transcript?},requestId}`. Verify materialId correlation and schema at Express before writing. POST `/internal/v1/generate-quiz` JSON preserves regular payload, adds practice fields per P3-03. Exactly ten candidates. No model-provided grades or persistence. Existing health endpoint returns `{status:"healthy"}`; fix client to handle this explicitly or migrate both together to envelope. Health is process liveness, not provider readiness; no live model call per health probe.

## 3. Limits and configuration (initial proposals)

| Setting | Initial default / invariant |
| --- | --- |
| MATERIAL_MAX_BYTES / AI_MAX_FILE_BYTES | 25 MiB each; align deployment values; one Python config parser shared by route/service |
| AI_MEDIA_MAX_DURATION_SECONDS | 600; check actual duration and bound decoding; no truncation |
| AI_MEDIA_MAX_DECODED_BYTES | 25 MiB; separate derived output cap |
| AI_CONVERTED_MAX_BYTES | 8 MiB final BSON document budget including metadata; cap HTTP response and JSON sizes separately |
| AUDIO_TRANSCRIPTION_PROVIDER | api (legacy default), local or api only |
| LOCAL_WHISPER_MODEL / LOCAL_WHISPER_DEVICE | base / auto; explicit cuda fails if unavailable |
| FFMPEG_PATH / FFPROBE_PATH | ffmpeg / ffprobe; executable paths, no auto-install |
| AUDIO_API_BASE_URL / AUDIO_API_KEY | paired dedicated credentials or neither; never leak text key to separate audio endpoint |
| AUDIO_API_MODEL / AUDIO_API_TIMEOUT_SECONDS | whisper-1 / 120 in dedicated mode |
| OPENAI_* | preserve existing text/audio defaults, explicit override; no fallback from local to remote |
| AI_MEDIA_CONCURRENCY | 1 actual workload per process; single Python worker for local GPU |
| AI_CONVERSION_BUDGET_MS | 180000 Python total proposed; cap stage deadlines by remaining time |
| AI_INTERNAL_TIMEOUT_MS | 190000 proposed Express conversion timeout (must exceed Python budget plus bounded network overhead); retain configurable existing env |
| MATERIAL_PROCESSING_LEASE_MS | 210000 proposed, must exceed Express timeout plus bounded publication margin |

Separate quiz timeout may be added later; NFR-01 target remains 30 seconds, not changed by a larger technical timeout. Validate positive finite config and coherent budgets; reject malformed configuration rather than silently overriding. Document observed versions and measured latencies before final freeze. Model defaults are not availability guarantees. No actual keys in docs. Configure text provider even for local transcription when structured content uses remote inference.

## 4. Providers and normalized transcript

`transcribeAudio` facade selects provider from startup configuration; lazy import local Torch/Whisper, cache model, lock loading and inference; auto selects supported CUDA else CPU, explicit CUDA failure; CPU FP32/CUDA FP16 where supported. Preserve model configuration tests. Remote SDK uses bounded per-call timeout, no automatic paid retry, legacy credentials when no dedicated audio config; timestamp-capable response only when provider supports it. Validate `{text:string,segments:[{segmentId,startSeconds,endSeconds,text}]}` nonblank raw text, unique segment IDs, finite ordered starts, nonnegative end>=start; segments may overlap. Compare end against probed duration with proposed 1 second tolerance. Empty segments allowed for text-only API; never synthesize timestamps. Keep transcript separately after LLM response validation; do not ask LLM to recreate raw transcript. PDF/PPTX omit transcript. Structured response requires nonempty language/plainText, nonempty distinct sectionIds/title/text, bounded warnings and optional transcript; validate both ends. Grounding is not proven by schema alone.

FFmpeg/FFprobe run with argument arrays, no shell, no user-supplied paths/URLs, unique request temp directory, local files only, bounded subprocess time and output, safe cleanup on every path. Probe input and choose first usable audio track; reject missing audio/invalid/corrupt/overlong/oversized media. For local MP4 extract 16 kHz mono signed 16-bit PCM WAV, bound actual output bytes (600 seconds ~19.2 MB PCM); remote uses a provider-supported bounded representation. Apply duration/decodability checks to audio too. No video-frame inference. Preserve original protected bytes. PDF/PPTX retain existing extraction; bounded page/slide and extracted-text safety limits to be measured; reject excess instead of truncating grounding evidence. A 25 MiB compressed file is not assurance of bounded decoded size.

## 5. Concurrency and publication

Run blocking subprocess/inference off event loop using bounded executor; admission gate covers actual task including model load until completion even if client disconnects. Reject busy (no unbounded queue). Use monotonic remaining budget for cancellable stages; cannot safely kill running local inference thread. On timeout discard late result, hold capacity until real completion. Express owns claim token, deadline and lease. Atomically claim from failed/notStarted, conditional failure only matching token, expired claims reconcile safely. Transaction verifies state/token/lease and current eligible scope where applicable, upserts valid content and marks ready together; abort on mismatch. Memory equivalent atomic publication. Check ambiguous commit via authoritative read before failure response; do not reset newer claim. Startup reconcile legacy processing/no lease only through explicit operator review. Ready content never silently overwritten. No DB writes from Python, no partial ready, no background job queue.

## 6. Error mapping

Use internal `{error:{code,message},requestId}` and preserve safe code in Express public envelope; FastAPI default detail errors currently differ, implement explicit handlers. Do not expose SDK exception body, paths, model outputs or credentials. Suggested mappings:

| Condition | Internal / public HTTP | Code |
| --- | --- | --- |
| Malformed request | 400 / 400 | AI_INVALID_INPUT |
| Unauthorized internal key | 401 / 503 | INTERNAL_UNAUTHORIZED (public safe integration error) |
| Oversize | 413 / 413 | FILE_TOO_LARGE |
| Unsupported type | 415 / 415 | UNSUPPORTED_FILE_TYPE |
| Invalid/no audio/overlong | 422 / 422 | MEDIA_INVALID / NO_AUDIO / MEDIA_TOO_LONG |
| Empty transcript | 422 / 422 | NO_USABLE_CONTENT |
| Invalid model response | 422 / 422 | AI_INVALID_OUTPUT |
| Missing dependency/provider error | 503 / 503 | AI_PROVIDER_UNAVAILABLE |
| Busy | 503 / 503 | AI_BUSY |
| Deadline | 504 / 504 | AI_SERVICE_TIMEOUT |
| Malformed upstream JSON/envelope | n/a / 502 | AI_INVALID_RESPONSE |
| State/claim conflict | n/a / 409 | CONVERSION_CONFLICT |

Do not treat 500 as validation or silently retry; public requestId for diagnosis only, not operation identity. Failed processing retains material; request failure after committed transaction is ambiguous, refresh status first. Distinguish upload validation failure (no material) from processing failure (stored material remains).

## 7. Verification gates

Mock SDK/provider tests, invalid config and credential pair, lazy import/cache and CPU/CUDA mocks, no silent fallback, local timestamp normalization, remote text-only, file/MIME/size/duration checks, invalid/no-audio media, subprocess error/timeout/cleanup, concurrency and late result, CSRF and cross-course file access, invalid Python response no publication, failed retry, token mismatch, ambiguous commit and restart. Run approved synthetic short MP3/WAV/MP4 with actual local model and separately remote provider only after authorization; record duration/device/model/dependency versions and timing, no claims from mocked responses. PDF/PPTX regression and US-04 independent of media extension. No tests or provider calls executed in this task.
