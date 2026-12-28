export const LOCAL_BACKEND_URL = import.meta.env.VITE_LOCAL_BACKEND_URL;
export const PRODUCTION_BACKEND_URL = import.meta.env.VITE_PRODUCTION_BACKEND_URL;

// Switch active backend URL in .env via VITE_BACKEND_URL
export const BACKEND_URL =
  import.meta.env.VITE_BACKEND_URL || PRODUCTION_BACKEND_URL || LOCAL_BACKEND_URL;
