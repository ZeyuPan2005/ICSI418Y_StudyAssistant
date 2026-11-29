from pydantic import BaseModel, Field, field_validator

class Option(BaseModel):
    optionId: str
    text: str
    @field_validator("optionId", "text")
    @classmethod
    def non_empty(cls, value):
        value = value.strip()
        if not value: raise ValueError("option fields must not be empty")
        return value

class SourceRef(BaseModel):
    sectionId: str
    quote: str

class QuestionCandidate(BaseModel):
    prompt: str
    options: list[Option] = Field(min_length=2)
    correctOptionId: str
    explanation: str = ""
    topicIds: list[str] = Field(min_length=1)
    sourceRefs: list[SourceRef] = Field(min_length=1)

    @field_validator("prompt", "correctOptionId")
    @classmethod
    def required_text(cls, value):
        value = value.strip()
        if not value: raise ValueError("question fields must not be empty")
        return value

    @field_validator("options")
    @classmethod
    def unique_options(cls, value):
        ids = [item.optionId for item in value]
        if len(ids) != len(set(ids)): raise ValueError("duplicate option IDs")
        return value

class QuizResponse(BaseModel):
    questions: list[QuestionCandidate] = Field(min_length=10, max_length=10)
