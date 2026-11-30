// frontend/src/pages/MyBookings.jsx
import { useEffect, useState } from "react";
import api from "../api/client";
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

export default function MyBookings() {
    const [activeBookings, setActiveBookings] = useState([]);
    const [paidGroups, setPaidGroups] = useState([]);
    const [refundedBookings, setRefundedBookings] = useState([]);
    const [selected, setSelected] = useState({});
    const [deliveryStatuses, setDeliveryStatuses] = useState({});
    const [showDeliveryForm, setShowDeliveryForm] = useState(false);
    const [deliveryData, setDeliveryData] = useState({
        city_code: "149",
        name: "",
        phone: "",
        address: "",
    });
    const [deliveryCost, setDeliveryCost] = useState(null);
    const [loadingPayment, setLoadingPayment] = useState(false);
    const [loadingDeliveryCalc, setLoadingDeliveryCalc] = useState(false);
    const [loadingRefund, setLoadingRefund] = useState(false);
    const [loadingCancelRequest, setLoadingCancelRequest] = useState(false);
    const popup = usePopup();

    const load = async () => {
        try {
            const res = await api.get("/booking/list");
            const active = res.data.filter((b) => b.status === "CREATED");
            const paid = res.data.filter((b) => b.status === "PAID");
            const refunded = res.data.filter((b) => b.status === "REFUNDED");
            const sortByCreated = (a, b) => new Date(b.created_at) - new Date(a.created_at);
            setActiveBookings(active.sort(sortByCreated));
            setRefundedBookings(refunded.sort(sortByCreated));
            // Группировка оплаченных
            const groupsMap = new Map();
            for (let b of paid) {
                const groupId = b.payment_session_id || b.id;
                if (!groupsMap.has(groupId)) {
                    groupsMap.set(groupId, { bookings: [], sessionId: groupId });
                }
                groupsMap.get(groupId).bookings.push(b);
            }
            const groups = Array.from(groupsMap.values());
            groups.sort((a, b) => {
                const dateA = new Date(a.bookings[0].paid_at);
                const dateB = new Date(b.bookings[0].paid_at);
                return dateB - dateA;
            });
            setPaidGroups(groups);
            // Загружаем статусы доставок
            for (let group of groups) {
                const firstBookingId = group.bookings[0].id;
                await refreshDeliveryStatus(firstBookingId);
            }
            setSelected({});
        } catch (err) {
            console.error("Ошибка загрузки:", err);
            popup({ type: "error", title: "Ошибка", message: "Не удалось загрузить бронирования" });
        }
    };

    const refreshDeliveryStatus = async (bookingId, retryCount = 0) => {
        try {
            const statusRes = await api.get(`/delivery/status/${bookingId}`);
            console.log(`✅ Статус доставки для ${bookingId}:`, statusRes.data);
            setDeliveryStatuses(prev => ({ ...prev, [bookingId]: statusRes.data }));
            if (statusRes.data.status === "not_created" && retryCount < 5) {
                setTimeout(() => refreshDeliveryStatus(bookingId, retryCount + 1), 2000);
            }
        } catch (e) {
            console.error(`❌ Не удалось получить статус доставки для ${bookingId}:`, e);
            setDeliveryStatuses(prev => ({ ...prev, [bookingId]: { status: "not_created", error: true } }));
        }
    };

    useEffect(() => {
        const urlParams = new URLSearchParams(window.location.search);
        const sessionId = urlParams.get('session_id');
        const paymentId = urlParams.get('payment_id');
        if (sessionId && paymentId) {
            api.post('/booking/confirm-payment', { session_id: sessionId, yookassa_payment_id: paymentId })
                .then(res => {
                    if (res.data.status === 'ok') {
                        popup({ type: "success", title: "Оплата прошла", message: "Заказ и доставка оплачены. Статус обновится через несколько секунд." });
                        window.history.replaceState({}, document.title, window.location.pathname);
                        setTimeout(() => load(), 7000);
                    } else {
                        popup({ type: "error", title: "Ошибка", message: res.data.message });
                    }
                })
                .catch(err => {
                    console.error(err);
                    popup({ type: "error", title: "Ошибка", message: "Не удалось подтвердить оплату" });
                });
        }
    }, []);

    useEffect(() => {
        load();
    }, []);

    const cancelBooking = async (id, e) => {
        e.stopPropagation();
        try {
            const res = await api.post("/booking/cancel", { booking_id: id });
            popup({
                type: res.data.status === "ok" ? "success" : "error",
                title: res.data.status === "ok" ? "Отменено" : "Ошибка",
                message: res.data.message,
            });
            load();
        } catch {
            popup({ type: "error", title: "Системная ошибка", message: "Не удалось отменить бронирование." });
        }
    };

    const refundBooking = async (id) => {
        const reason = prompt("Укажите причину запроса на возврат:");
        if (!reason) return;
        setLoadingRefund(true);
        try {
            const res = await api.post("/booking/refund-request", { booking_id: id, reason });
            if (res.data.status === "ok") {
                popup({ type: "success", title: "Запрос отправлен", message: "Ваш запрос на возврат отправлен администратору." });
                load();
            } else {
                popup({ type: "error", title: "Ошибка", message: res.data.message });
            }
        } catch {
            popup({ type: "error", title: "Ошибка", message: "Не удалось отправить запрос на возврат." });
        } finally {
            setLoadingRefund(false);
        }
    };

    const toggleSelect = (id) => {
        setSelected((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const selectAllActive = () => {
        const allSelected = activeBookings.length > 0 && activeBookings.every((b) => selected[b.id]);
        if (allSelected) {
            const newSelected = { ...selected };
            activeBookings.forEach((b) => delete newSelected[b.id]);
            setSelected(newSelected);
        } else {
            const newSelected = { ...selected };
            activeBookings.forEach((b) => {
                newSelected[b.id] = true;
            });
            setSelected(newSelected);
        }
    };

    const allSelected = activeBookings.length > 0 && activeBookings.every((b) => selected[b.id]);

    const formatDate = (dateStr) => (dateStr ? new Date(dateStr).toLocaleString() : "");

    const calculateDelivery = async () => {
        if (!deliveryData.city_code) {
            popup({ type: "error", title: "Ошибка", message: "Введите код города" });
            return;
        }
        setLoadingDeliveryCalc(true);
        try {
            const res = await api.post("/delivery/calculate", {
                to_city_code: parseInt(deliveryData.city_code),
                weight_g: 4000,
            });
            if (res.data.status === "ok") {
                setDeliveryCost(res.data);
                popup({
                    type: "success",
                    title: "Стоимость доставки",
                    message: `${res.data.delivery_sum} ₽, доставка через ${res.data.delivery_period_min}-${res.data.delivery_period_max} дней`,
                });
            } else {
                popup({ type: "error", title: "Ошибка", message: res.data.message });
            }
        } catch {
            popup({ type: "error", title: "Ошибка", message: "Не удалось рассчитать доставку" });
        } finally {
            setLoadingDeliveryCalc(false);
        }
    };

    const paySelected = async () => {
        const bookingIds = Object.keys(selected).filter(id => selected[id]);
        if (bookingIds.length === 0) {
            popup({ type: "error", title: "Ничего не выбрано", message: "Выберите хотя бы одно активное бронирование." });
            return;
        }
        let deliveryPayload = null;
        if (showDeliveryForm && deliveryCost) {
            if (!deliveryData.city_code || !deliveryData.name || !deliveryData.phone) {
                popup({ type: "error", title: "Ошибка", message: "Заполните все поля доставки" });
                return;
            }
            deliveryPayload = {
                booking_id: bookingIds[0],
                to_city_code: parseInt(deliveryData.city_code),
                recipient_name: deliveryData.name,
                recipient_phone: deliveryData.phone,
                recipient_address: deliveryData.address,
                delivery_cost: deliveryCost.delivery_sum,
            };
        }
        const returnUrl = `${window.location.origin}/bookings`;
        setLoadingPayment(true);
        try {
            const res = await api.post(`/booking/pay?return_url=${encodeURIComponent(returnUrl)}`, {
                booking_ids: bookingIds,
                delivery: deliveryPayload,
            });
            if (res.data.status === "ok" && res.data.payment_url) {
                popup({ type: "info", title: "Перенаправление", message: "Вы будете перенаправлены на страницу оплаты..." });
                window.location.href = res.data.payment_url;
            } else {
                popup({ type: "error", title: "Ошибка оплаты", message: res.data.message });
            }
        } catch (err) {
            console.error("Ошибка оплаты:", err);
            popup({ type: "error", title: "Ошибка сервера", message: "Не удалось обработать оплату." });
        } finally {
            setLoadingPayment(false);
        }
    };

    const requestDeliveryCancel = async (bookingId) => {
        const reason = prompt("Причина отмены доставки:");
        if (!reason) return;
        setLoadingCancelRequest(true);
        try {
            const res = await api.post("/delivery/cancel-request", { booking_id: bookingId, reason });
            if (res.data.status === "ok") {
                popup({ type: "success", title: "Запрос отправлен", message: "Запрос на отмену доставки отправлен администратору." });
                load();
            } else {
                popup({ type: "error", title: "Ошибка", message: res.data.message });
            }
        } catch {
            popup({ type: "error", title: "Ошибка", message: "Не удалось отправить запрос на отмену." });
        } finally {
            setLoadingCancelRequest(false);
        }
    };

    return (
        <div className="app-content">
            <h1 className="title bitcount-font bitcount-xl">📋 Бронирования</h1>

            {activeBookings.length > 0 && (
                <div style={{ marginBottom: 40 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                        <h2 style={{ fontSize: 24, margin: 0 }}>🟢 Активные (ожидают оплаты)</h2>
                        <div>
                            <button className="glass-btn small select-all-btn" onClick={selectAllActive}>
                                {allSelected ? "Снять все" : "Выбрать все"}
                            </button>
                            <span style={{ marginLeft: 12, fontSize: 14, opacity: 0.7 }}>
                                {Object.values(selected).filter(v => v).length} выбрано
                            </span>
                        </div>
                    </div>
                    <div className="bookings-list">
                        {activeBookings.map(b => {
                            const isSelected = !!selected[b.id];
                            return (
                                <div
                                    key={b.id}
                                    className={`booking-card ${isSelected ? "booking-card-selected" : ""}`}
                                    onClick={() => toggleSelect(b.id)}
                                >
                                    <div className="booking-card-inner">
                                        <div className="booking-checkbox">
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => toggleSelect(b.id)}
                                                onClick={(e) => e.stopPropagation()}
                                                id={`chk_active_${b.id}`}
                                            />
                                            <label htmlFor={`chk_active_${b.id}`}></label>
                                        </div>
                                        <div className="booking-info">
                                            <div className="booking-head"><h3>{b.equipment_name}</h3></div>
                                            <div className="booking-details">
                                                <div>Создано: {formatDate(b.created_at)}</div>
                                                <div>ID: {b.id}</div>
                                                <div>ID оборудования: {b.equipment_id}</div>
                                                <div>{b.start_date} → {b.end_date}</div>
                                                <div>Кол-во: {b.quantity}</div>
                                                <strong><span className="bitcount-font bitcount-price">{b.total_price}</span> ₽</strong>
                                            </div>
                                        </div>
                                        <div className="booking-actions">
                                            <span className="badge">{translateStatus(b.status)}</span>
                                            <button className="glass-btn small" onClick={(e) => cancelBooking(b.id, e)}>Отменить</button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    <div style={{ display: "flex", gap: "10px", marginTop: 20 }}>
                        <button className="glass-btn book-btn" onClick={paySelected} disabled={loadingPayment}>
                            {loadingPayment ? "Обработка оплаты..." : `Оплатить выбранные (${Object.values(selected).filter(v => v).length})`}
                        </button>
                        <button className="glass-btn small" onClick={() => setShowDeliveryForm(!showDeliveryForm)}>
                            {showDeliveryForm ? "✕ Отменить доставку" : "🚚 Добавить доставку к оплате"}
                        </button>
                    </div>
                    {showDeliveryForm && (
                        <div style={{ marginTop: 20, padding: 20, background: "rgba(255,255,255,0.3)", borderRadius: 20 }}>
                            <h3>Детали доставки</h3>
                            <label>Код города (СДЭК)</label>
                            <input type="number" value={deliveryData.city_code} onChange={e => setDeliveryData({ ...deliveryData, city_code: e.target.value })} />
                            <label>Имя получателя</label>
                            <input type="text" value={deliveryData.name} onChange={e => setDeliveryData({ ...deliveryData, name: e.target.value })} />
                            <label>Телефон</label>
                            <input type="tel" value={deliveryData.phone} onChange={e => setDeliveryData({ ...deliveryData, phone: e.target.value })} />
                            <label>Адрес (опционально)</label>
                            <input type="text" value={deliveryData.address} onChange={e => setDeliveryData({ ...deliveryData, address: e.target.value })} />
                            <button className="glass-btn small" onClick={calculateDelivery} disabled={loadingDeliveryCalc}>
                                {loadingDeliveryCalc ? "Расчёт..." : "Рассчитать стоимость доставки"}
                            </button>
                            {deliveryCost && (
                                <div style={{ marginTop: 10 }}>
                                    <strong>Стоимость:</strong> {deliveryCost.delivery_sum} ₽<br />
                                    <strong>Срок доставки:</strong> {deliveryCost.delivery_period_min}-{deliveryCost.delivery_period_max} дней
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {paidGroups.length > 0 && (
                <div style={{ marginBottom: 40 }}>
                    <h2 style={{ fontSize: 24, marginBottom: 20 }}>✅ Оплаченные заказы</h2>
                    {paidGroups.map((group) => {
                        const firstBooking = group.bookings[0];
                        const deliveryInfo = deliveryStatuses[firstBooking.id] || { status: "not_created" };
                        const hasDelivery = deliveryInfo.status !== "not_created";
                        return (
                            <div key={group.sessionId} className="booking-card" style={{ marginBottom: 20, cursor: "default" }}>
                                <div className="booking-card-inner" style={{ flexDirection: "column", alignItems: "stretch", gap: 16 }}>
                                    <div style={{ borderBottom: "1px solid rgba(0,0,0,0.1)", paddingBottom: 12, marginBottom: 8 }}>
                                        <span className="badge" style={{ background: "#2a9d8f", color: "white", marginRight: 12 }}>ОПЛАЧЕНО</span>
                                        <span style={{ fontSize: 13, opacity: 0.7 }}>
                                            Заказ №{group.sessionId} · {formatDate(firstBooking.paid_at)}
                                        </span>
                                    </div>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                                        {group.bookings.map((b) => (
                                            <div key={b.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                                                <div style={{ flex: 1 }}>
                                                    <h3 style={{ margin: "0 0 4px 0", fontSize: 18 }}>{b.equipment_name}</h3>
                                                    <div className="booking-details" style={{ fontSize: 13, gap: 12 }}>
                                                        <div>{b.start_date} → {b.end_date}</div>
                                                        <div>Кол-во: {b.quantity}</div>
                                                        <div><strong>
                                                            <span className="bitcount-font">{b.total_price}</span>
                                                            <span className="bitcount-font"> ₽</span>
                                                        </strong></div>
                                                    </div>
                                                </div>
                                                <div className="booking-actions" style={{ flexShrink: 0, flexDirection: "row", gap: 8 }}>
                                                    <button className="glass-btn small refund-btn" onClick={() => refundBooking(b.id)} disabled={loadingRefund}>
                                                        {loadingRefund ? "Отправка..." : "Запросить возврат"}
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid rgba(0,0,0,0.1)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                                            {hasDelivery ? (
                                                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
                                                    <span className="badge" style={{ background: "#3b82f6", color: "white" }}>
                                                        {deliveryInfo.status === "PENDING" ? "⏳ Обработка" : deliveryInfo.status}
                                                    </span>
                                                    {deliveryInfo.track_number && (
                                                        <div style={{ fontSize: "12px" }}>
                                                            Трек:{" "}
                                                            <a
                                                                href={`https://www.cdek.ru/tracking?order_id=${deliveryInfo.track_number}`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                style={{ color: "#3b82f6", textDecoration: "underline" }}
                                                            >
                                                                {deliveryInfo.track_number}
                                                            </a>
                                                        </div>
                                                    )}
                                                    {deliveryInfo.status !== "CANCELLED" && deliveryInfo.status !== "DELIVERED" && (
                                                        <button className="glass-btn small" onClick={() => requestDeliveryCancel(firstBooking.id)} disabled={loadingCancelRequest}>
                                                            {loadingCancelRequest ? "Обработка..." : "Отменить доставку"}
                                                        </button>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="badge" style={{ background: "#6c757d", color: "white" }}>Нет доставки</span>
                                            )}
                                            <button className="glass-btn small" onClick={() => refreshDeliveryStatus(firstBooking.id)}>↻</button>
                                        </div>
                                        <div style={{ fontSize: 13, opacity: 0.6 }}>
                                            {group.bookings.reduce((sum, b) => sum + b.total_price, 0)} ₽ итого
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {refundedBookings.length > 0 && (
                <div>
                    <h2 style={{ fontSize: 24, marginBottom: 20 }}>🔄 Возвращённые бронирования</h2>
                    <div className="bookings-list">
                        {refundedBookings.map((b) => (
                            <div key={b.id} className="booking-card" style={{ cursor: "default", opacity: 0.7 }}>
                                <div className="booking-card-inner" style={{ pointerEvents: "none" }}>
                                    <div className="booking-info">
                                        <div className="booking-head"><h3>{b.equipment_name}</h3></div>
                                        <div className="booking-details">
                                            <div>ID: {b.id}</div>
                                            <div>ID оборудования: {b.equipment_id}</div>
                                            <div>{b.start_date} → {b.end_date}</div>
                                            <div>Кол-во: {b.quantity}</div>
                                            <div><strong>Итого: {b.total_price} ₽</strong></div>
                                        </div>
                                    </div>
                                    <div className="booking-actions">
                                        <span className="badge" style={{ background: "#6c757d", color: "white" }}>ВОЗВРАЩЕНО</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {activeBookings.length === 0 && paidGroups.length === 0 && refundedBookings.length === 0 && (
                <div className="booking-card" style={{ opacity: 0.6 }}>Пока нет бронирований</div>
            )}
        </div>
    );
}