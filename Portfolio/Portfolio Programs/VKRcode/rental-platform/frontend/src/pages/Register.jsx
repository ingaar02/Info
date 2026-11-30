// frontend/src/pages/Register.jsx
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/client";
import { usePopup } from "../components/PopupProvider";
import AuthLayout from "../components/AuthLayout";

export default function Register() {
    const navigate = useNavigate();
    const popup = usePopup();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);

    const register = async () => {
        if (!email || !password) {
            popup({ type: "error", title: "Ошибка", message: "Пожалуйста, заполните все поля" });
            return;
        }
        setLoading(true);
        try {
            const res = await api.post("/auth/register", { email, password });
            if (res.data.status === "ok") {
                popup({
                    type: "success",
                    title: "Аккаунт создан",
                    message: "На ваш email отправлен код подтверждения. Пожалуйста, подтвердите регистрацию.",
                });
                navigate("/verify", { state: { email } });
            } else {
                popup({ type: "error", title: "Ошибка регистрации", message: res.data.message });
            }
        } catch {
            popup({ type: "error", title: "Ошибка сервера", message: "Регистрация недоступна." });
        } finally {
            setLoading(false);
        }
    };

    const handleKeyPress = (e) => {
        if (e.key === "Enter") register();
    };

    return (
        <AuthLayout title="Создание аккаунта" subtitle="Начните ваш путь в мир аренды">
            <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyPress={handleKeyPress}
                disabled={loading}
            />
            <input
                type="password"
                placeholder="Пароль"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyPress={handleKeyPress}
                disabled={loading}
            />
            <button className="glass-btn book-btn" onClick={register} disabled={loading}>
                {loading ? "Регистрация..." : "Зарегистрироваться"}
            </button>
            <div className="auth-switch">
                Уже зарегистрированы? <Link to="/login">Войти</Link>
            </div>
        </AuthLayout>
    );
}