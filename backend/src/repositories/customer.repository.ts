import prisma from '../config/database';
import {
  Customer,
  CustomerPreferences,
  CreateCustomerRequest,
  UpdateCustomerRequest,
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

export interface CustomerRepository extends BaseRepository<Customer, CreateCustomerRequest, UpdateCustomerRequest> {
  findByEmail(email: string): Promise<DatabaseResult<Customer>>;
  findByTags(tags: string[]): Promise<DatabaseResult<Customer[]>>;
  updatePreferences(customerId: string, preferences: Partial<CustomerPreferences>): Promise<DatabaseResult<CustomerPreferences>>;
  getPreferences(customerId: string): Promise<DatabaseResult<CustomerPreferences>>;
  updateRiskScore(customerId: string, riskScore: number): Promise<DatabaseResult<Customer>>;
  findHighRiskCustomers(threshold?: number): Promise<DatabaseResult<Customer[]>>;
}

export class CustomerRepositoryImpl implements CustomerRepository {
  async create(data: CreateCustomerRequest): Promise<DatabaseResult<Customer>> {
    return handleDatabaseOperation(async () => {
      const customer = await prisma.customer.create({
        data: {
          name: data.name,
          email: data.email,
          password: '', // This will be set by auth service
          phone: data.phone,
          tags: data.tags || [],
          preferences: data.preferences ? {
            create: {
              language: data.preferences.language || 'en',
              timezone: data.preferences.timezone || 'UTC',
              communicationChannel: data.preferences.communicationChannel || 'chat',
              notifications: data.preferences.notifications ?? true
            }
          } : undefined
        },
        include: {
          preferences: true
        }
      });
      
      return customer as Customer;
    }, 'CustomerRepository.create');
  }

  async findById(id: string): Promise<DatabaseResult<Customer>> {
    return handleDatabaseOperation(async () => {
      const customer = await prisma.customer.findUnique({
        where: { id },
        include: {
          preferences: true,
          conversations: {
            orderBy: { startedAt: 'desc' },
            take: 5 // Include last 5 conversations
          }
        }
      });
      
      if (!customer) {
        throw new Error(`Customer with id ${id} not found`);
      }
      
      return customer as Customer;
    }, 'CustomerRepository.findById');
  }

  async findByEmail(email: string): Promise<DatabaseResult<Customer>> {
    return handleDatabaseOperation(async () => {
      const customer = await prisma.customer.findUnique({
        where: { email },
        include: {
          preferences: true
        }
      });
      
      if (!customer) {
        throw new Error(`Customer with email ${email} not found`);
      }
      
      return customer as Customer;
    }, 'CustomerRepository.findByEmail');
  }

  async findAll(options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<Customer>>> {
    return handleDatabaseOperation(async () => {
      const { page = 1, limit = 10, sortBy = 'createdAt', sortOrder = 'desc' } = options || {};
      const { skip, take } = calculatePagination(page, limit);
      
      const [customers, total] = await Promise.all([
        prisma.customer.findMany({
          skip,
          take,
          orderBy: { [sortBy]: sortOrder },
          include: {
            preferences: true
          }
        }),
        prisma.customer.count()
      ]);
      
      return buildPaginatedResult(customers as Customer[], total, page, limit);
    }, 'CustomerRepository.findAll');
  }

  async findByTags(tags: string[]): Promise<DatabaseResult<Customer[]>> {
    return handleDatabaseOperation(async () => {
      const customers = await prisma.customer.findMany({
        where: {
          tags: {
            hasSome: tags
          }
        },
        include: {
          preferences: true
        }
      });
      
      return customers as Customer[];
    }, 'CustomerRepository.findByTags');
  }

  async update(id: string, data: UpdateCustomerRequest): Promise<DatabaseResult<Customer>> {
    return handleDatabaseOperation(async () => {
      const customer = await prisma.customer.update({
        where: { id },
        data: {
          name: data.name,
          email: data.email,
          phone: data.phone,
          tags: data.tags,
          riskScore: data.riskScore
        },
        include: {
          preferences: true
        }
      });
      
      return customer as Customer;
    }, 'CustomerRepository.update');
  }

  async updatePreferences(customerId: string, preferences: Partial<CustomerPreferences>): Promise<DatabaseResult<CustomerPreferences>> {
    return handleDatabaseOperation(async () => {
      const updatedPreferences = await prisma.customerPreferences.upsert({
        where: { customerId },
        update: preferences,
        create: {
          customerId,
          language: preferences.language || 'en',
          timezone: preferences.timezone || 'UTC',
          communicationChannel: preferences.communicationChannel || 'chat',
          notifications: preferences.notifications ?? true
        }
      });
      
      return updatedPreferences as CustomerPreferences;
    }, 'CustomerRepository.updatePreferences');
  }

  async getPreferences(customerId: string): Promise<DatabaseResult<CustomerPreferences>> {
    return handleDatabaseOperation(async () => {
      const preferences = await prisma.customerPreferences.findUnique({
        where: { customerId }
      });
      
      if (!preferences) {
        throw new Error(`Preferences for customer ${customerId} not found`);
      }
      
      return preferences as CustomerPreferences;
    }, 'CustomerRepository.getPreferences');
  }

  async updateRiskScore(customerId: string, riskScore: number): Promise<DatabaseResult<Customer>> {
    return handleDatabaseOperation(async () => {
      const customer = await prisma.customer.update({
        where: { id: customerId },
        data: { riskScore },
        include: {
          preferences: true
        }
      });
      
      return customer as Customer;
    }, 'CustomerRepository.updateRiskScore');
  }

  async findHighRiskCustomers(threshold: number = 0.7): Promise<DatabaseResult<Customer[]>> {
    return handleDatabaseOperation(async () => {
      const customers = await prisma.customer.findMany({
        where: {
          riskScore: {
            gte: threshold
          }
        },
        include: {
          preferences: true
        },
        orderBy: {
          riskScore: 'desc'
        }
      });
      
      return customers as Customer[];
    }, 'CustomerRepository.findHighRiskCustomers');
  }

  async delete(id: string): Promise<DatabaseResult<boolean>> {
    return handleDatabaseOperation(async () => {
      await prisma.customer.delete({
        where: { id }
      });
      
      return true;
    }, 'CustomerRepository.delete');
  }

  async exists(id: string): Promise<boolean> {
    try {
      const customer = await prisma.customer.findUnique({
        where: { id },
        select: { id: true }
      });
      
      return !!customer;
    } catch (error) {
      return false;
    }
  }

  async count(): Promise<number> {
    try {
      return await prisma.customer.count();
    } catch (error) {
      return 0;
    }
  }
}

// Export singleton instance
export const customerRepository = new CustomerRepositoryImpl();