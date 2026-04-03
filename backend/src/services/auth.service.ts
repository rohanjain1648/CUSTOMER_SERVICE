import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import redisManager from '../config/redis';
import { 
  AuthUser, 
  JWTPayload, 
  LoginRequest, 
  RegisterRequest, 
  AuthResponse, 
  SessionData,
  AgentRole 
} from '../types';

const prisma = new PrismaClient();

class AuthService {
  private readonly JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';
  private readonly JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';
  private readonly SESSION_EXPIRES_IN = 24 * 60 * 60; // 24 hours in seconds

  /**
   * Register a new user (customer or agent)
   */
  async register(data: RegisterRequest): Promise<AuthResponse> {
    try {
      const { name, email, password, phone, userType, role } = data;

      // Check if user already exists
      const existingUser = await this.findUserByEmail(email, userType);
      if (existingUser) {
        return {
          success: false,
          message: 'User with this email already exists'
        };
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 12);

      let user: any;

      if (userType === 'customer') {
        // Create customer
        user = await prisma.customer.create({
          data: {
            name,
            email,
            password: hashedPassword,
            phone,
            preferences: {
              create: {
                language: 'en',
                timezone: 'UTC',
                communicationChannel: 'chat',
                notifications: true
              }
            }
          },
          include: {
            preferences: true
          }
        });
      } else {
        // Create agent
        user = await prisma.agent.create({
          data: {
            name,
            email,
            password: hashedPassword,
            role: role || AgentRole.AGENT,
            skills: []
          }
        });
      }

      // Generate JWT token
      const token = this.generateToken({
        userId: user.id,
        email: user.email,
        type: userType,
        role: userType === 'agent' ? user.role : undefined
      });

      // Create session
      await this.createSession(user.id, {
        userId: user.id,
        email: user.email,
        type: userType,
        role: userType === 'agent' ? user.role : undefined,
        loginTime: new Date().toISOString(),
        lastActivity: new Date().toISOString()
      });

      const authUser: AuthUser = {
        id: user.id,
        email: user.email,
        name: user.name,
        type: userType,
        role: userType === 'agent' ? user.role : undefined
      };

      return {
        success: true,
        token,
        user: authUser,
        message: 'Registration successful'
      };

    } catch (error) {
      console.error('Registration error:', error);
      return {
        success: false,
        message: 'Registration failed'
      };
    }
  }

  /**
   * Login user
   */
  async login(data: LoginRequest): Promise<AuthResponse> {
    try {
      const { email, password, userType } = data;

      // Find user
      const user = await this.findUserByEmail(email, userType);
      if (!user) {
        return {
          success: false,
          message: 'Invalid credentials'
        };
      }

      // Verify password
      const isValidPassword = await bcrypt.compare(password, user.password);
      if (!isValidPassword) {
        return {
          success: false,
          message: 'Invalid credentials'
        };
      }

      // Update agent online status if applicable
      if (userType === 'agent') {
        await prisma.agent.update({
          where: { id: user.id },
          data: { isOnline: true }
        });

        // Update Redis agent status
        await redisManager.setAgentStatus(user.id, {
          isOnline: true,
          currentLoad: 0
        });
      }

      // Generate JWT token
      const token = this.generateToken({
        userId: user.id,
        email: user.email,
        type: userType,
        role: userType === 'agent' ? user.role : undefined
      });

      // Create session
      await this.createSession(user.id, {
        userId: user.id,
        email: user.email,
        type: userType,
        role: userType === 'agent' ? user.role : undefined,
        loginTime: new Date().toISOString(),
        lastActivity: new Date().toISOString()
      });

      const authUser: AuthUser = {
        id: user.id,
        email: user.email,
        name: user.name,
        type: userType,
        role: userType === 'agent' ? user.role : undefined
      };

      return {
        success: true,
        token,
        user: authUser,
        message: 'Login successful'
      };

    } catch (error) {
      console.error('Login error:', error);
      return {
        success: false,
        message: 'Login failed'
      };
    }
  }

  /**
   * Logout user
   */
  async logout(userId: string, userType: 'customer' | 'agent'): Promise<void> {
    try {
      // Update agent offline status if applicable
      if (userType === 'agent') {
        await prisma.agent.update({
          where: { id: userId },
          data: { isOnline: false }
        });

        // Update Redis agent status
        await redisManager.setAgentStatus(userId, {
          isOnline: false,
          currentLoad: 0
        });
      }

      // Delete session
      await this.deleteSession(userId);
    } catch (error) {
      console.error('Logout error:', error);
    }
  }

  /**
   * Verify JWT token
   */
  verifyToken(token: string): JWTPayload | null {
    try {
      const decoded = jwt.verify(token, this.JWT_SECRET) as JWTPayload;
      return decoded;
    } catch (error) {
      return null;
    }
  }

  /**
   * Generate JWT token
   */
  private generateToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): string {
    return jwt.sign(payload, this.JWT_SECRET, {
      expiresIn: this.JWT_EXPIRES_IN
    } as jwt.SignOptions);
  }

  /**
   * Find user by email
   */
  private async findUserByEmail(email: string, userType: 'customer' | 'agent'): Promise<any> {
    if (userType === 'customer') {
      return await prisma.customer.findUnique({
        where: { email }
      });
    } else {
      return await prisma.agent.findUnique({
        where: { email }
      });
    }
  }

  /**
   * Create session in Redis
   */
  private async createSession(userId: string, sessionData: SessionData): Promise<void> {
    await redisManager.setSession(userId, sessionData, this.SESSION_EXPIRES_IN);
  }

  /**
   * Get session from Redis
   */
  async getSession(userId: string): Promise<SessionData | null> {
    const session = await redisManager.getSession(userId);
    return session as SessionData | null;
  }

  /**
   * Update session activity
   */
  async updateSessionActivity(userId: string): Promise<void> {
    const session = await this.getSession(userId);
    if (session) {
      session.lastActivity = new Date().toISOString();
      await redisManager.setSession(userId, session, this.SESSION_EXPIRES_IN);
    }
  }

  /**
   * Delete session
   */
  private async deleteSession(userId: string): Promise<void> {
    await redisManager.deleteSession(userId);
  }

  /**
   * Get user profile
   */
  async getUserProfile(userId: string, userType: 'customer' | 'agent'): Promise<AuthUser | null> {
    try {
      let user: any;

      if (userType === 'customer') {
        user = await prisma.customer.findUnique({
          where: { id: userId },
          include: { preferences: true }
        });
      } else {
        user = await prisma.agent.findUnique({
          where: { id: userId }
        });
      }

      if (!user) return null;

      return {
        id: user.id,
        email: user.email,
        name: user.name,
        type: userType,
        role: userType === 'agent' ? user.role : undefined
      };
    } catch (error) {
      console.error('Get user profile error:', error);
      return null;
    }
  }

  /**
   * Check if user has required role
   */
  hasRole(userRole: AgentRole | undefined, requiredRoles: AgentRole[]): boolean {
    if (!userRole) return false;
    return requiredRoles.includes(userRole);
  }

  /**
   * Check if user has permission for resource
   */
  hasPermission(user: AuthUser, resource: string, action: string): boolean {
    // Basic permission logic - can be extended
    if (user.type === 'customer') {
      // Customers can only access their own resources
      return action === 'read' || action === 'update';
    }

    if (user.type === 'agent') {
      switch (user.role) {
        case AgentRole.ADMIN:
          return true; // Admins have all permissions
        case AgentRole.SUPERVISOR:
          return resource !== 'admin' && action !== 'delete';
        case AgentRole.AGENT:
          return resource === 'conversation' || resource === 'message' || resource === 'customer';
        default:
          return false;
      }
    }

    return false;
  }
}

export const authService = new AuthService();