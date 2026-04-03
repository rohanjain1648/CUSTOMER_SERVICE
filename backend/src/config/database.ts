import { PrismaClient } from '@prisma/client';

declare global {
  var __prisma: PrismaClient | undefined;
}

// Database configuration with connection pooling and error handling
const createPrismaClient = () => {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' 
      ? ['query', 'error', 'warn', 'info'] 
      : ['error', 'warn'],
    errorFormat: 'pretty',
    datasources: {
      db: {
        url: process.env.DATABASE_URL,
      },
    },
  });
};

// Prevent multiple instances of Prisma Client in development
const prisma = globalThis.__prisma || createPrismaClient();

if (process.env.NODE_ENV === 'development') {
  globalThis.__prisma = prisma;
}

// Database connection pool configuration
// Note: beforeExit event is not available in current Prisma version
// Using process events instead for cleanup

export default prisma;

// Database connection test with retry logic
export const testDatabaseConnection = async (retries: number = 3): Promise<boolean> => {
  for (let i = 0; i < retries; i++) {
    try {
      await prisma.$connect();
      
      // Test with a simple query
      await prisma.$queryRaw`SELECT 1`;
      
      console.log('✅ Database connected successfully');
      return true;
    } catch (error) {
      console.error(`❌ Database connection attempt ${i + 1} failed:`, error);
      
      if (i === retries - 1) {
        console.error('❌ All database connection attempts failed');
        return false;
      }
      
      // Wait before retry (exponential backoff)
      await new Promise(resolve => setTimeout(resolve, Math.pow(2, i) * 1000));
    }
  }
  
  return false;
};

// Database health check
export const checkDatabaseHealth = async (): Promise<{
  connected: boolean;
  latency?: number;
  error?: string;
}> => {
  const startTime = Date.now();
  
  try {
    await prisma.$queryRaw`SELECT 1`;
    const latency = Date.now() - startTime;
    
    return {
      connected: true,
      latency
    };
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
};

// Database migration status check
export const checkMigrationStatus = async (): Promise<{
  applied: boolean;
  pending: string[];
  error?: string;
}> => {
  try {
    // This would typically check migration status
    // For now, we'll just verify the schema exists
    await prisma.customer.findFirst();
    
    return {
      applied: true,
      pending: []
    };
  } catch (error) {
    return {
      applied: false,
      pending: ['init'],
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
};

// Transaction helper with retry logic
export const withTransaction = async <T>(
  operation: (tx: any) => Promise<T>,
  maxRetries: number = 3
): Promise<T> => {
  let lastError: Error;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await prisma.$transaction(operation, {
        maxWait: 5000, // 5 seconds
        timeout: 10000, // 10 seconds
      });
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Transaction failed');
      
      // Check if error is retryable (connection issues, deadlocks, etc.)
      const isRetryable = lastError.message.includes('connection') ||
                         lastError.message.includes('timeout') ||
                         lastError.message.includes('deadlock');
      
      if (!isRetryable || attempt === maxRetries) {
        throw lastError;
      }
      
      // Wait before retry with exponential backoff
      const delay = Math.min(1000 * Math.pow(2, attempt - 1), 5000);
      await new Promise(resolve => setTimeout(resolve, delay));
      
      console.warn(`Transaction attempt ${attempt} failed, retrying in ${delay}ms...`);
    }
  }
  
  throw lastError!;
};

// Graceful shutdown with connection cleanup
export const disconnectDatabase = async (): Promise<void> => {
  try {
    await prisma.$disconnect();
    console.log('🔌 Database disconnected gracefully');
  } catch (error) {
    console.error('❌ Error during database disconnection:', error);
    throw error;
  }
};

// Database metrics for monitoring
export const getDatabaseMetrics = async (): Promise<{
  totalConnections?: number;
  activeConnections?: number;
  idleConnections?: number;
  error?: string;
}> => {
  try {
    // This would typically query database connection stats
    // PostgreSQL specific query for connection info
    const result = await prisma.$queryRaw<Array<{ count: number }>>`
      SELECT count(*) as count FROM pg_stat_activity WHERE state = 'active'
    `;
    
    return {
      activeConnections: Number(result[0]?.count || 0)
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Failed to get metrics'
    };
  }
};