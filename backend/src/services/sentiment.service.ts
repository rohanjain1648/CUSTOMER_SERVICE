import { pipeline } from '@xenova/transformers';
import {
  SentimentResult,
  SentimentLabel,
  ConversationSentimentSummary,
  ResponseSuggestion,
  ConversationCategory,
  DeescalationStrategy,
  AgentAssistPayload
} from '../types';
import { messageRepository } from '../repositories/message.repository';
import { SenderType } from '../types';

export class SentimentService {
  private sentimentPipeline: any = null;
  private initialized = false;

  async initialize(): Promise<void> {
    try {
      console.log('Initializing sentiment analysis model...');
      this.sentimentPipeline = await pipeline(
        'text-classification',
        'Xenova/distilbert-base-uncased-finetuned-sst-2-english'
      );
      this.initialized = true;
      console.log('Sentiment model initialized');
    } catch (error) {
      console.error('Failed to initialize sentiment model:', error);
      // Non-fatal: fall back to rule-based analysis
    }
  }

  async analyzeSentiment(text: string): Promise<SentimentResult> {
    const score = await this.getSentimentScore(text);
    const label = this.scoreToLabel(score);
    const emotion = this.detectEmotion(text, score);

    return { label, score, emotion, text };
  }

  private async getSentimentScore(text: string): Promise<number> {
    if (this.initialized && this.sentimentPipeline) {
      try {
        const result = await this.sentimentPipeline(text, { topk: 1 });
        const item = result[0];
        // Model returns POSITIVE/NEGATIVE with a score
        return item.label === 'POSITIVE' ? item.score : 1 - item.score;
      } catch {
        // fall through to rule-based
      }
    }
    return this.ruleBasedScore(text);
  }

  private ruleBasedScore(text: string): number {
    const lower = text.toLowerCase();
    const negativeWords = ['angry', 'frustrated', 'terrible', 'awful', 'horrible', 'worst', 'hate', 'useless', 'broken', 'scam', 'refund', 'cancel', 'unacceptable'];
    const positiveWords = ['great', 'excellent', 'amazing', 'wonderful', 'thank', 'perfect', 'love', 'happy', 'satisfied', 'helpful'];

    let score = 0.5;
    for (const w of negativeWords) if (lower.includes(w)) score -= 0.1;
    for (const w of positiveWords) if (lower.includes(w)) score += 0.1;
    return Math.min(Math.max(score, 0), 1);
  }

  private scoreToLabel(score: number): SentimentLabel {
    if (score >= 0.65) return SentimentLabel.POSITIVE;
    if (score <= 0.35) return SentimentLabel.NEGATIVE;
    return SentimentLabel.NEUTRAL;
  }

  private detectEmotion(text: string, score: number): string {
    const lower = text.toLowerCase();
    if (lower.includes('angry') || lower.includes('furious') || lower.includes('outraged')) return 'angry';
    if (lower.includes('frustrated') || lower.includes('annoyed')) return 'frustrated';
    if (lower.includes('confused') || lower.includes("don't understand") || lower.includes('unclear')) return 'confused';
    if (lower.includes('urgent') || lower.includes('emergency') || lower.includes('asap')) return 'urgent';
    if (score >= 0.65) return 'satisfied';
    if (score <= 0.35) return 'dissatisfied';
    return 'neutral';
  }

  async analyzeConversation(conversationId: string): Promise<ConversationSentimentSummary> {
    const result = await messageRepository.findRecentMessages(conversationId, 20);
    const messages = result.success && result.data ? result.data : [];

    const customerMessages = messages.filter(m => m.senderType === SenderType.CUSTOMER);
    if (customerMessages.length === 0) {
      return {
        conversationId,
        overallSentiment: SentimentLabel.NEUTRAL,
        averageScore: 0.5,
        trend: 'stable',
        recentSentiments: [],
        alertRequired: false
      };
    }

    const sentiments = await Promise.all(
      customerMessages.map(m => this.analyzeSentiment(m.content))
    );

    const scores = sentiments.map(s => s.score);
    const averageScore = scores.reduce((a, b) => a + b, 0) / scores.length;
    const overallSentiment = this.scoreToLabel(averageScore);

    // Detect trend from last 3 messages
    const trend = this.detectTrend(scores);
    const alertRequired = averageScore <= 0.3 || trend === 'declining';

    return {
      conversationId,
      overallSentiment,
      averageScore,
      trend,
      recentSentiments: sentiments.slice(-5),
      alertRequired
    };
  }

  private detectTrend(scores: number[]): 'improving' | 'declining' | 'stable' {
    if (scores.length < 2) return 'stable';
    const recent = scores.slice(-3);
    const first = recent[0];
    const last = recent[recent.length - 1];
    const diff = last - first;
    if (diff > 0.15) return 'improving';
    if (diff < -0.15) return 'declining';
    return 'stable';
  }

  suggestResponses(sentiment: SentimentResult, conversationContext: string[]): ResponseSuggestion[] {
    const suggestions: ResponseSuggestion[] = [];

    if (sentiment.label === SentimentLabel.NEGATIVE) {
      suggestions.push(
        { text: "I completely understand your frustration, and I sincerely apologize for the inconvenience. Let me resolve this for you right away.", confidence: 0.9, type: 'empathy' },
        { text: "I'm sorry to hear you're having this experience. Can you share more details so I can find the best solution?", confidence: 0.85, type: 'clarification' }
      );
    } else if (sentiment.emotion === 'urgent') {
      suggestions.push(
        { text: "I understand this is urgent. I'm prioritizing your case right now.", confidence: 0.92, type: 'acknowledgment' }
      );
    } else if (sentiment.label === SentimentLabel.POSITIVE) {
      suggestions.push(
        { text: "I'm glad I could help! Is there anything else I can assist you with today?", confidence: 0.88, type: 'closing' }
      );
    } else {
      suggestions.push(
        { text: "Thank you for reaching out. I'd be happy to help you with that.", confidence: 0.8, type: 'acknowledgment' },
        { text: "Could you provide a bit more detail so I can assist you more effectively?", confidence: 0.75, type: 'clarification' }
      );
    }

    return suggestions;
  }

  categorizeConversation(messages: { content: string; senderType: SenderType }[]): ConversationCategory {
    const allText = messages.map(m => m.content.toLowerCase()).join(' ');

    if (allText.includes('refund') || allText.includes('return') || allText.includes('money back')) return ConversationCategory.BILLING;
    if (allText.includes('broken') || allText.includes('not working') || allText.includes('error') || allText.includes('bug')) return ConversationCategory.TECHNICAL;
    if (allText.includes('ship') || allText.includes('delivery') || allText.includes('order') || allText.includes('track')) return ConversationCategory.ORDER;
    if (allText.includes('account') || allText.includes('password') || allText.includes('login') || allText.includes('access')) return ConversationCategory.ACCOUNT;
    if (allText.includes('feedback') || allText.includes('suggest') || allText.includes('improve')) return ConversationCategory.FEEDBACK;
    return ConversationCategory.GENERAL;
  }

  getDeescalationStrategies(sentiment: SentimentResult): DeescalationStrategy[] {
    const strategies: DeescalationStrategy[] = [];

    if (sentiment.emotion === 'angry') {
      strategies.push(
        { strategy: 'Acknowledge the customer\'s frustration explicitly before offering solutions', priority: 1 },
        { strategy: 'Avoid defensive language; use "I understand" and "I\'m sorry"', priority: 2 },
        { strategy: 'Offer a concrete resolution or escalate to a supervisor', priority: 3 }
      );
    } else if (sentiment.emotion === 'frustrated') {
      strategies.push(
        { strategy: 'Validate their experience and show empathy', priority: 1 },
        { strategy: 'Provide a clear timeline for resolution', priority: 2 }
      );
    } else if (sentiment.emotion === 'confused') {
      strategies.push(
        { strategy: 'Use simple, clear language and avoid jargon', priority: 1 },
        { strategy: 'Break down the solution into numbered steps', priority: 2 }
      );
    }

    return strategies;
  }

  async buildAgentAssistPayload(conversationId: string, latestMessage: string): Promise<AgentAssistPayload> {
    const [sentiment, conversationSummary] = await Promise.all([
      this.analyzeSentiment(latestMessage),
      this.analyzeConversation(conversationId)
    ]);

    const messagesResult = await messageRepository.findRecentMessages(conversationId, 10);
    const messages = messagesResult.success && messagesResult.data ? messagesResult.data : [];

    const suggestions = this.suggestResponses(sentiment, messages.map(m => m.content));
    const category = this.categorizeConversation(messages);
    const deescalationStrategies = sentiment.label === SentimentLabel.NEGATIVE
      ? this.getDeescalationStrategies(sentiment)
      : [];

    return {
      conversationId,
      currentSentiment: sentiment,
      conversationSummary,
      responseSuggestions: suggestions,
      category,
      deescalationStrategies,
      alertRequired: conversationSummary.alertRequired
    };
  }
}

export const sentimentService = new SentimentService();
