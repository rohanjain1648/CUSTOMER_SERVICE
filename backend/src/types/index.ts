// Core entity interfaces for the AI Customer Service Platform

export interface Customer {
  id: string;
  name: string;
  email: string;
  password: string; // For internal use only, never expose in API responses
  phone?: string;
  tags: string[];
  riskScore?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerPreferences {
  id: string;
  customerId: string;
  language: string;
  timezone: string;
  communicationChannel: string;
  notifications: boolean;
}

export interface Agent {
  id: string;
  name: string;
  email: string;
  password: string; // For internal use only, never expose in API responses
  role: AgentRole;
  isOnline: boolean;
  skills: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface Conversation {
  id: string;
  customerId: string;
  agentId?: string;
  status: ConversationStatus;
  channel: Channel;
  startedAt: Date;
  endedAt?: Date;
  metadata?: Record<string, any>;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderType: SenderType;
  content: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

export interface Interaction {
  id: string;
  customerId: string;
  type: string;
  data: Record<string, any>;
  timestamp: Date;
}

export interface AnalyticsEvent {
  id: string;
  type: string;
  customerId?: string;
  conversationId?: string;
  data: Record<string, any>;
  timestamp: Date;
}

// Enums
export enum AgentRole {
  AGENT = 'AGENT',
  SUPERVISOR = 'SUPERVISOR',
  ADMIN = 'ADMIN'
}

export enum ConversationStatus {
  ACTIVE = 'ACTIVE',
  RESOLVED = 'RESOLVED',
  ESCALATED = 'ESCALATED',
  CLOSED = 'CLOSED'
}

export enum Channel {
  CHAT = 'CHAT',
  EMAIL = 'EMAIL',
  PHONE = 'PHONE'
}

export enum SenderType {
  CUSTOMER = 'CUSTOMER',
  AGENT = 'AGENT',
  AI = 'AI'
}

// AI-specific enums and types
export enum IntentType {
  GREETING = 'GREETING',
  COMPLAINT = 'COMPLAINT',
  INQUIRY = 'INQUIRY',
  SUPPORT_REQUEST = 'SUPPORT_REQUEST',
  FEEDBACK = 'FEEDBACK',
  CLOSING = 'CLOSING',
  UNKNOWN = 'UNKNOWN'
}

export enum EscalationReason {
  LOW_CONFIDENCE = 'LOW_CONFIDENCE',
  COMPLEX_QUERY = 'COMPLEX_QUERY',
  SENSITIVE_TOPIC = 'SENSITIVE_TOPIC',
  USER_REQUEST = 'USER_REQUEST'
}

// Authentication types
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  type: 'customer' | 'agent';
  role?: AgentRole;
}

export interface JWTPayload {
  userId: string;
  email: string;
  type: 'customer' | 'agent';
  role?: AgentRole;
  iat?: number;
  exp?: number;
}

export interface LoginRequest {
  email: string;
  password: string;
  userType: 'customer' | 'agent';
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  phone?: string;
  userType: 'customer' | 'agent';
  role?: AgentRole;
}

export interface AuthResponse {
  success: boolean;
  token?: string;
  user?: AuthUser;
  message?: string;
}

export interface SessionData {
  userId: string;
  email: string;
  type: 'customer' | 'agent';
  role?: AgentRole;
  loginTime: string;
  lastActivity: string;
}

// Request/Response types for API operations
export interface CreateCustomerRequest {
  name: string;
  email: string;
  phone?: string;
  tags?: string[];
  preferences?: Partial<CustomerPreferences>;
}

export interface UpdateCustomerRequest {
  name?: string;
  email?: string;
  phone?: string;
  tags?: string[];
  riskScore?: number;
}

export interface CreateAgentRequest {
  name: string;
  email: string;
  role?: AgentRole;
  skills?: string[];
}

export interface UpdateAgentRequest {
  name?: string;
  email?: string;
  role?: AgentRole;
  isOnline?: boolean;
  skills?: string[];
}

export interface CreateConversationRequest {
  customerId: string;
  channel?: Channel;
  agentId?: string;
  metadata?: Record<string, any>;
}

export interface UpdateConversationRequest {
  status?: ConversationStatus;
  agentId?: string;
  endedAt?: Date;
  metadata?: Record<string, any>;
}

export interface CreateMessageRequest {
  conversationId: string;
  senderId: string;
  senderType: SenderType;
  content: string;
  metadata?: Record<string, any>;
}

// Database operation result types
export interface DatabaseResult<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface PaginationOptions {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Socket.io event types for real-time chat
export interface SocketAuthData {
  userId: string;
  userName: string;
  userType: 'customer' | 'agent';
  token: string;
}

export interface SocketJoinConversationData {
  conversationId: string;
}

export interface SocketTypingData {
  conversationId: string;
}

export interface SocketMarkReadData {
  conversationId: string;
  messageIds: string[];
}

export interface SocketUpdateStatusData {
  conversationId: string;
  status: ConversationStatus;
}

export interface SocketAssignAgentData {
  conversationId: string;
  agentId: string;
}

// Real-time event payloads
export interface NewMessageEvent {
  id: string;
  conversationId: string;
  senderId: string;
  senderType: SenderType;
  content: string;
  timestamp: Date;
  metadata?: Record<string, any>;
  deliveryStatus: 'sent' | 'delivered' | 'read';
}

export interface UserTypingEvent {
  conversationId: string;
  user: {
    id: string;
    name: string;
    type: 'customer' | 'agent';
  };
  isTyping: boolean;
}

export interface UserStatusEvent {
  userId: string;
  isOnline: boolean;
  timestamp: Date;
}

export interface ConversationStatusUpdatedEvent {
  conversationId: string;
  status: ConversationStatus;
  updatedBy: string;
  timestamp: Date;
}

export interface AgentAssignedEvent {
  conversationId: string;
  agentId: string;
  assignedBy: string;
  timestamp: Date;
}

export interface MessagesReadEvent {
  conversationId: string;
  messageIds: string[];
  readBy: string;
}

export interface ConversationHistoryEvent {
  conversationId: string;
  messages: Message[];
}

export interface UserJoinedConversationEvent {
  conversationId: string;
  user: {
    id: string;
    name: string;
    type: 'customer' | 'agent';
  };
}

export interface UserLeftConversationEvent {
  conversationId: string;
  userId: string;
}

export interface ConversationCreatedEvent {
  conversation: Conversation;
}

export interface ConversationAssignedEvent {
  conversation: Conversation;
  assignedBy: string;
}

export interface UnassignedConversationEvent {
  conversation: Conversation;
}

// Chat service types
export interface OnlineUser {
  id: string;
  name: string;
  type: 'customer' | 'agent';
  socketId: string;
  conversationIds: string[];
  isTyping: boolean;
  lastActivity: Date;
}

export interface ConversationParticipants {
  conversationId: string;
  participants: OnlineUser[];
  typingUsers: string[];
}

// AI-specific interfaces
export interface IntentClassification {
  intent: IntentType;
  confidence: number;
  metadata?: Record<string, any>;
}

export interface AIResponse {
  content: string;
  confidence: number;
  intent: IntentType;
  shouldEscalate: boolean;
  escalationReason?: EscalationReason;
  metadata?: Record<string, any>;
}

export interface ConversationContext {
  conversationId: string;
  messages: Message[];
  customerInfo?: Partial<Customer>;
  agentInfo?: Partial<Agent>;
  currentIntent?: IntentType;
  lastAIResponse?: AIResponse;
}

export interface AIConfig {
  intentThreshold: number; // Minimum confidence for intent recognition
  responseThreshold: number; // Minimum confidence for AI response
  maxContextMessages: number; // Maximum messages to include in context
  escalationKeywords: string[]; // Keywords that trigger escalation
}

// Sentiment analysis types
export enum SentimentLabel {
  POSITIVE = 'POSITIVE',
  NEGATIVE = 'NEGATIVE',
  NEUTRAL = 'NEUTRAL'
}

export enum ConversationCategory {
  BILLING = 'BILLING',
  TECHNICAL = 'TECHNICAL',
  ORDER = 'ORDER',
  ACCOUNT = 'ACCOUNT',
  FEEDBACK = 'FEEDBACK',
  GENERAL = 'GENERAL'
}

export interface SentimentResult {
  label: SentimentLabel;
  score: number; // 0-1, higher = more positive
  emotion: string;
  text: string;
}

export interface ConversationSentimentSummary {
  conversationId: string;
  overallSentiment: SentimentLabel;
  averageScore: number;
  trend: 'improving' | 'declining' | 'stable';
  recentSentiments: SentimentResult[];
  alertRequired: boolean;
}

export interface ResponseSuggestion {
  text: string;
  confidence: number;
  type: 'empathy' | 'clarification' | 'acknowledgment' | 'closing' | 'solution';
}

export interface DeescalationStrategy {
  strategy: string;
  priority: number;
}

export interface AgentAssistPayload {
  conversationId: string;
  currentSentiment: SentimentResult;
  conversationSummary: ConversationSentimentSummary;
  responseSuggestions: ResponseSuggestion[];
  category: ConversationCategory;
  deescalationStrategies: DeescalationStrategy[];
  alertRequired: boolean;
}
