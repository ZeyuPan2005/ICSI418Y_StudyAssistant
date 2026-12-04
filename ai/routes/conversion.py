import json
import os
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Request
from fastapi.responses import JSONResponse
try:
    from ai.services.conversion_service import convertMaterial
    from ai.services.quiz_service import generateQuiz
    from ai.services.practice_request import PracticeRequestError
except ModuleNotFoundError:
    from services.conversion_service import convertMaterial
    from services.quiz_service import generateQuiz
    from services.practice_request import PracticeRequestError
import logging
import uuid

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/internal/v1")
MAX_FILE_BYTES = int(os.getenv("AI_MAX_FILE_BYTES", str(25 * 1024 * 1024)))

@router.post("/convert")
async def convert(
    request: Request,
    file: UploadFile = File(...),
    metadata: str = Form(...)
    ):
    request_id = request.headers.get("X-Request-Id") or str(uuid.uuid4())
    try:
        metadata_data = json.loads(metadata)
    except json.JSONDecodeError:
        raise HTTPException(
            status_code= 400,
            detail= "invalid metadata"
        )

    materialID = metadata_data.get("materialId")
    if not isinstance(materialID, str) or not materialID.strip():
        raise HTTPException(
            status_code=400,
            detail="Invalid Material ID"
        )

    chunks = []
    total = 0
    while chunk := await file.read(1024 * 1024):
        total += len(chunk)
        if total > MAX_FILE_BYTES:
            raise HTTPException(status_code=413, detail="File exceeds the maximum supported size.")
        chunks.append(chunk)
    fileBytes = b"".join(chunks)
    if not fileBytes:
        raise HTTPException(
            status_code=400,
            detail="Empty File"
        )

    try:
        convertedContent = await convertMaterial(
            fileBytes,
            file.filename or "",
            file.content_type or "",
        )

        return {
            "data" : {
                "materialId": materialID,
                **convertedContent
            },
            "requestId": request_id
        }
    except ValueError as error:
        raise HTTPException(
            status_code=422,
            detail="Material content could not be converted."
        )
    except Exception:
        logger.exception("Material conversion failed")
        raise HTTPException(
            status_code=500,
            detail="Material conversion is unavailable."
        )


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
