// Repository exports for the AI Customer Service Platform

export * from './base.repository';
export * from './customer.repository';
export * from './agent.repository';
export * from './conversation.repository';
export * from './message.repository';
export * from './analytics.repository';

// Export repository instances for easy access
export { customerRepository } from './customer.repository';
export { agentRepository } from './agent.repository';
export { conversationRepository } from './conversation.repository';
export { messageRepository } from './message.repository';
export { analyticsRepository } from './analytics.repository';