from pydantic import BaseModel, Field

class Section(BaseModel):
    sectionId: str
    title: str
    text: str

class ConversionResponse(BaseModel):
    language: str
    plainText: str
    sections: list[Section]
    warnings: list[str] = Field(
        default_factory=list
    )
