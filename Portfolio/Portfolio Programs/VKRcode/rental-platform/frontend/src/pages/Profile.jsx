// src/pages/Profile.jsx

import { useEffect, useState } from "react";
import api from "../api/client";
import { logout } from "../auth/auth";
import { usePopup } from "../components/PopupProvider";

const translateStatus = (status) => {
    switch (status) {
        case 'CREATED': return 'Создано';
        case 'PAID': return 'Оплачено';
        case 'CANCELLED': return 'Отменено';
        case 'REFUNDED': return 'Возвращено';
        default: return status;
    }
};

export default function Profile() {
    const [user, setUser] = useState(null);
    const [allBookings, setAllBookings] = useState([]);
    const popup = usePopup();

    const loadBookings = async () => {
        const res = await api.get("/booking/list");
        const sorted = [...res.data].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        setAllBookings(sorted);
    };

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (token) {
            try {
                const payload = JSON.parse(atob(token.split(".")[1]));
                setUser(payload);
            } catch (e) {
                console.error("Неверный токен");
            }
        }
        loadBookings();
    }, []);

    const deleteAccount = async () => {
        const ok = window.confirm("Удалить аккаунт навсегда? Все бронирования будут потеряны.");
        if (!ok) return;
        try {
            const res = await api.post("/profile/delete");
            if (res.data.status === "ok") {
                popup({ type: "success", title: "Аккаунт удалён", message: "Ваш аккаунт был полностью удалён." });
                localStorage.removeItem("token");
                setTimeout(() => {
                    window.location.href = "/login";
                }, 1500);
            } else {
                popup({ type: "error", title: "Ошибка удаления", message: res.data.message || "Неизвестная ошибка" });
            }
        } catch (err) {
            console.error(err);
            popup({ type: "error", title: "Ошибка сервера", message: "Не удалось удалить аккаунт." });
        }
    };

    const formatDate = (dateStr) => dateStr ? new Date(dateStr).toLocaleString() : "";

    return (
        <div className="app-content">
            <h1 className="title bitcount-font bitcount-xl">👤 Профиль</h1>
            {user && (
                <div className="profile-box">
                    <div><strong>Email:</strong> {user.email}</div>
                    <div><strong>Имя пользователя:</strong> {user.email.split("@")[0]}</div>
                    <div><strong>Роль:</strong> {user.role === "ADMIN" ? "Администратор" : "Пользователь"}</div>
                </div>
            )}
            <div style={{ marginTop: 12, display: "flex", gap: 10 }}>
                <button className="glass-btn" onClick={logout}>Выйти</button>
                <button className="glass-btn" onClick={deleteAccount} style={{ background: "#c1121f", color: "white" }}>
                    Удалить аккаунт
                </button>
            </div>
            <h3 style={{ marginTop: 32 }}>📜 История бронирований (все)</h3>
            <div className="bookings-list">
                {allBookings.length === 0 && (
                    <div className="booking-card" style={{ opacity: 0.6 }}>Пока нет бронирований</div>
                )}
                {allBookings.map((b) => (
                    <div key={b.id} className="booking-card" style={{ cursor: "default" }}>
                        <div className="booking-card-inner" style={{ pointerEvents: "none" }}>
                            <div className="booking-info">
                                <div className="booking-head"><h3>{b.equipment_name}</h3></div>
                                <div className="booking-details">
                                    <div>Создано: {formatDate(b.created_at)}</div>
                                    {b.paid_at && <div>Оплачено: {formatDate(b.paid_at)}</div>}
                                    <div>{b.start_date} → {b.end_date}</div>
                                    <div>Количество: {b.quantity}</div>
                                    <div>Итого: {b.total_price} ₽</div>
                                    <div>ID бронирования: {b.id}</div>
                                </div>
                            </div>
                            <div className="booking-actions">
                                <span className="badge">{translateStatus(b.status)}</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}