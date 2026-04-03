# Authentication and User Management System

This document describes the authentication and user management system implemented for the AI Customer Service Platform.

## Overview

The authentication system provides JWT-based authentication for both customers and agents, with role-based access control, session management using Redis, and comprehensive user profile management.

## Features Implemented

### 1. JWT-Based Authentication
- **Token Generation**: Secure JWT tokens with configurable expiration
- **Token Verification**: Middleware for validating JWT tokens
- **Session Management**: Redis-based session storage with automatic expiration

### 2. User Registration and Login
- **Customer Registration**: `/api/auth/register` with userType: 'customer'
- **Agent Registration**: `/api/auth/register` with userType: 'agent'
- **Login**: `/api/auth/login` with email, password, and userType
- **Logout**: `/api/auth/logout` with session cleanup

### 3. Role-Based Access Control
- **Agent Roles**: AGENT, SUPERVISOR, ADMIN
- **Permission System**: Resource and action-based permissions
- **Middleware**: `requireRole`, `requireAgent`, `requireCustomer`, `requirePermission`

### 4. Customer Profile Management
- **Profile Access**: `/api/customers/profile` - Get current customer profile
- **Profile Update**: `/api/customers/profile` - Update customer information
- **Preferences**: `/api/customers/preferences` - Manage customer preferences
- **Caching**: Redis caching for improved performance

### 5. Agent Management
- **Profile Management**: `/api/agents/profile` - Agent profile operations
- **Status Management**: `/api/agents/status` - Online/offline status
- **Role Management**: `/api/agents/:id/role` - Admin-only role updates
- **Password Management**: `/api/agents/:id/password` - Secure password updates

## API Endpoints

### Authentication Endpoints
```
POST /api/auth/register     - Register new user
POST /api/auth/login        - User login
POST /api/auth/logout       - User logout
GET  /api/auth/me          - Get current user profile
POST /api/auth/verify      - Verify JWT token
```

### Customer Endpoints
```
GET  /api/customers/profile      - Get customer profile
PUT  /api/customers/profile      - Update customer profile
GET  /api/customers/preferences  - Get customer preferences
PUT  /api/customers/preferences  - Update customer preferences
GET  /api/customers/:id          - Get customer by ID (admin/supervisor)
```

### Agent Endpoints
```
GET  /api/agents/profile         - Get agent profile
PUT  /api/agents/profile         - Update agent profile
PUT  /api/agents/status          - Update online status
GET  /api/agents                 - List agents (supervisor/admin)
PUT  /api/agents/:id/role        - Update agent role (admin)
PUT  /api/agents/:id/password    - Update password
```

## Security Features

### Password Security
- **Bcrypt Hashing**: All passwords hashed with bcrypt (12 rounds)
- **Password Validation**: Minimum 6 characters required
- **Secure Updates**: Current password verification for self-updates

### Session Security
- **Redis Sessions**: Secure session storage with automatic expiration
- **Activity Tracking**: Last activity timestamp updates
- **Session Cleanup**: Automatic cleanup on logout

### Access Control
- **JWT Validation**: All protected routes require valid JWT
- **Role Verification**: Role-based access to sensitive operations
- **Ownership Checks**: Users can only access their own resources (unless admin)

## Database Schema Updates

### Added Password Fields
```sql
-- Customers table
ALTER TABLE "customers" ADD COLUMN "password" TEXT NOT NULL;

-- Agents table  
ALTER TABLE "agents" ADD COLUMN "password" TEXT NOT NULL;
```

## Environment Variables

Required environment variables for authentication:
```env
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRES_IN=24h
REDIS_URL=redis://localhost:6379
```

## Usage Examples

### Register a Customer
```javascript
POST /api/auth/register
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "securepassword",
  "userType": "customer",
  "phone": "+1234567890"
}
```

### Login
```javascript
POST /api/auth/login
{
  "email": "john@example.com",
  "password": "securepassword",
  "userType": "customer"
}
```

### Access Protected Route
```javascript
GET /api/customers/profile
Headers: {
  "Authorization": "Bearer <jwt_token>"
}
```

## Error Handling

The system provides comprehensive error handling with standardized error responses:

```javascript
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "timestamp": "2023-10-13T10:00:00.000Z"
  }
}
```

Common error codes:
- `UNAUTHORIZED`: Missing or invalid token
- `FORBIDDEN`: Insufficient permissions
- `VALIDATION_ERROR`: Invalid input data
- `USER_NOT_FOUND`: User does not exist
- `EMAIL_TAKEN`: Email already in use

## Testing

Basic unit tests are included in `src/tests/auth.test.ts` covering:
- Token verification
- Role checking
- Permission validation

## Next Steps

The authentication system is now ready for integration with:
1. Real-time chat infrastructure (Task 4)
2. AI chatbot engine (Task 5)
3. Performance dashboard (Task 8)

All subsequent tasks can now use the authentication middleware to secure their endpoints and identify users.