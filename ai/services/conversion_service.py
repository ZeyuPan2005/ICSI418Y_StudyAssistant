from processors.pdf_processor import extractPDF
from processors.pptx_processor import extractPPTX
from processors.audio_processor import transcribeAudio
from services.concept_service import extractConcepts

async def convertMaterial(fileBytes, fileName, contentType):
    fileName = fileName.lower()
    if fileName.endswith(".pdf") and contentType == "application/pdf":
        extractedContent = extractPDF(fileBytes)
    elif(fileName.endswith(".pptx") and contentType == "application/vnd.openxmlformats-officedocument.presentationml.presentation"):
        extractedContent = extractPPTX(fileBytes)
    elif(fileName.endswith(".mp3") and contentType == "audio/mpeg"):
        extractedContent = transcribeAudio(fileBytes, fileName)
    elif(fileName.endswith(".wav") and contentType in ("audio/wav", "audio/x-wav")):
        extractedContent = transcribeAudio(fileBytes, fileName)
    else:
        raise ValueError("Invalid file type.")

    if not extractedContent: 
        raise ValueError("No readable content found.")

    convertedContent = await extractConcepts(extractedContent)

    return convertedContent