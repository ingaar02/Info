import { useEffect, useMemo, useState } from "react";
import api from "../api/client";
import { useParams } from "react-router-dom";
import { usePopup } from "../components/PopupProvider";

function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

function formatMonth(date) {
    return date.toLocaleString("ru-RU", {
        month: "long",
        year: "numeric"
    });
}

function isPast(dateStr) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(dateStr) < today;
}

export default function EquipmentDetails() {
    const { id } = useParams();
    const popup = usePopup();

    const [item, setItem] = useState(null);
    const [calendar, setCalendar] = useState({});
    const [month, setMonth] = useState(new Date());
    const [range, setRange] = useState({
        start: null,
        end: null
    });

    const weekdayLabels = useMemo(() =>
        ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"], []);

    // Загрузка данных об оборудовании
    useEffect(() => {
        api.get("/equipment/list").then(res => {
            setItem(res.data.find(x => String(x.id) === id));
        });
    }, [id]);

    // Загрузка календаря
    const loadCalendar = async () => {
        const start = startOfMonth(month);
        const end = endOfMonth(month);
        const res = await api.get(`/availability/calendar/${id}`, {
            params: {
                start: start.toISOString(),
                end: end.toISOString()
            }
        });
        const map = {};
        res.data.calendar.forEach(d => {
            map[d.date] = d;
        });
        setCalendar(map);
    };

    useEffect(() => {
        if (id) loadCalendar();
    }, [id, month]);

    // Бронирование
    const book = async () => {
        if (!range.start || !range.end) {
            popup({ type: "error", title: "Ошибка", message: "Выберите даты аренды." });
            return;
        }
        try {
            const res = await api.post("/booking/create", {
                equipment_id: id,
                start_date: range.start,
                end_date: range.end,
                quantity: 1
            });
            if (res.data.status === "ok") {
                popup({ type: "success", title: "Успешно", message: "Бронирование создано." });
                setRange({ start: null, end: null });
                loadCalendar();
            } else {
                popup({ type: "error", title: "Ошибка", message: res.data.message || "Не удалось создать бронирование." });
            }
        } catch (error) {
            popup({ type: "error", title: "Ошибка", message: "Не удалось создать бронирование." });
        }
    };

    const selectDate = (iso) => {
        if (isPast(iso)) return;
        setRange(prev => {
            if (!prev.start || (prev.start && prev.end)) {
                return { start: iso, end: null };
            }
            if (new Date(iso) < new Date(prev.start)) {
                return { start: iso, end: prev.start };
            }
            return { ...prev, end: iso };
        });
    };

    const renderCalendar = () => {
        const start = startOfMonth(month);
        const end = endOfMonth(month);
        const days = [];
        const firstWeekday = (start.getDay() + 6) % 7; // Пн = 0

        for (let i = 0; i < firstWeekday; i++) {
            days.push(<div key={"empty-" + i}></div>);
        }

        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
            const iso = d.toISOString().slice(0, 10);
            const data = calendar[iso];
            const disabled = isPast(iso);
            const isSelected = range.start === iso || range.end === iso;
            const inRange = range.start && range.end && iso >= range.start && iso <= range.end;

            days.push(
                <div
                    key={iso}
                    onClick={() => selectDate(iso)}
                    style={{
                        padding: 10,
                        margin: 2,
                        border: "1px solid #333",
                        textAlign: "center",
                        cursor: disabled ? "not-allowed" : "pointer",
                        background: disabled ? "#222" :
                            isSelected ? "#ffd166" :
                                inRange ? "#f4a261" :
                                    data?.available_quantity === 0 ? "#e63946" : "#2a9d8f",
                        color: "white",
                        opacity: disabled ? 0.3 : 1
                    }}
                >
                    {d.getDate()}
                </div>
            );
        }
        return days;
    };

    if (!item) return <div>Загрузка...</div>;

    return (
        <div className="page-container">
            <h2>{item.name}</h2>

            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button onClick={() =>
                    setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
                }>
                    Назад
                </button>
                <h3 style={{ margin: "0 10px" }}>
                    {formatMonth(month)}
                </h3>
                <button onClick={() =>
                    setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
                }>
                    Далее
                </button>
            </div>

            <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                marginTop: 10,
                fontWeight: "bold",
                textAlign: "center"
            }}>
                {weekdayLabels.map(d => <div key={d}>{d}</div>)}
            </div>

            <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                marginTop: 5
            }}>
                {renderCalendar()}
            </div>

            <div style={{ marginTop: 20 }}>
                <button
                    onClick={book}
                    disabled={!range.start || !range.end}
                >
                    Забронировать выбранные даты
                </button>
            </div>
        </div>
    );
}