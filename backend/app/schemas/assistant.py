from pydantic import BaseModel, Field


class AssistantRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)


class AssistantResponse(BaseModel):
    answer: str
    provider: str
    tools_used: list[str] = Field(default_factory=list)
