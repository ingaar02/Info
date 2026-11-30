import { useEffect, useState } from "react";
import api from "../api/client";
import { logout } from "../auth/auth";

export default function Profile() {
    const [bookings, setBookings] = useState([]);
    const [user, setUser] = useState("");

    useEffect(() => {
        const token = localStorage.getItem("token");
        const payload = JSON.parse(atob(token.split(".")[1]));
        setUser(payload.email.split("@")[0]);

        api.get("/booking/list").then(res => setBookings(res.data));
    }, []);

    const translateStatus = (status) => {
        switch (status) {
            case 'CREATED': return 'Создано';
            case 'PAID': return 'Оплачено';
            case 'CANCELLED': return 'Отменено';
            case 'REFUNDED': return 'Возвращено';
            default: return status;
        }
    };

    return (
        <div>
            <h2>Профиль: {user}</h2>
            <button onClick={logout}>Выйти</button>
            <h3>Бронирования</h3>
            {bookings.map(b => (
                <div key={b.id}>
                    {b.start_date} → {b.end_date} | {translateStatus(b.status)}
                </div>
            ))}
        </div>
    );
}