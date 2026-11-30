// src/App.jsx

import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

import Login from "./pages/Login";
import Register from "./pages/Register";
import VerifyCode from "./pages/VerifyCode";
import Equipment from "./pages/Equipment";
import EquipmentDetails from "./pages/EquipmentDetails";
import MyBookings from "./pages/MyBookings";
import Profile from "./pages/Profile";
import AdminPanel from "./pages/Admin/AdminPanel";

import Navbar from "./components/Navbar";
import GlassCanvas from "./glass/GlassCanvas";

import { PopupProvider } from "./components/PopupProvider";
import { ThemeProvider } from "./context/ThemeContext";

export default function App() {
    const token = localStorage.getItem("token");
    const isAuth = !!token;
    const location = useLocation();

    let userRole = null;
    if (token) {
        try {
            const payload = JSON.parse(atob(token.split(".")[1]));
            userRole = payload.role;
        } catch (e) {
            console.error("Invalid token");
        }
    }

    const isAdmin = userRole === "ADMIN";

    if (!isAuth) {
        return (
            <PopupProvider>
                <ThemeProvider>
                    <div className="app-shell">
                        <Routes>
                            <Route path="/login" element={<Login />} />
                            <Route path="/register" element={<Register />} />
                            <Route path="/verify" element={<VerifyCode />} />
                            <Route path="*" element={<Navigate to="/login" />} />
                        </Routes>
                    </div>
                </ThemeProvider>
            </PopupProvider>
        );
    }

    return (
        <PopupProvider>
            <ThemeProvider>
                <div className="app-root">
                    <div className="glass-layer">
                        <GlassCanvas />
                    </div>
                    <Navbar isAdmin={isAdmin} />
                    <div className="app-shell">
                        <main className="app-content">
                            <AnimatePresence mode="wait">
                                <Routes location={location} key={location.pathname}>
                                    <Route path="/" element={<Navigate to="/equipment" />} />
                                    <Route path="/equipment" element={
                                        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                                            <Equipment />
                                        </motion.div>
                                    } />
                                    <Route path="/equipment/:id" element={
                                        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                                            <EquipmentDetails />
                                        </motion.div>
                                    } />
                                    <Route path="/bookings" element={
                                        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                                            <MyBookings />
                                        </motion.div>
                                    } />
                                    <Route path="/profile" element={
                                        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                                            <Profile />
                                        </motion.div>
                                    } />
                                    {isAdmin && (
                                        <Route path="/admin/*" element={
                                            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                                                <AdminPanel />
                                            </motion.div>
                                        } />
                                    )}
                                </Routes>
                            </AnimatePresence>
                        </main>
                    </div>
                </div>
            </ThemeProvider>
        </PopupProvider>
    );
}