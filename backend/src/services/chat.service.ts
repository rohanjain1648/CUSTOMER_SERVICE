import { Server as SocketIOServer, Socket } from 'socket.io';
import { conversationRepository } from '../repositories/conversation.repository';
import { messageRepository } from '../repositories/message.repository';
import redisManager from '../config/redis';
import { socketAuthMiddleware, AuthenticatedSocket, getUserFromSocket } from '../middleware/socket.middleware';
import { aiService } from './ai.service';
import { sentimentService } from './sentiment.service';
import {
  Message,
  Conversation,
  ConversationStatus,
  SenderType,
  CreateMessageRequest,
  CreateConversationRequest,
  Channel,
  SocketAuthData,
  NewMessageEvent,
  UserTypingEvent,
  OnlineUser
} from '../types';

export interface ChatUser extends OnlineUser {}

export interface TypingIndicator {
  userId: string;
  userName: string;
  conversationId: string;
  isTyping: boolean;
  timestamp: Date;
}

export interface ChatMessage extends NewMessageEvent {}

export class ChatService {
  private io: SocketIOServer;
  private connectedUsers: Map<string, ChatUser> = new Map();
  private conversationUsers: Map<string, Set<string>> = new Map(); // conversationId -> Set of userIds
  private typingUsers: Map<string, Set<string>> = new Map(); // conversationId -> Set of typing userIds

  constructor(io: SocketIOServer) {
    this.io = io;
    this.setupSocketHandlers();
  }

  private setupSocketHandlers(): void {
    // Apply authentication middleware
    this.io.use(socketAuthMiddleware);

    this.io.on('connection', (socket: AuthenticatedSocket) => {
      console.log(`Client connected: ${socket.id}`);

      // Auto-authenticate user based on JWT token
      this.handleUserConnection(socket);

      // Handle user authentication and registration (for manual auth)
      socket.on('authenticate', async (data: SocketAuthData) => {
        try {
          await this.handleUserAuthentication(socket, data);
        } catch (error) {
          socket.emit('auth_error', { message: 'Authentication failed' });
        }
      });

      // Handle joining a conversation
      socket.on('join_conversation', async (data: { conversationId: string }) => {
        await this.handleJoinConversation(socket, data.conversationId);
      });

      // Handle leaving a conversation
      socket.on('leave_conversation', async (data: { conversationId: string }) => {
        await this.handleLeaveConversation(socket, data.conversationId);
      });

      // Handle sending messages
      socket.on('send_message', async (data: CreateMessageRequest) => {
        await this.handleSendMessage(socket, data);
      });

      // Handle typing indicators
      socket.on('typing_start', (data: { conversationId: string }) => {
        this.handleTypingStart(socket, data.conversationId);
      });

      socket.on('typing_stop', (data: { conversationId: string }) => {
        this.handleTypingStop(socket, data.conversationId);
      });

      // Handle message read receipts
      socket.on('mark_messages_read', async (data: { conversationId: string; messageIds: string[] }) => {
        await this.handleMarkMessagesRead(socket, data);
      });

      // Handle conversation status updates
      socket.on('update_conversation_status', async (data: { conversationId: string; status: ConversationStatus }) => {
        await this.handleUpdateConversationStatus(socket, data);
      });

      // Handle agent assignment
      socket.on('assign_agent', async (data: { conversationId: string; agentId: string }) => {
        await this.handleAssignAgent(socket, data);
      });

      // Handle disconnection
      socket.on('disconnect', () => {
        this.handleUserDisconnection(socket);
      });
    });
  }

  private async handleUserConnection(socket: AuthenticatedSocket): Promise<void> {
    const user = getUserFromSocket(socket);
    if (!user) {
      socket.emit('auth_error', { message: 'Authentication required' });
      socket.disconnect();
      return;
    }

    // Auto-authenticate based on JWT token
    await this.authenticateUser(socket, {
      userId: user.userId,
      userName: user.email, // Use email as name for now, can be enhanced
      userType: user.type,
      token: '' // Token already verified by middleware
    });
  }

  private async handleUserAuthentication(socket: AuthenticatedSocket, data: SocketAuthData): Promise<void> {
    await this.authenticateUser(socket, data);
  }

  private async authenticateUser(socket: AuthenticatedSocket, data: { userId: string; userName: string; userType: 'customer' | 'agent'; token: string }): Promise<void> {
    const user: ChatUser = {
      id: data.userId,
      name: data.userName,
      type: data.userType,
      socketId: socket.id,
      conversationIds: [],
      isTyping: false,
      lastActivity: new Date()
    };

    // Store user in memory and Redis for persistence
    this.connectedUsers.set(data.userId, user);
    await redisManager.set(`chat_user:${data.userId}`, JSON.stringify(user), 3600);

    // Join user to their personal room
    socket.join(`user:${data.userId}`);

    // If agent, join agents room for broadcasting
    if (data.userType === 'agent') {
      socket.join('agents');
    }

    // Get user's active conversations and join those rooms
    const activeConversations = await this.getUserActiveConversations(data.userId, data.userType);
    for (const conversation of activeConversations) {
      socket.join(`conversation:${conversation.id}`);
      user.conversationIds.push(conversation.id);
      
      // Add user to conversation users map
      if (!this.conversationUsers.has(conversation.id)) {
        this.conversationUsers.set(conversation.id, new Set());
      }
      this.conversationUsers.get(conversation.id)!.add(data.userId);
    }

    // Emit successful authentication
    socket.emit('authenticated', {
      user: {
        id: user.id,
        name: user.name,
        type: user.type
      },
      activeConversations
    });

    // Notify other users about online status
    this.broadcastUserOnlineStatus(data.userId, true);

    console.log(`User authenticated: ${data.userName} (${data.userType})`);
  }

  private async handleJoinConversation(socket: AuthenticatedSocket, conversationId: string): Promise<void> {
    const userId = this.getUserIdFromSocket(socket);
    if (!userId) return;

    const user = this.connectedUsers.get(userId);
    if (!user) return;

    // Join the conversation room
    socket.join(`conversation:${conversationId}`);
    
    // Add to user's conversation list
    if (!user.conversationIds.includes(conversationId)) {
      user.conversationIds.push(conversationId);
    }

    // Add user to conversation users map
    if (!this.conversationUsers.has(conversationId)) {
      this.conversationUsers.set(conversationId, new Set());
    }
    this.conversationUsers.get(conversationId)!.add(userId);

    // Get conversation history
    const messagesResult = await messageRepository.findRecentMessages(conversationId, 50);
    if (messagesResult.success && messagesResult.data) {
      socket.emit('conversation_history', {
        conversationId,
        messages: messagesResult.data
      });
    }

    // Notify others in the conversation
    socket.to(`conversation:${conversationId}`).emit('user_joined_conversation', {
      conversationId,
      user: {
        id: user.id,
        name: user.name,
        type: user.type
      }
    });

    console.log(`User ${user.name} joined conversation ${conversationId}`);
  }

  private async handleLeaveConversation(socket: AuthenticatedSocket, conversationId: string): Promise<void> {
    const userId = this.getUserIdFromSocket(socket);
    if (!userId) return;

    const user = this.connectedUsers.get(userId);
    if (!user) return;

    // Leave the conversation room
    socket.leave(`conversation:${conversationId}`);
    
    // Remove from user's conversation list
    user.conversationIds = user.conversationIds.filter(id => id !== conversationId);

    // Remove user from conversation users map
    const conversationUsers = this.conversationUsers.get(conversationId);
    if (conversationUsers) {
      conversationUsers.delete(userId);
      if (conversationUsers.size === 0) {
        this.conversationUsers.delete(conversationId);
      }
    }

    // Stop typing if user was typing
    this.handleTypingStop(socket, conversationId);

    // Notify others in the conversation
    socket.to(`conversation:${conversationId}`).emit('user_left_conversation', {
      conversationId,
      userId
    });

    console.log(`User ${user.name} left conversation ${conversationId}`);
  }

  private async handleSendMessage(socket: AuthenticatedSocket, data: CreateMessageRequest): Promise<void> {
    const userId = this.getUserIdFromSocket(socket);
    if (!userId) return;

    const user = this.connectedUsers.get(userId);
    if (!user) return;

    try {
      // Validate that user is part of the conversation
      if (!user.conversationIds.includes(data.conversationId)) {
        socket.emit('error', { message: 'Not authorized to send messages to this conversation' });
        return;
      }

      // Create message in database
      const messageResult = await messageRepository.create({
        ...data,
        senderId: userId
      });

      if (!messageResult.success || !messageResult.data) {
        socket.emit('error', { message: 'Failed to send message' });
        return;
      }

      const message = messageResult.data;

      // Stop typing indicator for this user
      this.handleTypingStop(socket, data.conversationId);

      // If message is from customer, process with AI
      if (data.senderType === SenderType.CUSTOMER) {
        try {
          const aiResponse = await aiService.processMessage(data.conversationId, data.content);

          // Create AI response message
          const aiMessageResult = await messageRepository.create({
            conversationId: data.conversationId,
            senderId: 'ai-assistant',
            senderType: SenderType.AI,
            content: aiResponse.content,
            metadata: {
              aiResponse: aiResponse,
              confidence: aiResponse.confidence,
              intent: aiResponse.intent,
              shouldEscalate: aiResponse.shouldEscalate,
              escalationReason: aiResponse.escalationReason
            }
          });

          if (aiMessageResult.success && aiMessageResult.data) {
            const aiMessage = aiMessageResult.data;

            // Broadcast AI response to all users in the conversation
            const aiChatMessage: ChatMessage = {
              ...aiMessage,
              deliveryStatus: 'sent'
            };

            this.io.to(`conversation:${data.conversationId}`).emit('new_message', aiChatMessage);

            // If AI recommends escalation, notify agents
            if (aiResponse.shouldEscalate) {
              this.io.to('agents').emit('conversation_escalated', {
                conversationId: data.conversationId,
                reason: aiResponse.escalationReason,
                customerMessage: data.content,
                aiResponse: aiResponse.content
              });
            }
          }
        } catch (aiError) {
          console.error('AI processing failed:', aiError);
          // Continue with normal message flow if AI fails
        }

        // Run sentiment analysis and emit agent assist payload
        try {
          const agentAssist = await sentimentService.buildAgentAssistPayload(data.conversationId, data.content);

          // Emit agent assist data to agents in this conversation
          this.io.to('agents').emit('agent_assist_update', agentAssist);

          // If sentiment alert required, emit a dedicated alert
          if (agentAssist.alertRequired) {
            this.io.to('agents').emit('sentiment_alert', {
              conversationId: data.conversationId,
              sentiment: agentAssist.currentSentiment,
              trend: agentAssist.conversationSummary.trend,
              timestamp: new Date()
            });
          }
        } catch (sentimentError) {
          console.error('Sentiment analysis failed:', sentimentError);
        }
      }

      // Broadcast original message to all users in the conversation
      const chatMessage: ChatMessage = {
        ...message,
        deliveryStatus: 'sent'
      };

      this.io.to(`conversation:${data.conversationId}`).emit('new_message', chatMessage);

      // Update conversation's last activity
      await this.updateConversationActivity(data.conversationId);

      // Store message in Redis for quick access (using hash for better structure)
      await redisManager.hSet(`conversation_messages:${data.conversationId}`, message.id, JSON.stringify(message));

      console.log(`Message sent in conversation ${data.conversationId} by ${user.name}`);
    } catch (error) {
      console.error('Error sending message:', error);
      socket.emit('error', { message: 'Failed to send message' });
    }
  }

  private handleTypingStart(socket: AuthenticatedSocket, conversationId: string): void {
    const userId = this.getUserIdFromSocket(socket);
    if (!userId) return;

    const user = this.connectedUsers.get(userId);
    if (!user) return;

    // Add user to typing users for this conversation
    if (!this.typingUsers.has(conversationId)) {
      this.typingUsers.set(conversationId, new Set());
    }
    this.typingUsers.get(conversationId)!.add(userId);

    user.isTyping = true;

    // Broadcast typing indicator to others in the conversation
    socket.to(`conversation:${conversationId}`).emit('user_typing', {
      conversationId,
      user: {
        id: user.id,
        name: user.name,
        type: user.type
      },
      isTyping: true
    });

    // Set timeout to automatically stop typing after 3 seconds
    setTimeout(() => {
      this.handleTypingStop(socket, conversationId);
    }, 3000);
  }

  private handleTypingStop(socket: AuthenticatedSocket, conversationId: string): void {
    const userId = this.getUserIdFromSocket(socket);
    if (!userId) return;

    const user = this.connectedUsers.get(userId);
    if (!user) return;

    // Remove user from typing users for this conversation
    const typingUsers = this.typingUsers.get(conversationId);
    if (typingUsers) {
      typingUsers.delete(userId);
      if (typingUsers.size === 0) {
        this.typingUsers.delete(conversationId);
      }
    }

    user.isTyping = false;

    // Broadcast typing stop to others in the conversation
    socket.to(`conversation:${conversationId}`).emit('user_typing', {
      conversationId,
      user: {
        id: user.id,
        name: user.name,
        type: user.type
      },
      isTyping: false
    });
  }

  private async handleMarkMessagesRead(socket: AuthenticatedSocket, data: { conversationId: string; messageIds: string[] }): Promise<void> {
    const userId = this.getUserIdFromSocket(socket);
    if (!userId) return;

    // Store read receipts in Redis using hash
    for (const messageId of data.messageIds) {
      await redisManager.hSet(`message_read:${messageId}`, userId, new Date().toISOString());
    }

    // Notify others in the conversation about read receipts
    socket.to(`conversation:${data.conversationId}`).emit('messages_read', {
      conversationId: data.conversationId,
      messageIds: data.messageIds,
      readBy: userId
    });
  }

  private async handleUpdateConversationStatus(socket: AuthenticatedSocket, data: { conversationId: string; status: ConversationStatus }): Promise<void> {
    const userId = this.getUserIdFromSocket(socket);
    if (!userId) return;

    const user = this.connectedUsers.get(userId);
    if (!user || user.type !== 'agent') {
      socket.emit('error', { message: 'Only agents can update conversation status' });
      return;
    }

    try {
      // Update conversation status in database
      const result = await conversationRepository.updateStatus(data.conversationId, data.status);
      
      if (result.success && result.data) {
        // Broadcast status update to all users in the conversation
        this.io.to(`conversation:${data.conversationId}`).emit('conversation_status_updated', {
          conversationId: data.conversationId,
          status: data.status,
          updatedBy: userId,
          timestamp: new Date()
        });
      }
    } catch (error) {
      console.error('Error updating conversation status:', error);
      socket.emit('error', { message: 'Failed to update conversation status' });
    }
  }

  private async handleAssignAgent(socket: AuthenticatedSocket, data: { conversationId: string; agentId: string }): Promise<void> {
    const userId = this.getUserIdFromSocket(socket);
    if (!userId) return;

    const user = this.connectedUsers.get(userId);
    if (!user || user.type !== 'agent') {
      socket.emit('error', { message: 'Only agents can assign conversations' });
      return;
    }

    try {
      // Assign agent in database
      const result = await conversationRepository.assignAgent(data.conversationId, data.agentId);
      
      if (result.success && result.data) {
        // Notify the assigned agent
        this.io.to(`user:${data.agentId}`).emit('conversation_assigned', {
          conversation: result.data,
          assignedBy: userId
        });

        // Broadcast assignment to all users in the conversation
        this.io.to(`conversation:${data.conversationId}`).emit('agent_assigned', {
          conversationId: data.conversationId,
          agentId: data.agentId,
          assignedBy: userId,
          timestamp: new Date()
        });
      }
    } catch (error) {
      console.error('Error assigning agent:', error);
      socket.emit('error', { message: 'Failed to assign agent' });
    }
  }

  private handleUserDisconnection(socket: AuthenticatedSocket): void {
    const userId = this.getUserIdFromSocket(socket);
    if (!userId) return;

    const user = this.connectedUsers.get(userId);
    if (!user) return;

    // Remove user from all conversation rooms and typing indicators
    for (const conversationId of user.conversationIds) {
      this.handleTypingStop(socket, conversationId);
      
      const conversationUsers = this.conversationUsers.get(conversationId);
      if (conversationUsers) {
        conversationUsers.delete(userId);
        if (conversationUsers.size === 0) {
          this.conversationUsers.delete(conversationId);
        }
      }
    }

    // Remove user from connected users
    this.connectedUsers.delete(userId);

    // Remove from Redis
    redisManager.del(`chat_user:${userId}`);

    // Notify other users about offline status
    this.broadcastUserOnlineStatus(userId, false);

    console.log(`User ${user.name} disconnected`);
  }

  private getUserIdFromSocket(socket: AuthenticatedSocket): string | null {
    // Find user by socket ID
    for (const [userId, user] of this.connectedUsers.entries()) {
      if (user.socketId === socket.id) {
        return userId;
      }
    }
    return null;
  }

  private async getUserActiveConversations(userId: string, userType: 'customer' | 'agent'): Promise<Conversation[]> {
    try {
      let result;
      if (userType === 'customer') {
        result = await conversationRepository.findByCustomerId(userId, { limit: 10 });
      } else {
        result = await conversationRepository.findByAgentId(userId, { limit: 10 });
      }

      if (result.success && result.data) {
        return result.data.data.filter(conv => 
          conv.status === ConversationStatus.ACTIVE || conv.status === ConversationStatus.ESCALATED
        );
      }
    } catch (error) {
      console.error('Error getting user active conversations:', error);
    }
    return [];
  }

  private async updateConversationActivity(conversationId: string): Promise<void> {
    try {
      await redisManager.set(`conversation_activity:${conversationId}`, new Date().toISOString());
    } catch (error) {
      console.error('Error updating conversation activity:', error);
    }
  }

  private broadcastUserOnlineStatus(userId: string, isOnline: boolean): void {
    // Broadcast to all agents about user status changes
    this.io.to('agents').emit('user_status_changed', {
      userId,
      isOnline,
      timestamp: new Date()
    });
  }

  // Public methods for external use
  public async createConversation(customerId: string, agentId?: string): Promise<Conversation | null> {
    try {
      const conversationData: CreateConversationRequest = {
        customerId,
        agentId,
        channel: Channel.CHAT
      };

      const result = await conversationRepository.create(conversationData);
      
      if (result.success && result.data) {
        // Notify relevant users about new conversation
        this.io.to(`user:${customerId}`).emit('conversation_created', result.data);
        
        if (agentId) {
          this.io.to(`user:${agentId}`).emit('conversation_assigned', {
            conversation: result.data,
            assignedBy: 'system'
          });
        } else {
          // Notify all agents about unassigned conversation
          this.io.to('agents').emit('unassigned_conversation', result.data);
        }

        return result.data;
      }
    } catch (error) {
      console.error('Error creating conversation:', error);
    }
    return null;
  }

  public getConnectedUsers(): ChatUser[] {
    return Array.from(this.connectedUsers.values());
  }

  public getConversationUsers(conversationId: string): string[] {
    const users = this.conversationUsers.get(conversationId);
    return users ? Array.from(users) : [];
  }

  public getTypingUsers(conversationId: string): string[] {
    const users = this.typingUsers.get(conversationId);
    return users ? Array.from(users) : [];
  }

  public async broadcastToConversation(conversationId: string, event: string, data: any): Promise<void> {
    this.io.to(`conversation:${conversationId}`).emit(event, data);
  }

  public async broadcastToUser(userId: string, event: string, data: any): Promise<void> {
    this.io.to(`user:${userId}`).emit(event, data);
  }

  public async broadcastToAgents(event: string, data: any): Promise<void> {
    this.io.to('agents').emit(event, data);
  }
}