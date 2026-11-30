# app/__init__.py

from flask import Flask, request, jsonify, current_app
from flask_cors import CORS

from .database import get_connection
from .auth import jwt_required, admin_required

from .services.user_service import (
    register_user,
    login_user,
    verify_code,
    resend_verification_code,
)
from .services.booking_service import create_booking, cancel_booking, list_user_bookings
from .services.availability_service import get_equipment_calendar
from .services.payment_service import (
    create_payment_session,
    confirm_payment_by_webhook,
    confirm_payment,
)
from .services.admin_service import (
    get_all_users,
    get_user_bookings,
    get_all_refund_requests,
    create_refund_request,
    approve_refund_request,
    reject_refund_request,
    get_all_delivery_cancel_requests,
    approve_delivery_cancellation,
    reject_delivery_cancellation,
)
from .services.equipment_service import (
    get_all_equipment,
    create_equipment_with_availability,
    update_equipment_with_availability,
    delete_equipment,
)
from .services.delivery_service import (
    calculate_delivery_cost_sync,
    get_delivery_status,
    request_delivery_cancellation,
    create_delivery_order_sync,
)


def create_app():
    app = Flask(__name__, static_folder="../static", static_url_path="/static")
    CORS(app)

    # ---------------- AUTH ----------------
    @app.route("/auth/register", methods=["POST"])
    def auth_register():
        data = request.get_json()
        conn = get_connection()
        res = register_user(conn, data["email"], data["password"])
        conn.close()
        return jsonify(res)

    @app.route("/auth/login", methods=["POST"])
    def auth_login():
        data = request.get_json()
        conn = get_connection()
        res = login_user(conn, data["email"], data["password"])
        conn.close()
        return jsonify(res)

    @app.route("/auth/verify-code", methods=["POST"])
    def auth_verify_code():
        data = request.get_json()
        email = data.get("email")
        code = data.get("code")
        if not email or not code:
            return (
                jsonify({"status": "error", "message": "требуются email и код"}),
                400,
            )
        conn = get_connection()
        res = verify_code(conn, email, code)
        conn.close()
        return jsonify(res)

    @app.route("/auth/resend-code", methods=["POST"])
    def auth_resend_code():
        data = request.get_json()
        email = data.get("email")
        if not email:
            return jsonify({"status": "error", "message": "требуется email"}), 400
        conn = get_connection()
        res = resend_verification_code(conn, email)
        conn.close()
        return jsonify(res)

    # ---------------- EQUIPMENT (public) ----------------
    @app.route("/equipment/list")
    def equipment_list():
        conn = get_connection()
        cur = conn.cursor()
        cur.execute("""
            SELECT id, name, description, total_quantity, price_per_day, category_id
            FROM equipment ORDER BY id
        """)
        rows = cur.fetchall()
        conn.close()
        return jsonify(
            [
                {
                    "id": r[0],
                    "name": r[1],
                    "description": r[2],
                    "total_quantity": r[3],
                    "price_per_day": float(r[4]) if r[4] is not None else 0,
                    "category_id": r[5],
                    "image_url": f"/static/equipment/{r[0]}.webp",
                }
                for r in rows
            ]
        )

    @app.route("/categories")
    def get_categories():
        conn = get_connection()
        cur = conn.cursor()
        cur.execute("SELECT id, name FROM categories ORDER BY id")
        rows = cur.fetchall()
        conn.close()
        return jsonify([{"id": r[0], "name": r[1]} for r in rows])

    @app.route("/equipment/<int:equipment_id>/compatible")
    def get_compatible(equipment_id):
        conn = get_connection()
        cur = conn.cursor()
        try:
            cur.execute(
                """
                SELECT e.id, e.name, e.description, e.total_quantity, e.price_per_day, e.category_id
                FROM equipment e
                JOIN equipment_compatibility ec ON ec.compatible_id = e.id
                WHERE ec.equipment_id = :1
                UNION
                SELECT e.id, e.name, e.description, e.total_quantity, e.price_per_day, e.category_id
                FROM equipment e
                JOIN equipment_compatibility ec ON ec.equipment_id = e.id
                WHERE ec.compatible_id = :2
            """,
                [equipment_id, equipment_id],
            )
            rows = cur.fetchall()
            return jsonify(
                [
                    {
                        "id": r[0],
                        "name": r[1],
                        "description": r[2],
                        "total_quantity": r[3],
                        "price_per_day": float(r[4]) if r[4] is not None else 0,
                        "category_id": r[5],
                        "image_url": f"/static/equipment/{r[0]}.webp",
                    }
                    for r in rows
                ]
            )
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    # ---------------- BOOKING ----------------
    @app.route("/booking/create", methods=["POST"])
    @jwt_required
    def booking_create():
        data = request.get_json()
        user_id = request.user["user_id"]
        conn = get_connection()
        res = create_booking(
            conn,
            user_id,
            data["equipment_id"],
            data["start_date"],
            data["end_date"],
            data["quantity"],
        )
        conn.close()
        return jsonify(res)

    @app.route("/booking/cancel", methods=["POST"])
    @jwt_required
    def booking_cancel():
        data = request.get_json()
        conn = get_connection()
        res = cancel_booking(conn, data["booking_id"])
        conn.close()
        return jsonify(res)

    @app.route("/booking/list", methods=["GET"])
    @jwt_required
    def booking_list():
        conn = get_connection()
        user_id = request.user["user_id"]
        res = list_user_bookings(conn, user_id)
        conn.close()
        return jsonify(res)

    @app.route("/availability/calendar/<int:equipment_id>")
    def calendar(equipment_id):
        start = request.args.get("start")
        end = request.args.get("end")
        conn = get_connection()
        res = get_equipment_calendar(conn, equipment_id, start, end)
        conn.close()
        return jsonify(res)

    @app.route("/profile/delete", methods=["POST"])
    @jwt_required
    def delete_profile():
        user_id = request.user["user_id"]
        conn = get_connection()
        cur = conn.cursor()
        try:
            # Удаляем связанные записи в правильном порядке
            cur.execute(
                "DELETE FROM delivery_orders WHERE booking_id IN (SELECT id FROM booking WHERE user_id = :1)",
                [user_id],
            )
            cur.execute(
                "DELETE FROM order_items WHERE booking_id IN (SELECT id FROM booking WHERE user_id = :1)",
                [user_id],
            )
            cur.execute("DELETE FROM refund_requests WHERE user_id = :1", [user_id])
            cur.execute("DELETE FROM payment_sessions WHERE user_id = :1", [user_id])
            cur.execute("DELETE FROM booking WHERE user_id = :1", [user_id])
            cur.execute("DELETE FROM users WHERE id = :1", [user_id])
            conn.commit()
            return jsonify({"status": "ok", "message": "аккаунт удалён"})
        except Exception as e:
            conn.rollback()
            return jsonify({"status": "error", "message": str(e)})
        finally:
            conn.close()

    # ---------------- PAYMENT ----------------
    @app.route("/booking/pay", methods=["POST"])
    @jwt_required
    def booking_pay():
        data = request.get_json()
        booking_ids = data.get("booking_ids", [])
        delivery_info = data.get("delivery")

        if not booking_ids:
            return (
                jsonify(
                    {"status": "error", "message": "Не выбрано ни одного бронирования"}
                ),
                400,
            )

        conn = get_connection()
        user_id = request.user["user_id"]
        try:
            cur = conn.cursor()
            cur.execute(
                f"""
                SELECT id, total_price FROM booking
                WHERE id IN ({','.join([':'+str(i) for i in range(len(booking_ids))])})
                AND user_id = :user_id AND status = 'CREATED'
            """,
                booking_ids + [user_id],
            )
            rows = cur.fetchall()
            if len(rows) != len(booking_ids):
                return (
                    jsonify(
                        {
                            "status": "error",
                            "message": "Некоторые бронирования не найдены или недоступны для оплаты",
                        }
                    ),
                    400,
                )

            total_amount = sum(row[1] for row in rows)
            if delivery_info:
                total_amount += delivery_info.get("delivery_cost", 0)

            return_url = request.args.get(
                "return_url", "http://localhost:8080/bookings"
            )
            res = create_payment_session(
                conn, user_id, booking_ids, total_amount, return_url, delivery_info
            )
            return jsonify(res)
        except Exception as e:
            current_app.logger.error(f"Ошибка при оплате бронирования: {str(e)}")
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route("/booking/confirm-payment", methods=["POST"])
    @jwt_required
    def booking_confirm():
        data = request.get_json()
        session_id = data.get("session_id")
        yookassa_payment_id = data.get("yookassa_payment_id")
        if not session_id or not yookassa_payment_id:
            return jsonify({"status": "error", "message": "Отсутствуют параметры"}), 400
        conn = get_connection()
        try:
            res = confirm_payment(conn, session_id, yookassa_payment_id)
            return jsonify(res)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route("/payment/webhook", methods=["POST"])
    def payment_webhook():
        import json
        from .services.payment_service import confirm_payment_by_webhook

        if not request.is_json:
            return "Bad Request", 400

        notification = request.get_json()
        print("=== Получен вебхук ===")
        print(json.dumps(notification, indent=2, ensure_ascii=False))

        event = notification.get("event")
        if event != "payment.succeeded":
            return "OK", 200

        payment_object = notification.get("object", {})
        payment_id = payment_object.get("id")
        metadata = payment_object.get("metadata", {})
        session_id = metadata.get("session_id")

        if not session_id:
            print("Нет session_id в метаданных")
            return "OK", 200

        print(f"Платёж успешен: сессия {session_id}, платёж {payment_id}")

        conn = get_connection()
        res = confirm_payment_by_webhook(
            conn, session_id, payment_id, app=current_app._get_current_object()
        )
        conn.close()

        if res["status"] == "ok":
            print("Платёж успешно подтверждён")
        else:
            print("Ошибка подтверждения платежа:", res["message"])

        return "OK", 200

    # ---------------- REFUND ----------------
    @app.route("/booking/refund-request", methods=["POST"])
    @jwt_required
    def create_refund_request_route():
        data = request.get_json()
        booking_id = data.get("booking_id")
        reason = data.get("reason")
        if not booking_id:
            return jsonify({"status": "error", "message": "Не указан booking_id"}), 400

        conn = get_connection()
        user_id = request.user["user_id"]
        try:
            cur = conn.cursor()
            cur.execute(
                "SELECT status, total_price FROM booking WHERE id = :1 AND user_id = :2",
                [booking_id, user_id],
            )
            row = cur.fetchone()
            if not row or row[0] != "PAID":
                return (
                    jsonify(
                        {
                            "status": "error",
                            "message": "Бронирование не найдено или не оплачено",
                        }
                    ),
                    400,
                )
            amount = float(row[1])

            cur.execute(
                "SELECT id FROM refund_requests WHERE booking_id = :1 AND status = 'PENDING'",
                [booking_id],
            )
            if cur.fetchone():
                return (
                    jsonify(
                        {
                            "status": "error",
                            "message": "Запрос на возврат для этого бронирования уже ожидает обработки",
                        }
                    ),
                    400,
                )

            res = create_refund_request(conn, user_id, booking_id, amount, reason)
            return jsonify(res)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    # ---------------- DELIVERY ----------------
    @app.route("/delivery/calculate", methods=["POST"])
    @jwt_required
    def calculate_delivery():
        data = request.get_json()
        from_city = data.get("from_city_code", 149)
        to_city = data.get("to_city_code")
        weight = data.get("weight_g", 4000)

        if not to_city:
            return (
                jsonify({"status": "error", "message": "Не указан город назначения"}),
                400,
            )
        result = calculate_delivery_cost_sync(
            get_connection(), from_city, to_city, weight
        )
        return jsonify(result)

    @app.route("/delivery/status/<string:booking_id>", methods=["GET"])
    @jwt_required
    def delivery_status(booking_id):
        conn = get_connection()
        res = get_delivery_status(conn, booking_id)
        conn.close()
        return jsonify(res)

    @app.route("/delivery/cancel-request", methods=["POST"])
    @jwt_required
    def delivery_cancel_request():
        data = request.get_json()
        booking_id = data.get("booking_id")
        reason = data.get("reason")
        if not booking_id or not reason:
            return (
                jsonify(
                    {"status": "error", "message": "Не заполнены обязательные поля"}
                ),
                400,
            )

        conn = get_connection()
        cur = conn.cursor()
        cur.execute(
            "SELECT id FROM delivery_orders WHERE booking_id = :1 AND status NOT IN ('CANCELLED', 'DELIVERED')",
            [booking_id],
        )
        if not cur.fetchone():
            conn.close()
            return (
                jsonify(
                    {
                        "status": "error",
                        "message": "Доставка не найдена или уже завершена",
                    }
                ),
                400,
            )

        res = request_delivery_cancellation(
            conn, request.user["user_id"], booking_id, reason
        )
        conn.close()
        return jsonify(res)

    # ---------------- ADMIN ----------------
    @app.route("/admin/users", methods=["GET"])
    @admin_required
    def admin_get_users():
        conn = get_connection()
        try:
            users = get_all_users(conn)
            return jsonify(users)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route("/admin/users/<int:user_id>/bookings", methods=["GET"])
    @admin_required
    def admin_get_user_bookings(user_id):
        conn = get_connection()
        try:
            bookings = get_user_bookings(conn, user_id)
            return jsonify(bookings)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route("/admin/refund-requests", methods=["GET"])
    @admin_required
    def admin_get_refund_requests():
        conn = get_connection()
        try:
            requests_list = get_all_refund_requests(conn)
            return jsonify(requests_list)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route("/admin/refund-requests/<int:request_id>/approve", methods=["POST"])
    @admin_required
    def admin_approve_refund(request_id):
        conn = get_connection()
        try:
            res = approve_refund_request(conn, request_id)
            return jsonify(res)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route("/admin/refund-requests/<int:request_id>/reject", methods=["POST"])
    @admin_required
    def admin_reject_refund(request_id):
        conn = get_connection()
        try:
            res = reject_refund_request(conn, request_id)
            return jsonify(res)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route("/admin/delivery-cancel-requests", methods=["GET"])
    @admin_required
    def admin_get_delivery_cancel_requests():
        conn = get_connection()
        try:
            requests_list = get_all_delivery_cancel_requests(conn)
            return jsonify(requests_list)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route(
        "/admin/delivery-cancel-requests/<int:request_id>/approve", methods=["POST"]
    )
    @admin_required
    def admin_approve_delivery_cancel(request_id):
        conn = get_connection()
        try:
            res = approve_delivery_cancellation(conn, request_id)
            return jsonify(res)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route(
        "/admin/delivery-cancel-requests/<int:request_id>/reject", methods=["POST"]
    )
    @admin_required
    def admin_reject_delivery_cancel(request_id):
        conn = get_connection()
        try:
            res = reject_delivery_cancellation(conn, request_id)
            return jsonify(res)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    # ---------------- EQUIPMENT MANAGEMENT ----------------
    @app.route("/admin/equipment", methods=["GET"])
    @admin_required
    def admin_get_equipment():
        conn = get_connection()
        try:
            equipment = get_all_equipment(conn)
            return jsonify(equipment)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route("/admin/equipment", methods=["POST"])
    @admin_required
    def admin_create_equipment():
        data = request.form
        name = data.get("name")
        description = data.get("description")
        total_quantity = data.get("total_quantity")
        price_per_day = data.get("price_per_day")
        category_id = data.get("category_id")
        available_from = data.get("available_from")
        available_to = data.get("available_to")
        image = request.files.get("image")
        compatible_ids = data.getlist("compatible_ids")

        if not all([name, total_quantity, price_per_day, category_id]):
            return (
                jsonify(
                    {"status": "error", "message": "Не заполнены обязательные поля"}
                ),
                400,
            )
        conn = get_connection()
        try:
            res = create_equipment_with_availability(
                conn,
                name,
                description,
                int(total_quantity),
                float(price_per_day),
                int(category_id),
                available_from,
                available_to,
                image,
                compatible_ids,
            )
            return jsonify(res)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route("/admin/equipment/<int:equipment_id>", methods=["PUT"])
    @admin_required
    def admin_update_equipment(equipment_id):
        data = request.form
        name = data.get("name")
        description = data.get("description")
        total_quantity = data.get("total_quantity")
        price_per_day = data.get("price_per_day")
        category_id = data.get("category_id")
        available_from = data.get("available_from")
        available_to = data.get("available_to")
        image = request.files.get("image")
        compatible_ids = data.getlist("compatible_ids")

        conn = get_connection()
        try:
            res = update_equipment_with_availability(
                conn,
                equipment_id,
                name,
                description,
                int(total_quantity),
                float(price_per_day),
                int(category_id),
                available_from,
                available_to,
                image,
                compatible_ids,
            )
            return jsonify(res)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    @app.route("/admin/equipment/<int:equipment_id>", methods=["DELETE"])
    @admin_required
    def admin_delete_equipment(equipment_id):
        conn = get_connection()
        try:
            res = delete_equipment(conn, equipment_id)
            return jsonify(res)
        except Exception as e:
            return jsonify({"status": "error", "message": str(e)}), 500
        finally:
            conn.close()

    return app
