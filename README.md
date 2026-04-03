# AI Customer Service Platform

An intelligent, full-stack customer service platform that combines AI-powered chatbots, real-time human agent assistance, and analytics to help businesses scale their support operations without sacrificing quality.

---

## The Problem It Solves

Modern customer support teams face a constant tension: customers expect instant, accurate responses 24/7, but hiring enough agents to meet that demand is expensive and hard to scale. At the same time, fully automated bots often frustrate users when they can't handle nuanced or complex issues.

This platform bridges that gap by:
- 🛡️ Compliance and audit logging

## Tech Stack

- **Frontend**: React 18 + TypeScript + Material-UI + Socket.io Client
- **Backend**: Node.js + Express + TypeScript + Socket.io
- **Database**: PostgreSQL with Prisma ORM
- **Cache/Messaging**: Redis
- **AI/ML**: Hugging Face Transformers (to be integrated)
- **Containerization**: Docker & Docker Compose

## Quick Start

### Prerequisites

- Node.js 18+ 
- Docker and Docker Compose
- Git

### Development Setup

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd ai-customer-service-platform
   ```

2. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Start with Docker Compose (Recommended)**
   ```bash
   docker-compose up -d
   ```
   
   This will start:
   - PostgreSQL database on port 5432
   - Redis on port 6379
   - Backend API on port 3001
   - Frontend app on port 3000

4. **Or run locally**
   
   Start infrastructure:
   ```bash
   docker-compose up -d postgres redis
   ```
   
   Backend:
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma db push
   npm run dev
   ```
   
   Frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

### Database Setup

1. **Generate Prisma client**
   ```bash
   cd backend
   npx prisma generate
   ```

2. **Push schema to database**
   ```bash
   npx prisma db push
   ```

3. **View database (optional)**
   ```bash
   npx prisma studio
   ```

## Project Structure

```
ai-customer-service-platform/
├── backend/                 # Node.js API server
│   ├── src/
│   │   ├── config/         # Database and Redis configuration
│   │   └── index.ts        # Main server file
│   ├── prisma/
│   │   └── schema.prisma   # Database schema
│   └── package.json
├── frontend/               # React application
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── contexts/       # React contexts (Socket.io)
│   │   └── main.tsx        # App entry point
│   └── package.json
├── database/
│   └── init/               # Database initialization scripts
├── docker-compose.yml      # Development environment
└── README.md
```

## API Endpoints

### Health Check
- `GET /health` - Server health status

### Coming Soon
- Authentication endpoints
- Chat/conversation endpoints  
- Analytics endpoints
- User management endpoints

## WebSocket Events

### Coming Soon
- Real-time messaging
- Agent status updates
- Customer notifications

## Development

### Available Scripts

**Backend:**
- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm test` - Run tests

**Frontend:**
- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build

### Database Management

- `npx prisma generate` - Generate Prisma client
- `npx prisma db push` - Push schema changes to database
- `npx prisma studio` - Open database browser
- `npx prisma migrate dev` - Create and apply migrations

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

MIT License - see LICENSE file for details