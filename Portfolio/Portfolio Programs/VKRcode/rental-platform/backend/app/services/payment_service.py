# app/services/payment_service.py

import oracledb
import requests
import uuid
import time
import json
import threading
from flask import current_app

YOOKASSA_SHOP_ID = "1369798"
YOOKASSA_SECRET_KEY = "test_XdNJMv0P1kHuSI3nENGpz2Cl5Maag5mf6N2QXf5Y-KE"


def create_payment_session(
    conn, user_id, booking_ids, total_amount, return_url, delivery_info=None
):
    cur = conn.cursor()
    booking_ids_str = ",".join(map(str, booking_ids))
    out_val = cur.var(oracledb.NUMBER)

    metadata = {
        "type": "BOOKING_WITH_DELIVERY" if delivery_info else "BOOKING_ONLY",
        "booking_ids": booking_ids_str,
    }
    if delivery_info:
        metadata["delivery"] = delivery_info

    metadata_json = json.dumps(metadata)

    cur.execute(
        """
        INSERT INTO payment_sessions (user_id, booking_ids, total_amount, status, metadata)
        VALUES (:1, :2, :3, 'PENDING', :4)
        RETURNING id INTO :5
    """,
        [user_id, booking_ids_str, total_amount, metadata_json, out_val],
    )
    session_id = out_val.getvalue()[0]

    # Обновляем каждое бронирование – проставляем payment_session_id
    for bid in booking_ids:
        cur.execute(
            "UPDATE booking SET payment_session_id = :1 WHERE id = :2",
            [session_id, bid],
        )

    conn.commit()

    idempotence_key = str(uuid.uuid4())
    payload = {
        "amount": {"value": f"{total_amount:.2f}", "currency": "RUB"},
        "confirmation": {"type": "redirect", "return_url": return_url},
        "capture": True,
        "description": f"Аренда оборудования{' и доставка' if delivery_info else ''} (сессия {session_id})",
        "metadata": {"session_id": session_id},
    }

    try:
        headers = {
            "Idempotence-Key": idempotence_key,
            "Content-Type": "application/json",
        }
        response = requests.post(
            "https://api.yookassa.ru/v3/payments",
            json=payload,
            auth=(YOOKASSA_SHOP_ID, YOOKASSA_SECRET_KEY),
            headers=headers,
            timeout=30,
        )
        if response.status_code != 200:
            current_app.logger.error(
                f"Ошибка ЮKassa: {response.status_code} {response.text}"
            )
            return {
                "status": "error",
                "message": f"Ошибка ЮKassa: {response.status_code}",
            }

        yk_data = response.json()
        yk_payment_id = yk_data["id"]
        confirmation_url = yk_data["confirmation"]["confirmation_url"]

        cur.execute(
            "UPDATE payment_sessions SET yookassa_payment_id = :1 WHERE id = :2",
            [yk_payment_id, session_id],
        )
        conn.commit()
        return {
            "status": "ok",
            "payment_url": confirmation_url,
            "session_id": session_id,
        }
    except Exception as e:
        current_app.logger.error(f"Исключение при создании платёжной сессии: {str(e)}")
        return {"status": "error", "message": str(e)}


def confirm_payment_by_webhook(conn, session_id, yookassa_payment_id, app=None):
    cur = conn.cursor()
    try:
        cur.execute(
            "SELECT booking_ids, metadata FROM payment_sessions WHERE id = :1",
            [session_id],
        )
        row = cur.fetchone()
        if not row:
            return {"status": "error", "message": "Сессия не найдена"}
        booking_ids_str, metadata_lob = row
        if metadata_lob is not None:
            if hasattr(metadata_lob, "read"):
                metadata_json = metadata_lob.read()
            else:
                metadata_json = str(metadata_lob)
        else:
            metadata_json = "{}"
        booking_ids = booking_ids_str.split(",")

        cur.execute(
            "UPDATE payment_sessions SET status = 'PAID', yookassa_payment_id = :1 WHERE id = :2",
            [yookassa_payment_id, session_id],
        )

        for bid in booking_ids:
            cur.execute(
                "UPDATE booking SET status = 'PAID', paid_at = SYSDATE WHERE id = :1 AND status = 'CREATED'",
                [bid],
            )

        if metadata_json:
            metadata = json.loads(metadata_json)
            delivery = metadata.get("delivery")
            if delivery:
                booking_id = delivery.get("booking_id")
                if booking_id:
                    if app is None:
                        app = current_app._get_current_object()

                    def async_delivery(
                        app, booking_id, to_city_code, name, phone, address
                    ):
                        with app.app_context():
                            from app.database import get_connection
                            from app.services.delivery_service import (
                                create_delivery_order_sync,
                            )

                            delivery_conn = get_connection()
                            try:
                                res = create_delivery_order_sync(
                                    delivery_conn,
                                    booking_id,
                                    to_city_code,
                                    4000,
                                    name,
                                    phone,
                                    address,
                                )
                                if res["status"] != "ok":
                                    app.logger.error(
                                        f"Ошибка фоновой доставки: {res.get('message')}"
                                    )
                            finally:
                                delivery_conn.close()

                    threading.Thread(
                        target=async_delivery,
                        args=(
                            app,
                            booking_id,
                            delivery["to_city_code"],
                            delivery["recipient_name"],
                            delivery["recipient_phone"],
                            delivery.get("recipient_address", ""),
                        ),
                    ).start()

        conn.commit()
        return {"status": "ok", "message": "Платёж подтверждён"}
    except Exception as e:
        conn.rollback()
        if current_app:
            current_app.logger.error(f"Ошибка confirm_payment_by_webhook: {str(e)}")
        else:
            print(f"Ошибка confirm_payment_by_webhook: {str(e)}")
        return {"status": "error", "message": str(e)}


def confirm_payment(conn, session_id, yookassa_payment_id, app=None):
    return confirm_payment_by_webhook(conn, session_id, yookassa_payment_id, app)


def create_refund(conn, booking_id, payment_id, amount, max_retries=5, delay=2):
    print(
        f"=== НАЧАЛО ВОЗВРАТА: booking_id={booking_id}, payment_id={payment_id}, amount={amount} ==="
    )

    payment_status = None
    for attempt in range(1, max_retries + 1):
        try:
            resp = requests.get(
                f"https://api.yookassa.ru/v3/payments/{payment_id}",
                auth=(YOOKASSA_SHOP_ID, YOOKASSA_SECRET_KEY),
                timeout=30,
            )
            if resp.status_code == 200:
                payment_data = resp.json()
                payment_status = payment_data.get("status")
                print(f"Попытка {attempt}: Статус платежа = {payment_status}")
                if payment_status == "succeeded":
                    break
                elif payment_status == "canceled":
                    return {
                        "status": "error",
                        "message": "Платёж отменён. Возврат невозможен.",
                    }
            else:
                print(
                    f"Попытка {attempt}: Не удалось получить статус платежа, HTTP {resp.status_code}"
                )
        except Exception as e:
            print(f"Попытка {attempt}: Исключение при проверке статуса: {str(e)}")

        if attempt < max_retries:
            time.sleep(delay)
        else:
            return {
                "status": "error",
                "message": f"Платёж не завершён успешно после {max_retries} попыток. Последний статус: {payment_status}",
            }

    idempotence_key = str(uuid.uuid4())
    payload = {
        "payment_id": payment_id,
        "amount": {"value": f"{amount:.2f}", "currency": "RUB"},
    }
    try:
        headers = {
            "Idempotence-Key": idempotence_key,
            "Content-Type": "application/json",
        }
        response = requests.post(
            "https://api.yookassa.ru/v3/refunds",
            json=payload,
            auth=(YOOKASSA_SHOP_ID, YOOKASSA_SECRET_KEY),
            headers=headers,
            timeout=30,
        )
        print(f"Статус ответа возврата: {response.status_code}")
        print(f"Тело ответа возврата: {response.text[:500]}")
        if response.status_code != 200:
            return {
                "status": "error",
                "message": f"Ошибка API возврата: {response.status_code} - {response.text[:200]}",
            }
        refund_data = response.json()
        if refund_data.get("status") != "succeeded":
            return {
                "status": "error",
                "message": f"Возврат не выполнен: {refund_data.get('status')}",
            }

        cur = conn.cursor()
        cur.execute(
            "UPDATE booking SET status = 'REFUNDED' WHERE id = :1 AND status = 'PAID'",
            [booking_id],
        )
        cur.execute(
            """
            SELECT COUNT(*) FROM booking 
            WHERE id IN (SELECT REGEXP_SUBSTR(booking_ids, '[^,]+', 1, LEVEL) 
                         FROM payment_sessions 
                         WHERE yookassa_payment_id = :1
                         CONNECT BY LEVEL <= REGEXP_COUNT(booking_ids, ',') + 1)
            AND status NOT IN ('REFUNDED', 'CANCELLED')
        """,
            [payment_id],
        )
        if cur.fetchone()[0] == 0:
            cur.execute(
                "UPDATE payment_sessions SET status = 'REFUNDED' WHERE yookassa_payment_id = :1",
                [payment_id],
            )
        conn.commit()
        return {"status": "ok", "message": "Возврат успешно обработан"}
    except Exception as e:
        conn.rollback()
        print(f"Исключение при возврате: {str(e)}")
        return {"status": "error", "message": str(e)}