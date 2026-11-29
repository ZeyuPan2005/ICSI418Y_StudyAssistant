import json
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from services.conversion_service import convertMaterial
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/internal/v1")

@router.post("/convert")
async def convert(
    file: UploadFile = File(...),
    metadata: str = Form(...)
    ):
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

    fileBytes = await file.read();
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
            }
        }
    except ValueError as error:
        raise HTTPException(
            status_code=422,
            detail=str(error)
        )
    except Exception:
        logger.exception("Material conversion failed")
        raise HTTPException(
            status_code=500,
            detail="Material Conversion Failed"
        )
