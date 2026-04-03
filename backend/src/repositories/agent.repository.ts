import prisma from '../config/database';
import {
  Agent,
  AgentRole,
  CreateAgentRequest,
  UpdateAgentRequest,
  PaginationOptions,
  PaginatedResult,
  DatabaseResult
} from '../types';
import {
  BaseRepository,
  handleDatabaseOperation,
  calculatePagination,
  buildPaginatedResult
} from './base.repository';

export interface AgentRepository extends BaseRepository<Agent, CreateAgentRequest, UpdateAgentRequest> {
  findByEmail(email: string): Promise<DatabaseResult<Agent>>;
  findByRole(role: AgentRole): Promise<DatabaseResult<Agent[]>>;
  findOnlineAgents(): Promise<DatabaseResult<Agent[]>>;
  findBySkills(skills: string[]): Promise<DatabaseResult<Agent[]>>;
  setOnlineStatus(id: string, isOnline: boolean): Promise<DatabaseResult<Agent>>;
  getAgentWorkload(id: string): Promise<DatabaseResult<{ activeConversations: number }>>;
}

export class AgentRepositoryImpl implements AgentRepository {
  async create(data: CreateAgentRequest): Promise<DatabaseResult<Agent>> {
    return handleDatabaseOperation(async () => {
      const agent = await prisma.agent.create({
        data: {
          name: data.name,
          email: data.email,
          password: '', // This will be set by auth service
          role: data.role || AgentRole.AGENT,
          skills: data.skills || []
        }
      });
      
      return agent as Agent;
    }, 'AgentRepository.create');
  }

  async findById(id: string): Promise<DatabaseResult<Agent>> {
    return handleDatabaseOperation(async () => {
      const agent = await prisma.agent.findUnique({
        where: { id },
        include: {
          conversations: {
            where: {
              status: {
                in: ['ACTIVE', 'ESCALATED']
              }
            },
            orderBy: { startedAt: 'desc' }
          }
        }
      });
      
      if (!agent) {
        throw new Error(`Agent with id ${id} not found`);
      }
      
      return agent as Agent;
    }, 'AgentRepository.findById');
  }

  async findByEmail(email: string): Promise<DatabaseResult<Agent>> {
    return handleDatabaseOperation(async () => {
      const agent = await prisma.agent.findUnique({
        where: { email }
      });
      
      if (!agent) {
        throw new Error(`Agent with email ${email} not found`);
      }
      
      return agent as Agent;
    }, 'AgentRepository.findByEmail');
  }

  async findAll(options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Agent>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'createdAt', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [agents, total] = await Promise.all([
        prisma.agent.findMany({
          skip,
          take,
          orderBy: { [sortBy]: sortOrder }
        }),
        prisma.agent.count()
      ]);
      
      return buildPaginatedResult(agents as Agent[], total, page, limit);
    }, 'AgentRepository.findAll');
  }

  async findByRole(role: AgentRole): Promise<DatabaseResult<Agent[]>> {
    return handleDatabaseOperation(async () => {
      const agents = await prisma.agent.findMany({
        where: { role }
      });
      
      return agents as Agent[];
    }, 'AgentRepository.findByRole');
  }

  async findOnlineAgents(): Promise<DatabaseResult<Agent[]>> {
    return handleDatabaseOperation(async () => {
      const agents = await prisma.agent.findMany({
        where: { isOnline: true },
        include: {
          conversations: {
            where: {
              status: {
                in: ['ACTIVE', 'ESCALATED']
              }
            }
          }
        }
      });
      
      return agents as Agent[];
    }, 'AgentRepository.findOnlineAgents');
  }

  async findBySkills(skills: string[]): Promise<DatabaseResult<Agent[]>> {
    return handleDatabaseOperation(async () => {
      const agents = await prisma.agent.findMany({
        where: {
          skills: {
            hasSome: skills
          }
        }
      });
      
      return agents as Agent[];
    }, 'AgentRepository.findBySkills');
  }

  async update(id: string, data: UpdateAgentRequest): Promise<DatabaseResult<Agent>> {
    return handleDatabaseOperation(async () => {
      const agent = await prisma.agent.update({
        where: { id },
        data: {
          name: data.name,
          email: data.email,
          role: data.role,
          isOnline: data.isOnline,
          skills: data.skills
        }
      });
      
      return agent as Agent;
    }, 'AgentRepository.update');
  }

  async setOnlineStatus(id: string, isOnline: boolean): Promise<DatabaseResult<Agent>> {
    return handleDatabaseOperation(async () => {
      const agent = await prisma.agent.update({
        where: { id },
        data: { isOnline }
      });
      
      return agent as Agent;
    }, 'AgentRepository.setOnlineStatus');
  }

  async getAgentWorkload(id: string): Promise<DatabaseResult<{ activeConversations: number }>> {
    return handleDatabaseOperation(async () => {
      const activeConversations = await prisma.conversation.count({
        where: {
          agentId: id,
          status: {
            in: ['ACTIVE', 'ESCALATED']
          }
        }
      });
      
      return { activeConversations };
    }, 'AgentRepository.getAgentWorkload');
  }

  async delete(id: string): Promise<DatabaseResult<boolean>> {
    return handleDatabaseOperation(async () => {
      // First, check if agent has active conversations
      const activeConversations = await prisma.conversation.count({
        where: {
          agentId: id,
          status: {
            in: ['ACTIVE', 'ESCALATED']
          }
        }
      });
      
      if (activeConversations > 0) {
        throw new Error(`Cannot delete agent with ${activeConversations} active conversations`);
      }
      
      await prisma.agent.delete({
        where: { id }
      });
      
      return true;
    }, 'AgentRepository.delete');
  }

  async exists(id: string): Promise<boolean> {
    try {
      const agent = await prisma.agent.findUnique({
        where: { id },
        select: { id: true }
      });
      
      return !!agent;
    } catch (error) {
      return false;
    }
  }

  async count(): Promise<number> {
    try {
      return await prisma.agent.count();
    } catch (error) {
      return 0;
    }
  }
}

// Export singleton instance
export const agentRepository = new AgentRepositoryImpl();