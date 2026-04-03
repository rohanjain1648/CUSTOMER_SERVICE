import { pipeline, Pipeline } from '@xenova/transformers';
import { messageRepository } from '../repositories/message.repository';
import { conversationRepository } from '../repositories/conversation.repository';
import {
  IntentType,
  IntentClassification,
  AIResponse,
  ConversationContext,
  AIConfig,
  EscalationReason,
  Message,
  SenderType
} from '../types';

export class AIService {
  private intentClassifier: any = null;
  private responseGenerator: any = null;
  private config: AIConfig;

  constructor(config: AIConfig = {
    intentThreshold: 0.6,
    responseThreshold: 0.7,
    maxContextMessages: 10,
    escalationKeywords: ['urgent', 'emergency', 'refund', 'complaint', 'problem', 'issue', 'help', 'support']
  }) {
    this.config = config;
  }

  async initialize(): Promise<void> {
    try {
      console.log('Initializing AI models...');

      // Load intent classification model (using a lightweight text classification model)
      this.intentClassifier = await pipeline('text-classification', 'Xenova/distilbert-base-uncased-finetuned-sst-2-english');

      // For response generation, we'll use a simple rule-based approach initially
      // In production, you might want to use a more sophisticated model like GPT-2 or similar
      console.log('AI models initialized successfully');
    } catch (error) {
      console.error('Failed to initialize AI models:', error);
      throw error;
    }
  }

  async classifyIntent(message: string): Promise<IntentClassification> {
    try {
      if (!this.intentClassifier) {
        throw new Error('Intent classifier not initialized');
      }

      // Use the model for basic sentiment analysis as a proxy for intent
      const result = await this.intentClassifier(message, { topk: 1 });

      // Map sentiment to intent types (simplified mapping)
      const sentiment = result[0].label.toLowerCase();
      const confidence = result[0].score;

      let intent: IntentType;
      if (sentiment === 'negative') {
        intent = IntentType.COMPLAINT;
      } else if (message.toLowerCase().includes('hello') || message.toLowerCase().includes('hi')) {
        intent = IntentType.GREETING;
      } else if (message.toLowerCase().includes('?')) {
        intent = IntentType.INQUIRY;
      } else if (message.toLowerCase().includes('thank')) {
        intent = IntentType.CLOSING;
      } else {
        intent = IntentType.UNKNOWN;
      }

      return {
        intent,
        confidence,
        metadata: { sentiment, rawResult: result }
      };
    } catch (error) {
      console.error('Intent classification failed:', error);
      return {
        intent: IntentType.UNKNOWN,
        confidence: 0,
        metadata: { error: error instanceof Error ? error.message : String(error) }
      };
    }
  }

  async generateResponse(intent: IntentType, context: ConversationContext): Promise<AIResponse> {
    try {
      const confidence = this.calculateResponseConfidence(intent, context);
      const shouldEscalate = this.shouldEscalate(intent, context, confidence);

      let content: string;
      let escalationReason: EscalationReason | undefined;

      if (shouldEscalate) {
        escalationReason = this.getEscalationReason(intent, context, confidence);
        content = this.getEscalationMessage(escalationReason);
      } else {
        content = this.getIntentBasedResponse(intent, context);
      }

      return {
        content,
        confidence,
        intent,
        shouldEscalate,
        escalationReason,
        metadata: {
          contextLength: context.messages.length,
          lastMessageTime: context.messages[context.messages.length - 1]?.timestamp
        }
      };
    } catch (error) {
      console.error('Response generation failed:', error);
      return {
        content: "I'm sorry, I'm having trouble processing your request. Let me connect you with a human agent.",
        confidence: 0,
        intent: IntentType.UNKNOWN,
        shouldEscalate: true,
        escalationReason: EscalationReason.LOW_CONFIDENCE,
        metadata: { error: error instanceof Error ? error.message : String(error) }
      };
    }
  }

  private calculateResponseConfidence(intent: IntentType, context: ConversationContext): number {
    let confidence = 0.5; // Base confidence

    // Higher confidence for clear intents
    if (intent === IntentType.GREETING || intent === IntentType.CLOSING) {
      confidence += 0.3;
    }

    // Lower confidence for unknown intents
    if (intent === IntentType.UNKNOWN) {
      confidence -= 0.2;
    }

    // Consider conversation context
    if (context.messages.length > 5) {
      confidence += 0.1;
    }

    return Math.min(Math.max(confidence, 0), 1);
  }

  private shouldEscalate(intent: IntentType, context: ConversationContext, confidence: number): boolean {
    // Escalate if confidence is too low
    if (confidence < this.config.responseThreshold) {
      return true;
    }

    // Escalate for certain intents
    if (intent === IntentType.COMPLAINT || intent === IntentType.UNKNOWN) {
      return true;
    }

    // Check for escalation keywords in recent messages
    const recentMessages = context.messages.slice(-3);
    for (const message of recentMessages) {
      const content = message.content.toLowerCase();
      if (this.config.escalationKeywords.some(keyword => content.includes(keyword))) {
        return true;
      }
    }

    return false;
  }

  private getEscalationReason(intent: IntentType, context: ConversationContext, confidence: number): EscalationReason {
    if (confidence < this.config.responseThreshold) {
      return EscalationReason.LOW_CONFIDENCE;
    }

    if (intent === IntentType.COMPLAINT) {
      return EscalationReason.SENSITIVE_TOPIC;
    }

    if (intent === IntentType.UNKNOWN) {
      return EscalationReason.COMPLEX_QUERY;
    }

    return EscalationReason.USER_REQUEST;
  }

  private getEscalationMessage(reason: EscalationReason): string {
    switch (reason) {
      case EscalationReason.LOW_CONFIDENCE:
        return "I'm not entirely sure how to best help you with this. Let me connect you with a human agent who can assist you better.";
      case EscalationReason.SENSITIVE_TOPIC:
        return "I understand this is an important matter. Let me transfer you to a human agent who can provide the best support.";
      case EscalationReason.COMPLEX_QUERY:
        return "This seems like a complex issue that would be better handled by one of our human agents. Please hold while I connect you.";
      default:
        return "Let me connect you with a human agent to ensure you get the best assistance.";
    }
  }

  private getIntentBasedResponse(intent: IntentType, context: ConversationContext): string {
    switch (intent) {
      case IntentType.GREETING:
        return "Hello! Welcome to our customer service. How can I help you today?";

      case IntentType.INQUIRY:
        return "I'd be happy to help answer your question. Could you please provide more details about what you're looking for?";

      case IntentType.SUPPORT_REQUEST:
        return "I understand you need support. Let me help you with that. What specific assistance do you need?";

      case IntentType.FEEDBACK:
        return "Thank you for your feedback! We appreciate you taking the time to share your thoughts with us.";

      case IntentType.CLOSING:
        return "You're welcome! If you need any further assistance in the future, feel free to reach out. Have a great day!";

      default:
        return "Thank you for your message. How else can I assist you today?";
    }
  }

  async getConversationContext(conversationId: string): Promise<ConversationContext> {
    try {
      const messagesResult = await messageRepository.findRecentMessages(conversationId, this.config.maxContextMessages);
      const messages = messagesResult.success && messagesResult.data ? messagesResult.data : [];

      const conversationResult = await conversationRepository.findById(conversationId);
      const conversation = conversationResult.success && conversationResult.data ? conversationResult.data : null;

      const lastCustomerMessage = messages
        .filter(m => m.senderType === SenderType.CUSTOMER)
        .pop();

      let currentIntent: IntentType | undefined;
      if (lastCustomerMessage) {
        const classification = await this.classifyIntent(lastCustomerMessage.content);
        currentIntent = classification.intent;
      }

      return {
        conversationId,
        messages,
        customerInfo: conversation ? { id: conversation.customerId } : undefined,
        agentInfo: conversation?.agentId ? { id: conversation.agentId } : undefined,
        currentIntent
      };
    } catch (error) {
      console.error('Failed to get conversation context:', error);
      return {
        conversationId,
        messages: []
      };
    }
  }

  async processMessage(conversationId: string, message: string): Promise<AIResponse> {
    try {
      const context = await this.getConversationContext(conversationId);
      const intentClassification = await this.classifyIntent(message);

      const currentMessage: Message = {
        id: 'temp',
        conversationId,
        senderId: 'customer',
        senderType: SenderType.CUSTOMER,
        content: message,
        timestamp: new Date()
      };

      const updatedContext: ConversationContext = {
        ...context,
        messages: [...context.messages, currentMessage],
        currentIntent: intentClassification.intent
      };

      const response = await this.generateResponse(intentClassification.intent, updatedContext);
      return response;
    } catch (error) {
      console.error('Failed to process message:', error);
      return {
        content: "I'm sorry, I'm experiencing technical difficulties. Let me connect you with a human agent.",
        confidence: 0,
        intent: IntentType.UNKNOWN,
        shouldEscalate: true,
        escalationReason: EscalationReason.LOW_CONFIDENCE,
        metadata: { error: error instanceof Error ? error.message : String(error) }
      };
    }
  }

  updateConfig(newConfig: Partial<AIConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  getConfig(): AIConfig {
    return { ...this.config };
  }
}

export const aiService = new AIService();
