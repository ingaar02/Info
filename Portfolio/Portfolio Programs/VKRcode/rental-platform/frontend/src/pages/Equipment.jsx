// frontend/src/pages/Equipment.jsx
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import api from "../api/client";
import { usePopup } from "../components/PopupProvider";
import CustomSelect from "../components/CustomSelect";

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

function formatMonth(date) {
    return date.toLocaleString("ru-RU", { month: "long", year: "numeric" });
}

function toISO(date) {
    const d = new Date(date);
    const offset = d.getTimezoneOffset();
    return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

function isPast(iso) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(iso) < today;
}

function isSameDay(a, b) {
    return a && b && a === b;
}

function isInRange(date, start, end) {
    if (!start || !end) return false;
    return date >= start && date <= end;
}

export default function Equipment() {
    const [allItems, setAllItems] = useState([]);
    const [items, setItems] = useState([]);
    const [categories, setCategories] = useState([]);
    const [selectedCategory, setSelectedCategory] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [sortBy, setSortBy] = useState("price_desc");
    const [selectedItem, setSelectedItem] = useState(null);
    const [compatibleMode, setCompatibleMode] = useState(false);
    const [compatibleBaseId, setCompatibleBaseId] = useState(null);
    const [compatibleItems, setCompatibleItems] = useState([]);
    const [compatibleLoading, setCompatibleLoading] = useState(false);
    const [calendarMap, setCalendarMap] = useState({});
    const [loadingCalendar, setLoadingCalendar] = useState({});
    const [monthMap, setMonthMap] = useState({});
    const [rangeMap, setRangeMap] = useState({});
    const [quantityMap, setQuantityMap] = useState({});
    const [loadingBooking, setLoadingBooking] = useState(false);
    const popup = usePopup();

    useEffect(() => {
        Promise.all([
            api.get("/equipment/list"),
            api.get("/categories")
        ]).then(([eqRes, catRes]) => {
            setAllItems(eqRes.data);
            const uniqueCatsMap = new Map();
            for (const cat of catRes.data) {
                if (!uniqueCatsMap.has(cat.name)) {
                    uniqueCatsMap.set(cat.name, cat);
                }
            }
            const uniqueCats = Array.from(uniqueCatsMap.values());
            setCategories([{ id: "", name: "Все категории" }, ...uniqueCats]);
            const months = {};
            const quantities = {};
            eqRes.data.forEach(e => {
                months[e.id] = new Date();
                quantities[e.id] = 1;
            });
            setMonthMap(months);
            setQuantityMap(quantities);
        });
    }, []);

    useEffect(() => {
        if (compatibleMode && compatibleBaseId) {
            setCompatibleLoading(true);
            api.get(`/equipment/${compatibleBaseId}/compatible`)
                .then(res => {
                    setCompatibleItems(res.data);
                    if (res.data.length === 0) {
                        popup({ type: "info", title: "Нет совместимых позиций", message: "Это оборудование не имеет совместимых позиций в каталоге." });
                    }
                })
                .catch(err => {
                    console.error("Ошибка загрузки совместимых позиций:", err);
                    let errorMsg = "Не удалось загрузить совместимые позиции. Проверьте бэкенд или базу данных.";
                    if (err.response && err.response.data && err.response.data.message) {
                        errorMsg = err.response.data.message;
                    }
                    popup({ type: "error", title: "Ошибка", message: errorMsg });
                    setCompatibleMode(false);
                    setCompatibleItems([]);
                })
                .finally(() => setCompatibleLoading(false));
        } else {
            setCompatibleItems([]);
        }
    }, [compatibleMode, compatibleBaseId]);

    useEffect(() => {
        let sourceItems = compatibleMode ? compatibleItems : allItems;
        let filtered = [...sourceItems];
        if (!compatibleMode && selectedCategory) {
            filtered = filtered.filter(item => item.category_id === parseInt(selectedCategory));
        }
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            filtered = filtered.filter(item =>
                item.name.toLowerCase().includes(q) ||
                (item.description && item.description.toLowerCase().includes(q)) ||
                item.id.toString().toLowerCase().includes(q)
            );
        }
        switch (sortBy) {
            case "name_asc":
                filtered.sort((a, b) => a.name.localeCompare(b.name));
                break;
            case "name_desc":
                filtered.sort((a, b) => b.name.localeCompare(a.name));
                break;
            case "price_asc":
                filtered.sort((a, b) => a.price_per_day - b.price_per_day);
                break;
            case "price_desc":
                filtered.sort((a, b) => b.price_per_day - a.price_per_day);
                break;
            default:
                break;
        }
        setItems(filtered);
    }, [allItems, compatibleItems, compatibleMode, selectedCategory, searchQuery, sortBy]);

    const showCompatible = (id) => {
        setCompatibleMode(true);
        setCompatibleBaseId(id);
        setSelectedCategory("");
        setSearchQuery("");
        setSelectedItem(null);
    };

    const resetFilters = () => {
        setCompatibleMode(false);
        setCompatibleBaseId(null);
        setCompatibleItems([]);
        setSelectedCategory("");
        setSearchQuery("");
        setSortBy("price_desc");
        setSelectedItem(null);
    };

    const loadCalendar = async (id, customMonth = null) => {
        const month = customMonth || monthMap[id] || new Date();
        const start = startOfMonth(month);
        const end = endOfMonth(month);
        const res = await api.get(`/availability/calendar/${id}`, {
            params: { start: toISO(start), end: toISO(end) }
        });
        const map = {};
        (res.data.calendar || []).forEach(d => { map[d.date] = d; });
        setCalendarMap(prev => ({ ...prev, [id]: map }));
    };

    const openCalendar = async (id) => {
        setSelectedItem(id);
        setCalendarMap(prev => ({ ...prev, [id]: null }));
        setLoadingCalendar(prev => ({ ...prev, [id]: true }));
        await loadCalendar(id);
        setLoadingCalendar(prev => ({ ...prev, [id]: false }));
    };

    const closeCalendar = () => setSelectedItem(null);

    const changeMonth = async (id, delta) => {
        const current = monthMap[id] || new Date();
        const newMonth = new Date(current.getFullYear(), current.getMonth() + delta, 1);
        setMonthMap(prev => ({ ...prev, [id]: newMonth }));
        setCalendarMap(prev => ({ ...prev, [id]: null }));
        setLoadingCalendar(prev => ({ ...prev, [id]: true }));
        await loadCalendar(id, newMonth);
        setLoadingCalendar(prev => ({ ...prev, [id]: false }));
    };

    const selectDate = (id, iso, data, totalQuantity) => {
        if (isPast(iso)) return;
        const available = data?.available_quantity ?? totalQuantity;
        if (available <= 0) return;
        const range = rangeMap[id] || { start: null, end: null };
        if (!range.start || range.end) {
            setRangeMap(prev => ({ ...prev, [id]: { start: iso, end: null } }));
            return;
        }
        let start = range.start;
        let end = iso;
        if (new Date(end) < new Date(start)) [start, end] = [end, start];
        setRangeMap(prev => ({ ...prev, [id]: { start, end } }));
    };

    const book = async (id) => {
        if (loadingBooking) return;
        const range = rangeMap[id];
        if (!range?.start || !range?.end) {
            popup({ type: "error", title: "Выберите даты", message: "Пожалуйста, выберите даты аренды." });
            return;
        }
        const start = new Date(range.start);
        const end = new Date(range.end);
        const diffDays = Math.floor((end - start) / 86400000) + 1;
        if (diffDays < 2) {
            popup({ type: "error", title: "Минимальный период", message: "Минимальный период аренды – 2 дня." });
            return;
        }
        const quantity = Number(quantityMap[id] || 1);
        try {
            setLoadingBooking(true);
            const res = await api.post("/booking/create", {
                equipment_id: id,
                start_date: range.start,
                end_date: range.end,
                quantity
            });
            const ok = res.data.status === "ok";
            popup({
                type: ok ? "success" : "error",
                title: ok ? "Бронирование создано" : "Ошибка бронирования",
                message: res.data.message || (ok ? "Оборудование успешно забронировано." : "Не удалось создать бронирование.")
            });
            if (ok) {
                await loadCalendar(id);
                setRangeMap(prev => ({ ...prev, [id]: { start: null, end: null } }));
            }
        } catch (e) {
            popup({ type: "error", title: "Ошибка сервера", message: "Не удалось создать бронирование." });
        } finally {
            setLoadingBooking(false);
        }
    };

    const renderCalendar = (id, totalQuantity) => {
        const month = monthMap[id] || new Date();
        const calendarData = calendarMap[id];
        const isLoading = loadingCalendar[id] === true;
        const range = rangeMap[id] || {};

        if (isLoading || calendarData === undefined) {
            return <div className="calendar-loading" style={{ textAlign: "center", padding: "20px" }}>Загрузка календаря...</div>;
        }

        const start = startOfMonth(month);
        const end = endOfMonth(month);
        const days = [];
        const offset = (start.getDay() + 6) % 7;
        for (let i = 0; i < offset; i++) days.push(<div key={"empty-" + i} />);
        for (let i = 0; i <= (end - start) / 86400000; i++) {
            const d = new Date(start);
            d.setDate(start.getDate() + i);
            const iso = toISO(d);
            const data = calendarData[iso];
            const available = data ? data.available_quantity : 0;
            const disabled = isPast(iso) || available <= 0;
            const selected = isSameDay(iso, range.start) || isSameDay(iso, range.end);
            const inRange = isInRange(iso, range.start, range.end);
            days.push(
                <div
                    key={iso}
                    onClick={() => selectDate(id, iso, data, totalQuantity)}
                    className="day glass"
                    data-disabled={disabled || undefined}
                    data-selected={selected || undefined}
                    data-range={inRange || undefined}
                >
                    <div className="num">{d.getDate()}</div>
                    <div className="meta">{disabled ? "0" : available}</div>
                </div>
            );
        }
        return days;
    };

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { staggerChildren: 0.05 } }
    };
    const cardVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0 }
    };
    const categoryOptions = categories.map(cat => ({
        value: cat.id,
        label: cat.name
    }));
    const sortOptions = [
        { value: "name_asc", label: "Название (А → Я)" },
        { value: "name_desc", label: "Название (Я → А)" },
        { value: "price_asc", label: "Цена (сначала дешёвые)" },
        { value: "price_desc", label: "Цена (сначала дорогие)" }
    ];

    return (
        <div className="app-content">
            <h1 className="title bitcount-font bitcount-xl">Оборудование</h1>
            <div className="control-bar">
                {!compatibleMode && (
                    <CustomSelect
                        options={categoryOptions}
                        value={selectedCategory}
                        onChange={setSelectedCategory}
                        placeholder="Все категории"
                        className="control-category"
                        searchable={false}
                    />
                )}
                <div className="control-search">
                    <div className="search-wrapper">
                        <input
                            type="text"
                            name="search"
                            id="search"
                            placeholder="🔍 Поиск по названию, описанию или ID..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="glass-input"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                className="search-clear"
                                onClick={() => setSearchQuery("")}
                                aria-label="Очистить поиск"
                            >
                                ✕
                            </button>
                        )}
                    </div>
                </div>
                <CustomSelect
                    options={sortOptions}
                    value={sortBy}
                    onChange={setSortBy}
                    placeholder="Сортировать по"
                    className="control-sort"
                    searchable={false}
                />
                {compatibleMode && (
                    <button className="glass-btn small control-reset" onClick={resetFilters}>
                        ✕ Показать все
                    </button>
                )}
            </div>
            {compatibleMode && compatibleBaseId && (
                <div className="compatible-banner">
                    🔗 Показано оборудование, совместимое с: {allItems.find(i => i.id === compatibleBaseId)?.name || "?"}
                </div>
            )}
            {compatibleLoading && <div className="loading-overlay">Загрузка совместимых позиций...</div>}
            <motion.div
                className="grid"
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                key={compatibleMode + selectedCategory + searchQuery + sortBy + compatibleBaseId}
            >
                <AnimatePresence>
                    {items.map(e => (
                        <motion.div
                            key={e.id}
                            className="scene"
                            variants={cardVariants}
                            layout
                            initial="hidden"
                            animate="visible"
                            exit={{ opacity: 0, scale: 0.8 }}
                            transition={{ duration: 0.2 }}
                        >
                            <motion.div
                                className="card glass front"
                                animate={{
                                    scale: selectedItem === e.id ? 0.95 : 1,
                                    opacity: selectedItem !== null && selectedItem !== e.id ? 0 : 1,
                                    rotateY: selectedItem === e.id ? -8 : 0
                                }}
                                transition={{ type: "spring", stiffness: 120, damping: 18 }}
                            >
                                <div className="imgWrap glass">
                                    <img src={e.image_url} className="img" alt={e.name} />
                                </div>
                                <h2>{e.name}</h2>
                                <p>{e.description}</p>
                                <div className="card-footer">
                                    <div className="card-meta-line">
                                        <span>ART {e.id}</span>
                                        <span>ВСЕГО {e.total_quantity}</span>
                                    </div>
                                    <div className="card-price">
                                        <span className="bitcount-font bitcount-price">{e.price_per_day}</span>
                                        <span className="bitcount-font" style={{ fontSize: "0.9rem", marginLeft: "4px" }}> ₽/сутки</span>
                                    </div>
                                    <div className="card-actions">
                                        <button
                                            type="button"
                                            className="glass-btn availability-btn"
                                            onClick={() => openCalendar(e.id)}
                                        >
                                            Доступность
                                        </button>
                                        <button
                                            type="button"
                                            className="glass-btn compatible-btn"
                                            onClick={() => showCompatible(e.id)}
                                        >
                                            Совместимое
                                        </button>
                                    </div>
                                </div>
                            </motion.div>
                            {selectedItem === e.id && (
                                <motion.div
                                    className="card glass back"
                                    initial={{ opacity: 0, scale: 0.85, rotateY: 12 }}
                                    animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                                    exit={{ opacity: 0, scale: 0.85, rotateY: 12 }}
                                    transition={{ type: "spring", stiffness: 90, damping: 20 }}
                                    style={{ zIndex: 50 }}
                                >
                                    <div className="header">
                                        <button className="glass-btn small" onClick={() => changeMonth(e.id, -1)}>Назад</button>
                                        <div className="month">{formatMonth(monthMap[e.id] || new Date())}</div>
                                        <button className="glass-btn small" onClick={() => changeMonth(e.id, 1)}>Далее</button>
                                    </div>
                                    <div className="week">{WEEKDAYS.map(w => <div key={w}>{w}</div>)}</div>
                                    <div className="grid-days">
                                        {renderCalendar(e.id, e.total_quantity)}
                                    </div>
                                    <div className="calendar-footer">
                                        <button className="glass-btn book-btn" disabled={loadingBooking} onClick={() => book(e.id)}>
                                            {loadingBooking ? "Бронирование..." : "Забронировать"}
                                        </button>
                                        <div className="bottom-row">
                                            <input
                                                type="number"
                                                min="1"
                                                value={quantityMap[e.id] || 1}
                                                onChange={ev => setQuantityMap(prev => ({ ...prev, [e.id]: ev.target.value }))}
                                                className="glass-btn"
                                                name={`quantity_${e.id}`}
                                                id={`quantity_${e.id}`}
                                            />
                                            <button className="glass-btn" onClick={closeCalendar}>Закрыть</button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </motion.div>
                    ))}
                </AnimatePresence>
            </motion.div>
            {items.length === 0 && !compatibleLoading && (
                <div className="no-results">Оборудование не найдено</div>
            )}
        </div>
    );
}