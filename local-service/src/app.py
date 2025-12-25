from .auth.models import User
from .auth.validators import validate_password
from .auth.jwt_auth import create_token, decode_token, verify_password_hash
from .auth.app import login
app.register_blueprint(auth_api)