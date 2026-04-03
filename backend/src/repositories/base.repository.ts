import { PaginationOptions, PaginatedResult, DatabaseResult } from '../types';

// Base repository interface that all entity repositories will implement
export interface BaseRepository<T, CreateRequest, UpdateRequest> {
  // Basic CRUD operations
  create(data: CreateRequest): Promise<DatabaseResult<T>>;
  findById(id: string): Promise<DatabaseResult<T>>;
  findAll(options?: PaginationOptions): Promise<DatabaseResult<PaginatedResult<T>>>;
  update(id: string, data: UpdateRequest): Promise<DatabaseResult<T>>;
  delete(id: string): Promise<DatabaseResult<boolean>>;
  
  // Utility methods
  exists(id: string): Promise<boolean>;
  count(): Promise<number>;
}

// Error handling utility for repositories
export class RepositoryError extends Error {
  constructor(
    message: string,
    public code: string,
    public originalError?: any
  ) {
    super(message);
    this.name = 'RepositoryError';
  }
}

// Helper function to handle database operations with error catching
export async function handleDatabaseOperation<T>(
  operation: () => Promise<T>,
  errorContext: string
): Promise<DatabaseResult<T>> {
  try {
    const result = await operation();
    return {
      success: true,
      data: result
    };
  } catch (error) {
    console.error(`Database operation failed in ${errorContext}:`, error);
    
    let errorMessage = 'Database operation failed';
    if (error instanceof Error) {
      errorMessage = error.message;
    }
    
    return {
      success: false,
      error: errorMessage
    };
  }
}

// Pagination helper
export function calculatePagination(
  page: number = 1,
  limit: number = 10
): { skip: number; take: number } {
  const normalizedPage = Math.max(1, page);
  const normalizedLimit = Math.min(Math.max(1, limit), 100); // Max 100 items per page
  
  return {
    skip: (normalizedPage - 1) * normalizedLimit,
    take: normalizedLimit
  };
}

// Build paginated result helper
export function buildPaginatedResult<T>(
  data: T[],
  total: number,
  page: number,
  limit: number
): PaginatedResult<T> {
  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit)
  };
}