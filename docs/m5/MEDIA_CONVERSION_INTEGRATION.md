# M5-066–073 — Media conversion integration

> M5 final-release reference (2026-12-04): this document preserves its earlier checkpoint/plan. See [final evidence and current status](FINAL_ACCEPTANCE_EVIDENCE.md) and [current architecture](../CURRENT_ARCHITECTURE.md). Earlier proposed/deferred labels may have been superseded by implemented M5 features; original requirement IDs are unchanged.

Implementation handoff for the shared Express backend and independent Student/Teacher applications. The previous PDF/PPTX extraction, transcription providers, concept generation, regular quiz and practice services are reused; no second AI pipeline is introduced.

## Processing contract

- The existing `POST /api/courses/:courseId/materials/:materialId/process` accepts an explicit conversion or retry for authorized Student/Teacher accounts. Stored bytes remain unchanged. A ready material is returned without reprocessing.
- The backend assigns a unique processing attempt token and a finite lease. Active attempts conflict; a failed material or an expired leased attempt may be claimed again. A stale token cannot publish or fail a newer attempt. Legacy `processing` rows without a lease require operator inspection rather than automatic takeover.
- For MongoDB, the conditional state transition and converted-content replacement use the same session transaction. A matching ready record is checked after an ambiguous transaction result. Memory repositories publish equivalent state and content synchronously. Real Atlas transaction behavior still requires live verification.
- The current session and assigned course are checked again after AI processing and before publication. Public material views hide storage paths and claim tokens, report `canRetryConversion` and the safe `conversionErrorCode`, and expose converted content only when ready. The client reconciles failures against the server's state before offering a retry.
- Converted content has language, plain text, distinct structured sections, warnings, and optional transcript. Timestamp segments preserve actual provider values, with no fabricated timestamps. Text-only transcription and older document conversions remain supported. Invalid or oversized output is rejected before publication. Regular/practice quiz generation continues to use the structured content rather than receiving a duplicate raw transcript field.

## Supported materials and runtime configuration

Real Student/Teacher uploads: PDF, PPTX, MP3, WAV, MP4. The MP4 path extracts its first audio stream only; it does not interpret images, slides in the video, or other visual frames. MIME validation occurs in Express and Python; actual decodability is checked in the media pipeline. The legacy Demo retains its original simulated four-format behavior.

| Setting | Default / guidance |
| --- | --- |
| `MATERIAL_MAX_BYTES`, `AI_MAX_FILE_BYTES` | 26214400 bytes; positive integer, no more than 25 MiB, align both services |
| `AI_MEDIA_MAX_DURATION_SECONDS` | 600 seconds; no more than 600 |
| `AI_MEDIA_SUBPROCESS_TIMEOUT_SECONDS` | 30 seconds per subprocess |
| `AUDIO_TRANSCRIPTION_PROVIDER` | `api`; select `local` explicitly for local Whisper |
| `LOCAL_WHISPER_MODEL`, `LOCAL_WHISPER_DEVICE` | `base`, `auto`; explicit `cuda` requires a usable CUDA runtime |
| `FFMPEG_PATH`, `FFPROBE_PATH` | `ffmpeg`, `ffprobe`; required for media, not PDF/PPTX |
| `AI_CONVERSION_TIMEOUT_SECONDS` | 180 seconds, Python processing budget |
| `AI_INTERNAL_TIMEOUT_MS` | 190000 ms, existing shared Express AI request timeout; set above Python budget |
| `MATERIAL_PROCESSING_LEASE_MS` | AI internal timeout + 20000 ms (210000 by default); must exceed timeout by at least 10000 ms |

Local Whisper additionally requires PyTorch, Whisper and FFmpeg on PATH; install and test in the approved environment before using it. The API provider remains the default and can use dedicated audio credentials configured as a pair. Structured notes still use the existing configured text provider, even when transcription is local. Do not put provider credentials in the repository. No automatic remote fallback or paid retries are introduced. The technical timeout is not a change to the original NFR targets.

## Verification boundary

The batch supplies unit tests, isolated Memory HTTP retry/authorization tests, mocked Mongo transaction tests, Python media/worker/HTTP tests and an additional browser scenario covering the real Student/Teacher UI with an isolated Express backend and simulated AI output. The browser scenario uses deliberately synthetic file bytes and does not prove real video decoding or model quality. Separate FFmpeg smoke evidence can demonstrate actual audio extraction without invoking a model. The full local Runner must pass before the code-integration checkpoint is accepted. Real MongoDB transactions, actual local/API Whisper inference, provider availability, restart recovery and NFR measurements remain M5-074/077–079 acceptance work. Do not mark them complete from mock results.

Known limits: conversion leases and worker admission are separate mechanisms; leases guard publication, not cancellation of already-running inference. Worker admission is per Python process, not a distributed GPU scheduler. Current course authorization is rechecked before publication, not as part of a distributed authorization transaction. No migration of old unleased processing rows is performed automatically. Existing stored content should be checked during live acceptance before changing production configuration.
