# app/services/delivery_service.py

import requests
import uuid
import time
import json
from flask import current_app

CDEK_CLIENT_ID = "wqGwiQx0gg8mLtiEKsUinjVSICCjtTEP"
CDEK_CLIENT_SECRET = "RmAmgvSgSl1yirlz9QupbzOJVqhCxcP5"

_cached_token = None
_token_expires_at = None


def _get_access_token():
    global _cached_token, _token_expires_at
    if _cached_token and _token_expires_at and time.time() < _token_expires_at:
        return _cached_token

    try:
        response = requests.post(
            "https://api.edu.cdek.ru/v2/oauth/token",
            data={
                "grant_type": "client_credentials",
                "client_id": CDEK_CLIENT_ID,
                "client_secret": CDEK_CLIENT_SECRET,
            },
            timeout=30,
        )
        response.raise_for_status()
        data = response.json()
        _cached_token = data["access_token"]
        _token_expires_at = time.time() + data.get("expires_in", 3600) - 300
        return _cached_token
    except Exception as e:
        current_app.logger.error(f"Ошибка получения токена СДЭК: {str(e)}")
        raise


def get_order_info(order_uuid, token, headers):
    """Получает информацию о заказе, возвращает (cdek_number, status, state, errors)"""
    try:
        resp = requests.get(
            f"https://api.edu.cdek.ru/v2/orders/{order_uuid}",
            headers=headers,
            timeout=30,
        )
        if resp.status_code == 200:
            data = resp.json()
            entity = data.get("entity", {})
            cdek_number = entity.get("cdek_number")
            status = entity.get("status")
            requests_info = data.get("requests", [])
            state = None
            errors = []
            for req in requests_info:
                state = req.get("state")
                if state == "INVALID":
                    errors = req.get("errors", [])
                    break
            return cdek_number, status, state, errors
        else:
            return None, None, None, []
    except Exception as e:
        current_app.logger.error(f"Ошибка получения информации о заказе: {str(e)}")
        return None, None, None, []


def calculate_delivery_cost_sync(
    conn,
    from_city_code,
    to_city_code,
    weight_g=4000,
    length_cm=30,
    width_cm=20,
    height_cm=20,
):
    token = _get_access_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    from_location = {
        "postal_code": "394000",
        "country_code": "RU",
        "city": "Воронеж",
        "address": "ул. Ростовская, д. 15",
    }
    to_location = {"code": to_city_code}

    payload = {
        "type": 1,
        "tariff_code": 139,
        "from_location": from_location,
        "to_location": to_location,
        "packages": [
            {
                "weight": weight_g,
                "length": length_cm,
                "width": width_cm,
                "height": height_cm,
                "items": [{"name": "Оборудование", "weight": weight_g, "quantity": 1}],
            }
        ],
    }

    try:
        response = requests.post(
            "https://api.edu.cdek.ru/v2/calculator/tariff",
            json=payload,
            headers=headers,
            timeout=30,
        )
        if response.status_code != 200:
            return {
                "status": "error",
                "message": f"Ошибка тарифа СДЭК: {response.text}",
            }
        data = response.json()
        if "delivery_sum" not in data:
            return {"status": "error", "message": "В ответе отсутствует delivery_sum"}
        return {
            "status": "ok",
            "delivery_sum": data.get("delivery_sum", 0),
            "delivery_period_min": data.get("period_min", 0),
            "delivery_period_max": data.get("period_max", 0),
        }
    except Exception as e:
        return {"status": "error", "message": str(e)}


def create_delivery_order_sync(
    conn,
    booking_id,
    to_city_code,
    weight_g=4000,
    recipient_name="",
    recipient_phone="",
    recipient_address="",
):
    token = _get_access_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    order_number = f"RENTAL-{booking_id}-{uuid.uuid4().hex[:6]}"
    package_number = f"PKG-{booking_id}"
    item_ware_key = f"WARE-{booking_id}"

    from_location = {
        "postal_code": "394000",
        "country_code": "RU",
        "city": "Воронеж",
        "address": "ул. Ростовская, д. 15",
    }
    to_location = {"code": to_city_code}
    if recipient_address:
        to_location["address"] = recipient_address

    item = {
        "name": "Оборудование",
        "ware_key": item_ware_key,
        "payment": {"value": 0, "vat_rate": None},
        "cost": 1000,
        "amount": 1,
        "weight": weight_g,
    }

    payload = {
        "type": 1,
        "number": order_number,
        "tariff_code": 139,
        "sender": {"name": "ООО Аренда", "phones": [{"number": "+79000000000"}]},
        "recipient": {"name": recipient_name, "phones": [{"number": recipient_phone}]},
        "from_location": from_location,
        "to_location": to_location,
        "packages": [
            {
                "number": package_number,
                "weight": weight_g,
                "length": 30,
                "width": 20,
                "height": 20,
                "items": [item],
            }
        ],
    }

    try:
        response = requests.post(
            "https://api.edu.cdek.ru/v2/orders",
            json=payload,
            headers=headers,
            timeout=30,
        )
        current_app.logger.info(
            f"Статус создания заказа в СДЭК: {response.status_code}"
        )
        if response.status_code not in (200, 201, 202):
            error_msg = f"Ошибка HTTP при создании заказа в СДЭК: {response.text}"
            current_app.logger.error(error_msg)
            return {"status": "error", "message": error_msg}

        data = response.json()
        cdek_uuid = data.get("entity", {}).get("uuid")
        if not cdek_uuid:
            return {"status": "error", "message": "СДЭК не вернул UUID заказа"}

        current_app.logger.info(
            f"Заказ в СДЭК ПРИНЯТ: uuid={cdek_uuid}, ожидание обработки..."
        )
    except Exception as e:
        current_app.logger.error(f"Исключение при создании заказа в СДЭК: {str(e)}")
        return {"status": "error", "message": str(e)}

    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO delivery_orders (booking_id, cdek_uuid, track_number, status, delivery_cost, created_at)
        VALUES (:1, :2, :3, 'PENDING', 0, SYSDATE)
    """,
        [booking_id, cdek_uuid, None],
    )
    cur.execute(
        "INSERT INTO delivery_polling (cdek_uuid, booking_id, attempts) VALUES (:1, :2, 0)",
        [cdek_uuid, booking_id],
    )
    conn.commit()

    max_checks = 15
    delay = 2
    track_number = None
    final_status = None
    error_message = None

    for attempt in range(1, max_checks + 1):
        time.sleep(delay)
        cdek_number, order_status, state, errors = get_order_info(
            cdek_uuid, token, headers
        )
        current_app.logger.info(
            f"Попытка {attempt}: state={state}, cdek_number={cdek_number}, errors={errors}"
        )
        if state == "INVALID":
            error_message = (
                errors[0].get("message", "Ошибка валидации заказа")
                if errors
                else "Ошибка валидации заказа"
            )
            break
        if cdek_number:
            track_number = cdek_number
            final_status = order_status or "PROCESSING"
            break

    if track_number:
        cur.execute(
            "UPDATE delivery_orders SET track_number = :1, status = :2 WHERE booking_id = :3",
            [track_number, final_status, booking_id],
        )
        conn.commit()
        current_app.logger.info(
            f"Заказ доставки УСПЕШЕН: booking_id={booking_id}, трек={track_number}"
        )
        return {"status": "ok", "cdek_uuid": cdek_uuid, "track_number": track_number}
    else:
        cur.execute("DELETE FROM delivery_orders WHERE booking_id = :1", [booking_id])
        cur.execute("DELETE FROM delivery_polling WHERE booking_id = :1", [booking_id])
        conn.commit()
        err = error_message or "Трек-номер не получен после нескольких попыток"
        current_app.logger.error(
            f"Заказ доставки НЕ УДАЛСЯ: booking_id={booking_id}, ошибка={err}"
        )
        return {"status": "error", "message": err}


def get_delivery_status(conn, booking_id):
    cur = conn.cursor()
    cur.execute(
        """
        SELECT do.track_number, do.status, do.cdek_uuid, 
               (SELECT COUNT(*) FROM delivery_polling WHERE booking_id = :1) as polling
        FROM delivery_orders do
        WHERE do.booking_id = :2
    """,
        [booking_id, booking_id],
    )
    row = cur.fetchone()
    if not row:
        return {"status": "not_created"}
    track_number, status, cdek_uuid, polling = row
    if status == "PENDING" and polling:
        token = _get_access_token()
        headers = {"Authorization": f"Bearer {token}"}
        cdek_number, order_status, state, errors = get_order_info(
            cdek_uuid, token, headers
        )
        if cdek_number:
            cur.execute(
                "UPDATE delivery_orders SET track_number = :1, status = :2 WHERE booking_id = :3",
                [cdek_number, order_status or "PROCESSING", booking_id],
            )
            conn.commit()
            track_number = cdek_number
            status = order_status or "PROCESSING"
        elif state == "INVALID":
            cur.execute(
                "UPDATE delivery_orders SET status = 'FAILED' WHERE booking_id = :1",
                [booking_id],
            )
            conn.commit()
            status = "FAILED"
    return {"status": status, "track_number": track_number, "cdek_uuid": cdek_uuid}


def request_delivery_cancellation(conn, user_id, booking_id, reason):
    cur = conn.cursor()
    try:
        cur.execute(
            """
            INSERT INTO delivery_cancel_requests (booking_id, user_id, reason, status, created_at)
            VALUES (:1, :2, :3, 'PENDING', SYSDATE)
        """,
            [booking_id, user_id, reason],
        )
        conn.commit()
        return {"status": "ok", "message": "Запрос на отмену доставки отправлен"}
    except Exception as e:
        conn.rollback()
        return {"status": "error", "message": str(e)}
