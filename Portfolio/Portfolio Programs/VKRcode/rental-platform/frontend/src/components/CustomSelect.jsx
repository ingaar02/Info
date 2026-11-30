// src/components/CustomSelect.jsx

import { useState, useRef, useEffect } from "react";

export default function CustomSelect({
    options,
    value,
    onChange,
    placeholder = "Выбрать...",
    className = "",
    searchable = false,
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const containerRef = useRef(null);
    const searchInputRef = useRef(null);

    // Закрытие при клике вне компонента
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setIsOpen(false);
                setSearchTerm("");
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // Автофокус на поиск
    useEffect(() => {
        if (isOpen && searchable && searchInputRef.current) {
            setTimeout(() => searchInputRef.current.focus(), 50);
        }
    }, [isOpen, searchable]);

    const selectedOption = options.find((opt) => opt.value === value);
    const displayValue = selectedOption ? selectedOption.label : placeholder;

    const filteredOptions = options.filter((opt) =>
        opt.label.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const handleSelect = (opt) => {
        onChange(opt.value);
        setIsOpen(false);
        setSearchTerm("");
    };

    return (
        <div ref={containerRef} className={`custom-select ${className}`}>
            <div
                className={`custom-select-trigger ${isOpen ? "open" : ""}`}
                onClick={() => setIsOpen(!isOpen)}
            >
                <span className="custom-select-value">{displayValue}</span>
                <svg
                    className="custom-select-arrow"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                >
                    <path d="M6 9L12 15L18 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </div>
            {isOpen && (
                <div className="custom-select-dropdown" data-lenis-prevent>
                    {searchable && (
                        <div className="custom-select-search">
                            <input
                                type="text"
                                placeholder="🔍 Поиск..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                ref={searchInputRef}
                                autoFocus
                            />
                        </div>
                    )}
                    <div className="custom-select-options">
                        {filteredOptions.length === 0 ? (
                            <div className="custom-select-option disabled">Ничего не найдено</div>
                        ) : (
                            filteredOptions.map((opt) => (
                                <div
                                    key={opt.value}
                                    className={`custom-select-option ${opt.value === value ? "selected" : ""}`}
                                    onClick={() => handleSelect(opt)}
                                >
                                    {opt.label}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}