import { io } from 'socket.io-client';
let s = null;
export const connectSocket = (token, onNotification) => {
  if (s) s.disconnect();
  s = io(import.meta.env.VITE_API_URL || '/', { auth: { token } });
  s.on('notification', onNotification);
  return s;
};
export const disconnectSocket = () => { s?.disconnect(); s = null; };
export const getSocket = () => s;
