try:
    from ai.processors.pdf_processor import extractPDF
    from ai.processors.pptx_processor import extractPPTX
    from ai.processors.audio_processor import transcribeAudio
    from ai.services.concept_service import extractConcepts
except ModuleNotFoundError:
    from processors.pdf_processor import extractPDF
    from processors.pptx_processor import extractPPTX
    from processors.audio_processor import transcribeAudio
    from services.concept_service import extractConcepts

MAX_FILE_BYTES = 25 * 1024 * 1024
SUPPORTED = {
    ".pdf": {"application/pdf"},
    ".pptx": {"application/vnd.openxmlformats-officedocument.presentationml.presentation"},
    ".mp3": {"audio/mpeg"},
    ".wav": {"audio/wav", "audio/x-wav"},
}

async def convertMaterial(fileBytes, fileName, contentType):
    if not isinstance(fileBytes, (bytes, bytearray)) or not fileBytes:
        raise ValueError("No file content was provided.")
    if len(fileBytes) > MAX_FILE_BYTES:
        raise ValueError("File exceeds the maximum supported size.")
    fileName = fileName.lower()
    extension = "." + fileName.rsplit(".", 1)[-1] if "." in fileName else ""
    if extension not in SUPPORTED or contentType not in SUPPORTED[extension]:
        raise ValueError("Unsupported file type.")
    if extension == ".pdf":
        extractedContent = extractPDF(fileBytes)
    elif extension == ".pptx":
        extractedContent = extractPPTX(fileBytes)
    else:
        extractedContent = transcribeAudio(fileBytes, fileName)
    if not extractedContent:
        raise ValueError("No readable content found.")
    convertedContent = await extractConcepts(extractedContent)
    if not convertedContent.get("plainText", "").strip() or not convertedContent.get("sections"):
        raise ValueError("Conversion returned no usable content.")
    return convertedContent
