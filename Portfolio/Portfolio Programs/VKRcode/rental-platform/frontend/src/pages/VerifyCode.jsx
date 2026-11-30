// frontend/src/pages/VerifyCode.jsx
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../api/client";
import { usePopup } from "../components/PopupProvider";
import AuthLayout from "../components/AuthLayout";

export default function VerifyCode() {
    const location = useLocation();
    const navigate = useNavigate();
    const popup = usePopup();
    const email = location.state?.email || "";
    const [code, setCode] = useState("");
    const [loading, setLoading] = useState(false);
    const [resendLoading, setResendLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!code || code.length !== 6 || !/^\d+$/.test(code)) {
            popup({ type: "error", title: "Неверный код", message: "Пожалуйста, введите 6-значный цифровой код" });
            return;
        }
        setLoading(true);
        try {
            const res = await api.post("/auth/verify-code", { email, code });
            if (res.data.status === "ok") {
                popup({ type: "success", title: "Успех", message: "Аккаунт подтверждён! Теперь вы можете войти." });
                navigate("/login");
            } else {
                popup({ type: "error", title: "Ошибка подтверждения", message: res.data.message });
            }
        } catch {
            popup({ type: "error", title: "Ошибка", message: "Ошибка сервера. Пожалуйста, попробуйте позже." });
        } finally {
            setLoading(false);
        }
    };

    const handleResend = async () => {
        if (!email) {
            popup({ type: "error", title: "Ошибка", message: "Email не указан. Пожалуйста, зарегистрируйтесь заново." });
            return;
        }
        setResendLoading(true);
        try {
            const res = await api.post("/auth/resend-code", { email });
            if (res.data.status === "ok") {
                popup({ type: "success", title: "Код отправлен", message: "Новый код подтверждения отправлен на ваш email." });
                setCode("");
            } else {
                popup({ type: "error", title: "Ошибка", message: res.data.message });
            }
        } catch {
            popup({ type: "error", title: "Ошибка", message: "Не удалось отправить код. Пожалуйста, попробуйте позже." });
        } finally {
            setResendLoading(false);
        }
    };

    return (
        <AuthLayout title="Подтверждение аккаунта" subtitle={`Мы отправили 6-значный код на ${email || "ваш email"}`}>
            <form onSubmit={handleSubmit}>
                <input
                    type="text"
                    placeholder="Введите 6-значный код"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    maxLength={6}
                    pattern="\d{6}"
                    required
                    autoFocus
                />
                <button className="glass-btn book-btn" type="submit" disabled={loading}>
                    {loading ? "Проверка..." : "Подтвердить"}
                </button>
            </form>
            <div className="auth-switch" style={{ marginTop: 16 }}>
                Не пришёл код?{" "}
                <button
                    onClick={handleResend}
                    disabled={resendLoading}
                    style={{
                        background: "none",
                        border: "none",
                        color: "var(--accent)",
                        cursor: "pointer",
                        fontWeight: 500,
                    }}
                >
                    {resendLoading ? "Отправка..." : "Отправить повторно"}
                </button>
            </div>
        </AuthLayout>
    );
}