
from pydantic import BaseModel, Field


# Data required when a user registers
class UserRegister(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str = Field(max_length=150, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=128)


# Data required when a user logs in
class UserLogin(BaseModel):
    email: str = Field(max_length=150, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(max_length=150, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=8, max_length=128)


# Response returned after successful login
class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


# User information returned by the API
class UserResponse(BaseModel):
    id: int
    full_name: str
    email: str
    is_active: bool

    model_config = {"from_attributes": True}
