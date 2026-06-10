# Tanki-Era-Profile

Tanki Era Profile - A Vercel proxy configuration for the Tanki Era profile service.

## Overview

This project serves as a Vercel proxy that forwards requests to the Tanki Era backend server at `http://80.65.211.108:9090`.

## Vercel Web Analytics

This project is configured with Vercel Web Analytics. See [ANALYTICS.md](./ANALYTICS.md) for setup instructions.

**Quick Setup:**
1. Enable Web Analytics in Vercel Dashboard: Settings → Analytics
2. Deploy your project
3. Analytics will automatically track page views and web vitals

## Configuration

The routing configuration is defined in `vercel.json`:
- `/` → Backend profile page
- `/profile` → Backend profile page
- All other paths → Proxied to backend
