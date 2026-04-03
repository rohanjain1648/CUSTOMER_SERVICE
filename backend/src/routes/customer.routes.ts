import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { 
  authenticateToken, 
  requireCustomer, 
  requireOwnershipOrAdmin,
  requirePermission 
} from '../middleware/auth.middleware';
import { UpdateCustomerRequest, CustomerPreferences } from '../types';
import redisManager from '../config/redis';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/customers/profile
 * Get current customer's profile
 */
router.get('/profile', authenticateToken, requireCustomer, async (req: Request, res: Response): Promise<void> => {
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

    // Check cache first
    const cachedProfile = await redisManager.getCachedCustomerProfile(req.user.id);
    if (cachedProfile) {
      res.status(200).json({
        success: true,
        data: cachedProfile
      });
      return;
    }

    // Get from database
    const customer = await prisma.customer.findUnique({
      where: { id: req.user.id },
      include: {
        preferences: true,
        conversations: {
          orderBy: { startedAt: 'desc' },
          take: 5,
          select: {
            id: true,
            status: true,
            channel: true,
            startedAt: true,
            endedAt: true
          }
        },
        interactions: {
          orderBy: { timestamp: 'desc' },
          take: 10,
          select: {
            id: true,
            type: true,
            timestamp: true
          }
        }
      }
    });

    if (!customer) {
      res.status(404).json({
        error: {
          code: 'CUSTOMER_NOT_FOUND',
          message: 'Customer not found',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    const profileData = {
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      tags: customer.tags,
      riskScore: customer.riskScore,
      preferences: customer.preferences,
      recentConversations: customer.conversations,
      recentInteractions: customer.interactions,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt
    };

    // Cache the profile
    await redisManager.cacheCustomerProfile(req.user.id, profileData);

    res.status(200).json({
      success: true,
      data: profileData
    });
  } catch (error) {
    console.error('Get customer profile error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to get customer profile',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * PUT /api/customers/profile
 * Update current customer's profile
 */
router.put('/profile', authenticateToken, requireCustomer, async (req: Request, res: Response): Promise<void> => {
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

    const updateData: UpdateCustomerRequest = req.body;
    const { name, email, phone, tags } = updateData;

    // Validate email format if provided
    if (email) {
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

      // Check if email is already taken by another customer
      const existingCustomer = await prisma.customer.findFirst({
        where: {
          email: email,
          id: { not: req.user.id }
        }
      });

      if (existingCustomer) {
        res.status(400).json({
          error: {
            code: 'EMAIL_TAKEN',
            message: 'Email is already taken by another customer',
            timestamp: new Date().toISOString()
          }
        });
        return;
      }
    }

    // Update customer
    const updatedCustomer = await prisma.customer.update({
      where: { id: req.user.id },
      data: {
        ...(name && { name }),
        ...(email && { email }),
        ...(phone !== undefined && { phone }),
        ...(tags && { tags })
      },
      include: {
        preferences: true
      }
    });

    // Clear cache
    await redisManager.del(`customer_cache:${req.user.id}`);

    res.status(200).json({
      success: true,
      data: {
        id: updatedCustomer.id,
        name: updatedCustomer.name,
        email: updatedCustomer.email,
        phone: updatedCustomer.phone,
        tags: updatedCustomer.tags,
        riskScore: updatedCustomer.riskScore,
        preferences: updatedCustomer.preferences,
        updatedAt: updatedCustomer.updatedAt
      },
      message: 'Profile updated successfully'
    });
  } catch (error) {
    console.error('Update customer profile error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to update customer profile',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * GET /api/customers/preferences
 * Get current customer's preferences
 */
router.get('/preferences', authenticateToken, requireCustomer, async (req: Request, res: Response): Promise<void> => {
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

    const preferences = await prisma.customerPreferences.findUnique({
      where: { customerId: req.user.id }
    });

    if (!preferences) {
      res.status(404).json({
        error: {
          code: 'PREFERENCES_NOT_FOUND',
          message: 'Customer preferences not found',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: preferences
    });
  } catch (error) {
    console.error('Get customer preferences error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to get customer preferences',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * PUT /api/customers/preferences
 * Update current customer's preferences
 */
router.put('/preferences', authenticateToken, requireCustomer, async (req: Request, res: Response): Promise<void> => {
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

    const { language, timezone, communicationChannel, notifications } = req.body;

    // Validate preferences data
    if (language && typeof language !== 'string') {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Language must be a string',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    if (communicationChannel && !['chat', 'email', 'phone'].includes(communicationChannel)) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Communication channel must be one of: chat, email, phone',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    if (notifications !== undefined && typeof notifications !== 'boolean') {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Notifications must be a boolean',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Update preferences
    const updatedPreferences = await prisma.customerPreferences.upsert({
      where: { customerId: req.user.id },
      update: {
        ...(language && { language }),
        ...(timezone && { timezone }),
        ...(communicationChannel && { communicationChannel }),
        ...(notifications !== undefined && { notifications })
      },
      create: {
        customerId: req.user.id,
        language: language || 'en',
        timezone: timezone || 'UTC',
        communicationChannel: communicationChannel || 'chat',
        notifications: notifications !== undefined ? notifications : true
      }
    });

    // Clear cache
    await redisManager.del(`customer_cache:${req.user.id}`);

    res.status(200).json({
      success: true,
      data: updatedPreferences,
      message: 'Preferences updated successfully'
    });
  } catch (error) {
    console.error('Update customer preferences error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to update customer preferences',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * GET /api/customers/:id
 * Get customer by ID (admin/supervisor only)
 */
router.get('/:id', 
  authenticateToken, 
  requirePermission('customer', 'read'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;

      const customer = await prisma.customer.findUnique({
        where: { id },
        include: {
          preferences: true,
          conversations: {
            orderBy: { startedAt: 'desc' },
            take: 10,
            select: {
              id: true,
              status: true,
              channel: true,
              startedAt: true,
              endedAt: true,
              agent: {
                select: {
                  id: true,
                  name: true,
                  email: true
                }
              }
            }
          },
          interactions: {
            orderBy: { timestamp: 'desc' },
            take: 20
          }
        }
      });

      if (!customer) {
        res.status(404).json({
          error: {
            code: 'CUSTOMER_NOT_FOUND',
            message: 'Customer not found',
            timestamp: new Date().toISOString()
          }
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: customer
      });
    } catch (error) {
      console.error('Get customer by ID error:', error);
      res.status(500).json({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get customer',
          timestamp: new Date().toISOString()
        }
      });
    }
  }
);

export default router;