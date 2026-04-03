-- Add password fields for authentication
-- This migration adds password columns to customers and agents tables

-- Add password column to customers table
ALTER TABLE "customers" ADD COLUMN "password" TEXT NOT NULL DEFAULT '';

-- Add password column to agents table  
ALTER TABLE "agents" ADD COLUMN "password" TEXT NOT NULL DEFAULT '';

-- Update the default values to empty string temporarily
-- In production, these would need to be set properly during user creation