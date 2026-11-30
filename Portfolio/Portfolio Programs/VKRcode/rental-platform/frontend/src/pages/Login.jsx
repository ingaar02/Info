// frontend/src/pages/Login.jsx
import { useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";
import { setToken } from "../auth/auth";
import { usePopup } from "../components/PopupProvider";
import AuthLayout from "../components/AuthLayout";

export default function Login() {
    const popup = usePopup();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const login = async () => {
        try {
            const res = await api.post("/auth/login", { email, password });
            if (res.data.status === "ok") {
                setToken(res.data.token);
                window.location.href = "/equipment";
                return;
            }
            popup({ type: "error", title: "Доступ запрещён", message: res.data.message });
        } catch {
            popup({ type: "error", title: "Ошибка соединения", message: "Сервер недоступен." });
        }
    };

    const handleKeyPress = (e) => {
        if (e.key === "Enter") login();
    };

    return (
        <AuthLayout title="С возвращением" subtitle="Введите свои данные для входа">
            <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyPress={handleKeyPress}
                autoFocus
            />
            <input
                type="password"
                placeholder="Пароль"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyPress={handleKeyPress}
            />
            <button className="glass-btn book-btn" onClick={login}>
                Войти
            </button>
            <div className="auth-switch">
                Нет аккаунта? <Link to="/register">Создать</Link>
            </div>
        </AuthLayout>
    );
}