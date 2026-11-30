# app/services/booking_service.py

from datetime import datetime, date, timedelta
import uuid


def to_date(v):
    if isinstance(v, date):
        return v
    return datetime.strptime(str(v)[:10], "%Y-%m-%d").date()


def iso(d):
    return d.isoformat()


def validate_dates(start_date, end_date):
    today = date.today()
    start = to_date(start_date)
    end = to_date(end_date)
    if start < today:
        return False, "нельзя бронировать прошедшие даты", None, None
    if end < start:
        return False, "некорректный диапазон дат", None, None
    rental_days = (end - start).days
    if rental_days < 1:
        return False, "минимальный период аренды – 2 календарных дня", None, None
    return True, None, start, end


def check_conflicts(cur, equipment_id, start, end, quantity):
    cur.execute(
        """
        SELECT TRUNC(start_date), TRUNC(end_date), quantity
        FROM booking
        WHERE equipment_id = :1 AND status IN ('CREATED', 'PAID')
    """,
        [equipment_id],
    )
    bookings = cur.fetchall()
    cur.execute("SELECT total_quantity FROM equipment WHERE id = :1", [equipment_id])
    row = cur.fetchone()
    if not row:
        return False, "оборудование не найдено"
    total = row[0]
    start_d = to_date(start)
    end_d = to_date(end)
    d = start_d
    while d <= end_d:
        used = 0
        for s, e, q in bookings:
            s = s.date()
            e = e.date()
            if s <= d <= e:
                used += q
        if used + quantity > total:
            return False, f"недостаточно экземпляров на {d.isoformat()}"
        d += timedelta(days=1)
    return True, None


def calculate_total_price(conn, equipment_id, start_date, end_date, quantity):
    cur = conn.cursor()
    cur.execute("SELECT price_per_day FROM equipment WHERE id = :1", [equipment_id])
    row = cur.fetchone()
    if not row or row[0] is None:
        raise ValueError("цена за день не установлена для оборудования")
    price_per_day = row[0]
    start = to_date(start_date)
    end = to_date(end_date)
    days = (end - start).days
    if days < 1:
        days = 1
    total = price_per_day * days * quantity
    return total


def create_booking(conn, user_id, equipment_id, start_date, end_date, quantity):
    cur = conn.cursor()
    try:
        ok, msg, start, end = validate_dates(start_date, end_date)
        if not ok:
            return {"status": "error", "message": msg}
        start_s = iso(start)
        end_s = iso(end)

        ok, msg = check_conflicts(cur, equipment_id, start_s, end_s, quantity)
        if not ok:
            conn.rollback()
            return {"status": "error", "message": msg}

        total_price = calculate_total_price(
            conn, equipment_id, start_s, end_s, quantity
        )

        booking_id = "BKG" + uuid.uuid4().hex[:12]
        cur.execute(
            """
            INSERT INTO booking (id, user_id, equipment_id, start_date, end_date, quantity, status, total_price, created_at)
            VALUES (:1, :2, :3, TO_DATE(:4,'YYYY-MM-DD'), TO_DATE(:5,'YYYY-MM-DD'), :6, 'CREATED', :7, SYSDATE)
        """,
            [booking_id, user_id, equipment_id, start_s, end_s, quantity, total_price],
        )
        conn.commit()
        return {"status": "ok", "booking_id": booking_id, "total_price": total_price}
    except Exception as e:
        conn.rollback()
        return {"status": "error", "message": str(e)}


def list_user_bookings(conn, user_id):
    cur = conn.cursor()
    cur.execute(
        """
        SELECT b.id, b.user_id, b.equipment_id, e.name, b.start_date, b.end_date, b.quantity, b.status, b.total_price,
               b.created_at, b.paid_at, b.payment_session_id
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
            "user_id": r[1],
            "equipment_id": r[2],
            "equipment_name": r[3],
            "start_date": r[4].strftime("%Y-%m-%d"),
            "end_date": r[5].strftime("%Y-%m-%d"),
            "quantity": r[6],
            "status": r[7],
            "total_price": float(r[8]) if r[8] else 0,
            "created_at": r[9].strftime("%Y-%m-%d %H:%M:%S") if r[9] else None,
            "paid_at": r[10].strftime("%Y-%m-%d %H:%M:%S") if r[10] else None,
            "payment_session_id": r[11],
        }
        for r in rows
    ]


def cancel_booking(conn, booking_id):
    cur = conn.cursor()
    try:
        cur.execute("SELECT status FROM booking WHERE id = :1 FOR UPDATE", [booking_id])
        row = cur.fetchone()
        if not row:
            return {"status": "error", "message": "не найдено"}
        if row[0] == "CANCELLED":
            return {"status": "error", "message": "уже отменено"}
        cur.execute(
            "UPDATE booking SET status = 'CANCELLED' WHERE id = :1", [booking_id]
        )
        conn.commit()
        return {"status": "ok", "message": "отменено"}
    except Exception as e:
        conn.rollback()
        return {"status": "error", "message": str(e)}
