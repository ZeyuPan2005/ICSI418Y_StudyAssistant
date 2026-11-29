from io import BytesIO
from pptx import Presentation

def extractPPTX(fileBytes):
    presentation = Presentation(BytesIO(fileBytes))
    slides = []
    for slideNumber, slide in enumerate(presentation.slides):
        slideText = []
        for shape in slide.shapes:
            if shape.has_text_frame:
                slideText.append(shape.text)
            text = "\n".join(slideText)
        if text.strip():
            slides.append({
                "source": f"slide_{slideNumber+1}",
                "text": text
            })
    return slides