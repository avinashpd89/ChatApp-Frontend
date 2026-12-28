export const LOCAL_BACKEND_URL = "http://localhost:4001";
export const PRODUCTION_BACKEND_URL = "https://chatapp-backend-xlqp.onrender.com";

// Switch between PRODUCTION_BACKEND_URL and LOCAL_BACKEND_URL (or override via VITE_BACKEND_URL)
export const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || PRODUCTION_BACKEND_URL;
