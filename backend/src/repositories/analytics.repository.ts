import prisma from '../config/database';
import {
  AnalyticsEvent,
  Interaction,
  PaginationOptions,
  PaginatedResult,
  DatabaseResult
} from '../types';
import {
  handleDatabaseOperation,
  calculatePagination,
  buildPaginatedResult
} from './base.repository';

export interface CreateAnalyticsEventRequest {
  type: string;
  customerId?: string;
  conversationId?: string;
  data: Record<string, any>;
}

export interface CreateInteractionRequest {
  customerId: string;
  type: string;
  data: Record<string, any>;
}

export interface AnalyticsRepository {
  // Analytics Events
  createEvent(data: CreateAnalyticsEventRequest): Promise<DatabaseResult<AnalyticsEvent>>;
  findEventById(id: string): Promise<DatabaseResult<AnalyticsEvent>>;
  findEventsByType(type: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<AnalyticsEvent>>>;
  findEventsByCustomer(customerId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<AnalyticsEvent>>>;
  findEventsByConversation(conversationId: string): Promise<DatabaseResult<AnalyticsEvent[]>>;
  findEventsByTimeRange(start: Date, end: Date, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<AnalyticsEvent>>>;
  
  // Customer Interactions
  createInteraction(data: CreateInteractionRequest): Promise<DatabaseResult<Interaction>>;
  findInteractionById(id: string): Promise<DatabaseResult<Interaction>>;
  findInteractionsByCustomer(customerId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Interaction>>>;
  findInteractionsByType(type: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Interaction>>>;
  
  // Analytics Queries
  getEventCounts(timeRange?: { start: Date; end: Date }): Promise<DatabaseResult<Record<string, number>>>;
  getCustomerActivitySummary(customerId: string, timeRange?: { start: Date; end: Date }): Promise<DatabaseResult<{
    totalEvents: number;
    totalInteractions: number;
    eventsByType: Record<string, number>;
    interactionsByType: Record<string, number>;
  }>>;
  
  // Cleanup operations
  deleteOldEvents(olderThan: Date): Promise<DatabaseResult<number>>;
  deleteOldInteractions(olderThan: Date): Promise<DatabaseResult<number>>;
}

export class AnalyticsRepositoryImpl implements AnalyticsRepository {
  // Analytics Events
  async createEvent(data: CreateAnalyticsEventRequest): Promise<DatabaseResult<AnalyticsEvent>> {
    return handleDatabaseOperation(async () => {
      const event = await prisma.analyticsEvent.create({
        data: {
          type: data.type,
          customerId: data.customerId,
          conversationId: data.conversationId,
          data: data.data
        }
      });
      
      return event as AnalyticsEvent;
    }, 'AnalyticsRepository.createEvent');
  }

  async findEventById(id: string): Promise<DatabaseResult<AnalyticsEvent>> {
    return handleDatabaseOperation(async () => {
      const event = await prisma.analyticsEvent.findUnique({
        where: { id }
      });
      
      if (!event) {
        throw new Error(`Analytics event with id ${id} not found`);
      }
      
      return event as AnalyticsEvent;
    }, 'AnalyticsRepository.findEventById');
  }

  async findEventsByType(type: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<AnalyticsEvent>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'timestamp', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [events, total] = await Promise.all([
        prisma.analyticsEvent.findMany({
          where: { type },
          skip,
          take,
          orderBy: { [sortBy]: sortOrder }
        }),
        prisma.analyticsEvent.count({ where: { type } })
      ]);
      
      return buildPaginatedResult(events as AnalyticsEvent[], total, page, limit);
    }, 'AnalyticsRepository.findEventsByType');
  }

  async findEventsByCustomer(customerId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<AnalyticsEvent>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'timestamp', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [events, total] = await Promise.all([
        prisma.analyticsEvent.findMany({
          where: { customerId },
          skip,
          take,
          orderBy: { [sortBy]: sortOrder }
        }),
        prisma.analyticsEvent.count({ where: { customerId } })
      ]);
      
      return buildPaginatedResult(events as AnalyticsEvent[], total, page, limit);
    }, 'AnalyticsRepository.findEventsByCustomer');
  }

  async findEventsByConversation(conversationId: string): Promise<DatabaseResult<AnalyticsEvent[]>> {
    return handleDatabaseOperation(async () => {
      const events = await prisma.analyticsEvent.findMany({
        where: { conversationId },
        orderBy: { timestamp: 'asc' }
      });
      
      return events as AnalyticsEvent[];
    }, 'AnalyticsRepository.findEventsByConversation');
  }

  async findEventsByTimeRange(start: Date, end: Date, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<AnalyticsEvent>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'timestamp', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [events, total] = await Promise.all([
        prisma.analyticsEvent.findMany({
          where: {
            timestamp: {
              gte: start,
              lte: end
            }
          },
          skip,
          take,
          orderBy: { [sortBy]: sortOrder }
        }),
        prisma.analyticsEvent.count({
          where: {
            timestamp: {
              gte: start,
              lte: end
            }
          }
        })
      ]);
      
      return buildPaginatedResult(events as AnalyticsEvent[], total, page, limit);
    }, 'AnalyticsRepository.findEventsByTimeRange');
  }

  // Customer Interactions
  async createInteraction(data: CreateInteractionRequest): Promise<DatabaseResult<Interaction>> {
    return handleDatabaseOperation(async () => {
      const interaction = await prisma.interaction.create({
        data: {
          customerId: data.customerId,
          type: data.type,
          data: data.data
        },
        include: {
          customer: true
        }
      });
      
      return interaction as Interaction;
    }, 'AnalyticsRepository.createInteraction');
  }

  async findInteractionById(id: string): Promise<DatabaseResult<Interaction>> {
    return handleDatabaseOperation(async () => {
      const interaction = await prisma.interaction.findUnique({
        where: { id },
        include: {
          customer: true
        }
      });
      
      if (!interaction) {
        throw new Error(`Interaction with id ${id} not found`);
      }
      
      return interaction as Interaction;
    }, 'AnalyticsRepository.findInteractionById');
  }

  async findInteractionsByCustomer(customerId: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Interaction>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'timestamp', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [interactions, total] = await Promise.all([
        prisma.interaction.findMany({
          where: { customerId },
          skip,
          take,
          orderBy: { [sortBy]: sortOrder },
          include: {
            customer: true
          }
        }),
        prisma.interaction.count({ where: { customerId } })
      ]);
      
      return buildPaginatedResult(interactions as Interaction[], total, page, limit);
    }, 'AnalyticsRepository.findInteractionsByCustomer');
  }

  async findInteractionsByType(type: string, options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Interaction>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'timestamp', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [interactions, total] = await Promise.all([
        prisma.interaction.findMany({
          where: { type },
          skip,
          take,
          orderBy: { [sortBy]: sortOrder },
          include: {
            customer: true
          }
        }),
        prisma.interaction.count({ where: { type } })
      ]);
      
      return buildPaginatedResult(interactions as Interaction[], total, page, limit);
    }, 'AnalyticsRepository.findInteractionsByType');
  }

  // Analytics Queries
  async getEventCounts(timeRange?: { start: Date; end: Date }): Promise<DatabaseResult<Record<string, number>>> {
    return handleDatabaseOperation(async () => {
      const whereClause = timeRange ? {
        timestamp: {
          gte: timeRange.start,
          lte: timeRange.end
        }
      } : {};
      
      const eventCounts = await prisma.analyticsEvent.groupBy({
        by: ['type'],
        where: whereClause,
        _count: { type: true }
      });
      
      const result: Record<string, number> = {};
      eventCounts.forEach(item => {
        result[item.type] = item._count.type;
      });
      
      return result;
    }, 'AnalyticsRepository.getEventCounts');
  }

  async getCustomerActivitySummary(customerId: string, timeRange?: { start: Date; end: Date }): Promise<DatabaseResult<{
    totalEvents: number;
    totalInteractions: number;
    eventsByType: Record<string, number>;
    interactionsByType: Record<string, number>;
  }>> {
    return handleDatabaseOperation(async () => {
      const whereClause = timeRange ? {
        timestamp: {
          gte: timeRange.start,
          lte: timeRange.end
        }
      } : {};
      
      const [
        totalEvents,
        totalInteractions,
        eventsByType,
        interactionsByType
      ] = await Promise.all([
        prisma.analyticsEvent.count({
          where: { customerId, ...whereClause }
        }),
        prisma.interaction.count({
          where: { customerId, ...whereClause }
        }),
        prisma.analyticsEvent.groupBy({
          by: ['type'],
          where: { customerId, ...whereClause },
          _count: { type: true }
        }),
        prisma.interaction.groupBy({
          by: ['type'],
          where: { customerId, ...whereClause },
          _count: { type: true }
        })
      ]);
      
      const eventsByTypeResult: Record<string, number> = {};
      eventsByType.forEach(item => {
        eventsByTypeResult[item.type] = item._count.type;
      });
      
      const interactionsByTypeResult: Record<string, number> = {};
      interactionsByType.forEach(item => {
        interactionsByTypeResult[item.type] = item._count.type;
      });
      
      return {
        totalEvents,
        totalInteractions,
        eventsByType: eventsByTypeResult,
        interactionsByType: interactionsByTypeResult
      };
    }, 'AnalyticsRepository.getCustomerActivitySummary');
  }

  // Cleanup operations
  async deleteOldEvents(olderThan: Date): Promise<DatabaseResult<number>> {
    return handleDatabaseOperation(async () => {
      const result = await prisma.analyticsEvent.deleteMany({
        where: {
          timestamp: {
            lt: olderThan
          }
        }
      });
      
      return result.count;
    }, 'AnalyticsRepository.deleteOldEvents');
  }

  async deleteOldInteractions(olderThan: Date): Promise<DatabaseResult<number>> {
    return handleDatabaseOperation(async () => {
      const result = await prisma.interaction.deleteMany({
        where: {
          timestamp: {
            lt: olderThan
          }
        }
      });
      
      return result.count;
    }, 'AnalyticsRepository.deleteOldInteractions');
  }
}

// Export singleton instance
export const analyticsRepository = new AnalyticsRepositoryImpl();