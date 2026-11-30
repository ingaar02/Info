// src/pages/Admin/EquipmentManagement.jsx

import { useState, useEffect } from "react";
import api from "../../api/client";
import { usePopup } from "../../components/PopupProvider";

export default function EquipmentManagement() {
    const [equipment, setEquipment] = useState([]);
    const [filteredEquipment, setFilteredEquipment] = useState([]);
    const [categories, setCategories] = useState([]);
    const [allEquipment, setAllEquipment] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [editingItem, setEditingItem] = useState(null);
    const [availableSearchTerm, setAvailableSearchTerm] = useState("");
    const [formData, setFormData] = useState({
        name: "",
        description: "",
        total_quantity: 1,
        price_per_day: 0,
        category_id: "",
        available_from: "",
        available_to: "",
        image: null,
        compatible_ids: [],
    });
    const [imagePreview, setImagePreview] = useState(null);
    const popup = usePopup();

    useEffect(() => {
        loadEquipment();
        loadCategories();
        loadAllEquipment();
    }, []);

    useEffect(() => {
        const filtered = equipment.filter(
            (item) =>
                item.id.toString().includes(searchTerm) ||
                item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                item.price_per_day.toString().includes(searchTerm) ||
                (categories.find((c) => c.id === item.category_id)?.name || "")
                    .toLowerCase()
                    .includes(searchTerm.toLowerCase())
        );
        setFilteredEquipment(filtered);
    }, [searchTerm, equipment, categories]);

    const loadEquipment = async () => {
        try {
            const res = await api.get("/admin/equipment");
            setEquipment(res.data);
            setFilteredEquipment(res.data);
        } catch (error) {
            popup({ type: "error", title: "Ошибка", message: "Не удалось загрузить каталог оборудования" });
        }
    };

    const loadCategories = async () => {
        try {
            const res = await api.get("/categories");
            setCategories([{ id: "", name: "Выберите категорию" }, ...res.data]);
        } catch (error) {
            console.error("Не удалось загрузить категории", error);
        }
    };

    const loadAllEquipment = async () => {
        try {
            const res = await api.get("/admin/equipment");
            setAllEquipment(res.data);
        } catch (error) {
            console.error("Не удалось загрузить список оборудования", error);
        }
    };

    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setFormData({ ...formData, image: file });
            const reader = new FileReader();
            reader.onloadend = () => setImagePreview(reader.result);
            reader.readAsDataURL(file);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const data = new FormData();
        Object.keys(formData).forEach((key) => {
            if (key === "compatible_ids") {
                formData.compatible_ids.forEach((id) => data.append("compatible_ids", id));
            } else if (formData[key] !== null && key !== "image") {
                data.append(key, formData[key]);
            }
        });
        if (formData.image) data.append("image", formData.image);

        try {
            let res;
            if (editingItem) {
                res = await api.put(`/admin/equipment/${editingItem.id}`, data);
            } else {
                res = await api.post("/admin/equipment", data);
            }
            if (res.data.status === "ok" || res.data.id) {
                popup({ type: "success", title: "Успех", message: editingItem ? "Оборудование обновлено" : "Оборудование создано" });
                loadEquipment();
                loadAllEquipment();
                resetForm();
            } else {
                popup({ type: "error", title: "Ошибка", message: res.data.message });
            }
        } catch (error) {
            console.error(error);
            popup({ type: "error", title: "Ошибка", message: "Операция не удалась" });
        }
    };

    const handleEdit = async (item) => {
        setEditingItem(item);
        setFormData({
            name: item.name,
            description: item.description || "",
            total_quantity: item.total_quantity,
            price_per_day: item.price_per_day,
            category_id: item.category_id,
            available_from: "",
            available_to: "",
            image: null,
            compatible_ids: [],
        });
        setImagePreview(item.image_url);
        try {
            const res = await api.get(`/equipment/${item.id}/compatible`);
            const compatibleIds = res.data.map((eq) => eq.id);
            setFormData((prev) => ({ ...prev, compatible_ids: compatibleIds }));
        } catch (err) {
            console.error("Не удалось загрузить совместимое оборудование", err);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Удалить это оборудование навсегда? Все связанные бронирования также будут удалены.")) return;
        try {
            const res = await api.delete(`/admin/equipment/${id}`);
            if (res.data.status === "ok") {
                popup({ type: "success", title: "Удалено", message: "Оборудование удалено" });
                loadEquipment();
                loadAllEquipment();
                if (editingItem?.id === id) resetForm();
            } else {
                popup({ type: "error", title: "Ошибка", message: res.data.message });
            }
        } catch (error) {
            popup({ type: "error", title: "Ошибка", message: "Не удалось удалить" });
        }
    };

    const resetForm = () => {
        setEditingItem(null);
        setFormData({
            name: "",
            description: "",
            total_quantity: 1,
            price_per_day: 0,
            category_id: "",
            available_from: "",
            available_to: "",
            image: null,
            compatible_ids: [],
        });
        setImagePreview(null);
    };

    const availableItems = allEquipment.filter(
        (eq) =>
            (!editingItem || eq.id !== editingItem.id) &&
            !formData.compatible_ids.includes(eq.id) &&
            (eq.id.toString().includes(availableSearchTerm) ||
                eq.name.toLowerCase().includes(availableSearchTerm.toLowerCase()))
    );

    const addCompatible = (id) => {
        if (!formData.compatible_ids.includes(id)) {
            setFormData({ ...formData, compatible_ids: [...formData.compatible_ids, id] });
        }
    };

    const removeCompatible = (id) => {
        setFormData({ ...formData, compatible_ids: formData.compatible_ids.filter((cid) => cid !== id) });
    };

    return (
        <div className="equipment-container">
            <div className="equipment-list">
                <h3>Каталог оборудования</h3>
                <div className="search-wrapper" style={{ position: "relative", width: "100%", marginBottom: 20 }}>
                    <input
                        type="text"
                        placeholder="🔍 Поиск по ID, названию, цене, категории..."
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
                                <th>Название</th>
                                <th>Количество</th>
                                <th>Цена</th>
                                <th>Категория</th>
                                <th>Действия</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredEquipment.map((item) => (
                                <tr key={item.id}>
                                    <td>{item.id}</td>
                                    <td>{item.name}</td>
                                    <td>{item.total_quantity}</td>
                                    <td>{item.price_per_day}₽</td>
                                    <td>{categories.find((c) => c.id === item.category_id)?.name || "-"}</td>
                                    <td>
                                        <button className="edit-btn" onClick={() => handleEdit(item)}>Редактировать</button>
                                        <button className="delete-btn" onClick={() => handleDelete(item.id)}>Удалить</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
            <div className="equipment-form">
                <h3>{editingItem ? "Редактировать оборудование" : "Добавить оборудование"}</h3>
                <form onSubmit={handleSubmit}>
                    <label>Название *</label>
                    <input type="text" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />

                    <label>Описание</label>
                    <textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} />

                    <label>Общее количество *</label>
                    <input type="number" value={formData.total_quantity} onChange={(e) => setFormData({ ...formData, total_quantity: parseInt(e.target.value) })} required />

                    <label>Цена за день (₽) *</label>
                    <input type="number" step="0.01" value={formData.price_per_day} onChange={(e) => setFormData({ ...formData, price_per_day: parseFloat(e.target.value) })} required />

                    <label>Категория *</label>
                    <select value={formData.category_id} onChange={(e) => setFormData({ ...formData, category_id: e.target.value })} required className="glass-select">
                        {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                                {cat.name}
                            </option>
                        ))}
                    </select>

                    <div className="date-range">
                        <label>Доступно с:</label>
                        <input type="date" value={formData.available_from} onChange={(e) => setFormData({ ...formData, available_from: e.target.value })} />
                        <label>Доступно по:</label>
                        <input type="date" value={formData.available_to} onChange={(e) => setFormData({ ...formData, available_to: e.target.value })} />
                    </div>

                    <label>Совместимое оборудование</label>
                    <div style={{ marginTop: "8px" }}>
                        {/* Левый блок: доступное оборудование */}
                        <div style={{ marginBottom: "24px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                                <span style={{ fontWeight: 500 }}>📦 Доступное оборудование</span>
                                <span style={{ fontSize: "12px", opacity: 0.6 }}>Двойной клик для добавления</span>
                            </div>
                            <div className="search-wrapper" style={{ position: "relative", marginBottom: "8px" }}>
                                <input
                                    type="text"
                                    placeholder="🔍 Фильтр по ID или названию..."
                                    value={availableSearchTerm}
                                    onChange={(e) => setAvailableSearchTerm(e.target.value)}
                                    className="glass-input"
                                    style={{ width: "100%", padding: "8px 12px", fontSize: "14px", paddingRight: "32px" }}
                                />
                                {availableSearchTerm && (
                                    <button
                                        type="button"
                                        className="search-clear"
                                        onClick={() => setAvailableSearchTerm("")}
                                        style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)" }}
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>
                            <div
                                className="glass-select"
                                data-lenis-prevent
                                style={{
                                    height: "240px",
                                    overflowY: "auto",
                                    padding: "8px",
                                }}
                            >
                                {availableItems.length === 0 ? (
                                    <div style={{ padding: "12px", color: "#888", textAlign: "center" }}>Нет доступных позиций</div>
                                ) : (
                                    availableItems.map((eq) => (
                                        <div
                                            key={eq.id}
                                            onDoubleClick={() => addCompatible(eq.id)}
                                            style={{
                                                padding: "8px 12px",
                                                margin: "4px 0",
                                                borderRadius: "12px",
                                                cursor: "pointer",
                                                transition: "all 0.15s ease",
                                                background: "rgba(255,255,255,0.3)",
                                            }}
                                            onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(59,130,246,0.25)")}
                                            onMouseLeave={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.3)")}
                                        >
                                            {eq.name} <span style={{ fontSize: "12px", opacity: 0.6 }}>(ID: {eq.id})</span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* Правый блок: выбранное оборудование */}
                        <div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                                <span style={{ fontWeight: 500 }}>✅ Выбрано ({formData.compatible_ids.length})</span>
                                <span style={{ fontSize: "12px", opacity: 0.6 }}>Двойной клик для удаления</span>
                            </div>
                            <div
                                className="glass-select"
                                data-lenis-prevent
                                style={{
                                    height: "200px",
                                    overflowY: "auto",
                                    padding: "8px",
                                }}
                            >
                                {formData.compatible_ids.length === 0 ? (
                                    <div style={{ padding: "12px", color: "#888", textAlign: "center" }}>Нет совместимых позиций</div>
                                ) : (
                                    formData.compatible_ids.map((cid) => {
                                        const eq = allEquipment.find((e) => e.id === cid);
                                        return eq ? (
                                            <div
                                                key={cid}
                                                onDoubleClick={() => removeCompatible(cid)}
                                                style={{
                                                    padding: "8px 12px",
                                                    margin: "4px 0",
                                                    borderRadius: "12px",
                                                    cursor: "pointer",
                                                    transition: "all 0.15s ease",
                                                    background: "rgba(16,185,129,0.15)",
                                                }}
                                                onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(239,68,68,0.25)")}
                                                onMouseLeave={(e) => (e.currentTarget.style.background = "rgba(16,185,129,0.15)")}
                                            >
                                                {eq.name} <span style={{ fontSize: "12px", opacity: 0.6 }}>(ID: {eq.id})</span>
                                            </div>
                                        ) : null;
                                    })
                                )}
                            </div>
                        </div>
                    </div>

                    <label>Изображение</label>
                    <input type="file" accept="image/*" onChange={handleImageChange} />
                    {imagePreview && <img src={imagePreview} alt="Предпросмотр" className="image-preview" />}

                    <button type="submit" className="submit-btn">{editingItem ? "Обновить" : "Создать"}</button>
                    {editingItem && <button type="button" className="cancel-btn" onClick={resetForm}>Отмена</button>}
                </form>
            </div>
        </div>
    );
}