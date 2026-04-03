import { describe, test, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import {
  customerRepository,
  agentRepository,
  conversationRepository,
  messageRepository,
  analyticsRepository
} from '../repositories';
import { databaseService } from '../services/database.service';
import {
  AgentRole,
  ConversationStatus,
  Channel,
  SenderType,
  CreateCustomerRequest,
  CreateAgentRequest,
  CreateConversationRequest,
  CreateMessageRequest
} from '../types';

describe('Database Layer Tests', () => {
  let testCustomerId: string;
  let testAgentId: string;
  let testConversationId: string;
  let testMessageId: string;

  beforeAll(async () => {
    // Initialize database service
    const initialized = await databaseService.initialize();
    expect(initialized).toBe(true);
  });

  afterAll(async () => {
    // Cleanup test data and shutdown
    try {
      if (testMessageId) {
        await messageRepository.delete(testMessageId);
      }
      if (testConversationId) {
        await conversationRepository.delete(testConversationId);
      }
      if (testCustomerId) {
        await customerRepository.delete(testCustomerId);
      }
      if (testAgentId) {
        await agentRepository.delete(testAgentId);
      }
    } catch (error) {
      console.warn('Cleanup error:', error);
    }
    
    await databaseService.shutdown();
  });

  describe('Database Service', () => {
    test('should get health status', async () => {
      const health = await databaseService.getHealthStatus();
      
      expect(health).toBeDefined();
      expect(health.status).toMatch(/healthy|degraded|unhealthy/);
      expect(health.details).toBeDefined();
      expect(health.timestamp).toBeInstanceOf(Date);
    });

    test('should have cached health status after check', () => {
      const cachedHealth = databaseService.getCachedHealthStatus();
      expect(cachedHealth).toBeDefined();
    });
  });

  describe('Customer Repository', () => {
    test('should create a customer', async () => {
      const customerData: CreateCustomerRequest = {
        name: 'Test Customer',
        email: 'test@example.com',
        phone: '+1234567890',
        tags: ['test', 'customer'],
        preferences: {
          language: 'en',
          timezone: 'UTC',
          communicationChannel: 'chat',
          notifications: true
        }
      };

      const result = await customerRepository.create(customerData);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.name).toBe(customerData.name);
      expect(result.data!.email).toBe(customerData.email);
      
      testCustomerId = result.data!.id;
    });

    test('should find customer by id', async () => {
      const result = await customerRepository.findById(testCustomerId);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.id).toBe(testCustomerId);
    });

    test('should find customer by email', async () => {
      const result = await customerRepository.findByEmail('test@example.com');
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.email).toBe('test@example.com');
    });

    test('should update customer', async () => {
      const updateData = {
        name: 'Updated Test Customer',
        riskScore: 0.5
      };

      const result = await customerRepository.update(testCustomerId, updateData);
      
      expect(result.success).toBe(true);
      expect(result.data!.name).toBe(updateData.name);
      expect(result.data!.riskScore).toBe(updateData.riskScore);
    });

    test('should find customers by tags', async () => {
      const result = await customerRepository.findByTags(['test']);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBeGreaterThan(0);
    });

    test('should check if customer exists', async () => {
      const exists = await customerRepository.exists(testCustomerId);
      expect(exists).toBe(true);
    });

    test('should get customer count', async () => {
      const count = await customerRepository.count();
      expect(count).toBeGreaterThan(0);
    });
  });

  describe('Agent Repository', () => {
    test('should create an agent', async () => {
      const agentData: CreateAgentRequest = {
        name: 'Test Agent',
        email: 'agent@example.com',
        role: AgentRole.AGENT,
        skills: ['customer-service', 'technical-support']
      };

      const result = await agentRepository.create(agentData);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.name).toBe(agentData.name);
      expect(result.data!.email).toBe(agentData.email);
      
      testAgentId = result.data!.id;
    });

    test('should find agent by id', async () => {
      const result = await agentRepository.findById(testAgentId);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.id).toBe(testAgentId);
    });

    test('should set agent online status', async () => {
      const result = await agentRepository.setOnlineStatus(testAgentId, true);
      
      expect(result.success).toBe(true);
      expect(result.data!.isOnline).toBe(true);
    });

    test('should find online agents', async () => {
      const result = await agentRepository.findOnlineAgents();
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.some(agent => agent.id === testAgentId)).toBe(true);
    });

    test('should get agent workload', async () => {
      const result = await agentRepository.getAgentWorkload(testAgentId);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(typeof result.data!.activeConversations).toBe('number');
    });
  });

  describe('Conversation Repository', () => {
    test('should create a conversation', async () => {
      const conversationData: CreateConversationRequest = {
        customerId: testCustomerId,
        agentId: testAgentId,
        channel: Channel.CHAT,
        metadata: { source: 'test' }
      };

      const result = await conversationRepository.create(conversationData);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.customerId).toBe(testCustomerId);
      expect(result.data!.agentId).toBe(testAgentId);
      
      testConversationId = result.data!.id;
    });

    test('should find conversation by id', async () => {
      const result = await conversationRepository.findById(testConversationId);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.id).toBe(testConversationId);
    });

    test('should find conversations by customer', async () => {
      const result = await conversationRepository.findByCustomerId(testCustomerId);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.data.length).toBeGreaterThan(0);
    });

    test('should find active conversations', async () => {
      const result = await conversationRepository.findActiveConversations();
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    test('should update conversation status', async () => {
      const result = await conversationRepository.updateStatus(testConversationId, ConversationStatus.RESOLVED);
      
      expect(result.success).toBe(true);
      expect(result.data!.status).toBe(ConversationStatus.RESOLVED);
    });
  });

  describe('Message Repository', () => {
    test('should create a message', async () => {
      const messageData: CreateMessageRequest = {
        conversationId: testConversationId,
        senderId: testCustomerId,
        senderType: SenderType.CUSTOMER,
        content: 'Hello, I need help with my account',
        metadata: { timestamp: new Date().toISOString() }
      };

      const result = await messageRepository.create(messageData);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.content).toBe(messageData.content);
      expect(result.data!.senderType).toBe(SenderType.CUSTOMER);
      
      testMessageId = result.data!.id;
    });

    test('should find messages by conversation', async () => {
      const result = await messageRepository.findByConversationId(testConversationId);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.data.length).toBeGreaterThan(0);
    });

    test('should get recent messages', async () => {
      const result = await messageRepository.findRecentMessages(testConversationId, 10);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBeGreaterThan(0);
    });

    test('should get message count', async () => {
      const result = await messageRepository.getMessageCount(testConversationId);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeGreaterThan(0);
    });

    test('should search messages', async () => {
      const result = await messageRepository.searchMessages('help');
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });
  });

  describe('Analytics Repository', () => {
    test('should create analytics event', async () => {
      const eventData = {
        type: 'customer_interaction',
        customerId: testCustomerId,
        conversationId: testConversationId,
        data: { action: 'message_sent', channel: 'chat' }
      };

      const result = await analyticsRepository.createEvent(eventData);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.type).toBe(eventData.type);
    });

    test('should create customer interaction', async () => {
      const interactionData = {
        customerId: testCustomerId,
        type: 'support_request',
        data: { category: 'account_help', priority: 'medium' }
      };

      const result = await analyticsRepository.createInteraction(interactionData);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.type).toBe(interactionData.type);
    });

    test('should get event counts', async () => {
      const result = await analyticsRepository.getEventCounts();
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(typeof result.data).toBe('object');
    });

    test('should get customer activity summary', async () => {
      const result = await analyticsRepository.getCustomerActivitySummary(testCustomerId);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(typeof result.data!.totalEvents).toBe('number');
      expect(typeof result.data!.totalInteractions).toBe('number');
    });
  });

  describe('Transaction Support', () => {
    test('should execute operations in transaction', async () => {
      const result = await databaseService.executeInTransaction(async (repositories) => {
        // Create a customer and immediately create a conversation
        const customerResult = await repositories.customer.create({
          name: 'Transaction Test Customer',
          email: 'transaction@example.com'
        });

        if (!customerResult.success) {
          throw new Error('Failed to create customer');
        }

        const conversationResult = await repositories.conversation.create({
          customerId: customerResult.data!.id
        });

        if (!conversationResult.success) {
          throw new Error('Failed to create conversation');
        }

        return {
          customer: customerResult.data!,
          conversation: conversationResult.data!
        };
      });

      expect(result).toBeDefined();
      expect(result.customer).toBeDefined();
      expect(result.conversation).toBeDefined();
      expect(result.conversation.customerId).toBe(result.customer.id);

      // Cleanup
      await conversationRepository.delete(result.conversation.id);
      await customerRepository.delete(result.customer.id);
    });
  });
});