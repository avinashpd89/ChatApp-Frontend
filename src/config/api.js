export const LOCAL_BACKEND_URL =
  import.meta.env.VITE_LOCAL_BACKEND_URL || 'http://localhost:4001';
export const PRODUCTION_BACKEND_URL =
  import.meta.env.VITE_PRODUCTION_BACKEND_URL ||
  'https://chatapp-backend-xlqp.onrender.com';

// Automatically use local backend when running locally (dev server), production in builds
export const BACKEND_URL = import.meta.env.DEV
  ? LOCAL_BACKEND_URL
  : import.meta.env.VITE_BACKEND_URL || PRODUCTION_BACKEND_URL;
