import { io } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';

let socket = null;

export const connectSocket = () => {
  const token = useAuthStore.getState().accessToken;
  if (!token || socket?.connected) return socket;
  socket = io('/', {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: 5,
  });
  socket.on('connect', () => console.log('🔌 Socket connected'));
  socket.on('disconnect', (r) => console.log('🔌 Socket disconnected:', r));
  socket.on('connect_error', (e) => console.warn('Socket error:', e.message));
  return socket;
};

export const disconnectSocket = () => { socket?.disconnect(); socket = null; };
export const getSocket = () => socket;
export const joinProject = (id) => socket?.emit('join:project', id);
export const leaveProject = (id) => socket?.emit('leave:project', id);
