import prisma from '../config/database';
import {
  Message,
  SenderType,
  CreateMessageRequest,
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

export interface MessageRepository extends BaseRepository<Message, CreateMessageRequest, never> {
  findByConversationId(conversationId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Message>>>;
  findBySenderId(senderId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Message>>>;
  findBySenderType(senderType: SenderType, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Message>>>;
  findRecentMessages(conversationId: string, limit?: number): Promise<DatabaseResult<Message[]>>;
  searchMessages(query: string, conversationId?: string): Promise<DatabaseResult<Message[]>>;
  getMessageCount(conversationId: string): Promise<DatabaseResult<number>>;
  getLastMessage(conversationId: string): Promise<DatabaseResult<Message>>;
}

export class MessageRepositoryImpl implements MessageRepository {
  async create(data: CreateMessageRequest): Promise<DatabaseResult<Message>> {
    return handleDatabaseOperation(async () => {
      const message = await prisma.message.create({
        data: {
          conversationId: data.conversationId,
          senderId: data.senderId,
          senderType: data.senderType,
          content: data.content,
          metadata: data.metadata
        },
        include: {
          conversation: {
            include: {
              customer: true,
              agent: true
            }
          }
        }
      });
      
      return message as Message;
    }, 'MessageRepository.create');
  }

  async findById(id: string): Promise<DatabaseResult<Message>> {
    return handleDatabaseOperation(async () => {
      const message = await prisma.message.findUnique({
        where: { id },
        include: {
          conversation: {
            include: {
              customer: true,
              agent: true
            }
          }
        }
      });
      
      if (!message) {
        throw new Error(`Message with id ${id} not found`);
      }
      
      return message as Message;
    }, 'MessageRepository.findById');
  }

  async findAll(options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Message>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'timestamp', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [messages, total] = await Promise.all([
        prisma.message.findMany({
          skip,
          take,
          orderBy: { [sortBy]: sortOrder },
          include: {
            conversation: {
              include: {
                customer: true,
                agent: true
              }
            }
          }
        }),
        prisma.message.count()
      ]);
      
      return buildPaginatedResult(messages as Message[], total, page, limit);
    }, 'MessageRepository.findAll');
  }

  async findByConversationId(conversationId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Message>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 50, sortBy = 'timestamp', sortOrder = 'asc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [messages, total] = await Promise.all([
        prisma.message.findMany({
          where: { conversationId },
          skip,
          take,
          orderBy: { [sortBy]: sortOrder }
        }),
        prisma.message.count({ where: { conversationId } })
      ]);
      
      return buildPaginatedResult(messages as Message[], total, page, limit);
    }, 'MessageRepository.findByConversationId');
  }

  async findBySenderId(senderId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Message>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'timestamp', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [messages, total] = await Promise.all([
        prisma.message.findMany({
          where: { senderId },
          skip,
          take,
          orderBy: { [sortBy]: sortOrder },
          include: {
            conversation: {
              include: {
                customer: true,
                agent: true
              }
            }
          }
        }),
        prisma.message.count({ where: { senderId } })
      ]);
      
      return buildPaginatedResult(messages as Message[], total, page, limit);
    }, 'MessageRepository.findBySenderId');
  }

  async findBySenderType(senderType: SenderType, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Message>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'timestamp', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [messages, total] = await Promise.all([
        prisma.message.findMany({
          where: { senderType },
          skip,
          take,
          orderBy: { [sortBy]: sortOrder },
          include: {
            conversation: {
              include: {
                customer: true,
                agent: true
              }
            }
          }
        }),
        prisma.message.count({ where: { senderType } })
      ]);
      
      return buildPaginatedResult(messages as Message[], total, page, limit);
    }, 'MessageRepository.findBySenderType');
  }

  async findRecentMessages(conversationId: string, limit: number = 20): Promise<DatabaseResult<Message[]>> {
    return handleDatabaseOperation(async () => {
      const messages = await prisma.message.findMany({
        where: { conversationId },
        orderBy: { timestamp: 'desc' },
        take: limit
      });
      
      // Return in chronological order (oldest first)
      return messages.reverse() as Message[];
    }, 'MessageRepository.findRecentMessages');
  }

  async searchMessages(query: string, conversationId?: string): Promise<DatabaseResult<Message[]>> {
    return handleDatabaseOperation(async () => {
      const whereClause: any = {
        content: {
          contains: query,
          mode: 'insensitive'
        }
      };
      
      if (conversationId) {
        whereClause.conversationId = conversationId;
      }
      
      const messages = await prisma.message.findMany({
        where: whereClause,
        orderBy: { timestamp: 'desc' },
        take: 100, // Limit search results
        include: {
          conversation: {
            include: {
              customer: true,
              agent: true
            }
          }
        }
      });
      
      return messages as Message[];
    }, 'MessageRepository.searchMessages');
  }

  async getMessageCount(conversationId: string): Promise<DatabaseResult<number>> {
    return handleDatabaseOperation(async () => {
      const count = await prisma.message.count({
        where: { conversationId }
      });
      
      return count;
    }, 'MessageRepository.getMessageCount');
  }

  async getLastMessage(conversationId: string): Promise<DatabaseResult<Message>> {
    return handleDatabaseOperation(async () => {
      const message = await prisma.message.findFirst({
        where: { conversationId },
        orderBy: { timestamp: 'desc' }
      });
      
      if (!message) {
        throw new Error(`No messages found for conversation ${conversationId}`);
      }
      
      return message as Message;
    }, 'MessageRepository.getLastMessage');
  }

  // Messages are typically not updated, so this method throws an error
  async update(id: string, data: never): Promise<DatabaseResult<Message>> {
    return {
      success: false,
      error: 'Messages cannot be updated for audit trail purposes'
    };
  }

  async delete(id: string): Promise<DatabaseResult<boolean>> {
    return handleDatabaseOperation(async () => {
      await prisma.message.delete({
        where: { id }
      });
      
      return true;
    }, 'MessageRepository.delete');
  }

  async exists(id: string): Promise<boolean> {
    try {
      const message = await prisma.message.findUnique({
        where: { id },
        select: { id: true }
      });
      
      return !!message;
    } catch (error) {
      return false;
    }
  }

  async count(): Promise<number> {
    try {
      return await prisma.message.count();
    } catch (error) {
      return 0;
    }
  }
}

// Export singleton instance
export const messageRepository = new MessageRepositoryImpl();