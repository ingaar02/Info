from datetime import datetime, timedelta


def get_equipment_calendar(conn, equipment_id, start, end):
    cur = conn.cursor()

    start_d = datetime.strptime(start[:10], "%Y-%m-%d").date()
    end_d = datetime.strptime(end[:10], "%Y-%m-%d").date()

    cur.execute("SELECT total_quantity FROM equipment WHERE id = :1", [equipment_id])
    row = cur.fetchone()

    if not row:
        return {"status": "error", "message": "оборудование не найдено"}

    total = row[0]

    cur.execute(
        """
        SELECT TRUNC(start_date), TRUNC(end_date), quantity
        FROM booking
        WHERE equipment_id = :1
        AND status IN ('CREATED', 'PAID')
    """,
        [equipment_id],
    )

    bookings = cur.fetchall()

    cur.execute(
        """
        SELECT TRUNC(avail_date), available_quantity, reserved_quantity
        FROM equipment_availability
        WHERE equipment_id = :1
        AND TRUNC(avail_date) BETWEEN TO_DATE(:2,'YYYY-MM-DD')
                                  AND TO_DATE(:3,'YYYY-MM-DD')
    """,
        [equipment_id, start_d.isoformat(), end_d.isoformat()],
    )

    availability_rows = cur.fetchall()

    availability_map = {}

    for avail_date, available_q, reserved_q in availability_rows:
        availability_map[avail_date.strftime("%Y-%m-%d")] = {
            "available_quantity": available_q,
            "reserved_quantity": reserved_q,
        }

    out = []
    d = start_d

    while d <= end_d:
        iso = d.isoformat()

        reserved = 0
        for s, e, q in bookings:
            s = s.date()
            e = e.date()
            if s <= d <= e:
                reserved += q

        if iso not in availability_map:
            out.append(
                {
                    "date": iso,
                    "exists": False,
                    "available_quantity": 0,
                    "reserved_quantity": reserved,
                }
            )
        else:
            db_available = availability_map[iso]["available_quantity"]
            out.append(
                {
                    "date": iso,
                    "exists": True,
                    "available_quantity": max(db_available - reserved, 0),
                    "reserved_quantity": reserved,
                }
            )

        d += timedelta(days=1)

    return {"status": "ok", "equipment_id": equipment_id, "calendar": out}
