// src/pages/Admin/Users.jsx

import { useState, useEffect } from "react";
import api from "../../api/client";

export default function Users() {
    const [users, setUsers] = useState([]);
    const [filteredUsers, setFilteredUsers] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedUser, setSelectedUser] = useState(null);
    const [userBookings, setUserBookings] = useState([]);
    const [bookingSearchTerm, setBookingSearchTerm] = useState("");

    const translateStatus = (status) => {
        switch (status) {
            case 'CREATED': return 'Создано';
            case 'PAID': return 'Оплачено';
            case 'CANCELLED': return 'Отменено';
            case 'REFUNDED': return 'Возвращено';
            default: return status;
        }
    };

    useEffect(() => {
        loadUsers();
    }, []);

    useEffect(() => {
        const term = searchTerm.toLowerCase();
        const filtered = users.filter(
            (user) =>
                user.id.toString().includes(term) ||
                user.email.toLowerCase().includes(term) ||
                user.role.toLowerCase().includes(term) ||
                (user.created_at && user.created_at.toLowerCase().includes(term))
        );
        setFilteredUsers(filtered);
    }, [searchTerm, users]);

    const loadUsers = async () => {
        try {
            const res = await api.get("/admin/users");
            setUsers(res.data);
            setFilteredUsers(res.data);
        } catch (error) {
            console.error("Не удалось загрузить пользователей", error);
        }
    };

    const loadUserBookings = async (userId) => {
        try {
            const res = await api.get(`/admin/users/${userId}/bookings`);
            setUserBookings(res.data);
        } catch (error) {
            console.error("Не удалось загрузить бронирования пользователя", error);
        }
    };

    const handleUserClick = (user) => {
        setSelectedUser(user);
        loadUserBookings(user.id);
    };

    const filteredBookings = userBookings.filter(
        (booking) =>
            booking.id.toLowerCase().includes(bookingSearchTerm.toLowerCase()) ||
            booking.equipment_name.toLowerCase().includes(bookingSearchTerm.toLowerCase()) ||
            translateStatus(booking.status).toLowerCase().includes(bookingSearchTerm.toLowerCase())
    );

    const formatDate = (dateStr) => (dateStr ? new Date(dateStr).toLocaleString() : "");

    return (
        <div className="users-container">
            <div className="users-list">
                <h3>Зарегистрированные пользователи</h3>
                <div className="search-wrapper" style={{ position: "relative", width: "100%", marginBottom: 20 }}>
                    <input
                        type="text"
                        placeholder="🔍 Поиск по ID, Email, роли, дате регистрации..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="admin-search glass-input"
                        style={{ width: "100%", paddingRight: "32px" }}
                    />
                    {searchTerm && (
                        <button
                            type="button"
                            className="search-clear"
                            onClick={() => setSearchTerm("")}
                            style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)" }}
                        >
                            ✕
                        </button>
                    )}
                </div>
                <div className="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Email</th>
                                <th>Роль</th>
                                <th>Подтверждён</th>
                                <th>Бронирований</th>
                                <th>Зарегистрирован</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredUsers.map((user) => (
                                <tr
                                    key={user.id}
                                    onClick={() => handleUserClick(user)}
                                    className={selectedUser?.id === user.id ? "selected" : ""}
                                >
                                    <td>{user.id}</td>
                                    <td>{user.email}</td>
                                    <td>{user.role}</td>
                                    <td>{user.is_verified ? "✓" : "✗"}</td>
                                    <td>{user.booking_count}</td>
                                    <td>{formatDate(user.created_at)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
            <div className="user-bookings">
                <h3>Бронирования {selectedUser ? `пользователя ${selectedUser.email}` : ""}</h3>
                <div className="search-wrapper" style={{ position: "relative", width: "100%", marginBottom: 10 }}>
                    <input
                        type="text"
                        placeholder="🔍 Поиск по ID бронирования, названию оборудования, статусу..."
                        value={bookingSearchTerm}
                        onChange={(e) => setBookingSearchTerm(e.target.value)}
                        className="admin-search glass-input"
                        style={{ width: "100%", paddingRight: "32px" }}
                    />
                    {bookingSearchTerm && (
                        <button
                            type="button"
                            className="search-clear"
                            onClick={() => setBookingSearchTerm("")}
                            style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)" }}
                        >
                            ✕
                        </button>
                    )}
                </div>
                {filteredBookings.length === 0 ? (
                    <p>Бронирования не найдены</p>
                ) : (
                    <div className="table-wrapper">
                        <table>
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Оборудование</th>
                                    <th>Даты</th>
                                    <th>Статус</th>
                                    <th>Сумма</th>
                                    <th>Оплачено</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredBookings.map((booking) => (
                                    <tr key={booking.id}>
                                        <td>{booking.id}</td>
                                        <td>{booking.equipment_name}</td>
                                        <td>{booking.start_date} → {booking.end_date}</td>
                                        <td>{translateStatus(booking.status)}</td>
                                        <td>{booking.total_price}₽</td>
                                        <td>{formatDate(booking.paid_at)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}