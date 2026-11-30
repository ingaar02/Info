# app/services/user_service.py

import jwt
import bcrypt
import random
import string
from datetime import datetime, timedelta
from app.config import Config
from app.services.email_service import send_verification_code_email


def generate_verification_code():
    return "".join(random.choices(string.digits, k=6))


def register_user(conn, email, password):
    cur = conn.cursor()
    cur.execute("SELECT id FROM users WHERE email = :1", [email])
    if cur.fetchone():
        return {"status": "error", "message": "пользователь уже существует"}

    hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
    code = generate_verification_code()
    code_expiry = datetime.utcnow() + timedelta(minutes=15)

    cur.execute(
        """
        INSERT INTO users (email, password_hash, role, is_verified, created_at, verification_code, code_expiry)
        VALUES (:1, :2, 'USER', 0, SYSDATE, :3, :4)
        """,
        [email, hashed, code, code_expiry],
    )
    conn.commit()

    email_sent = send_verification_code_email(email, code)
    if not email_sent:
        cur.execute(
            "UPDATE users SET is_verified = 1, verification_code = NULL, code_expiry = NULL WHERE email = :1",
            [email],
        )
        conn.commit()
        return {
            "status": "ok",
            "message": "пользователь зарегистрирован (письмо не отправлено, подтверждён автоматически)",
        }

    return {
        "status": "ok",
        "message": "пользователь зарегистрирован, код подтверждения отправлен на email",
    }


def verify_code(conn, email, code):
    cur = conn.cursor()
    cur.execute(
        "SELECT verification_code, code_expiry, is_verified FROM users WHERE email = :1",
        [email],
    )
    row = cur.fetchone()
    if not row:
        return {"status": "error", "message": "пользователь не найден"}
    db_code, expiry, is_verified = row
    if is_verified == 1:
        return {"status": "error", "message": "уже подтверждён"}
    if datetime.utcnow() > expiry:
        return {"status": "error", "message": "код истёк"}
    if db_code != code:
        return {"status": "error", "message": "неверный код"}

    cur.execute(
        "UPDATE users SET is_verified = 1, verification_code = NULL, code_expiry = NULL WHERE email = :1",
        [email],
    )
    conn.commit()
    return {"status": "ok", "message": "подтверждён"}


def resend_verification_code(conn, email):
    cur = conn.cursor()
    cur.execute("SELECT id, is_verified FROM users WHERE email = :1", [email])
    row = cur.fetchone()
    if not row:
        return {"status": "error", "message": "пользователь не найден"}
    if row[1] == 1:
        return {"status": "error", "message": "уже подтверждён"}
    code = generate_verification_code()
    code_expiry = datetime.utcnow() + timedelta(minutes=15)
    cur.execute(
        "UPDATE users SET verification_code = :1, code_expiry = :2 WHERE email = :3",
        [code, code_expiry, email],
    )
    conn.commit()
    email_sent = send_verification_code_email(email, code)
    if not email_sent:
        return {"status": "error", "message": "не удалось отправить письмо"}
    return {"status": "ok", "message": "новый код отправлен"}


def verify_user(conn, token):
    # Старый метод верификации по ссылке – теперь не используется, но оставлен для совместимости
    return {
        "status": "error",
        "message": "Verification by link is deprecated. Please use code verification.",
    }


def login_user(conn, email, password):
    cur = conn.cursor()
    cur.execute(
        "SELECT id, email, password_hash, role, is_verified FROM users WHERE email = :1",
        [email],
    )
    row = cur.fetchone()
    if not row:
        return {"status": "error", "message": "неверный email или пароль"}
    user_id, user_email, password_hash, role, verified = row
    if not bcrypt.checkpw(password.encode(), password_hash.encode()):
        return {"status": "error", "message": "неверный email или пароль"}
    if verified != 1:
        return {"status": "error", "message": "аккаунт не подтверждён"}
    token = jwt.encode(
        {
            "user_id": user_id,
            "email": user_email,
            "role": role,
            "exp": datetime.utcnow() + timedelta(days=7),
        },
        Config.SECRET_KEY,
        algorithm="HS256",
    )
    return {
        "status": "ok",
        "token": token,
        "user": {"id": user_id, "email": user_email, "role": role},
    }
