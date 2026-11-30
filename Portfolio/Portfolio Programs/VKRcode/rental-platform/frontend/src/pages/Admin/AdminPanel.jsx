// src/pages/Admin/AdminPanel.jsx

import { useState, useEffect } from "react";
import { Routes, Route, Link, useLocation } from "react-router-dom";
import Users from "./Users";
import RefundRequests from "./RefundRequests";
import EquipmentManagement from "./EquipmentManagement";
import DeliveryCancelRequests from "./DeliveryCancelRequests";

export default function AdminPanel() {
    const location = useLocation();
    const [activeTab, setActiveTab] = useState("users");

    useEffect(() => {
        if (location.pathname.includes("/admin/users")) setActiveTab("users");
        else if (location.pathname.includes("/admin/refunds")) setActiveTab("refunds");
        else if (location.pathname.includes("/admin/equipment")) setActiveTab("equipment");
        else if (location.pathname.includes("/admin/delivery-cancels")) setActiveTab("delivery-cancels");
    }, [location]);

    return (
        <div className="admin-panel">
            <div className="admin-sidebar">
                <Link to="/admin/users" className={`admin-tab ${activeTab === "users" ? "active" : ""}`}>
                    Пользователи
                </Link>
                <Link to="/admin/refunds" className={`admin-tab ${activeTab === "refunds" ? "active" : ""}`}>
                    Запросы на возврат
                </Link>
                <Link to="/admin/delivery-cancels" className={`admin-tab ${activeTab === "delivery-cancels" ? "active" : ""}`}>
                    Отмены доставки
                </Link>
                <Link to="/admin/equipment" className={`admin-tab ${activeTab === "equipment" ? "active" : ""}`}>
                    Оборудование
                </Link>
            </div>
            <div className="admin-content">
                <Routes>
                    <Route path="/users" element={<Users />} />
                    <Route path="/refunds" element={<RefundRequests />} />
                    <Route path="/delivery-cancels" element={<DeliveryCancelRequests />} />
                    <Route path="/equipment" element={<EquipmentManagement />} />
                    <Route path="/" element={<Users />} />
                </Routes>
            </div>
        </div>
    );
}