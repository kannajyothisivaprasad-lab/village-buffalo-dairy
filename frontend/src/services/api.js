import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

let csrfTokenMemory = null;
let authTokenMemory = null;

export function setAuthTokens({ token, csrfToken, rememberMe = false }) {
  if (token) {
    authTokenMemory = token;
    if (rememberMe) {
      localStorage.setItem('svb_bearer', token);
      sessionStorage.removeItem('svb_bearer');
    } else {
      sessionStorage.setItem('svb_bearer', token);
      localStorage.removeItem('svb_bearer');
    }
  }
  if (csrfToken) {
    csrfTokenMemory = csrfToken;
  }
}

export function clearAuthTokens() {
  authTokenMemory = null;
  csrfTokenMemory = null;
  sessionStorage.removeItem('svb_bearer');
  localStorage.removeItem('svb_bearer');
}

function getStoredBearer() {
  return authTokenMemory || sessionStorage.getItem('svb_bearer') || localStorage.getItem('svb_bearer');
}

function getCookie(name) {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredBearer();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const csrf = csrfTokenMemory || getCookie('svb_csrf');
  if (csrf) {
    config.headers['X-CSRF-Token'] = csrf;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const reqUrl = error.config?.url || '';
      if (!reqUrl.includes('/auth/login') && !reqUrl.includes('/auth/register')) {
        clearAuthTokens();
      }
    }
    return Promise.reject(error);
  }
);

export default api;
