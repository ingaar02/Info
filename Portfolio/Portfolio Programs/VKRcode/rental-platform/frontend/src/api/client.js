import axios from 'axios';

const api = axios.create({
    baseURL: '/api',  // все запросы будут идти на /api, а nginx проксирует их на бэкенд
    headers: {
        'Content-Type': 'application/json',
    },
});

// Добавляем токен авторизации в заголовки
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

export default api;