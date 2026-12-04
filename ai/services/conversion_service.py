import asyncio
import os
import math
import json
from threading import BoundedSemaphore
try:
    from ai.processors.pdf_processor import extractPDF
    from ai.processors.pptx_processor import extractPPTX
    from ai.processors.audio_processor import transcribeTranscript
    from ai.services.concept_service import extractConcepts
except ModuleNotFoundError:
    from processors.pdf_processor import extractPDF
    from processors.pptx_processor import extractPPTX
    from processors.audio_processor import transcribeTranscript
    from services.concept_service import extractConcepts

try:
    from ai.processors.media_processor import decode_audio
    from ai.services.conversion_worker import worker, ConversionTimeout
except ModuleNotFoundError:
    from processors.media_processor import decode_audio
    from services.conversion_worker import worker, ConversionTimeout

MAX_FILE_BYTES = 25 * 1024 * 1024

def file_limit():
    value = int(os.getenv('AI_MAX_FILE_BYTES', str(MAX_FILE_BYTES)))
    if not 0 < value <= MAX_FILE_BYTES:
        raise ValueError('Invalid conversion file limit')
    return value

def _extract(fileBytes, fileName, extension):
    if extension == '.pdf':
        return extractPDF(fileBytes), None
    if extension == '.pptx':
        return extractPPTX(fileBytes), None
    audio, duration = decode_audio(fileBytes, fileName)
    transcript = transcribeTranscript(audio, 'lecture.wav')
    if any(row['endSeconds'] > duration + 1 for row in transcript['segments']):
        raise ValueError('Transcript timestamp exceeds media duration')
    return [{'source': 'audio_transcript', 'text': transcript['text']}], transcript

SUPPORTED = {
    ".pdf": {"application/pdf"},
    ".pptx": {"application/vnd.openxmlformats-officedocument.presentationml.presentation"},
    ".mp3": {"audio/mpeg"},
    ".wav": {"audio/wav", "audio/x-wav"},
    ".mp4": {"video/mp4"},
}

_conversion_gate = BoundedSemaphore(1)

async def convertMaterial(fileBytes, fileName, contentType):
    from .conversion_worker import ConversionBusy
    if not _conversion_gate.acquire(blocking=False):
        raise ConversionBusy('Conversion worker busy')
    try:
        return await _convert(fileBytes, fileName, contentType)
    finally:
        _conversion_gate.release()

async def _convert(fileBytes, fileName, contentType):
    if not isinstance(fileBytes, (bytes, bytearray)) or not fileBytes:
        raise ValueError("No file content was provided.")
    if len(fileBytes) > file_limit():
        raise ValueError("File exceeds the maximum supported size.")
    fileName = fileName.lower()
    extension = "." + fileName.rsplit(".", 1)[-1] if "." in fileName else ""
    if extension not in SUPPORTED or contentType not in SUPPORTED[extension]:
        raise ValueError("Unsupported file type.")
    budget = float(os.getenv('AI_CONVERSION_TIMEOUT_SECONDS', '180'))
    if not math.isfinite(budget) or budget <= 0:
        raise ValueError('Invalid conversion deadline')
    loop = asyncio.get_running_loop()
    deadline = loop.time() + budget
    extractedContent, transcript = await worker.run(_extract, fileBytes, fileName, extension, timeout=budget)
    if not extractedContent:
        raise ValueError("No readable content found.")
    if len(str(extractedContent).encode('utf-8')) > 8 * 1024 * 1024:
        raise ValueError('Extracted content exceeds supported size')
    remaining = deadline - loop.time()
    if remaining <= 0:
        raise ConversionTimeout('Conversion deadline exceeded')
    try:
        convertedContent = await asyncio.wait_for(extractConcepts(extractedContent), remaining)
    except asyncio.TimeoutError:
        raise ConversionTimeout('Conversion deadline exceeded') from None
    if not convertedContent.get("plainText", "").strip() or not convertedContent.get("sections"):
        raise ValueError("Conversion returned no usable content.")
    if transcript is not None:
        convertedContent['transcript'] = transcript
    if len(json.dumps(convertedContent, ensure_ascii=False, separators=(',', ':')).encode('utf-8')) > 8 * 1024 * 1024:
        raise ValueError('Converted content exceeds supported size')
    return convertedContent
