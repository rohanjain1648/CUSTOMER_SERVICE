import { Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { JWTPayload } from '../types';

export interface AuthenticatedSocket extends Socket {
  user?: JWTPayload;
}

export const socketAuthMiddleware = (socket: AuthenticatedSocket, next: (err?: Error) => void) => {
  try {
    const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return next(new Error('Authentication token required'));
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return next(new Error('JWT secret not configured'));
    }

    const decoded = jwt.verify(token, jwtSecret) as JWTPayload;
    socket.user = decoded;
    
    next();
  } catch (error) {
    next(new Error('Invalid authentication token'));
  }
};

export const validateSocketUser = (socket: AuthenticatedSocket): boolean => {
  return !!(socket.user && socket.user.userId && socket.user.type);
};

export const getUserFromSocket = (socket: AuthenticatedSocket): JWTPayload | null => {
  return socket.user || null;
};