const { Server } = require('socket.io');
const { verifyAccessToken } = require('../config/jwt');
const User = require('../models/User');

let io;

const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication error'));
      const decoded = verifyAccessToken(token);
      const user = await User.findById(decoded.userId).select('-passwordHash');
      if (!user) return next(new Error('User not found'));
      socket.user = user;
      socket.tenantId = user.tenantId.toString();
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.user.firstName} (${socket.user.role})`);
    socket.join(`tenant:${socket.tenantId}`);
    socket.join(`user:${socket.user._id}`);

    socket.on('join:project', (projectId) => socket.join(`project:${projectId}`));
    socket.on('leave:project', (projectId) => socket.leave(`project:${projectId}`));
    socket.on('disconnect', () => console.log(`Socket disconnected: ${socket.user.firstName}`));
  });

  return io;
};

const getIO = () => io;
const emitToTenant = (tenantId, event, data) => io?.to(`tenant:${tenantId}`).emit(event, data);
const emitToProject = (projectId, event, data) => io?.to(`project:${projectId}`).emit(event, data);
const emitToUser = (userId, event, data) => io?.to(`user:${userId}`).emit(event, data);

module.exports = { initSocket, getIO, emitToTenant, emitToProject, emitToUser };
