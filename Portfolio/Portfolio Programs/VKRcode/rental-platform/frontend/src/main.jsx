// src/main.jsx

import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import "./styles/layout.css";
import "./styles/liquidGlass.css";
import "./styles/themes.css";
import Lenis from "@studio-freight/lenis";

// Инициализация плавной инерционной прокрутки с отключением на элементах с data-lenis-prevent
if (typeof window !== 'undefined') {
    const lenis = new Lenis({
        duration: 0.8,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        wheelMultiplier: 0.8,
        touchMultiplier: 1.5,
        infinite: false,
        // Жёсткая фильтрация: отключаем Lenis для элементов с атрибутом data-lenis-prevent и их потомков
        prevent: (node) => {
            let current = node;
            while (current && current !== document.body) {
                if (current.hasAttribute && current.hasAttribute('data-lenis-prevent')) {
                    return true;
                }
                current = current.parentElement;
            }
            return false;
        }
    });

    function raf(time) {
        lenis.raf(time);
        requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);
}

ReactDOM.createRoot(document.getElementById("root")).render(
    <BrowserRouter>
        <Toaster position="top-right" />
        <App />
    </BrowserRouter>
);