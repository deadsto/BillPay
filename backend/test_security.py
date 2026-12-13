
from app.auth.security import hash_password, verify_password

def test_password_hash_is_not_plaintext_and_verifies():
    password = "Test-only-example-passphrase"
    hashed = hash_password(password)
    assert hashed != password
    assert verify_password(password, hashed)
    assert not verify_password("incorrect-example-passphrase", hashed)
