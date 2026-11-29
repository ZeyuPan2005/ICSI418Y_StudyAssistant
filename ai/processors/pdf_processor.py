import fitz

def extractPDF(fileBytes):
    document = fitz.open(
        stream=fileBytes,
        filetype="pdf"
    )

    pages = []
    for pageNumber, page in enumerate(document):
        text = page.get_text("text")
        if text.strip():
            pages.append({
                "source": f"page_{pageNumber + 1}",
                "text": text
            })

    document.close()
    return pages

