import prisma from '../config/database';
import {
  Conversation,
  ConversationStatus,
  Channel,
  CreateConversationRequest,
  UpdateConversationRequest,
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

export interface ConversationRepository extends BaseRepository<Conversation, CreateConversationRequest, UpdateConversationRequest> {
  findByCustomerId(customerId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Conversation>>>;
  findByAgentId(agentId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Conversation>>>;
  findByStatus(status: ConversationStatus): Promise<DatabaseResult<Conversation[]>>;
  findActiveConversations(): Promise<DatabaseResult<Conversation[]>>;
  findByChannel(channel: Channel): Promise<DatabaseResult<Conversation[]>>;
  assignAgent(conversationId: string, agentId: string): Promise<DatabaseResult<Conversation>>;
  updateStatus(conversationId: string, status: ConversationStatus): Promise<DatabaseResult<Conversation>>;
  getConversationWithMessages(conversationId: string): Promise<DatabaseResult<Conversation>>;
  findUnassignedConversations(): Promise<DatabaseResult<Conversation[]>>;
  getConversationMetrics(timeRange?: { start: Date; end: Date }): Promise<DatabaseResult<{
    total: number;
    byStatus: Record<ConversationStatus, number>;
    byChannel: Record<Channel, number>;
    averageDuration: number;
  }>>;
}

export class ConversationRepositoryImpl implements ConversationRepository {
  async create(data: CreateConversationRequest): Promise<DatabaseResult<Conversation>> {
    return handleDatabaseOperation(async () => {
      const conversation = await prisma.conversation.create({
        data: {
          customerId: data.customerId,
          agentId: data.agentId,
          channel: data.channel || Channel.CHAT,
          metadata: data.metadata
        },
        include: {
          customer: true,
          agent: true
        }
      });
      
      return conversation as Conversation;
    }, 'ConversationRepository.create');
  }

  async findById(id: string): Promise<DatabaseResult<Conversation>> {
    return handleDatabaseOperation(async () => {
      const conversation = await prisma.conversation.findUnique({
        where: { id },
        include: {
          customer: true,
          agent: true,
          messages: {
            orderBy: { timestamp: 'asc' },
            take: 50 // Limit to last 50 messages for performance
          }
        }
      });
      
      if (!conversation) {
        throw new Error(`Conversation with id ${id} not found`);
      }
      
      return conversation as Conversation;
    }, 'ConversationRepository.findById');
  }

  async findAll(options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Conversation>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'startedAt', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [conversations, total] = await Promise.all([
        prisma.conversation.findMany({
          skip,
          take,
          orderBy: { [sortBy]: sortOrder },
          include: {
            customer: true,
            agent: true
          }
        }),
        prisma.conversation.count()
      ]);
      
      return buildPaginatedResult(conversations as Conversation[], total, page, limit);
    }, 'ConversationRepository.findAll');
  }

  async findByCustomerId(customerId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Conversation>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'startedAt', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [conversations, total] = await Promise.all([
        prisma.conversation.findMany({
          where: { customerId },
          skip,
          take,
          orderBy: { [sortBy]: sortOrder },
          include: {
            agent: true,
            messages: {
              orderBy: { timestamp: 'desc' },
              take: 1 // Include only the last message
            }
          }
        }),
        prisma.conversation.count({ where: { customerId } })
      ]);
      
      return buildPaginatedResult(conversations as Conversation[], total, page, limit);
    }, 'ConversationRepository.findByCustomerId');
  }

  async findByAgentId(agentId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Conversation>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'startedAt', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [conversations, total] = await Promise.all([
        prisma.conversation.findMany({
          where: { agentId },
          skip,
          take,
          orderBy: { [sortBy]: sortOrder },
          include: {
            customer: true,
            messages: {
              orderBy: { timestamp: 'desc' },
              take: 1 // Include only the last message
            }
          }
        }),
        prisma.conversation.count({ where: { agentId } })
      ]);
      
      return buildPaginatedResult(conversations as Conversation[], total, page, limit);
    }, 'ConversationRepository.findByAgentId');
  }

  async findByStatus(status: ConversationStatus): Promise<DatabaseResult<Conversation[]>> {
    return handleDatabaseOperation(async () => {
      const conversations = await prisma.conversation.findMany({
        where: { status },
        include: {
          customer: true,
          agent: true
        },
        orderBy: { startedAt: 'desc' }
      });
      
      return conversations as Conversation[];
    }, 'ConversationRepository.findByStatus');
  }

  async findActiveConversations(): Promise<DatabaseResult<Conversation[]>> {
    return handleDatabaseOperation(async () => {
      const conversations = await prisma.conversation.findMany({
        where: {
          status: {
            in: [ConversationStatus.ACTIVE, ConversationStatus.ESCALATED]
          }
        },
        include: {
          customer: true,
          agent: true,
          messages: {
            orderBy: { timestamp: 'desc' },
            take: 1
          }
        },
        orderBy: { startedAt: 'desc' }
      });
      
      return conversations as Conversation[];
    }, 'ConversationRepository.findActiveConversations');
  }

  async findByChannel(channel: Channel): Promise<DatabaseResult<Conversation[]>> {
    return handleDatabaseOperation(async () => {
      const conversations = await prisma.conversation.findMany({
        where: { channel },
        include: {
          customer: true,
          agent: true
        },
        orderBy: { startedAt: 'desc' }
      });
      
      return conversations as Conversation[];
    }, 'ConversationRepository.findByChannel');
  }

  async findUnassignedConversations(): Promise<DatabaseResult<Conversation[]>> {
    return handleDatabaseOperation(async () => {
      const conversations = await prisma.conversation.findMany({
        where: {
          agentId: null,
          status: ConversationStatus.ACTIVE
        },
        include: {
          customer: true,
          messages: {
            orderBy: { timestamp: 'desc' },
            take: 1
          }
        },
        orderBy: { startedAt: 'asc' } // Oldest first for fair assignment
      });
      
      return conversations as Conversation[];
    }, 'ConversationRepository.findUnassignedConversations');
  }

  async update(id: string, data: UpdateConversationRequest): Promise<DatabaseResult<Conversation>> {
    return handleDatabaseOperation(async () => {
      const conversation = await prisma.conversation.update({
        where: { id },
        data: {
          status: data.status,
          agentId: data.agentId,
          endedAt: data.endedAt,
          metadata: data.metadata
        },
        include: {
          customer: true,
          agent: true
        }
      });
      
      return conversation as Conversation;
    }, 'ConversationRepository.update');
  }

  async assignAgent(conversationId: string, agentId: string): Promise<DatabaseResult<Conversation>> {
    return handleDatabaseOperation(async () => {
      const conversation = await prisma.conversation.update({
        where: { id: conversationId },
        data: { agentId },
        include: {
          customer: true,
          agent: true
        }
      });
      
      return conversation as Conversation;
    }, 'ConversationRepository.assignAgent');
  }

  async updateStatus(conversationId: string, status: ConversationStatus): Promise<DatabaseResult<Conversation>> {
    return handleDatabaseOperation(async () => {
      const updateData: any = { status };
      
      // Set endedAt when conversation is resolved or closed
      if (status === ConversationStatus.RESOLVED || status === ConversationStatus.CLOSED) {
        updateData.endedAt = new Date();
      }
      
      const conversation = await prisma.conversation.update({
        where: { id: conversationId },
        data: updateData,
        include: {
          customer: true,
          agent: true
        }
      });
      
      return conversation as Conversation;
    }, 'ConversationRepository.updateStatus');
  }

  async getConversationWithMessages(conversationId: string): Promise<DatabaseResult<Conversation>> {
    return handleDatabaseOperation(async () => {
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: {
          customer: true,
          agent: true,
          messages: {
            orderBy: { timestamp: 'asc' }
          }
        }
      });
      
      if (!conversation) {
        throw new Error(`Conversation with id ${conversationId} not found`);
      }
      
      return conversation as Conversation;
    }, 'ConversationRepository.getConversationWithMessages');
  }

  async getConversationMetrics(timeRange?: { start: Date; end: Date }): Promise<DatabaseResult<{
    total: number;
    byStatus: Record<ConversationStatus, number>;
    byChannel: Record<Channel, number>;
    averageDuration: number;
  }>> {
    return handleDatabaseOperation(async () => {
      const whereClause = timeRange ? {
        startedAt: {
          gte: timeRange.start,
          lte: timeRange.end
        }
      } : {};
      
      const [total, statusCounts, channelCounts, resolvedConversations] = await Promise.all([
        prisma.conversation.count({ where: whereClause }),
        prisma.conversation.groupBy({
          by: ['status'],
          where: whereClause,
          _count: { status: true }
        }),
        prisma.conversation.groupBy({
          by: ['channel'],
          where: whereClause,
          _count: { channel: true }
        }),
        prisma.conversation.findMany({
          where: {
            ...whereClause,
            endedAt: { not: null }
          },
          select: {
            startedAt: true,
            endedAt: true
          }
        })
      ]);
      
      // Calculate average duration
      const totalDuration = resolvedConversations.reduce((sum, conv) => {
        if (conv.endedAt) {
          return sum + (conv.endedAt.getTime() - conv.startedAt.getTime());
        }
        return sum;
      }, 0);
      
      const averageDuration = resolvedConversations.length > 0 
        ? totalDuration / resolvedConversations.length 
        : 0;
      
      // Build status counts object
      const byStatus = Object.values(ConversationStatus).reduce((acc, status) => {
        acc[status] = 0;
        return acc;
      }, {} as Record<ConversationStatus, number>);
      
      statusCounts.forEach(item => {
        byStatus[item.status as ConversationStatus] = item._count.status;
      });
      
      // Build channel counts object
      const byChannel = Object.values(Channel).reduce((acc, channel) => {
        acc[channel] = 0;
        return acc;
      }, {} as Record<Channel, number>);
      
      channelCounts.forEach(item => {
        byChannel[item.channel as Channel] = item._count.channel;
      });
      
      return {
        total,
        byStatus,
        byChannel,
        averageDuration
      };
    }, 'ConversationRepository.getConversationMetrics');
  }

  async delete(id: string): Promise<DatabaseResult<boolean>> {
    return handleDatabaseOperation(async () => {
      await prisma.conversation.delete({
        where: { id }
      });
      
      return true;
    }, 'ConversationRepository.delete');
  }

  async exists(id: string): Promise<boolean> {
    try {
      const conversation = await prisma.conversation.findUnique({
        where: { id },
        select: { id: true }
      });
      
      return !!conversation;
    } catch (error) {
      return false;
    }
  }

  async count(): Promise<number> {
    try {
      return await prisma.conversation.count();
    } catch (error) {
      return 0;
    }
  }
}

// Export singleton instance
export const conversationRepository = new ConversationRepositoryImpl();