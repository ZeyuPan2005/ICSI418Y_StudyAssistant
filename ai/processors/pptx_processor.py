from io import BytesIO
from pptx import Presentation

def extractPPTX(fileBytes):
    presentation = Presentation(BytesIO(fileBytes))
    slides = []
    for slideNumber, slide in enumerate(presentation.slides):
        slideText = []
        for shape in slide.shapes:
            if shape.has_text_frame:
                value = shape.text.strip()
                if value:
                    slideText.append(value)
        text = "\n".join(slideText)
        if text.strip():
            slides.append({
                "source": f"slide_{slideNumber+1}",
                "text": text
            })
    return slides