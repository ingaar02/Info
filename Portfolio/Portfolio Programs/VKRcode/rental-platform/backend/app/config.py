# app/config.py
import os


class Config:
    DB_USER = os.environ.get("DB_USER", "rental_user")
    DB_PASS = os.environ.get("DB_PASS", "password")
    DB_DSN = os.environ.get("DB_DSN", "localhost:1522/FREEPDB1")

    SECRET_KEY = os.environ.get("SECRET_KEY", "super_secret_change_me")

    SMTP_EMAIL = os.environ.get("SMTP_EMAIL", "igoraksy@gmail.com")
    SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "gdtf bixx bxjw kkls")
    SMTP_HOST = os.environ.get("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT = int(os.environ.get("SMTP_PORT", 587))
