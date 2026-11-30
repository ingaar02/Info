// src/pages/Admin/DeliveryCancelRequests.jsx

import { useState, useEffect } from "react";
import api from "../../api/client";
import { usePopup } from "../../components/PopupProvider";

export default function DeliveryCancelRequests() {
    const [allRequests, setAllRequests] = useState([]);
    const [filteredRequests, setFilteredRequests] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const popup = usePopup();

    useEffect(() => {
        loadRequests();
    }, []);

    const loadRequests = async () => {
        try {
            const res = await api.get("/admin/delivery-cancel-requests");
            setAllRequests(res.data);
            setFilteredRequests(res.data);
        } catch (error) {
            console.error("Ошибка загрузки запросов на отмену доставки", error);
        }
    };

    useEffect(() => {
        if (!searchTerm.trim()) {
            setFilteredRequests(allRequests);
            return;
        }
        const term = searchTerm.toLowerCase();
        const filtered = allRequests.filter(
            (req) =>
                String(req.id).includes(term) ||
                req.user_email?.toLowerCase().includes(term) ||
                req.booking_id?.toLowerCase().includes(term) ||
                req.reason?.toLowerCase().includes(term) ||
                req.status?.toLowerCase().includes(term) ||
                (req.track_number && req.track_number.toLowerCase().includes(term)) ||
                (req.created_at && new Date(req.created_at).toLocaleString().toLowerCase().includes(term))
        );
        setFilteredRequests(filtered);
    }, [searchTerm, allRequests]);

    const handleApprove = async (requestId) => {
        if (!window.confirm("Подтвердить отмену доставки? Заказ доставки будет отменён.")) return;
        try {
            const res = await api.post(`/admin/delivery-cancel-requests/${requestId}/approve`);
            if (res.data.status === "ok") {
                popup({ type: "success", title: "Одобрено", message: "Отмена доставки одобрена." });
                loadRequests();
            } else {
                popup({ type: "error", title: "Ошибка", message: res.data.message });
            }
        } catch (error) {
            popup({ type: "error", title: "Ошибка", message: "Не удалось одобрить отмену." });
        }
    };

    const handleReject = async (requestId) => {
        if (!window.confirm("Отклонить отмену доставки? Доставка останется активной.")) return;
        try {
            const res = await api.post(`/admin/delivery-cancel-requests/${requestId}/reject`);
            if (res.data.status === "ok") {
                popup({ type: "success", title: "Отклонено", message: "Отмена доставки отклонена." });
                loadRequests();
            } else {
                popup({ type: "error", title: "Ошибка", message: res.data.message });
            }
        } catch (error) {
            popup({ type: "error", title: "Ошибка", message: "Не удалось отклонить отмену." });
        }
    };

    const formatDate = (dateStr) => (dateStr ? new Date(dateStr).toLocaleString() : "");

    return (
        <div className="refunds-container">
            <h3>Запросы на отмену доставки</h3>
            <div className="search-wrapper" style={{ position: "relative", width: "100%", marginBottom: 20 }}>
                <input
                    type="text"
                    placeholder="🔍 Поиск по ID, пользователю, ID бронирования, причине, статусу, трек-номеру..."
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
            {filteredRequests.length === 0 ? (
                <p>Запросы на отмену доставки не найдены</p>
            ) : (
                <div className="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Пользователь</th>
                                <th>ID бронирования</th>
                                <th>Трек-номер</th>
                                <th>Причина</th>
                                <th>Статус</th>
                                <th>Создан</th>
                                <th>Действия</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredRequests.map((req) => (
                                <tr key={req.id} className={req.status === "PENDING" ? "pending" : ""}>
                                    <td>{req.id}</td>
                                    <td>{req.user_email}</td>
                                    <td>{req.booking_id}</td>
                                    <td>{req.track_number || "-"}</td>
                                    <td>{req.reason || "-"}</td>
                                    <td>{req.status}</td>
                                    <td>{formatDate(req.created_at)}</td>
                                    <td>
                                        {req.status === "PENDING" && (
                                            <>
                                                <button className="approve-btn" onClick={() => handleApprove(req.id)}>Одобрить</button>
                                                <button className="reject-btn" onClick={() => handleReject(req.id)}>Отклонить</button>
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}