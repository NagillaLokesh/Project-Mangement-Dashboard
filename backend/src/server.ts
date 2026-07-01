import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json());

// Basic health check route
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date() });
});

// Socket.io event orchestration
io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);

  // Join project workspace room
  socket.on('join:project', ({ projectId }: { projectId: string }) => {
    if (!projectId) return;
    const roomName = `project:${projectId}`;
    socket.join(roomName);
    console.log(`[Socket] Client ${socket.id} joined room: ${roomName}`);
  });

  // Leave project workspace room
  socket.on('leave:project', ({ projectId }: { projectId: string }) => {
    if (!projectId) return;
    const roomName = `project:${projectId}`;
    socket.leave(roomName);
    console.log(`[Socket] Client ${socket.id} left room: ${roomName}`);
  });

  // Kanban task reordering/moving real-time synchronization
  socket.on('task:move', (payload: {
    taskId: string;
    fromStatus: string;
    toStatus: string;
    orderIndex: number;
    projectId: string;
    version: number;
  }) => {
    const { projectId } = payload;
    if (!projectId) return;
    
    // Broadcast status shift to all other clients in the project room
    socket.to(`project:${projectId}`).emit('task:moved', {
      ...payload,
      updatedBy: { id: socket.id, name: 'Collaborator' } // Placeholder; JWT payload will replace this later
    });
  });

  // General task updates
  socket.on('task:update', (payload: {
    taskId: string;
    changes: Record<string, any>;
    projectId: string;
    version: number;
  }) => {
    const { projectId } = payload;
    if (!projectId) return;

    socket.to(`project:${projectId}`).emit('task:updated', {
      ...payload,
      updatedBy: { id: socket.id, name: 'Collaborator' }
    });
  });

  // Comment creation broadcasts
  socket.on('comment:create', (payload: {
    taskId: string;
    content: string;
    projectId: string;
    commentId: string;
  }) => {
    const { projectId } = payload;
    if (!projectId) return;

    socket.to(`project:${projectId}`).emit('comment:added', {
      ...payload,
      user: { name: 'Collaborator', avatarUrl: null },
      createdAt: new Date().toISOString()
    });
  });

  socket.on('disconnect', () => {
    console.log(`[Socket] Client disconnected: ${socket.id}`);
  });
});

// Server listener
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 WebSocket server initialized`);
});
