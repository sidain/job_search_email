from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request

c = Credentials.from_authorized_user_file("secrets/token.json")
c.refresh(Request())
print("refresh OK, new expiry:", c.expiry)