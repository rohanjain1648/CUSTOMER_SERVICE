import { createClient, RedisClientType } from 'redis';

class RedisManager {
  private client: RedisClientType;
  private publisher: RedisClientType;
  private subscriber: RedisClientType;

  constructor() {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    
    // Main client for general operations
    this.client = createClient({ url: redisUrl });
    
    // Publisher for pub/sub messaging
    this.publisher = createClient({ url: redisUrl });
    
    // Subscriber for pub/sub messaging
    this.subscriber = createClient({ url: redisUrl });

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    this.client.on('error', (err) => console.error('Redis Client Error:', err));
    this.publisher.on('error', (err) => console.error('Redis Publisher Error:', err));
    this.subscriber.on('error', (err) => console.error('Redis Subscriber Error:', err));

    this.client.on('connect', () => console.log('✅ Redis client connected'));
    this.publisher.on('connect', () => console.log('✅ Redis publisher connected'));
    this.subscriber.on('connect', () => console.log('✅ Redis subscriber connected'));
  }

  async connect(): Promise<void> {
    try {
      await Promise.all([
        this.client.connect(),
        this.publisher.connect(),
        this.subscriber.connect()
      ]);
      console.log('✅ All Redis connections established');
    } catch (error) {
      console.error('❌ Redis connection failed:', error);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    await Promise.all([
      this.client.disconnect(),
      this.publisher.disconnect(),
      this.subscriber.disconnect()
    ]);
    console.log('🔌 Redis connections closed');
  }

  // Cache operations
  async set(key: string, value: string, expireInSeconds?: number): Promise<void> {
    if (expireInSeconds) {
      await this.client.setEx(key, expireInSeconds, value);
    } else {
      await this.client.set(key, value);
    }
  }

  async get(key: string): Promise<string | null> {
    return await this.client.get(key);
  }

  async del(key: string): Promise<number> {
    return await this.client.del(key);
  }

  async exists(key: string): Promise<number> {
    return await this.client.exists(key);
  }

  // Hash operations for complex data
  async hSet(key: string, field: string, value: string): Promise<number> {
    return await this.client.hSet(key, field, value);
  }

  async hGet(key: string, field: string): Promise<string | undefined> {
    return await this.client.hGet(key, field);
  }

  async hGetAll(key: string): Promise<Record<string, string>> {
    return await this.client.hGetAll(key);
  }

  async hDel(key: string, field: string): Promise<number> {
    return await this.client.hDel(key, field);
  }

  // Pub/Sub operations
  async publish(channel: string, message: string): Promise<number> {
    return await this.publisher.publish(channel, message);
  }

  async subscribe(channel: string, callback: (message: string) => void): Promise<void> {
    await this.subscriber.subscribe(channel, callback);
  }

  async unsubscribe(channel: string): Promise<void> {
    await this.subscriber.unsubscribe(channel);
  }

  // Session management
  async setSession(sessionId: string, data: object, expireInSeconds: number = 86400): Promise<void> {
    await this.set(`session:${sessionId}`, JSON.stringify(data), expireInSeconds);
  }

  async getSession(sessionId: string): Promise<object | null> {
    const data = await this.get(`session:${sessionId}`);
    return data ? JSON.parse(data) : null;
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.del(`session:${sessionId}`);
  }

  // Conversation state management
  async setConversationState(conversationId: string, state: object): Promise<void> {
    await this.set(`conversation:${conversationId}`, JSON.stringify(state), 3600); // 1 hour expiry
  }

  async getConversationState(conversationId: string): Promise<object | null> {
    const data = await this.get(`conversation:${conversationId}`);
    return data ? JSON.parse(data) : null;
  }

  // Agent status management
  async setAgentStatus(agentId: string, status: { isOnline: boolean; currentLoad: number }): Promise<void> {
    await this.hSet(`agent_status:${agentId}`, 'isOnline', status.isOnline.toString());
    await this.hSet(`agent_status:${agentId}`, 'currentLoad', status.currentLoad.toString());
    await this.hSet(`agent_status:${agentId}`, 'lastSeen', new Date().toISOString());
  }

  async getAgentStatus(agentId: string): Promise<{ isOnline: boolean; currentLoad: number; lastSeen: string } | null> {
    const status = await this.hGetAll(`agent_status:${agentId}`);
    if (Object.keys(status).length === 0) return null;
    
    return {
      isOnline: status.isOnline === 'true',
      currentLoad: parseInt(status.currentLoad) || 0,
      lastSeen: status.lastSeen
    };
  }

  // Customer cache
  async cacheCustomerProfile(customerId: string, profile: object): Promise<void> {
    await this.set(`customer_cache:${customerId}`, JSON.stringify(profile), 1800); // 30 minutes
  }

  async getCachedCustomerProfile(customerId: string): Promise<object | null> {
    const data = await this.get(`customer_cache:${customerId}`);
    return data ? JSON.parse(data) : null;
  }

  // Health check
  async ping(): Promise<string> {
    return await this.client.ping();
  }
}

// Create singleton instance
const redisManager = new RedisManager();

export default redisManager;