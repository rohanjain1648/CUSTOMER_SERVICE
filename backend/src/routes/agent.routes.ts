import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { 
  authenticateToken, 
  requireAgent, 
  requireRole,
  requirePermission 
} from '../middleware/auth.middleware';
import { AgentRole, UpdateAgentRequest } from '../types';
import redisManager from '../config/redis';

const router = Router();
const prisma = new PrismaClient();

/**
 * GET /api/agents/profile
 * Get current agent's profile
 */
router.get('/profile', authenticateToken, requireAgent, async (req: Request, res: Response): Promise<void> => {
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

    const agent = await prisma.agent.findUnique({
      where: { id: req.user.id },
      include: {
        conversations: {
          where: { status: 'ACTIVE' },
          select: {
            id: true,
            customerId: true,
            status: true,
            channel: true,
            startedAt: true,
            customer: {
              select: {
                name: true,
                email: true
              }
            }
          }
        }
      }
    });

    if (!agent) {
      res.status(404).json({
        error: {
          code: 'AGENT_NOT_FOUND',
          message: 'Agent not found',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Get agent status from Redis
    const agentStatus = await redisManager.getAgentStatus(agent.id);

    const profileData = {
      id: agent.id,
      name: agent.name,
      email: agent.email,
      role: agent.role,
      isOnline: agent.isOnline,
      skills: agent.skills,
      activeConversations: agent.conversations,
      currentLoad: agentStatus?.currentLoad || 0,
      lastSeen: agentStatus?.lastSeen,
      createdAt: agent.createdAt,
      updatedAt: agent.updatedAt
    };

    res.status(200).json({
      success: true,
      data: profileData
    });
  } catch (error) {
    console.error('Get agent profile error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to get agent profile',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * PUT /api/agents/profile
 * Update current agent's profile
 */
router.put('/profile', authenticateToken, requireAgent, async (req: Request, res: Response): Promise<void> => {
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

    const updateData: UpdateAgentRequest = req.body;
    const { name, email, skills } = updateData;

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

      // Check if email is already taken by another agent
      const existingAgent = await prisma.agent.findFirst({
        where: {
          email: email,
          id: { not: req.user.id }
        }
      });

      if (existingAgent) {
        res.status(400).json({
          error: {
            code: 'EMAIL_TAKEN',
            message: 'Email is already taken by another agent',
            timestamp: new Date().toISOString()
          }
        });
        return;
      }
    }

    // Update agent (only allow certain fields for self-update)
    const updatedAgent = await prisma.agent.update({
      where: { id: req.user.id },
      data: {
        ...(name && { name }),
        ...(email && { email }),
        ...(skills && { skills })
      }
    });

    res.status(200).json({
      success: true,
      data: {
        id: updatedAgent.id,
        name: updatedAgent.name,
        email: updatedAgent.email,
        role: updatedAgent.role,
        skills: updatedAgent.skills,
        updatedAt: updatedAgent.updatedAt
      },
      message: 'Profile updated successfully'
    });
  } catch (error) {
    console.error('Update agent profile error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to update agent profile',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * PUT /api/agents/status
 * Update agent online status
 */
router.put('/status', authenticateToken, requireAgent, async (req: Request, res: Response): Promise<void> => {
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

    const { isOnline } = req.body;

    if (typeof isOnline !== 'boolean') {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'isOnline must be a boolean',
          timestamp: new Date().toISOString()
        }
      });
      return;
    }

    // Update database
    const updatedAgent = await prisma.agent.update({
      where: { id: req.user.id },
      data: { isOnline }
    });

    // Update Redis status
    await redisManager.setAgentStatus(req.user.id, {
      isOnline,
      currentLoad: 0 // Reset load when changing status
    });

    res.status(200).json({
      success: true,
      data: {
        id: updatedAgent.id,
        isOnline: updatedAgent.isOnline
      },
      message: `Agent status updated to ${isOnline ? 'online' : 'offline'}`
    });
  } catch (error) {
    console.error('Update agent status error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to update agent status',
        timestamp: new Date().toISOString()
      }
    });
  }
});

/**
 * GET /api/agents
 * Get all agents (supervisor/admin only)
 */
router.get('/', 
  authenticateToken, 
  requireRole([AgentRole.SUPERVISOR, AgentRole.ADMIN]),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { page = 1, limit = 10, role, isOnline } = req.query;

      const skip = (Number(page) - 1) * Number(limit);
      const take = Number(limit);

      const where: any = {};
      if (role && typeof role === 'string') {
        where.role = role as AgentRole;
      }
      if (isOnline !== undefined) {
        where.isOnline = isOnline === 'true';
      }

      const [agents, total] = await Promise.all([
        prisma.agent.findMany({
          where,
          skip,
          take,
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isOnline: true,
            skills: true,
            createdAt: true,
            _count: {
              select: {
                conversations: {
                  where: { status: 'ACTIVE' }
                }
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.agent.count({ where })
      ]);

      // Get agent statuses from Redis
      const agentsWithStatus = await Promise.all(
        agents.map(async (agent) => {
          const status = await redisManager.getAgentStatus(agent.id);
          return {
            ...agent,
            currentLoad: status?.currentLoad || 0,
            lastSeen: status?.lastSeen
          };
        })
      );

      res.status(200).json({
        success: true,
        data: {
          agents: agentsWithStatus,
          pagination: {
            page: Number(page),
            limit: Number(limit),
            total,
            totalPages: Math.ceil(total / Number(limit))
          }
        }
      });
    } catch (error) {
      console.error('Get agents error:', error);
      res.status(500).json({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to get agents',
          timestamp: new Date().toISOString()
        }
      });
    }
  }
);

/**
 * PUT /api/agents/:id/role
 * Update agent role (admin only)
 */
router.put('/:id/role', 
  authenticateToken, 
  requireRole([AgentRole.ADMIN]),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { role } = req.body;

      if (!Object.values(AgentRole).includes(role)) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid role. Must be one of: AGENT, SUPERVISOR, ADMIN',
            timestamp: new Date().toISOString()
          }
        });
        return;
      }

      const updatedAgent = await prisma.agent.update({
        where: { id },
        data: { role },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          updatedAt: true
        }
      });

      res.status(200).json({
        success: true,
        data: updatedAgent,
        message: 'Agent role updated successfully'
      });
    } catch (error) {
      console.error('Update agent role error:', error);
      if (error instanceof Error && error.message.includes('Record to update not found')) {
        res.status(404).json({
          error: {
            code: 'AGENT_NOT_FOUND',
            message: 'Agent not found',
            timestamp: new Date().toISOString()
          }
        });
      } else {
        res.status(500).json({
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Failed to update agent role',
            timestamp: new Date().toISOString()
          }
        });
      }
    }
  }
);

/**
 * PUT /api/agents/:id/password
 * Update agent password (self or admin)
 */
router.put('/:id/password', 
  authenticateToken, 
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { currentPassword, newPassword } = req.body;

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

      // Check if user is updating their own password or is admin
      const isOwnPassword = req.user.id === id;
      const isAdmin = req.user.role === AgentRole.ADMIN;

      if (!isOwnPassword && !isAdmin) {
        res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'You can only update your own password or must be admin',
            timestamp: new Date().toISOString()
          }
        });
        return;
      }

      if (!newPassword || newPassword.length < 6) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'New password must be at least 6 characters long',
            timestamp: new Date().toISOString()
          }
        });
        return;
      }

      // If updating own password, verify current password
      if (isOwnPassword && !isAdmin) {
        if (!currentPassword) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Current password is required',
              timestamp: new Date().toISOString()
            }
          });
          return;
        }

        const agent = await prisma.agent.findUnique({
          where: { id },
          select: { password: true }
        });

        if (!agent) {
          res.status(404).json({
            error: {
              code: 'AGENT_NOT_FOUND',
              message: 'Agent not found',
              timestamp: new Date().toISOString()
            }
          });
          return;
        }

        const isValidPassword = await bcrypt.compare(currentPassword, agent.password);
        if (!isValidPassword) {
          res.status(400).json({
            error: {
              code: 'INVALID_PASSWORD',
              message: 'Current password is incorrect',
              timestamp: new Date().toISOString()
            }
          });
          return;
        }
      }

      // Hash new password
      const hashedPassword = await bcrypt.hash(newPassword, 12);

      // Update password
      await prisma.agent.update({
        where: { id },
        data: { password: hashedPassword }
      });

      res.status(200).json({
        success: true,
        message: 'Password updated successfully'
      });
    } catch (error) {
      console.error('Update agent password error:', error);
      res.status(500).json({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Failed to update password',
          timestamp: new Date().toISOString()
        }
      });
    }
  }
);

export default router;