# Migration Plan: Socket.IO → Pusher + Rename to "Pulse"

## Overview
Migrate from Socket.IO (requires custom server) to Pusher (serverless-compatible) and rename the app from "Shipper" to "Pulse" for Vercel deployment.

---

## Phase 1: Install Dependencies & Setup

### 1.1 Install Pusher Packages
```bash
pnpm add pusher pusher-js
pnpm remove socket.io socket.io-client
```

### 1.2 Create Pusher Configuration
**New file: `lib/pusher/server.ts`**
- Initialize Pusher server instance with lazy loading
- Export `pusherServer` for API routes

**New file: `lib/pusher/client.ts`**
- Initialize Pusher client for browser
- Export `pusherClient` for components

### 1.3 Environment Variables
Already added by user:
```env
NEXT_PUBLIC_PUSHER_KEY=xxx
NEXT_PUBLIC_PUSHER_CLUSTER=mt1
PUSHER_APP_ID=xxx
PUSHER_SECRET=xxx
```

---

## Phase 2: Replace Socket Event Handlers

### Current Socket Events → Pusher Channels

| Socket Event | Pusher Channel | Pusher Event |
|--------------|----------------|--------------|
| `message:new` | `private-user-{userId}` | `message:new` |
| `message:confirm` | `private-user-{userId}` | `message:confirm` |
| `message:delivered` | `private-user-{userId}` | `message:delivered` |
| `message:read` | `private-user-{userId}` | `message:read` |
| `user:online` | `presence-global` | `user:online` |
| `user:offline` | `presence-global` | `user:offline` |
| `typing:indicator` | `private-session-{sessionId}` | `typing` |
| `reaction:added` | `private-session-{sessionId}` | `reaction:added` |
| `reaction:removed` | `private-session-{sessionId}` | `reaction:removed` |
| `group:message:new` | `private-group-{groupId}` | `message:new` |
| `group:message:confirm` | `private-user-{userId}` | `group:message:confirm` |
| `group:message:edited` | `private-group-{groupId}` | `message:edited` |
| `group:message:deleted` | `private-group-{groupId}` | `message:deleted` |
| `group:ai:typing` | `private-group-{groupId}` | `ai:typing` |
| `group:ai:chunk` | `private-group-{groupId}` | `ai:chunk` |
| `group:task:new` | `private-group-{groupId}` | `task:new` |
| `group:task:changed` | `private-group-{groupId}` | `task:changed` |
| `group:task:done` | `private-group-{groupId}` | `task:done` |

### 2.1 Create Pusher Auth Endpoint
**New file: `app/api/pusher/auth/route.ts`**
- Authenticate private channels
- Verify user has access to the channel they're subscribing to

### 2.2 Update API Routes to Trigger Pusher Events

**Files to update:**
- `app/api/messages/route.ts` - Send message via Pusher
- `app/api/messages/[id]/route.ts` - Read receipts
- `app/api/groups/[id]/messages/route.ts` - Group messages
- `app/api/groups/[id]/messages/[messageId]/route.ts` - Edit/delete
- `app/api/groups/[id]/ai/route.ts` - AI responses
- `app/api/groups/[id]/tasks/route.ts` - Task events
- `app/api/groups/[id]/tasks/[taskId]/route.ts` - Task updates

---

## Phase 3: Replace Client-Side Socket Code

### 3.1 Create New Pusher Provider
**Replace: `components/providers/SocketProvider.tsx`**
→ **New: `components/providers/PusherProvider.tsx`**
- Initialize Pusher client on auth
- Subscribe to user's private channel
- Handle global events

### 3.2 Update Store
**Replace: `stores/useSocketStore.ts`**
→ **New: `stores/usePusherStore.ts`**
- Manage Pusher connection state
- Manage channel subscriptions

### 3.3 Update Hook
**Replace: `hooks/useSocket.ts`**
→ **New: `hooks/usePusher.ts`**
- Provide methods for sending messages via API (not socket)
- Manage channel subscriptions

### 3.4 Update Components
**Files to update:**
- `app/(chat)/chat/[sessionId]/page.tsx` - Subscribe to session channel
- `app/(chat)/groups/[id]/page.tsx` - Subscribe to group channel
- `components/groups/GroupInput.tsx` - Send via API, not socket
- `lib/queries/messages.ts` - Update message sending

---

## Phase 4: Remove Socket.IO Infrastructure

### 4.1 Delete Files
- `server.ts` (custom server no longer needed)
- `lib/socket.ts` (socket handlers)
- `stores/useSocketStore.ts` (replaced)
- `hooks/useSocket.ts` (replaced)
- `tsconfig.server.json` (not needed)

### 4.2 Update Package.json
```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  }
}
```

### 4.3 Remove Docker/Fly.io Files (optional)
- `Dockerfile`
- `fly.toml`
- `.dockerignore`

---

## Phase 5: Rename "Shipper" → "Pulse"

### Files to update:
1. `package.json` - name field
2. `README.md` - all references
3. `app/layout.tsx` - title, description
4. `components/layout/Header.tsx` - logo text
5. `components/ai/AIMessage.tsx` - AI name
6. `components/groups/GroupInput.tsx` - @shipper → @pulse
7. `components/groups/GroupMessage.tsx` - AI name
8. `lib/ai/commands.ts` - @shipper: commands
9. `lib/ai/providers.ts` - system prompts
10. `lib/ai/groupContext.ts` - AI name
11. `lib/ai/summaryGenerator.ts` - AI name
12. `lib/tasks/reminders.ts` - AI name
13. `lib/socket.ts` - AI name references
14. `app/api/groups/[id]/ai/route.ts` - trigger mentions
15. `app/api/groups/[id]/messages/route.ts` - AI references
16. `app/api/groups/[id]/commands/route.ts` - command parsing
17. `app/(auth)/layout.tsx` - branding
18. `app/(chat)/settings/page.tsx` - settings
19. `fly.toml` - app name (if keeping)

---

## Phase 6: Vercel Deployment Setup

### 6.1 Create vercel.json (optional)
```json
{
  "buildCommand": "prisma generate && next build",
  "framework": "nextjs"
}
```

### 6.2 Environment Variables on Vercel
Add all env vars in Vercel dashboard:
- `DATABASE_URL`
- `NEXTAUTH_SECRET`
- `NEXTAUTH_URL` (set to production URL)
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_GENERATIVE_AI_API_KEY`
- `OPENAI_API_KEY`
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `EMAIL_FROM_NAME`
- `NEXT_PUBLIC_PUSHER_KEY`
- `NEXT_PUBLIC_PUSHER_CLUSTER`
- `PUSHER_APP_ID`
- `PUSHER_SECRET`

---

## Implementation Order

### Todo List:
1. [ ] Install Pusher packages, remove Socket.IO
2. [ ] Create Pusher server/client setup (`lib/pusher/`)
3. [ ] Create Pusher auth endpoint (`app/api/pusher/auth/`)
4. [ ] Create PusherProvider component
5. [ ] Create usePusherStore
6. [ ] Update 1-1 chat to use Pusher (API routes + page)
7. [ ] Update group chat to use Pusher (API routes + page)
8. [ ] Update AI responses to use Pusher
9. [ ] Update task events to use Pusher
10. [ ] Remove old Socket.IO files
11. [ ] Rename "Shipper" → "Pulse" everywhere
12. [ ] Update package.json scripts
13. [ ] Test locally
14. [ ] Deploy to Vercel

---

## Estimated Time: 45-60 minutes

## Notes
- Pusher has a 10KB message size limit - should be fine for chat
- Pusher free tier: 200k messages/day, 100 connections
- No custom server needed = standard `next build` & `next start`
- Works perfectly with Vercel's serverless architecture

