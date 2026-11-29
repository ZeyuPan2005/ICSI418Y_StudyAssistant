from pydantic import BaseModel, Field, field_validator

class Section(BaseModel):
    sectionId: str
    title: str
    text: str

    @field_validator("sectionId", "title", "text")
    @classmethod
    def non_empty(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("section fields must not be empty")
        return value

class ConversionResponse(BaseModel):
    language: str
    plainText: str
    sections: list[Section]
    warnings: list[str] = Field(default_factory=list)

    @field_validator("language", "plainText")
    @classmethod
    def required_text(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("conversion text must not be empty")
        return value
