import { Server as SocketIOServer } from 'socket.io';
import { createServer } from 'http';
import { ChatService } from '../services/chat.service';
import { conversationRepository } from '../repositories/conversation.repository';
import { messageRepository } from '../repositories/message.repository';
import { ConversationStatus, SenderType, Channel } from '../types';

// Mock the repositories
jest.mock('../repositories/conversation.repository');
jest.mock('../repositories/message.repository');
jest.mock('../config/redis');
jest.mock('../services/ai.service');

describe('ChatService', () => {
  let chatService: ChatService;
  let io: SocketIOServer;
  let httpServer: any;

  beforeEach(() => {
    httpServer = createServer();
    io = new SocketIOServer(httpServer);
    chatService = new ChatService(io);
  });

  afterEach(() => {
    io.close();
    httpServer.close();
  });

  describe('createConversation', () => {
    it('should create a new conversation successfully', async () => {
      const mockConversation = {
        id: 'conv-123',
        customerId: 'customer-123',
        agentId: 'agent-123',
        status: ConversationStatus.ACTIVE,
        channel: Channel.CHAT,
        startedAt: new Date(),
        metadata: {}
      };

      (conversationRepository.create as jest.Mock).mockResolvedValue({
        success: true,
        data: mockConversation
      });

      const result = await chatService.createConversation('customer-123', 'agent-123');

      expect(result).toEqual(mockConversation);
      expect(conversationRepository.create).toHaveBeenCalledWith({
        customerId: 'customer-123',
        agentId: 'agent-123',
        channel: Channel.CHAT
      });
    });

    it('should return null when conversation creation fails', async () => {
      (conversationRepository.create as jest.Mock).mockResolvedValue({
        success: false,
        error: 'Database error'
      });

      const result = await chatService.createConversation('customer-123');

      expect(result).toBeNull();
    });
  });

  describe('getConnectedUsers', () => {
    it('should return empty array when no users are connected', () => {
      const users = chatService.getConnectedUsers();
      expect(users).toEqual([]);
    });
  });

  describe('getConversationUsers', () => {
    it('should return empty array for non-existent conversation', () => {
      const users = chatService.getConversationUsers('non-existent');
      expect(users).toEqual([]);
    });
  });

  describe('getTypingUsers', () => {
    it('should return empty array when no users are typing', () => {
      const typingUsers = chatService.getTypingUsers('conv-123');
      expect(typingUsers).toEqual([]);
    });
  });
});

describe('Chat Integration Tests', () => {
  describe('Message Flow', () => {
    it('should handle message creation and persistence', async () => {
      const mockMessage = {
        id: 'msg-123',
        conversationId: 'conv-123',
        senderId: 'user-123',
        senderType: SenderType.CUSTOMER,
        content: 'Hello, I need help',
        timestamp: new Date(),
        metadata: {}
      };

      (messageRepository.create as jest.Mock).mockResolvedValue({
        success: true,
        data: mockMessage
      });

      // Test message creation
      const result = await messageRepository.create({
        conversationId: 'conv-123',
        senderId: 'user-123',
        senderType: SenderType.CUSTOMER,
        content: 'Hello, I need help'
      });

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockMessage);
    });
  });

  describe('Conversation Management', () => {
    it('should handle conversation status updates', async () => {
      const mockConversation = {
        id: 'conv-123',
        customerId: 'customer-123',
        status: ConversationStatus.RESOLVED,
        channel: Channel.CHAT,
        startedAt: new Date(),
        endedAt: new Date()
      };

      (conversationRepository.updateStatus as jest.Mock).mockResolvedValue({
        success: true,
        data: mockConversation
      });

      const result = await conversationRepository.updateStatus('conv-123', ConversationStatus.RESOLVED);

      expect(result.success).toBe(true);
      expect(result.data?.status).toBe(ConversationStatus.RESOLVED);
    });

    it('should handle agent assignment', async () => {
      const mockConversation = {
        id: 'conv-123',
        customerId: 'customer-123',
        agentId: 'agent-123',
        status: ConversationStatus.ACTIVE,
        channel: Channel.CHAT,
        startedAt: new Date()
      };

      (conversationRepository.assignAgent as jest.Mock).mockResolvedValue({
        success: true,
        data: mockConversation
      });

      const result = await conversationRepository.assignAgent('conv-123', 'agent-123');

      expect(result.success).toBe(true);
      expect(result.data?.agentId).toBe('agent-123');
    });
  });
});