import { Router, Request, Response } from 'express';
import { conversationRepository } from '../repositories/conversation.repository';
import { messageRepository } from '../repositories/message.repository';
import { authenticateToken } from '../middleware/auth.middleware';
import { sentimentService } from '../services/sentiment.service';
import {
  ConversationStatus,
  Channel,
  SenderType,
  CreateConversationRequest,
  CreateMessageRequest,
  PaginationOptions
} from '../types';

const router = Router();

// Apply authentication middleware to all routes
router.use(authenticateToken);

// Get all conversations for the authenticated user
router.get('/conversations', async (req: Request, res: Response) => {
  try {
    const { userId, type } = (req as any).user;
    const { page = 1, limit = 10, status } = req.query;

    const options: PaginationOptions = {
      page: parseInt(page as string),
      limit: parseInt(limit as string),
      sortBy: 'startedAt',
      sortOrder: 'desc'
    };

    let result;
    if (type === 'customer') {
      result = await conversationRepository.findByCustomerId(userId, options);
    } else {
      result = await conversationRepository.findByAgentId(userId, options);
    }

    if (result.success) {
      // Filter by status if provided
      if (status && result.data) {
        result.data.data = result.data.data.filter(conv => conv.status === status);
      }

      res.json({
        success: true,
        data: result.data
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'Failed to fetch conversations'
      });
    }
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
});

// Get a specific conversation with messages
router.get('/conversations/:conversationId', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;
    const { userId, type } = (req as any).user;

    // Get conversation details
    const conversationResult = await conversationRepository.findById(conversationId);
    
    if (!conversationResult.success || !conversationResult.data) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found'
      });
    }

    const conversation = conversationResult.data;

    // Check if user has access to this conversation
    const hasAccess = (type === 'customer' && conversation.customerId === userId) ||
                     (type === 'agent' && (conversation.agentId === userId || !conversation.agentId));

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    // Get messages for the conversation
    const { page = 1, limit = 50 } = req.query;
    const messagesResult = await messageRepository.findByConversationId(conversationId, {
      page: parseInt(page as string),
      limit: parseInt(limit as string),
      sortBy: 'timestamp',
      sortOrder: 'asc'
    });

    res.json({
      success: true,
      data: {
        conversation,
        messages: messagesResult.success ? messagesResult.data : { data: [], total: 0, page: 1, limit: 50, totalPages: 0 }
      }
    });
    return;
  } catch (error) {
    console.error('Error fetching conversation:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
});

// Create a new conversation
router.post('/conversations', async (req: Request, res: Response) => {
  try {
    const { userId, type } = (req as any).user;
    const { customerId, agentId, channel = Channel.CHAT, metadata } = req.body;

    // Validate request based on user type
    if (type === 'customer') {
      // Customers can only create conversations for themselves
      if (customerId && customerId !== userId) {
        return res.status(403).json({
          success: false,
          error: 'Customers can only create conversations for themselves'
        });
      }
    }

    const conversationData: CreateConversationRequest = {
      customerId: customerId || userId,
      agentId,
      channel,
      metadata
    };

    const result = await conversationRepository.create(conversationData);

    if (result.success) {
      res.status(201).json({
        success: true,
        data: result.data
      });
      return;
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'Failed to create conversation'
      });
      return;
    }
  } catch (error) {
    console.error('Error creating conversation:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
});

// Update conversation status
router.patch('/conversations/:conversationId/status', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;
    const { status } = req.body;
    const { userId, type } = (req as any).user;

    // Only agents can update conversation status
    if (type !== 'agent') {
      return res.status(403).json({
        success: false,
        error: 'Only agents can update conversation status'
      });
    }

    // Validate status
    if (!Object.values(ConversationStatus).includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid conversation status'
      });
    }

    const result = await conversationRepository.updateStatus(conversationId, status);

    if (result.success) {
      res.json({
        success: true,
        data: result.data
      });
      return;
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'Failed to update conversation status'
      });
      return;
    }
  } catch (error) {
    console.error('Error updating conversation status:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
});

// Assign agent to conversation
router.patch('/conversations/:conversationId/assign', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;
    const { agentId } = req.body;
    const { userId, type } = (req as any).user;

    // Only agents can assign conversations
    if (type !== 'agent') {
      return res.status(403).json({
        success: false,
        error: 'Only agents can assign conversations'
      });
    }

    const result = await conversationRepository.assignAgent(conversationId, agentId);

    if (result.success) {
      res.json({
        success: true,
        data: result.data
      });
      return;
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'Failed to assign agent'
      });
      return;
    }
  } catch (error) {
    console.error('Error assigning agent:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
});

// Send a message (REST endpoint - real-time messaging should use WebSocket)
router.post('/conversations/:conversationId/messages', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;
    const { content, metadata } = req.body;
    const { userId, type } = (req as any).user;

    // Validate that user has access to this conversation
    const conversationResult = await conversationRepository.findById(conversationId);
    
    if (!conversationResult.success || !conversationResult.data) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found'
      });
    }

    const conversation = conversationResult.data;
    const hasAccess = (type === 'customer' && conversation.customerId === userId) ||
                     (type === 'agent' && (conversation.agentId === userId || !conversation.agentId));

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    const messageData: CreateMessageRequest = {
      conversationId,
      senderId: userId,
      senderType: type === 'customer' ? SenderType.CUSTOMER : SenderType.AGENT,
      content,
      metadata
    };

    const result = await messageRepository.create(messageData);

    if (result.success) {
      res.status(201).json({
        success: true,
        data: result.data
      });
      return;
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'Failed to send message'
      });
      return;
    }
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
});

// Get messages for a conversation
router.get('/conversations/:conversationId/messages', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;
    const { userId, type } = (req as any).user;
    const { page = 1, limit = 50 } = req.query;

    // Validate that user has access to this conversation
    const conversationResult = await conversationRepository.findById(conversationId);
    
    if (!conversationResult.success || !conversationResult.data) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found'
      });
    }

    const conversation = conversationResult.data;
    const hasAccess = (type === 'customer' && conversation.customerId === userId) ||
                     (type === 'agent' && (conversation.agentId === userId || !conversation.agentId));

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    const result = await messageRepository.findByConversationId(conversationId, {
      page: parseInt(page as string),
      limit: parseInt(limit as string),
      sortBy: 'timestamp',
      sortOrder: 'asc'
    });

    if (result.success) {
      res.json({
        success: true,
        data: result.data
      });
      return;
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'Failed to fetch messages'
      });
      return;
    }
  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
});

// Get unassigned conversations (agents only)
router.get('/conversations/unassigned', async (req: Request, res: Response) => {
  try {
    const { type } = (req as any).user;

    // Only agents can view unassigned conversations
    if (type !== 'agent') {
      return res.status(403).json({
        success: false,
        error: 'Only agents can view unassigned conversations'
      });
    }

    const result = await conversationRepository.findUnassignedConversations();

    if (result.success) {
      res.json({
        success: true,
        data: result.data
      });
      return;
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'Failed to fetch unassigned conversations'
      });
      return;
    }
  } catch (error) {
    console.error('Error fetching unassigned conversations:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
});

// Search messages
router.get('/messages/search', async (req: Request, res: Response) => {
  try {
    const { query, conversationId } = req.query;
    const { userId, type } = (req as any).user;

    if (!query) {
      return res.status(400).json({
        success: false,
        error: 'Search query is required'
      });
    }

    // If searching within a specific conversation, validate access
    if (conversationId) {
      const conversationResult = await conversationRepository.findById(conversationId as string);
      
      if (!conversationResult.success || !conversationResult.data) {
        return res.status(404).json({
          success: false,
          error: 'Conversation not found'
        });
      }

      const conversation = conversationResult.data;
      const hasAccess = (type === 'customer' && conversation.customerId === userId) ||
                       (type === 'agent' && (conversation.agentId === userId || !conversation.agentId));

      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          error: 'Access denied'
        });
      }
    }

    const result = await messageRepository.searchMessages(query as string, conversationId as string);

    if (result.success) {
      res.json({
        success: true,
        data: result.data
      });
      return;
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'Failed to search messages'
      });
      return;
    }
  } catch (error) {
    console.error('Error searching messages:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
    return;
  }
});

export default router;

// --- Sentiment & Agent Assist endpoints (agents only) ---

// GET /api/chat/conversations/:conversationId/sentiment
// Returns full sentiment summary for a conversation
router.get('/conversations/:conversationId/sentiment', async (req: Request, res: Response) => {
  try {
    const { type } = (req as any).user;
    if (type !== 'agent') {
      return res.status(403).json({ success: false, error: 'Agents only' });
    }

    const { conversationId } = req.params;
    const summary = await sentimentService.analyzeConversation(conversationId);
    return res.json({ success: true, data: summary });
  } catch (error) {
    console.error('Error fetching sentiment:', error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// POST /api/chat/conversations/:conversationId/agent-assist
// Returns response suggestions, category, and de-escalation strategies for the latest message
router.post('/conversations/:conversationId/agent-assist', async (req: Request, res: Response) => {
  try {
    const { type } = (req as any).user;
    if (type !== 'agent') {
      return res.status(403).json({ success: false, error: 'Agents only' });
    }

    const { conversationId } = req.params;
    const { latestMessage } = req.body;

    if (!latestMessage) {
      return res.status(400).json({ success: false, error: 'latestMessage is required' });
    }

    const payload = await sentimentService.buildAgentAssistPayload(conversationId, latestMessage);
    return res.json({ success: true, data: payload });
  } catch (error) {
    console.error('Error building agent assist payload:', error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// POST /api/chat/sentiment/analyze
// Analyze sentiment of arbitrary text
router.post('/sentiment/analyze', async (req: Request, res: Response) => {
  try {
    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ success: false, error: 'text is required' });
    }

    const result = await sentimentService.analyzeSentiment(text);
    return res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error analyzing sentiment:', error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
});
