# app/services/email_service.py

import smtplib
from email.mime.text import MIMEText
from app.config import Config


def send_verification_code_email(email: str, code: str):
    subject = "Подтверждение регистрации на платформе Rentul"
    body = f"""
    Здравствуйте!

    Ваш код подтверждения: {code}

    Введите этот код на странице подтверждения. Код действителен 15 минут.

    Если вы не регистрировались на нашем сайте, проигнорируйте это письмо.

    С уважением,
    Команда Rentul Platform
    """
    msg = MIMEText(body, "plain")
    msg["Subject"] = subject
    msg["From"] = Config.SMTP_EMAIL
    msg["To"] = email

    try:
        server = smtplib.SMTP(Config.SMTP_HOST, Config.SMTP_PORT)
        server.starttls()
        server.login(Config.SMTP_EMAIL, Config.SMTP_PASSWORD)
        server.send_message(msg)
        server.quit()
        return True
    except Exception as e:
        print(f"Ошибка SMTP: {e}")
        return False
