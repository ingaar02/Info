# app/services/equipment_service.py

import oracledb
import os
from werkzeug.utils import secure_filename
from flask import current_app
from datetime import datetime, timedelta

try:
    from PIL import Image

    HAS_PIL = True
except ImportError:
    HAS_PIL = False
    print("Pillow не установлен, сохранение изображений без конвертации в webp")


def _save_image(image_file, equipment_id):
    """
    Сохраняет изображение в папку backend/static/equipment/
    Имя файла: {equipment_id}.webp
    Возвращает URL для сохранения в БД.
    """
    filename = f"{equipment_id}.webp"

    # Папка: backend/static/equipment (на уровень выше app/)
    static_folder = os.path.join(current_app.root_path, "../static/equipment")
    static_folder = os.path.abspath(static_folder)
    os.makedirs(static_folder, exist_ok=True)
    filepath = os.path.join(static_folder, filename)

    if HAS_PIL and image_file and image_file.filename:
        try:
            img = Image.open(image_file)
            if img.format == "WEBP":
                img.save(filepath, "WEBP")
            else:
                rgb_img = img.convert("RGB")
                rgb_img.save(filepath, "WEBP", quality=85)
        except Exception as e:
            current_app.logger.error(f"PIL conversion failed: {e}, saving as original")
            image_file.seek(0)
            image_file.save(filepath)
    else:
        image_file.save(filepath)

    return f"/static/equipment/{filename}"


def get_all_equipment(conn):
    cur = conn.cursor()
    cur.execute(
        "SELECT id, name, description, total_quantity, price_per_day, category_id, image_url FROM equipment ORDER BY id"
    )
    rows = cur.fetchall()
    return [
        {
            "id": r[0],
            "name": r[1],
            "description": r[2],
            "total_quantity": r[3],
            "price_per_day": float(r[4]) if r[4] else 0,
            "category_id": r[5],
            "image_url": r[6] or f"/static/equipment/{r[0]}.webp",
        }
        for r in rows
    ]


def get_equipment_by_id(conn, equipment_id):
    cur = conn.cursor()
    cur.execute(
        "SELECT id, name, description, total_quantity, price_per_day, category_id, image_url FROM equipment WHERE id = :1",
        [equipment_id],
    )
    row = cur.fetchone()
    if not row:
        return None
    return {
        "id": row[0],
        "name": row[1],
        "description": row[2],
        "total_quantity": row[3],
        "price_per_day": float(row[4]) if row[4] else 0,
        "category_id": row[5],
        "image_url": row[6] or f"/static/equipment/{row[0]}.webp",
    }


def get_compatible_ids(conn, equipment_id):
    cur = conn.cursor()
    cur.execute(
        "SELECT compatible_id FROM equipment_compatibility WHERE equipment_id = :1",
        [equipment_id],
    )
    rows = cur.fetchall()
    return [r[0] for r in rows]


def delete_equipment_with_cascade(conn, equipment_id):
    cur = conn.cursor()
    try:
        cur.execute("DELETE FROM booking WHERE equipment_id = :1", [equipment_id])
        cur.execute(
            "DELETE FROM equipment_availability WHERE equipment_id = :1", [equipment_id]
        )
        cur.execute(
            "DELETE FROM equipment_compatibility WHERE equipment_id = :1 OR compatible_id = :1",
            [equipment_id, equipment_id],
        )
        cur.execute("DELETE FROM equipment WHERE id = :1", [equipment_id])

        # Удаляем файл изображения (id.webp или id.jpg, id.png)
        static_folder = os.path.join(current_app.root_path, "../static/equipment")
        static_folder = os.path.abspath(static_folder)
        for ext in [".webp", ".jpg", ".jpeg", ".png", ".gif"]:
            image_path = os.path.join(static_folder, f"{equipment_id}{ext}")
            if os.path.exists(image_path):
                os.remove(image_path)
                break

        conn.commit()
        return {"status": "ok", "message": "Оборудование и связанные данные удалены"}
    except Exception as e:
        conn.rollback()
        return {"status": "error", "message": str(e)}


def create_equipment_with_availability(
    conn,
    name,
    description,
    total_quantity,
    price_per_day,
    category_id,
    available_from,
    available_to,
    image_file=None,
    compatible_ids=None,
):
    cur = conn.cursor()
    try:
        out_val = cur.var(oracledb.NUMBER)
        cur.execute(
            """
            INSERT INTO equipment (name, description, total_quantity, price_per_day, category_id, created_at)
            VALUES (:1, :2, :3, :4, :5, SYSDATE)
            RETURNING id INTO :6
        """,
            [name, description, total_quantity, price_per_day, category_id, out_val],
        )
        equipment_id = out_val.getvalue()[0]

        image_url = None
        if image_file:
            image_url = _save_image(image_file, equipment_id)
            cur.execute(
                "UPDATE equipment SET image_url = :1 WHERE id = :2",
                [image_url, equipment_id],
            )

        if available_from and available_to:
            start = datetime.strptime(available_from, "%Y-%m-%d").date()
            end = datetime.strptime(available_to, "%Y-%m-%d").date()
            d = start
            while d <= end:
                cur.execute(
                    "INSERT INTO equipment_availability (equipment_id, avail_date, available_quantity, reserved_quantity) VALUES (:1, :2, :3, 0)",
                    [equipment_id, d, total_quantity],
                )
                d += timedelta(days=1)

        if compatible_ids:
            for comp_id in compatible_ids:
                if comp_id and int(comp_id) != equipment_id:
                    cur.execute(
                        "INSERT INTO equipment_compatibility (equipment_id, compatible_id) VALUES (:1, :2)",
                        [equipment_id, comp_id],
                    )

        conn.commit()
        return {"status": "ok", "id": equipment_id, "image_url": image_url}
    except Exception as e:
        conn.rollback()
        return {"status": "error", "message": str(e)}


def update_equipment_with_availability(
    conn,
    equipment_id,
    name,
    description,
    total_quantity,
    price_per_day,
    category_id,
    available_from,
    available_to,
    image_file=None,
    compatible_ids=None,
):
    cur = conn.cursor()
    try:
        cur.execute(
            """
            UPDATE equipment 
            SET name = :1, description = :2, total_quantity = :3, price_per_day = :4, category_id = :5
            WHERE id = :6
        """,
            [
                name,
                description,
                total_quantity,
                price_per_day,
                category_id,
                equipment_id,
            ],
        )

        if image_file:
            image_url = _save_image(image_file, equipment_id)
            cur.execute(
                "UPDATE equipment SET image_url = :1 WHERE id = :2",
                [image_url, equipment_id],
            )

        cur.execute(
            "DELETE FROM equipment_availability WHERE equipment_id = :1", [equipment_id]
        )
        if available_from and available_to:
            start = datetime.strptime(available_from, "%Y-%m-%d").date()
            end = datetime.strptime(available_to, "%Y-%m-%d").date()
            d = start
            while d <= end:
                cur.execute(
                    "INSERT INTO equipment_availability (equipment_id, avail_date, available_quantity, reserved_quantity) VALUES (:1, :2, :3, 0)",
                    [equipment_id, d, total_quantity],
                )
                d += timedelta(days=1)

        cur.execute(
            "DELETE FROM equipment_compatibility WHERE equipment_id = :1",
            [equipment_id],
        )
        if compatible_ids:
            for comp_id in compatible_ids:
                if comp_id and int(comp_id) != equipment_id:
                    cur.execute(
                        "INSERT INTO equipment_compatibility (equipment_id, compatible_id) VALUES (:1, :2)",
                        [equipment_id, comp_id],
                    )

        conn.commit()
        return {"status": "ok", "message": "Оборудование обновлено"}
    except Exception as e:
        conn.rollback()
        return {"status": "error", "message": str(e)}


# Совместимость со старыми вызовами
def delete_equipment(conn, equipment_id):
    return delete_equipment_with_cascade(conn, equipment_id)


def create_equipment(
    conn, name, description, total_quantity, price_per_day, category_id, image_file=None
):
    return create_equipment_with_availability(
        conn,
        name,
        description,
        total_quantity,
        price_per_day,
        category_id,
        None,
        None,
        image_file,
    )


def update_equipment(
    conn,
    equipment_id,
    name,
    description,
    total_quantity,
    price_per_day,
    category_id,
    image_file=None,
):
    return update_equipment_with_availability(
        conn,
        equipment_id,
        name,
        description,
        total_quantity,
        price_per_day,
        category_id,
        None,
        None,
        image_file,
    )
