// frontend/src/components/Navbar.jsx
import { Link, useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { logout } from "../auth/auth";
import { useTheme } from "../context/ThemeContext";

export default function Navbar({ isAdmin }) {
    const location = useLocation();
    const token = localStorage.getItem("token");
    let email = null;
    try {
        if (token) email = JSON.parse(atob(token.split(".")[1])).email;
    } catch (e) { console.error(e); }
    const { theme, toggleTheme } = useTheme();
    const [activeRect, setActiveRect] = useState({ left: 0, width: 0 });
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const navRef = useRef(null);
    const linkRefs = useRef({});

    const links = [
        { path: "/equipment", label: "Оборудование" },
        { path: "/bookings", label: "Бронирования" },
        { path: "/profile", label: "Профиль" },
    ];
    if (isAdmin) links.push({ path: "/admin", label: "Панель администратора" });

    useEffect(() => {
        const activePath = location.pathname === "/admin" ? "/admin" :
            location.pathname.startsWith("/admin/") ? "/admin" : location.pathname;
        const activeLink = linkRefs.current[activePath];
        if (activeLink && navRef.current && window.innerWidth > 768) {
            const parentRect = navRef.current.getBoundingClientRect();
            const linkRect = activeLink.getBoundingClientRect();
            setActiveRect({
                left: linkRect.left - parentRect.left,
                width: linkRect.width,
            });
        }
    }, [location.pathname, isAdmin]);

    useEffect(() => setMobileMenuOpen(false), [location]);

    const handleResize = () => { if (window.innerWidth > 768) setMobileMenuOpen(false); };
    useEffect(() => {
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    return (
        <>
            <div className="floating-navbar">
                <div className="navbar-left" ref={navRef}>
                    <div className="logo-wrapper">
                        <Link to="/equipment" style={{ textDecoration: "none" }}>
                            <span className="bitcount-font logo-text">Rentul</span>
                        </Link>
                    </div>
                    <div className="navbar-active-bg" style={{ left: activeRect.left, width: activeRect.width }} />
                    {links.map((link) => {
                        const isActive =
                            link.path === "/admin"
                                ? location.pathname === "/admin" || location.pathname.startsWith("/admin/")
                                : location.pathname === link.path;
                        return (
                            <Link
                                key={link.path}
                                to={link.path}
                                ref={(el) => (linkRefs.current[link.path] = el)}
                                className="nav-link"
                                data-active={isActive}
                            >
                                {link.label}
                            </Link>
                        );
                    })}
                </div>
                <div className="navbar-right">
                    <button className="theme-toggle" onClick={toggleTheme} aria-label="Переключить тему">
                        {theme === "light" ? "🌙" : "☀️"}
                    </button>
                    {email && <span className="bitcount-font bitcount-navbar">{email.split("@")[0]}</span>}
                    <button className="glass-btn small" onClick={logout}>Выйти</button>
                    <button className="hamburger" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Меню">
                        ☰
                    </button>
                </div>
            </div>
            {mobileMenuOpen && (
                <div className="mobile-nav">
                    {links.map((link) => (
                        <Link key={link.path} to={link.path} onClick={() => setMobileMenuOpen(false)}>
                            {link.label}
                        </Link>
                    ))}
                    <button className="theme-toggle-mobile" onClick={toggleTheme}>
                        {theme === "light" ? "🌙 Тёмная тема" : "☀️ Светлая тема"}
                    </button>
                    <button className="logout-btn-mobile" onClick={logout}>Выйти</button>
                </div>
            )}
        </>
    );
}