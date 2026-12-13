from app.auth.security import create_access_token, verify_access_token

def test_access_token_round_trip():
    token = create_access_token({"sub": "42", "email": "test@example.com"})
    claims = verify_access_token(token)
    assert claims["sub"] == "42"
    assert claims["email"] == "test@example.com"
    assert "exp" in claims


def test_invalid_access_token_is_rejected():
    assert verify_access_token("not-a-valid-token") is None
