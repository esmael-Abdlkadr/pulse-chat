import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { pusherServer } from '@/lib/pusher/server'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.formData()
    const socketId = body.get('socket_id') as string
    const channel = body.get('channel_name') as string

    if (!socketId || !channel) {
      return NextResponse.json({ error: 'Missing socket_id or channel_name' }, { status: 400 })
    }

    const userId = session.user.id

    // Validate channel access
    const isAuthorized = await validateChannelAccess(userId, channel)
    if (!isAuthorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Authenticate with Pusher
    const authResponse = pusherServer.authorizeChannel(socketId, channel)
    
    return NextResponse.json(authResponse)
  } catch (error) {
    console.error('Pusher auth error:', error)
    return NextResponse.json({ error: 'Authentication failed' }, { status: 500 })
  }
}

async function validateChannelAccess(userId: string, channel: string): Promise<boolean> {
  // User's personal channel
  if (channel === `private-user-${userId}`) {
    return true
  }

  // Session channel - verify user is participant
  if (channel.startsWith('private-session-')) {
    const sessionId = channel.replace('private-session-', '')
    const chatSession = await prisma.chatSession.findFirst({
      where: {
        id: sessionId,
        participants: { some: { id: userId } },
      },
    })
    return !!chatSession
  }

  // Group channel - verify user is member
  if (channel.startsWith('private-group-')) {
    const groupId = channel.replace('private-group-', '')
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    })
    return !!membership
  }

  // Global presence channel (for online status)
  if (channel === 'presence-global') {
    return true
  }

  return false
}

