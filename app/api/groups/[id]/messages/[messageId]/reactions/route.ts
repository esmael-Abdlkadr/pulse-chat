import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { triggerGroupEvent } from '@/lib/pusher/server'

type RouteParams = { params: Promise<{ id: string; messageId: string }> }

// Add reaction
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: groupId, messageId } = await params
    const { emoji } = await request.json()

    if (!emoji) {
      return NextResponse.json({ error: 'Emoji is required' }, { status: 400 })
    }

    // Check membership
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: session.user.id } },
    })

    if (!membership) {
      return NextResponse.json({ error: 'Not a member of this group' }, { status: 403 })
    }

    // Check message exists
    const message = await prisma.groupMessage.findFirst({
      where: { id: messageId, groupId },
    })

    if (!message) {
      return NextResponse.json({ error: 'Message not found' }, { status: 404 })
    }

    // Create reaction (upsert to handle duplicates)
    const reaction = await prisma.groupMessageReaction.upsert({
      where: {
        userId_messageId_emoji: {
          userId: session.user.id,
          messageId,
          emoji,
        },
      },
      update: {},
      create: {
        emoji,
        userId: session.user.id,
        messageId,
      },
      include: {
        user: {
          select: { id: true, name: true, image: true },
        },
      },
    })

    // Broadcast to group
    await triggerGroupEvent(groupId, 'reaction:added', {
      messageId,
      reaction: {
        id: reaction.id,
        emoji: reaction.emoji,
        userId: reaction.userId,
        userName: reaction.user.name,
        userImage: reaction.user.image,
      },
    })

    return NextResponse.json(reaction, { status: 201 })
  } catch (error) {
    console.error('Add reaction error:', error)
    return NextResponse.json({ error: 'Failed to add reaction' }, { status: 500 })
  }
}

// Remove reaction
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: groupId, messageId } = await params
    const { emoji } = await request.json()

    if (!emoji) {
      return NextResponse.json({ error: 'Emoji is required' }, { status: 400 })
    }

    // Check membership
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: session.user.id } },
    })

    if (!membership) {
      return NextResponse.json({ error: 'Not a member of this group' }, { status: 403 })
    }

    // Delete reaction
    await prisma.groupMessageReaction.deleteMany({
      where: {
        userId: session.user.id,
        messageId,
        emoji,
      },
    })

    // Broadcast to group
    await triggerGroupEvent(groupId, 'reaction:removed', {
      messageId,
      emoji,
      userId: session.user.id,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Remove reaction error:', error)
    return NextResponse.json({ error: 'Failed to remove reaction' }, { status: 500 })
  }
}

