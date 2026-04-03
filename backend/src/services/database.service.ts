import {
  testDatabaseConnection,
  checkDatabaseHealth,
  checkMigrationStatus,
  withTransaction,
  getDatabaseMetrics
} from '../config/database';
import {
  customerRepository,
  agentRepository,
  conversationRepository,
  messageRepository,
  analyticsRepository
} from '../repositories';

export interface DatabaseHealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  details: {
    connection: boolean;
    latency?: number;
    migrations: boolean;
    repositories: Record<string, boolean>;
    metrics?: {
      activeConnections?: number;
      totalConnections?: number;
    };
  };
  timestamp: Date;
}

export class DatabaseService {
  private static instance: DatabaseService;
  private healthCheckInterval?: NodeJS.Timeout;
  private lastHealthCheck?: DatabaseHealthStatus;

  private constructor() {}

  public static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService();
    }
    return DatabaseService.instance;
  }

  /**
   * Initialize database service with health monitoring
   */
  async initialize(): Promise<boolean> {
    try {
      console.log('🔄 Initializing database service...');
      
      // Test initial connection
      const connected = await testDatabaseConnection();
      if (!connected) {
        throw new Error('Failed to establish database connection');
      }

      // Check migration status
      const migrationStatus = await checkMigrationStatus();
      if (!migrationStatus.applied) {
        console.warn('⚠️ Database migrations not applied. Pending:', migrationStatus.pending);
      }

      // Start health monitoring
      this.startHealthMonitoring();

      console.log('✅ Database service initialized successfully');
      return true;
    } catch (error) {
      console.error('❌ Database service initialization failed:', error);
      return false;
    }
  }

  /**
   * Get comprehensive database health status
   */
  async getHealthStatus(): Promise<DatabaseHealthStatus> {
    const timestamp = new Date();
    
    try {
      // Check database connection and latency
      const healthCheck = await checkDatabaseHealth();
      
      // Check migration status
      const migrationStatus = await checkMigrationStatus();
      
      // Test repository connections
      const repositoryTests = await this.testRepositories();
      
      // Get database metrics
      const metrics = await getDatabaseMetrics();
      
      // Determine overall status
      let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
      
      if (!healthCheck.connected || !migrationStatus.applied) {
        status = 'unhealthy';
      } else if (healthCheck.latency && healthCheck.latency > 1000) {
        status = 'degraded';
      } else if (Object.values(repositoryTests).some(test => !test)) {
        status = 'degraded';
      }

      const healthStatus: DatabaseHealthStatus = {
        status,
        details: {
          connection: healthCheck.connected,
          latency: healthCheck.latency,
          migrations: migrationStatus.applied,
          repositories: repositoryTests,
          metrics: {
            activeConnections: metrics.activeConnections,
            totalConnections: metrics.totalConnections
          }
        },
        timestamp
      };

      this.lastHealthCheck = healthStatus;
      return healthStatus;
    } catch (error) {
      const healthStatus: DatabaseHealthStatus = {
        status: 'unhealthy',
        details: {
          connection: false,
          migrations: false,
          repositories: {}
        },
        timestamp
      };

      this.lastHealthCheck = healthStatus;
      return healthStatus;
    }
  }

  /**
   * Get cached health status (faster, but may be stale)
   */
  getCachedHealthStatus(): DatabaseHealthStatus | null {
    return this.lastHealthCheck || null;
  }

  /**
   * Test all repository connections
   */
  private async testRepositories(): Promise<Record<string, boolean>> {
    const tests = {
      customer: false,
      agent: false,
      conversation: false,
      message: false,
      analytics: false
    };

    try {
      // Test customer repository
      await customerRepository.count();
      tests.customer = true;
    } catch (error) {
      console.warn('Customer repository test failed:', error);
    }

    try {
      // Test agent repository
      await agentRepository.count();
      tests.agent = true;
    } catch (error) {
      console.warn('Agent repository test failed:', error);
    }

    try {
      // Test conversation repository
      await conversationRepository.count();
      tests.conversation = true;
    } catch (error) {
      console.warn('Conversation repository test failed:', error);
    }

    try {
      // Test message repository
      await messageRepository.count();
      tests.message = true;
    } catch (error) {
      console.warn('Message repository test failed:', error);
    }

    try {
      // Test analytics repository (using a simple operation)
      const result = await analyticsRepository.getEventCounts();
      tests.analytics = result.success;
    } catch (error) {
      console.warn('Analytics repository test failed:', error);
    }

    return tests;
  }

  /**
   * Start periodic health monitoring
   */
  private startHealthMonitoring(): void {
    // Check health every 30 seconds
    this.healthCheckInterval = setInterval(async () => {
      try {
        await this.getHealthStatus();
      } catch (error) {
        console.error('Health check failed:', error);
      }
    }, 30000);

    console.log('🔄 Database health monitoring started');
  }

  /**
   * Stop health monitoring
   */
  stopHealthMonitoring(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = undefined;
      console.log('⏹️ Database health monitoring stopped');
    }
  }

  /**
   * Execute operation within a transaction with retry logic
   */
  async executeInTransaction<T>(
    operation: (repositories: {
      customer: typeof customerRepository;
      agent: typeof agentRepository;
      conversation: typeof conversationRepository;
      message: typeof messageRepository;
      analytics: typeof analyticsRepository;
    }) => Promise<T>
  ): Promise<T> {
    return withTransaction(async (tx) => {
      // Note: In a real implementation, you'd pass transaction-aware repository instances
      // For now, we'll use the regular repositories
      return operation({
        customer: customerRepository,
        agent: agentRepository,
        conversation: conversationRepository,
        message: messageRepository,
        analytics: analyticsRepository
      });
    });
  }

  /**
   * Cleanup and shutdown
   */
  async shutdown(): Promise<void> {
    console.log('🔄 Shutting down database service...');
    
    this.stopHealthMonitoring();
    
    // Additional cleanup can be added here
    
    console.log('✅ Database service shutdown complete');
  }
}

// Export singleton instance
export const databaseService = DatabaseService.getInstance();