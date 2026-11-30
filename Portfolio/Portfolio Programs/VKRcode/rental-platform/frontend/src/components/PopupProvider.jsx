import {
    createContext,
    useContext,
    useState,
    useCallback,
    useEffect
} from "react";

import { AnimatePresence, motion } from "framer-motion";
import { createPortal } from "react-dom";

const PopupContext = createContext(null);

export function PopupProvider({ children }) {
    const [popup, setPopup] = useState(null);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    const showPopup = useCallback(({ type = "info", title = "", message = "" }) => {
        setPopup({
            id: Date.now(),
            type,
            title,
            message
        });

        // Автоматическое закрытие через 2 секунды
        const timeout = setTimeout(() => {
            setPopup(null);
        }, 2000);

        return () => clearTimeout(timeout);
    }, []);

    const closePopup = () => {
        setPopup(null);
    };

    const popupNode = (
        <AnimatePresence>
            {popup && (
                <motion.div
                    className="popup-overlay"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={closePopup} // закрытие по клику на оверлей
                >
                    <motion.div
                        className={`popup popup-${popup.type}`}
                        initial={{ opacity: 0, y: 40, scale: 0.92 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 20, scale: 0.95 }}
                        transition={{ type: "spring", stiffness: 180, damping: 20 }}
                        onClick={(e) => e.stopPropagation()} // предотвращаем закрытие при клике на само окно
                    >
                        <div className="popup-title">{popup.title}</div>
                        <div className="popup-message">{popup.message}</div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );

    return (
        <PopupContext.Provider value={showPopup}>
            {children}
            {mounted ? createPortal(popupNode, document.body) : null}
        </PopupContext.Provider>
    );
}

export function usePopup() {
    return useContext(PopupContext);
}