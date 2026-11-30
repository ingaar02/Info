import jwt
from functools import wraps
from flask import request, jsonify
from app.config import Config


def decode_token(token: str):
    return jwt.decode(token, Config.SECRET_KEY, algorithms=["HS256"])


def jwt_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        auth = request.headers.get("Authorization")
        if not auth:
            return jsonify({"status": "error", "message": "требуется токен"}), 401
        try:
            token = auth.split(" ")[1]
            request.user = decode_token(token)
        except Exception as e:
            return (
                jsonify(
                    {
                        "status": "error",
                        "message": "недействительный токен",
                        "detail": str(e),
                    }
                ),
                401,
            )
        return f(*args, **kwargs)

    return wrapper


def admin_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        auth = request.headers.get("Authorization")
        if not auth:
            return jsonify({"status": "error", "message": "требуется токен"}), 401
        try:
            token = auth.split(" ")[1]
            user_data = decode_token(token)
            if user_data.get("role") != "ADMIN":
                return (
                    jsonify(
                        {"status": "error", "message": "требуются права администратора"}
                    ),
                    403,
                )
            request.user = user_data
        except Exception as e:
            return (
                jsonify(
                    {
                        "status": "error",
                        "message": "недействительный токен",
                        "detail": str(e),
                    }
                ),
                401,
            )
        return f(*args, **kwargs)

    return wrapper
