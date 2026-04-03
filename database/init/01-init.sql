-- Initialize AI Customer Service Database
-- This script runs when the PostgreSQL container starts for the first time

-- Create database if it doesn't exist (handled by POSTGRES_DB env var)
-- CREATE DATABASE IF NOT EXISTS ai_customer_service;

-- Create extensions that might be useful
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Create indexes for better performance (will be created by Prisma migrations)
-- These are just placeholders for future optimizations

-- Log initialization
DO $$
BEGIN
    RAISE NOTICE 'AI Customer Service Database initialized successfully';
END $$;