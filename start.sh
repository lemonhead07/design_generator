#!/bin/bash

# Quick Start Script for AI T-Shirt Design Generator

echo "================================"
echo "AI T-Shirt Design Generator"
echo "================================"
echo ""

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install
    echo ""
fi

# Check if .env exists
if [ ! -f ".env" ]; then
    echo "ERROR: .env file not found!"
    echo "Please create a .env file with your OpenAI API key"
    exit 1
fi

# Create required directories
mkdir -p generated zips uploads

# Start the server
echo "Starting server..."
npm start
