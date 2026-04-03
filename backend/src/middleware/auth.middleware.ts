import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service';
import { AuthUser, AgentRole } from '../types';

// Extend Express Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

/**
 * Middleware to authenticate JWT token
 */
export const authenticateToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Access token is required',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Verify token
    const decoded = authService.verifyToken(token);
    if (!decoded) {
      res.status(401).json({
        error: {
          code: 'INVALID_TOKEN',
          message: 'Invalid or expired token',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Check if session exists
    const session = await authService.getSession(decoded.userId);
    if (!session) {
      res.status(401).json({
        error: {
          code: 'SESSION_EXPIRED',
          message: 'Session has expired',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Get user profile
    const user = await authService.getUserProfile(decoded.userId, decoded.type);
    if (!user) {
      res.status(401).json({
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User not found',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Update session activity
    await authService.updateSessionActivity(decoded.userId);

    // Attach user to request
    req.user = user;
    next();
  } catch (error) {
    console.error('Authentication error:', error);
    res.status(500).json({
      error: {
        code: 'AUTHENTICATION_ERROR',
        message: 'Authentication failed',
        timestamp: new Date().toISOString()
      }
    });
  }
};

/**
 * Middleware to check if user has required role
 */
export const requireRole = (roles: AgentRole[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    if (req.user.type !== 'agent' || !authService.hasRole(req.user.role, roles)) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Insufficient permissions',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to check if user is a customer
 */
export const requireCustomer = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required',
        timestamp: new Date().toISOString()
      }
    });
    return;
  }

  if (req.user.type !== 'customer') {
    res.status(403).json({
      error: {
        code: 'FORBIDDEN',
        message: 'Customer access required',
        timestamp: new Date().toISOString()
      }
    });
    return;
  }

  next();
};

/**
 * Middleware to check if user is an agent
 */
export const requireAgent = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required',
        timestamp: new Date().toISOString()
      }
    });
    return;
  }

  if (req.user.type !== 'agent') {
    res.status(403).json({
      error: {
        code: 'FORBIDDEN',
        message: 'Agent access required',
        timestamp: new Date().toISOString()
      }
    });
    return;
  }

  next();
};

/**
 * Middleware to check resource permissions
 */
export const requirePermission = (resource: string, action: string) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    if (!authService.hasPermission(req.user, resource, action)) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Insufficient permissions for this action',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to check if user can access their own resource or is admin
 */
export const requireOwnershipOrAdmin = (userIdParam: string = 'id') => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    const resourceUserId = req.params[userIdParam];
    const isOwner = req.user.id === resourceUserId;
    const isAdmin = req.user.type === 'agent' && req.user.role === AgentRole.ADMIN;

    if (!isOwner && !isAdmin) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Access denied: You can only access your own resources',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    next();
  };
};