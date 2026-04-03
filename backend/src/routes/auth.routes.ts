import { Router, Request, Response } from 'express';
import { authService } from '../services/auth.service';
import { authenticateToken } from '../middleware/auth.middleware';
import { LoginRequest, RegisterRequest } from '../types';

const router = Router();

/**
 * POST /api/auth/register
 * Register a new user (customer or agent)
 */
router.post('/register', async (req: Request, res: Response): Promise<void> => {
  try {
    const registerData: RegisterRequest = req.body;

    // Validate required fields
    const { name, email, password, userType } = registerData;
    if (!name || !email || !password || !userType) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Name, email, password, and userType are required',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid email format',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Validate password strength
    if (password.length < 6) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Password must be at least 6 characters long',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Validate userType
    if (!['customer', 'agent'].includes(userType)) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'UserType must be either "customer" or "agent"',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    const result = await authService.register(registerData);

    if (result.success) {
      res.status(201).json({
        success: true,
        data: {
          token: result.token,
          user: result.user
        },
        message: result.message
      });
    } else {
      res.status(400).json({
        error: {
          code: 'REGISTRATION_FAILED',
          message: result.message,
          timestamp: new Date().toISOString()
        }
      });
    }
  } catch (error) {
    console.error('Registration route error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Registration failed',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * POST /api/auth/login
 * Login user
 */
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  try {
    const loginData: LoginRequest = req.body;

    // Validate required fields
    const { email, password, userType } = loginData;
    if (!email || !password || !userType) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Email, password, and userType are required',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Validate userType
    if (!['customer', 'agent'].includes(userType)) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'UserType must be either "customer" or "agent"',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    const result = await authService.login(loginData);

    if (result.success) {
      res.status(200).json({
        success: true,
        data: {
          token: result.token,
          user: result.user
        },
        message: result.message
      });
    } else {
      res.status(401).json({
        error: {
          code: 'LOGIN_FAILED',
          message: result.message,
          timestamp: new Date().toISOString()
        }
      });
    }
  } catch (error) {
    console.error('Login route error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Login failed',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * POST /api/auth/logout
 * Logout user
 */
router.post('/logout', authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'User not authenticated',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    await authService.logout(req.user.id, req.user.type);

    res.status(200).json({
      success: true,
      message: 'Logout successful'
    });
  } catch (error) {
    console.error('Logout route error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Logout failed',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * GET /api/auth/me
 * Get current user profile
 */
router.get('/me', authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'User not authenticated',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        user: req.user
      }
    });
  } catch (error) {
    console.error('Get profile route error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to get user profile',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * POST /api/auth/verify
 * Verify JWT token
 */
router.post('/verify', async (req: Request, res: Response): Promise<void> => {
  try {
    const { token } = req.body;

    if (!token) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Token is required',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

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

    res.status(200).json({
      success: true,
      data: {
        valid: true,
        user: user
      }
    });
  } catch (error) {
    console.error('Token verification route error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Token verification failed',
        timestamp: new Date().toISOString()
      }
    });
  }
});

export default router;