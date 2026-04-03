import { Router } from 'express';
import {
  customerRepository,
  agentRepository,
  conversationRepository,
  messageRepository,
  analyticsRepository
} from '../repositories';
import { databaseService } from '../services/database.service';
import { AgentRole, Channel, SenderType } from '../types';

const router = Router();

// Test database health
router.get('/health', async (req, res) => {
  try {
    const health = await databaseService.getHealthStatus();
    res.json(health);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to get database health',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Test customer operations
router.get('/customers', async (req, res) => {
  try {
    const result = await customerRepository.findAll({ page: 1, limit: 10 });
    
    if (result.success) {
      res.json(result.data);
    } else {
      res.status(500).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch customers',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Create test customer
router.post('/customers', async (req, res) => {
  try {
    const customerData = {
      name: req.body.name || 'Test Customer',
      email: req.body.email || `test-${Date.now()}@example.com`,
      phone: req.body.phone,
      tags: req.body.tags || ['test']
    };

    const result = await customerRepository.create(customerData);
    
    if (result.success) {
      res.status(201).json(result.data);
    } else {
      res.status(400).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({
      error: 'Failed to create customer',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Test agent operations
router.get('/agents', async (req, res) => {
  try {
    const result = await agentRepository.findAll({ page: 1, limit: 10 });
    
    if (result.success) {
      res.json(result.data);
    } else {
      res.status(500).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch agents',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Create test agent
router.post('/agents', async (req, res) => {
  try {
    const agentData = {
      name: req.body.name || 'Test Agent',
      email: req.body.email || `agent-${Date.now()}@example.com`,
      role: req.body.role || AgentRole.AGENT,
      skills: req.body.skills || ['customer-service']
    };

    const result = await agentRepository.create(agentData);
    
    if (result.success) {
      res.status(201).json(result.data);
    } else {
      res.status(400).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({
      error: 'Failed to create agent',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Test conversation operations
router.get('/conversations', async (req, res) => {
  try {
    const result = await conversationRepository.findAll({ page: 1, limit: 10 });
    
    if (result.success) {
      res.json(result.data);
    } else {
      res.status(500).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch conversations',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Create test conversation
router.post('/conversations', async (req, res): Promise<void> => {
  try {
    if (!req.body.customerId) {
      res.status(400).json({ error: 'customerId is required' });
      return;
    }

    const conversationData = {
      customerId: req.body.customerId,
      agentId: req.body.agentId,
      channel: req.body.channel || Channel.CHAT,
      metadata: req.body.metadata || { source: 'test' }
    };

    const result = await conversationRepository.create(conversationData);
    
    if (result.success) {
      res.status(201).json(result.data);
    } else {
      res.status(400).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({
      error: 'Failed to create conversation',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Test message operations
router.get('/messages/:conversationId', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const result = await messageRepository.findByConversationId(conversationId, { page: 1, limit: 50 });
    
    if (result.success) {
      res.json(result.data);
    } else {
      res.status(500).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch messages',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Create test message
router.post('/messages', async (req, res): Promise<void> => {
  try {
    if (!req.body.conversationId || !req.body.senderId || !req.body.content) {
      res.status(400).json({ 
        error: 'conversationId, senderId, and content are required' 
      });
      return;
    }

    const messageData = {
      conversationId: req.body.conversationId,
      senderId: req.body.senderId,
      senderType: req.body.senderType || SenderType.CUSTOMER,
      content: req.body.content,
      metadata: req.body.metadata
    };

    const result = await messageRepository.create(messageData);
    
    if (result.success) {
      res.status(201).json(result.data);
    } else {
      res.status(400).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({
      error: 'Failed to create message',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Test analytics operations
router.get('/analytics/events', async (req, res) => {
  try {
    const result = await analyticsRepository.getEventCounts();
    
    if (result.success) {
      res.json(result.data);
    } else {
      res.status(500).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({
      error: 'Failed to fetch analytics',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Create test analytics event
router.post('/analytics/events', async (req, res) => {
  try {
    const eventData = {
      type: req.body.type || 'test_event',
      customerId: req.body.customerId,
      conversationId: req.body.conversationId,
      data: req.body.data || { source: 'test' }
    };

    const result = await analyticsRepository.createEvent(eventData);
    
    if (result.success) {
      res.status(201).json(result.data);
    } else {
      res.status(400).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({
      error: 'Failed to create analytics event',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Test transaction
router.post('/test-transaction', async (req, res) => {
  try {
    const result = await databaseService.executeInTransaction(async (repositories) => {
      // Create customer and conversation in a transaction
      const customerResult = await repositories.customer.create({
        name: 'Transaction Test Customer',
        email: `transaction-${Date.now()}@example.com`
      });

      if (!customerResult.success) {
        throw new Error('Failed to create customer');
      }

      const conversationResult = await repositories.conversation.create({
        customerId: customerResult.data!.id,
        channel: Channel.CHAT
      });

      if (!conversationResult.success) {
        throw new Error('Failed to create conversation');
      }

      return {
        customer: customerResult.data!,
        conversation: conversationResult.data!
      };
    });

    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Transaction failed',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;