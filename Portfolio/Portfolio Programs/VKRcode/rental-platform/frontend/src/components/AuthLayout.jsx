// frontend/src/components/AuthLayout.jsx
import { useTheme } from "../context/ThemeContext";
import GlassCanvas from "../glass/GlassCanvas";

export default function AuthLayout({ children, title, subtitle }) {
    const { theme } = useTheme();

    return (
        <div className="auth-wrapper">
            <GlassCanvas />
            {/* Фоновый водяной знак */}
            <div className="auth-bg-watermark">
                <div className="watermark-text bitcount-font">КРУПНЕЙШАЯ ПЛАТФОРМА АРЕНДЫ</div>
                <div className="watermark-text bitcount-font">КРУПНЕЙШАЯ ПЛАТФОРМА АРЕНДЫ</div>
                <div className="watermark-text bitcount-font">КРУПНЕЙШАЯ ПЛАТФОРМА АРЕНДЫ</div>
            </div>

            <div className="auth-card glass">
                <div className="auth-logo">
                    <span className="bitcount-font logo-large">Rentul</span>
                    <div className="dot-pattern"></div>
                </div>
                <div className="auth-title">{title}</div>
                <div className="auth-subtitle">{subtitle}</div>
                {children}
            </div>
        </div>
    );
}