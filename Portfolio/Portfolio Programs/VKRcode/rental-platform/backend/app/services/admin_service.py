# app/services/admin_service.py

import oracledb
from app.services.payment_service import create_refund


def get_all_users(conn):
    cur = conn.cursor()
    cur.execute("""
        SELECT u.id, u.email, u.role, u.is_verified, u.created_at,
               (SELECT COUNT(*) FROM booking b WHERE b.user_id = u.id) as booking_count
        FROM users u
        ORDER BY u.id
    """)
    rows = cur.fetchall()
    return [
        {
            "id": r[0],
            "email": r[1],
            "role": r[2],
            "is_verified": r[3] == 1,
            "created_at": r[4].strftime("%Y-%m-%d %H:%M:%S") if r[4] else None,
            "booking_count": r[5],
        }
        for r in rows
    ]


def get_user_bookings(conn, user_id):
    cur = conn.cursor()
    cur.execute(
        """
        SELECT b.id, b.equipment_id, e.name as equipment_name, b.start_date, b.end_date, 
               b.quantity, b.status, b.total_price, b.created_at, b.paid_at
        FROM booking b
        JOIN equipment e ON e.id = b.equipment_id
        WHERE b.user_id = :1
        ORDER BY b.created_at DESC
    """,
        [user_id],
    )
    rows = cur.fetchall()
    return [
        {
            "id": r[0],
            "equipment_id": r[1],
            "equipment_name": r[2],
            "start_date": r[3].strftime("%Y-%m-%d"),
            "end_date": r[4].strftime("%Y-%m-%d"),
            "quantity": r[5],
            "status": r[6],
            "total_price": float(r[7]) if r[7] else 0,
            "created_at": r[8].strftime("%Y-%m-%d %H:%M:%S") if r[8] else None,
            "paid_at": r[9].strftime("%Y-%m-%d %H:%M:%S") if r[9] else None,
        }
        for r in rows
    ]


def get_all_refund_requests(conn):
    cur = conn.cursor()
    cur.execute("""
        SELECT rr.id, rr.booking_id, rr.user_id, u.email, rr.amount, rr.reason, rr.status, rr.created_at
        FROM refund_requests rr
        JOIN users u ON u.id = rr.user_id
        ORDER BY rr.created_at DESC
    """)
    rows = cur.fetchall()
    return [
        {
            "id": r[0],
            "booking_id": r[1],
            "user_id": r[2],
            "user_email": r[3],
            "amount": float(r[4]),
            "reason": r[5],
            "status": r[6],
            "created_at": r[7].strftime("%Y-%m-%d %H:%M:%S") if r[7] else None,
        }
        for r in rows
    ]


def create_refund_request(conn, user_id, booking_id, amount, reason):
    cur = conn.cursor()
    try:
        cur.execute(
            """
            INSERT INTO refund_requests (booking_id, user_id, amount, reason, status)
            VALUES (:1, :2, :3, :4, 'PENDING')
        """,
            [booking_id, user_id, amount, reason],
        )
        conn.commit()
        return {"status": "ok", "message": "Запрос на возврат создан"}
    except Exception as e:
        conn.rollback()
        return {"status": "error", "message": str(e)}


def approve_refund_request(conn, request_id):
    cur = conn.cursor()
    try:
        cur.execute(
            """
            SELECT rr.booking_id, rr.amount, p.yookassa_payment_id
            FROM refund_requests rr
            JOIN booking b ON b.id = rr.booking_id
            JOIN payment_sessions p ON p.yookassa_payment_id IS NOT NULL
                AND (',' || p.booking_ids || ',') LIKE '%,' || rr.booking_id || ',%'
            WHERE rr.id = :1 AND rr.status = 'PENDING'
        """,
            [request_id],
        )
        row = cur.fetchone()
        if not row:
            return {
                "status": "error",
                "message": "Запрос не найден или отсутствует ссылка на платеж",
            }
        booking_id, amount, yk_payment_id = row
        print(
            f"Approve refund: booking_id={booking_id}, amount={amount}, payment_id={yk_payment_id}"
        )
        if not yk_payment_id:
            return {"status": "error", "message": "Ссылка на платеж не найдена"}
        refund_result = create_refund(conn, booking_id, yk_payment_id, float(amount))
        if refund_result["status"] != "ok":
            return refund_result
        cur.execute(
            """
            UPDATE refund_requests 
            SET status = 'APPROVED', resolved_at = SYSDATE
            WHERE id = :1
        """,
            [request_id],
        )
        conn.commit()
        return {"status": "ok", "message": "Возврат одобрен и обработан"}
    except Exception as e:
        conn.rollback()
        print(f"Error in approve_refund_request: {str(e)}")
        return {"status": "error", "message": str(e)}


def reject_refund_request(conn, request_id):
    cur = conn.cursor()
    try:
        cur.execute(
            """
            UPDATE refund_requests 
            SET status = 'REJECTED', resolved_at = SYSDATE
            WHERE id = :1 AND status = 'PENDING'
        """,
            [request_id],
        )
        if cur.rowcount == 0:
            return {
                "status": "error",
                "message": "Запрос не найден или уже обработан",
            }
        conn.commit()
        return {"status": "ok", "message": "Запрос на возврат отклонён"}
    except Exception as e:
        conn.rollback()
        return {"status": "error", "message": str(e)}


def get_all_delivery_cancel_requests(conn):
    cur = conn.cursor()
    cur.execute("""
        SELECT dcr.id, dcr.booking_id, dcr.user_id, u.email, dcr.reason, dcr.status, dcr.created_at,
               (SELECT track_number FROM delivery_orders WHERE booking_id = dcr.booking_id) as track_number
        FROM delivery_cancel_requests dcr
        JOIN users u ON u.id = dcr.user_id
        ORDER BY dcr.created_at DESC
    """)
    rows = cur.fetchall()
    return [
        {
            "id": r[0],
            "booking_id": r[1],
            "user_id": r[2],
            "user_email": r[3],
            "reason": r[4],
            "status": r[5],
            "created_at": r[6].strftime("%Y-%m-%d %H:%M:%S") if r[6] else None,
            "track_number": r[7],
        }
        for r in rows
    ]


def approve_delivery_cancellation(conn, request_id):
    cur = conn.cursor()
    try:
        cur.execute(
            "SELECT booking_id FROM delivery_cancel_requests WHERE id = :1 AND status = 'PENDING'",
            [request_id],
        )
        row = cur.fetchone()
        if not row:
            return {
                "status": "error",
                "message": "Запрос не найден или уже обработан",
            }
        booking_id = row[0]
        cur.execute(
            "UPDATE delivery_orders SET status = 'CANCELLED' WHERE booking_id = :1",
            [booking_id],
        )
        cur.execute(
            "UPDATE delivery_cancel_requests SET status = 'APPROVED', resolved_at = SYSDATE WHERE id = :1",
            [request_id],
        )
        conn.commit()
        return {"status": "ok", "message": "Доставка отменена"}
    except Exception as e:
        conn.rollback()
        return {"status": "error", "message": str(e)}


def reject_delivery_cancellation(conn, request_id):
    cur = conn.cursor()
    try:
        cur.execute(
            "UPDATE delivery_cancel_requests SET status = 'REJECTED', resolved_at = SYSDATE WHERE id = :1 AND status = 'PENDING'",
            [request_id],
        )
        if cur.rowcount == 0:
            return {
                "status": "error",
                "message": "Запрос не найден или уже обработан",
            }
        conn.commit()
        return {"status": "ok", "message": "Отмена отклонена"}
    except Exception as e:
        conn.rollback()
        return {"status": "error", "message": str(e)}
