'use client'

import { useEffect, useRef, useCallback } from 'react'
import { useSession } from 'next-auth/react'
import { getPusherClient, disconnectPusher } from '@/lib/pusher/client'
import { usePusherStore } from '@/stores/usePusherStore'
import { useChatStore } from '@/stores/useChatStore'
import { usePresenceStore } from '@/stores/usePresenceStore'
import { useGroupStore, GroupMessage } from '@/stores/useGroupStore'

export function PusherProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession()
  const initialized = useRef(false)
  const { setConnected, addChannel, clearChannels } = usePusherStore()
  const {
    addMessage,
    updateSession,
    replaceMessageByTempId,
    incrementUnread,
    activeSessionId,
    updateMessageStatus,
    updateMultipleMessagesStatus,
    addReaction,
    removeReaction,
  } = useChatStore()
  const { setUserOnline, setUserOffline, setTyping } = usePresenceStore()
  const {
    addMessage: addGroupMessage,
    replaceMessageByTempId: replaceGroupMessageByTempId,
    activeGroupId,
    setAiTyping,
    appendStreamingContent,
    clearStreamingContent,
    editMessage: editGroupMessage,
    deleteMessage: deleteGroupMessage,
  } = useGroupStore()

  const setupUserChannel = useCallback((userId: string) => {
    const pusher = getPusherClient()
    const channelName = `private-user-${userId}`
    
    const channel = pusher.subscribe(channelName)
    addChannel(channelName, channel)

    channel.bind('message:new', (data: { sessionId: string; message: Parameters<typeof addMessage>[1] }) => {
      if (!data?.message?.id) return
      addMessage(data.sessionId, { ...data.message, status: 'delivered' })
      updateSession(data.sessionId, {
        updatedAt: new Date(),
        lastMessage: {
          content: data.message.content,
          createdAt: String(data.message.createdAt),
          senderId: data.message.senderId,
        },
      })
      if (data.sessionId !== activeSessionId) {
        incrementUnread(data.sessionId)
        playNotificationSound()
      }
    })

    channel.bind('message:confirm', (data: { sessionId: string; tempId: string; message: Parameters<typeof replaceMessageByTempId>[2] }) => {
      if (!data?.message?.id || !data?.tempId) return
      replaceMessageByTempId(data.sessionId, data.tempId, { ...data.message, status: 'sent' })
      updateSession(data.sessionId, {
        updatedAt: new Date(),
        lastMessage: {
          content: data.message.content,
          createdAt: String(data.message.createdAt),
          senderId: data.message.senderId,
        },
      })
    })

    channel.bind('message:delivered', (data: { messageId: string }) => {
      const messages = useChatStore.getState().messages
      for (const sessionId in messages) {
        const found = messages[sessionId].find((m) => m.id === data.messageId)
        if (found) {
          updateMessageStatus(sessionId, data.messageId, 'delivered')
          break
        }
      }
    })

    channel.bind('message:read', (data: { messageIds: string[] }) => {
      const messages = useChatStore.getState().messages
      for (const sessionId in messages) {
        const hasAny = messages[sessionId].some((m) => data.messageIds.includes(m.id))
        if (hasAny) {
          updateMultipleMessagesStatus(sessionId, data.messageIds, 'read')
          break
        }
      }
    })

    channel.bind('user:online', (data: { userId: string }) => {
      setUserOnline(data.userId)
    })

    channel.bind('user:offline', (data: { userId: string; lastSeen: string }) => {
      setUserOffline(data.userId, new Date(data.lastSeen))
    })

    channel.bind('group:message:confirm', (data: { groupId: string; tempId: string; message: GroupMessage }) => {
      if (!data?.message?.id || !data?.tempId) return
      replaceGroupMessageByTempId(data.groupId, data.tempId, data.message)
    })
  }, [
    addChannel, addMessage, updateSession, activeSessionId, incrementUnread,
    replaceMessageByTempId, updateMessageStatus, updateMultipleMessagesStatus,
    setUserOnline, setUserOffline, replaceGroupMessageByTempId
  ])

  useEffect(() => {
    if (status === 'authenticated' && session?.user?.id && !initialized.current) {
      initialized.current = true
      const pusher = getPusherClient()

      pusher.connection.bind('connected', () => {
        setConnected(true)
      })

      pusher.connection.bind('disconnected', () => {
        setConnected(false)
      })

      setupUserChannel(session.user.id)
    }

    return () => {
      if (initialized.current) {
        clearChannels()
        disconnectPusher()
        initialized.current = false
      }
    }
  }, [status, session?.user?.id, setConnected, clearChannels, setupUserChannel])

  return <>{children}</>
}

function playNotificationSound() {
  try {
    const audio = new Audio('/sounds/notification.mp3')
    audio.volume = 1.0
    audio.play().catch(() => {})
  } catch {}
}

// Hook for subscribing to session channels (1-1 chat)
export function useSessionChannel(sessionId: string | null) {
  const { addChannel, removeChannel, getChannel } = usePusherStore()
  const { addReaction, removeReaction } = useChatStore()
  const { setTyping } = usePresenceStore()

  useEffect(() => {
    if (!sessionId) return

    const channelName = `private-session-${sessionId}`
    const existing = getChannel(channelName)
    if (existing) return

    const pusher = getPusherClient()
    const channel = pusher.subscribe(channelName)
    addChannel(channelName, channel)

    channel.bind('typing', (data: { userId: string; isTyping: boolean }) => {
      setTyping(sessionId, data.userId, data.isTyping)
    })

    channel.bind('reaction:added', (data: { messageId: string; emoji: string; userId: string }) => {
      addReaction(sessionId, data.messageId, data.emoji, data.userId)
    })

    channel.bind('reaction:removed', (data: { messageId: string; emoji: string; userId: string }) => {
      removeReaction(sessionId, data.messageId, data.emoji, data.userId)
    })

    return () => {
      pusher.unsubscribe(channelName)
      removeChannel(channelName)
    }
  }, [sessionId, addChannel, removeChannel, getChannel, setTyping, addReaction, removeReaction])
}

// Hook for subscribing to group channels
export function useGroupChannel(groupId: string | null) {
  const { data: session } = useSession()
  const { addChannel, removeChannel, getChannel } = usePusherStore()
  const {
    addMessage,
    setAiTyping,
    appendStreamingContent,
    clearStreamingContent,
    editMessage,
    deleteMessage,
    addReaction,
    removeReaction,
    activeGroupId,
  } = useGroupStore()

  useEffect(() => {
    if (!groupId) return

    const channelName = `private-group-${groupId}`
    const existing = getChannel(channelName)
    if (existing) return

    const pusher = getPusherClient()
    const channel = pusher.subscribe(channelName)
    addChannel(channelName, channel)

    const currentUserId = session?.user?.id

    channel.bind('message:new', (data: { message: GroupMessage }) => {
      if (!data?.message?.id) return
      // Skip if this is the current user's message (already added optimistically)
      if (data.message.senderId === currentUserId) return
      addMessage(groupId, data.message)
      if (groupId !== activeGroupId) {
        playNotificationSound()
      }
    })

    channel.bind('message:edited', (data: { messageId: string; content: string; editedAt: Date }) => {
      editMessage(groupId, data.messageId, data.content)
    })

    channel.bind('message:deleted', (data: { messageId: string }) => {
      deleteMessage(groupId, data.messageId)
    })

    channel.bind('ai:typing', (data: { isTyping: boolean }) => {
      setAiTyping(data.isTyping)
      if (!data.isTyping) {
        clearStreamingContent()
      }
    })

    channel.bind('ai:chunk', (data: { text: string }) => {
      appendStreamingContent(data.text)
    })

    channel.bind('task:new', (data: { task: unknown }) => {
      // Task handling - could add to a task store if needed
      console.log('New task:', data.task)
    })

    channel.bind('task:changed', (data: { task: unknown }) => {
      console.log('Task changed:', data.task)
    })

    channel.bind('task:done', (data: { taskId: string; completedBy: string }) => {
      console.log('Task done:', data)
    })

    channel.bind('reaction:added', (data: { 
      messageId: string; 
      reaction: { id: string; emoji: string; userId: string; userName: string | null; userImage: string | null } 
    }) => {
      addReaction(groupId, data.messageId, data.reaction)
    })

    channel.bind('reaction:removed', (data: { messageId: string; emoji: string; userId: string }) => {
      removeReaction(groupId, data.messageId, data.emoji, data.userId)
    })

    return () => {
      pusher.unsubscribe(channelName)
      removeChannel(channelName)
    }
  }, [groupId, session?.user?.id, addChannel, removeChannel, getChannel, addMessage, activeGroupId, 
      setAiTyping, appendStreamingContent, clearStreamingContent, editMessage, deleteMessage,
      addReaction, removeReaction])
}

