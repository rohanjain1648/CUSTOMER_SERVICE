# Database Layer Implementation

This document describes the implementation of the core data models and database layer for the AI Customer Service Platform.

## Overview

The database layer has been implemented using:
- **Prisma ORM** for database operations and migrations
- **PostgreSQL** as the primary database
- **Redis** for caching and session management
- **TypeScript** for type safety and interfaces
- **Repository pattern** for data access abstraction

## Architecture

### Core Components

1. **Types & Interfaces** (`src/types/index.ts`)
   - TypeScript interfaces for all entities
   - Enums for status values and types
   - Request/Response types for API operations

2. **Database Configuration** (`src/config/database.ts`)
   - Prisma client setup with connection pooling
   - Health check and monitoring functions
   - Transaction support with retry logic
   - Graceful shutdown handling

3. **Repository Layer** (`src/repositories/`)
   - Base repository interface with common CRUD operations
   - Entity-specific repositories with specialized methods
   - Error handling and result wrapping
   - Pagination support

4. **Database Service** (`src/services/database.service.ts`)
   - High-level database operations
   - Health monitoring and metrics
   - Transaction management
   - Service lifecycle management

## Database Schema

### Core Entities

#### Customers
- **Table**: `customers`
- **Fields**: id, name, email, phone, tags, riskScore, createdAt, updatedAt
- **Relations**: One-to-many with conversations, interactions; One-to-one with preferences

#### Customer Preferences
- **Table**: `customer_preferences`
- **Fields**: id, customerId, language, timezone, communicationChannel, notifications
- **Relations**: Belongs to customer

#### Agents
- **Table**: `agents`
- **Fields**: id, name, email, role, isOnline, skills, createdAt, updatedAt
- **Relations**: One-to-many with conversations

#### Conversations
- **Table**: `conversations`
- **Fields**: id, customerId, agentId, status, channel, startedAt, endedAt, metadata
- **Relations**: Belongs to customer and agent; One-to-many with messages

#### Messages
- **Table**: `messages`
- **Fields**: id, conversationId, senderId, senderType, content, timestamp, metadata
- **Relations**: Belongs to conversation

#### Interactions
- **Table**: `interactions`
- **Fields**: id, customerId, type, data, timestamp
- **Relations**: Belongs to customer

#### Analytics Events
- **Table**: `analytics_events`
- **Fields**: id, type, customerId, conversationId, data, timestamp
- **Relations**: None (denormalized for analytics)

## Repository Implementations

### Customer Repository
- CRUD operations for customers
- Find by email, tags, risk score
- Preference management
- Risk score updates

### Agent Repository
- CRUD operations for agents
- Find by role, skills, online status
- Workload tracking
- Status management

### Conversation Repository
- CRUD operations for conversations
- Find by customer, agent, status, channel
- Status updates and agent assignment
- Metrics and reporting

### Message Repository
- Create and read operations (messages are immutable)
- Find by conversation, sender, type
- Search functionality
- Recent message retrieval

### Analytics Repository
- Event and interaction tracking
- Time-based queries
- Aggregation and counting
- Data cleanup operations

## Features Implemented

### 1. TypeScript Interfaces ✅
- Complete type definitions for all entities
- Request/Response types for API operations
- Enum definitions for status values

### 2. Database Models with Prisma ✅
- Full schema definition in `prisma/schema.prisma`
- Proper relationships and constraints
- Migration scripts generated

### 3. CRUD Operations ✅
- Complete CRUD for all entities
- Specialized methods for business logic
- Error handling and validation

### 4. Connection Pooling ✅
- Prisma client configuration with pooling
- Connection health monitoring
- Retry logic for failed connections

### 5. Error Handling ✅
- Comprehensive error catching and logging
- Structured error responses
- Transaction rollback on failures

## Usage Examples

### Creating a Customer
```typescript
import { customerRepository } from './repositories';

const result = await customerRepository.create({
  name: 'John Doe',
  email: 'john@example.com',
  phone: '+1234567890',
  tags: ['premium', 'support'],
  preferences: {
    language: 'en',
    timezone: 'UTC',
    communicationChannel: 'chat',
    notifications: true
  }
});

if (result.success) {
  console.log('Customer created:', result.data);
} else {
  console.error('Error:', result.error);
}
```

### Finding Conversations
```typescript
import { conversationRepository } from './repositories';

const result = await conversationRepository.findByCustomerId(
  'customer-id',
  { page: 1, limit: 10 }
);

if (result.success) {
  console.log('Conversations:', result.data);
}
```

### Using Transactions
```typescript
import { databaseService } from './services/database.service';

const result = await databaseService.executeInTransaction(async (repositories) => {
  const customer = await repositories.customer.create(customerData);
  const conversation = await repositories.conversation.create({
    customerId: customer.data!.id
  });
  
  return { customer: customer.data!, conversation: conversation.data! };
});
```

## Health Monitoring

The database service includes comprehensive health monitoring:

- **Connection Status**: Real-time database connectivity
- **Latency Monitoring**: Query response times
- **Migration Status**: Schema version tracking
- **Repository Health**: Individual repository functionality
- **Metrics Collection**: Connection pool statistics

Access health information via:
```typescript
const health = await databaseService.getHealthStatus();
console.log('Database health:', health);
```

## Testing

Comprehensive test suite included in `src/tests/database.test.ts`:
- Repository CRUD operations
- Error handling scenarios
- Transaction support
- Health monitoring
- Performance metrics

Run tests with:
```bash
npm test
```

## API Endpoints for Testing

Test endpoints available at `/api/test/`:
- `GET /api/test/health` - Database health status
- `GET /api/test/customers` - List customers
- `POST /api/test/customers` - Create customer
- `GET /api/test/agents` - List agents
- `POST /api/test/agents` - Create agent
- `GET /api/test/conversations` - List conversations
- `POST /api/test/conversations` - Create conversation
- `GET /api/test/messages/:conversationId` - Get messages
- `POST /api/test/messages` - Create message
- `GET /api/test/analytics/events` - Get event counts
- `POST /api/test/analytics/events` - Create event
- `POST /api/test/test-transaction` - Test transaction

## Migration

To apply the database schema:

1. Ensure PostgreSQL is running
2. Set `DATABASE_URL` in `.env`
3. Run migration:
   ```bash
   npx prisma migrate dev --name init
   ```

Or apply the generated SQL manually:
```bash
psql -d ai_customer_service -f prisma/init_migration.sql
```

## Requirements Satisfied

This implementation satisfies the following requirements from the specification:

- **Requirement 5.2**: Personalized customer interactions with preference storage
- **Requirement 6.1**: CRM integration support through structured data models
- **Requirement 7.4**: Comprehensive audit logging and data retention

## Next Steps

The database layer is now ready for:
1. API endpoint implementation
2. Real-time chat functionality
3. AI service integration
4. Analytics and reporting features
5. Authentication and authorization