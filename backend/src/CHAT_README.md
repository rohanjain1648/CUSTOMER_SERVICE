# Real-Time Chat Infrastructure

This document describes the real-time chat infrastructure implementation for the AI Customer Service Platform.

## Overview

The chat infrastructure provides real-time communication capabilities between customers and agents using WebSocket connections via Socket.io. It includes message persistence, conversation management, typing indicators, and online status tracking.

## Architecture

### Components

1. **ChatService** - Core service managing WebSocket connections and real-time events
2. **Chat Routes** - REST API endpoints for chat-related operations
3. **Socket Middleware** - Authentication and authorization for WebSocket connections
4. **Message Repository** - Database operations for messages
5. **Conversation Repository** - Database operations for conversations

### Key Features

- Real-time message broadcasting
- Conversation status tracking
- Typing indicators
- Online/offline status
- Message read receipts
- Agent assignment
- Conversation history
- Message search

## Socket.io Events

### Client to Server Events

| Event | Data | Description |
|-------|------|-------------|
| `authenticate` | `SocketAuthData` | Manual authentication (optional, JWT middleware handles auto-auth) |
| `join_conversation` | `{conversationId: string}` | Join a conversation room |
| `leave_conversation` | `{conversationId: string}` | Leave a conversation room |
| `send_message` | `CreateMessageRequest` | Send a message to a conversation |
| `typing_start` | `{conversationId: string}` | Start typing indicator |
| `typing_stop` | `{conversationId: string}` | Stop typing indicator |
| `mark_messages_read` | `{conversationId: string, messageIds: string[]}` | Mark messages as read |
| `update_conversation_status` | `{conversationId: string, status: ConversationStatus}` | Update conversation status (agents only) |
| `assign_agent` | `{conversationId: string, agentId: string}` | Assign agent to conversation (agents only) |

### Server to Client Events

| Event | Data | Description |
|-------|------|-------------|
| `authenticated` | `{user: UserInfo, activeConversations: Conversation[]}` | Successful authentication |
| `auth_error` | `{message: string}` | Authentication error |
| `new_message` | `ChatMessage` | New message in conversation |
| `user_typing` | `UserTypingEvent` | User typing status change |
| `user_status_changed` | `UserStatusEvent` | User online/offline status |
| `conversation_history` | `{conversationId: string, messages: Message[]}` | Conversation message history |
| `user_joined_conversation` | `UserJoinedConversationEvent` | User joined conversation |
| `user_left_conversation` | `UserLeftConversationEvent` | User left conversation |
| `messages_read` | `MessagesReadEvent` | Messages marked as read |
| `conversation_status_updated` | `ConversationStatusUpdatedEvent` | Conversation status changed |
| `agent_assigned` | `AgentAssignedEvent` | Agent assigned to conversation |
| `conversation_created` | `ConversationCreatedEvent` | New conversation created |
| `conversation_assigned` | `ConversationAssignedEvent` | Conversation assigned to agent |
| `unassigned_conversation` | `UnassignedConversationEvent` | New unassigned conversation |
| `error` | `{message: string}` | General error message |

## REST API Endpoints

### Conversations

- `GET /api/chat/conversations` - Get user's conversations
- `GET /api/chat/conversations/:id` - Get specific conversation with messages
- `POST /api/chat/conversations` - Create new conversation
- `PATCH /api/chat/conversations/:id/status` - Update conversation status
- `PATCH /api/chat/conversations/:id/assign` - Assign agent to conversation
- `GET /api/chat/conversations/unassigned` - Get unassigned conversations (agents only)

### Messages

- `GET /api/chat/conversations/:id/messages` - Get conversation messages
- `POST /api/chat/conversations/:id/messages` - Send message (REST fallback)
- `GET /api/chat/messages/search` - Search messages

## Authentication

### WebSocket Authentication

WebSocket connections are authenticated using JWT tokens passed in the connection handshake:

```javascript
const socket = io('http://localhost:3001', {
  auth: {
    token: 'your-jwt-token'
  }
});
```

### REST API Authentication

REST endpoints use the standard JWT authentication middleware. Include the token in the Authorization header:

```
Authorization: Bearer your-jwt-token
```

## Usage Examples

### Client Connection

```javascript
import io from 'socket.io-client';

const socket = io('http://localhost:3001', {
  auth: {
    token: localStorage.getItem('authToken')
  }
});

// Handle authentication
socket.on('authenticated', (data) => {
  console.log('Authenticated as:', data.user);
  console.log('Active conversations:', data.activeConversations);
});

socket.on('auth_error', (error) => {
  console.error('Authentication failed:', error.message);
});
```

### Joining a Conversation

```javascript
// Join conversation
socket.emit('join_conversation', { conversationId: 'conv-123' });

// Listen for conversation history
socket.on('conversation_history', (data) => {
  console.log('Messages:', data.messages);
});

// Listen for new messages
socket.on('new_message', (message) => {
  console.log('New message:', message);
});
```

### Sending Messages

```javascript
// Send message via WebSocket (recommended)
socket.emit('send_message', {
  conversationId: 'conv-123',
  content: 'Hello, I need help with my order',
  senderType: 'CUSTOMER'
});

// Or via REST API
fetch('/api/chat/conversations/conv-123/messages', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  },
  body: JSON.stringify({
    content: 'Hello, I need help with my order'
  })
});
```

### Typing Indicators

```javascript
// Start typing
socket.emit('typing_start', { conversationId: 'conv-123' });

// Stop typing (automatically stops after 3 seconds)
socket.emit('typing_stop', { conversationId: 'conv-123' });

// Listen for typing events
socket.on('user_typing', (event) => {
  if (event.isTyping) {
    console.log(`${event.user.name} is typing...`);
  } else {
    console.log(`${event.user.name} stopped typing`);
  }
});
```

### Agent Operations

```javascript
// Assign agent to conversation (agents only)
socket.emit('assign_agent', {
  conversationId: 'conv-123',
  agentId: 'agent-456'
});

// Update conversation status (agents only)
socket.emit('update_conversation_status', {
  conversationId: 'conv-123',
  status: 'RESOLVED'
});

// Listen for assignment notifications
socket.on('conversation_assigned', (data) => {
  console.log('New conversation assigned:', data.conversation);
});
```

## Data Persistence

### Message Storage

- Messages are stored in PostgreSQL via Prisma ORM
- Recent messages (last 100) are cached in Redis for quick access
- Message history is paginated for performance

### Conversation Management

- Conversations track status, participants, and metadata
- Status changes are logged and broadcasted in real-time
- Agent assignments are tracked with timestamps

### Session Management

- Connected users are stored in memory and Redis
- User sessions persist across server restarts via Redis
- Online status is tracked and broadcasted to relevant users

## Performance Considerations

### Scalability

- Redis is used for caching and pub/sub messaging
- Database queries are optimized with proper indexing
- Message history is paginated to prevent large data transfers
- Connection limits can be configured per server instance

### Real-time Features

- Typing indicators auto-expire after 3 seconds
- Message broadcasting is limited to conversation participants
- Online status updates are throttled to prevent spam

## Error Handling

### Connection Errors

- Invalid JWT tokens result in immediate disconnection
- Missing authentication triggers auth_error event
- Network disconnections are handled gracefully with reconnection

### Message Errors

- Failed message sends trigger error events
- Database errors are logged and user-friendly errors returned
- Validation errors provide specific feedback

## Security

### Authentication

- All WebSocket connections require valid JWT tokens
- Token validation happens on connection and can be refreshed
- User permissions are checked for each operation

### Authorization

- Users can only access their own conversations
- Agents have additional permissions for management operations
- Conversation access is validated on join attempts

### Data Protection

- Message content is not logged in production
- Personal data handling follows GDPR compliance
- Audit trails are maintained for all operations

## Testing

Run the chat tests:

```bash
npm test -- chat.test.ts
```

The test suite covers:
- Service initialization
- Message creation and persistence
- Conversation management
- Error handling scenarios

## Configuration

### Environment Variables

- `JWT_SECRET` - Secret for JWT token verification
- `REDIS_URL` - Redis connection string
- `DATABASE_URL` - PostgreSQL connection string
- `CORS_ORIGIN` - Allowed CORS origins for WebSocket connections

### Socket.io Configuration

The Socket.io server is configured with:
- CORS support for frontend connections
- Authentication middleware
- Error handling and logging
- Connection timeout settings

## Monitoring

### Metrics

- Connected user count
- Active conversation count
- Message throughput
- Error rates

### Logging

- Connection events
- Authentication attempts
- Message sending/receiving
- Error conditions

## Future Enhancements

- Message encryption for sensitive conversations
- File attachment support
- Voice/video call integration
- Advanced message formatting (markdown, mentions)
- Message reactions and threading
- Conversation archiving and search
- Performance analytics and monitoring
- Load balancing across multiple server instances