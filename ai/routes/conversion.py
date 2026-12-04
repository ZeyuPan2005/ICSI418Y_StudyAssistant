import json
import os
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Request
from fastapi.responses import JSONResponse
try:
    from ai.services.conversion_service import convertMaterial, file_limit, SUPPORTED
    from ai.services.conversion_worker import ConversionBusy, ConversionTimeout
    from ai.processors.media_processor import MediaTimeout, MediaUnavailable
    from ai.services.quiz_service import generateQuiz
    from ai.services.practice_request import PracticeRequestError
except ModuleNotFoundError:
    from services.conversion_service import convertMaterial, file_limit, SUPPORTED
    from services.conversion_worker import ConversionBusy, ConversionTimeout
    from processors.media_processor import MediaTimeout, MediaUnavailable
    from services.quiz_service import generateQuiz
    from services.practice_request import PracticeRequestError
import logging
import uuid

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/internal/v1")


@router.post("/convert")
async def convert(
    request: Request,
    file: UploadFile = File(...),
    metadata: str = Form(...)
    ):
    request_id = request.headers.get("X-Request-Id") or str(uuid.uuid4())

    def failure(status, code, message):
        return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}, "requestId": request_id})

    try:
        try:
            metadata_data = json.loads(metadata)
        except json.JSONDecodeError:
            return failure(400, 'AI_INVALID_INPUT', 'Invalid conversion JSON.')
        if not isinstance(metadata_data, dict):
            return failure(400, 'AI_INVALID_INPUT', 'Invalid conversion metadata.')
        material_id = metadata_data.get('materialId')
        filename, mime = file.filename or '', file.content_type or ''
        if (not isinstance(material_id, str) or not material_id.strip() or len(material_id) > 256 or
                not filename or metadata_data.get('filename', filename) != filename or metadata_data.get('mimeType', mime) != mime):
            return failure(400, 'AI_INVALID_INPUT', 'Invalid conversion metadata.')
        if mime not in SUPPORTED.get(Path(filename).suffix.lower(), set()):
            return failure(415, 'UNSUPPORTED_FILE_TYPE', 'Unsupported file type.')
        limit = file_limit()
        chunks, total = [], 0
        while chunk := await file.read(1024 * 1024):
            total += len(chunk)
            if total > limit:
                return failure(413, 'FILE_TOO_LARGE', 'File exceeds the maximum supported size.')
            chunks.append(chunk)
        if not total:
            return failure(400, 'AI_INVALID_INPUT', 'Empty file.')
        converted = await convertMaterial(b''.join(chunks), filename, mime)
        return {'data': {**converted, 'materialId': material_id}, 'requestId': request_id}
    except ConversionBusy:
        return failure(503, 'AI_BUSY', 'Conversion worker is busy.')
    except (ConversionTimeout, MediaTimeout):
        return failure(504, 'AI_SERVICE_TIMEOUT', 'Conversion timed out.')
    except MediaUnavailable:
        return failure(503, 'AI_PROVIDER_UNAVAILABLE', 'Media processing is unavailable.')
    except ValueError:
        return failure(422, 'AI_CONVERSION_INVALID', 'Material content could not be converted.')
    except Exception:
        logger.warning('Material conversion failed')
        return failure(503, 'AI_SERVICE_ERROR', 'Material conversion is unavailable.')
    finally:
        await file.close()


@router.post("/generate-quiz")
async def generate_quiz(payload: dict, request: Request):
    request_id = request.headers.get("X-Request-Id") or str(uuid.uuid4())
    try:
        content = payload.get("content")
        if not isinstance(content, dict) or not content.get("plainText") or not content.get("sections"):
            if payload.get("kind") == "practice":
                raise PracticeRequestError("Invalid targeted practice context")
            raise ValueError("usable converted content is required")
        result = await generateQuiz(payload)
        return {"data": result, "requestId": request_id}
    except PracticeRequestError:
        return JSONResponse(status_code=422, content={"error": {"code": "INVALID_PRACTICE_CONTEXT", "message": "Invalid targeted practice context."}, "requestId": request_id})
    except ValueError as error:
        logger.warning("Quiz validation failed: %s", type(error).__name__)
        if hasattr(error, "errors"):
            logger.warning("Validation details: %s", [(e["loc"], e["type"]) for e in error.errors()])
        if payload.get("kind") == "practice":
            return JSONResponse(status_code=422, content={"error": {"code": "INVALID_AI_OUTPUT", "message": "Quiz generation returned invalid content."}, "requestId": request_id})
        raise HTTPException(status_code=422, detail="Quiz generation returned invalid content.")
    except Exception as error:
        if payload.get("kind") == "practice":
            logger.warning("Targeted quiz generation failed: %s", type(error).__name__)
            return JSONResponse(status_code=503, content={"error": {"code": "AI_SERVICE_ERROR", "message": "Quiz generation is unavailable."}, "requestId": request_id})
        logger.exception("Quiz generation failed")
        raise HTTPException(status_code=503, detail="Quiz generation is unavailable.")
