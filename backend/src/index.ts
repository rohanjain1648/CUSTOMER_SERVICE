import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import { databaseService } from './services/database.service';
import redisManager from './config/redis';
import testRoutes from './routes/test.routes';
import authRoutes from './routes/auth.routes';
import customerRoutes from './routes/customer.routes';
import agentRoutes from './routes/agent.routes';
import chatRoutes from './routes/chat.routes';
import { ChatService } from './services/chat.service';
import { sentimentService } from './services/sentiment.service';

// Load environment variables
dotenv.config();

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || "http://localhost:3000"
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/test', testRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/agents', agentRoutes);
app.use('/api/chat', chatRoutes);

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    const dbHealth = await databaseService.getHealthStatus();
    const redisHealth = await redisManager.ping();
    
    const overallStatus = dbHealth.status === 'healthy' && redisHealth === 'PONG' 
      ? 'healthy' 
      : dbHealth.status === 'unhealthy' 
        ? 'unhealthy' 
        : 'degraded';
    
    res.status(overallStatus === 'healthy' ? 200 : 503).json({
      status: overallStatus,
      timestamp: new Date().toISOString(),
      service: 'AI Customer Service Backend',
      components: {
        database: dbHealth,
        redis: {
          status: redisHealth === 'PONG' ? 'healthy' : 'unhealthy',
          response: redisHealth
        }
      }
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      service: 'AI Customer Service Backend',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Initialize chat service with Socket.io
const chatService = new ChatService(io);

// Error handling middleware
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(err.stack);
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Something went wrong!',
      timestamp: new Date().toISOString()
    }
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Route not found',
      timestamp: new Date().toISOString()
    }
  });
});

// Initialize connections and start server
async function startServer() {
  try {
    // Initialize database service
    const dbInitialized = await databaseService.initialize();
    if (!dbInitialized) {
      throw new Error('Database service initialization failed');
    }
    
    // Connect to Redis
    await redisManager.connect();

    // Initialize sentiment analysis model (non-blocking, falls back to rule-based)
    sentimentService.initialize().catch(err =>
      console.warn('Sentiment model init failed, using rule-based fallback:', err)
    );

    // Start server
    server.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📊 Health check: http://localhost:${PORT}/health`);
      console.log(`🌐 Frontend: http://localhost:3000`);
      console.log(`💾 Database: Connected with health monitoring`);
      console.log(`🔄 Redis: Connected with pub/sub support`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  
  try {
    await redisManager.disconnect();
    await databaseService.shutdown();
    process.exit(0);
  } catch (error) {
    console.error('Error during shutdown:', error);
    process.exit(1);
  }
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
  
  try {
    await redisManager.disconnect();
    await databaseService.shutdown();
    process.exit(0);
  } catch (error) {
    console.error('Error during shutdown:', error);
    process.exit(1);
  }
});

startServer();