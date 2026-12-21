// socket.io-client is loaded on demand so it is not part of the first download.
let s = null;
let attempt = 0;

export const connectSocket = (token, onNotification) => {
  const id = ++attempt;
  import('socket.io-client').then(({ io }) => {
    if (id !== attempt) return;            // a newer connect/disconnect superseded this one
    s?.disconnect();
    s = io(import.meta.env.VITE_API_URL || '/', { auth: { token } });
    s.on('notification', onNotification);
  }).catch(() => {});
};

export const disconnectSocket = () => { attempt += 1; s?.disconnect(); s = null; };
export const getSocket = () => s;
