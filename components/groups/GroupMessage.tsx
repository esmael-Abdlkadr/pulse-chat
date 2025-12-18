'use client'

import { memo, useState, useRef, useMemo, useEffect, useLayoutEffect, TouchEvent, MouseEvent } from 'react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Bot, Crown, Reply, Copy, Pencil, Trash2, Ban, MoreVertical } from 'lucide-react'
import { cn } from '@/lib/utils'
import { format } from 'date-fns'
import { ReplyTo, GroupReaction } from '@/stores/useGroupStore'
import { toast } from 'sonner'

interface GroupMessageProps {
  id: string
  content: string
  senderName: string | null
  senderImage: string | null
  isAI: boolean
  isOwn: boolean
  isAdmin?: boolean
  isCreator?: boolean
  createdAt: Date
  editedAt?: Date | null
  isDeleted?: boolean
  isStreaming?: boolean
  replyTo?: ReplyTo | null
  reactions?: GroupReaction[]
  currentUserId?: string
  onReply?: () => void
  onEdit?: () => void
  onDeleteForMe?: () => void
  onDeleteForAll?: () => void
  onReact?: (emoji: string) => void
}

const SWIPE_THRESHOLD = 60
const LONG_PRESS_DURATION = 500

function aggregateReactions(reactions: GroupReaction[], currentUserId?: string) {
  const map = new Map<string, { count: number; hasOwn: boolean }>()
  
  reactions.forEach((r) => {
    const existing = map.get(r.emoji) || { count: 0, hasOwn: false }
    map.set(r.emoji, {
      count: existing.count + 1,
      hasOwn: existing.hasOwn || r.userId === currentUserId,
    })
  })

  return Array.from(map.entries()).map(([emoji, data]) => ({
    emoji,
    count: data.count,
    hasOwn: data.hasOwn,
  }))
}

export const GroupMessage = memo(function GroupMessage({
  content,
  senderName,
  senderImage,
  isAI,
  isOwn,
  isAdmin,
  isCreator,
  createdAt,
  editedAt,
  isDeleted,
  isStreaming,
  replyTo,
  reactions = [],
  currentUserId,
  onReply,
  onEdit,
  onDeleteForMe,
  onDeleteForAll,
  onReact,
}: GroupMessageProps) {
  const displayName = isAI ? 'Pulse' : senderName || 'Unknown'
  const [swipeOffset, setSwipeOffset] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPosition, setMenuPosition] = useState({ x: 0, y: 0 })
  const touchStartX = useRef(0)
  const touchCurrentX = useRef(0)
  const isSwiping = useRef(false)
  const longPressTimer = useRef<NodeJS.Timeout | null>(null)
  const touchStartPos = useRef({ x: 0, y: 0 })
  const menuRef = useRef<HTMLDivElement>(null)

  // Handle click outside to close menu
  useEffect(() => {
    const handleClickOutside = (e: globalThis.MouseEvent | globalThis.TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }

    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('touchstart', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [menuOpen])

  // Adjust menu position to stay within viewport (useLayoutEffect to avoid flash)
  useLayoutEffect(() => {
    if (menuOpen && menuRef.current) {
      const menu = menuRef.current
      const rect = menu.getBoundingClientRect()
      const padding = 8
      
      let x = menuPosition.x
      let y = menuPosition.y
      
      // Adjust horizontal position
      if (x + rect.width > window.innerWidth - padding) {
        x = window.innerWidth - rect.width - padding
      }
      if (x < padding) {
        x = padding
      }
      
      // Adjust vertical position
      if (y + rect.height > window.innerHeight - padding) {
        y = window.innerHeight - rect.height - padding
      }
      if (y < padding) {
        y = padding
      }
      
      // Directly update the DOM element style (no re-render needed)
      menu.style.left = `${x}px`
      menu.style.top = `${y}px`
    }
  }, [menuOpen, menuPosition])

  const canModify = useMemo(() => {
    if (isAI || !isOwn) return false
    const timeSinceCreation = new Date().getTime() - new Date(createdAt).getTime()
    return timeSinceCreation < 48 * 60 * 60 * 1000
  }, [isAI, isOwn, createdAt])

  const handleCopy = () => {
    if (content) {
      navigator.clipboard.writeText(content)
      toast.success('Copied to clipboard')
    }
    setMenuOpen(false)
  }

  const handleTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.touches[0].clientX
    touchCurrentX.current = e.touches[0].clientX
    touchStartPos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    isSwiping.current = false

    longPressTimer.current = setTimeout(() => {
      if (!isSwiping.current) {
        setMenuPosition({ x: touchStartPos.current.x, y: touchStartPos.current.y })
        setMenuOpen(true)
      }
    }, LONG_PRESS_DURATION)
  }

  const handleTouchMove = (e: TouchEvent) => {
    const moveX = Math.abs(e.touches[0].clientX - touchStartPos.current.x)
    const moveY = Math.abs(e.touches[0].clientY - touchStartPos.current.y)
    if (moveX > 10 || moveY > 10) {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current)
        longPressTimer.current = null
      }
    }

    if (!onReply) return

    touchCurrentX.current = e.touches[0].clientX
    const diff = touchCurrentX.current - touchStartX.current

    const allowedDiff = isOwn ? Math.min(0, diff) : Math.max(0, diff)
    const absDiff = Math.abs(allowedDiff)

    if (absDiff > 10) {
      isSwiping.current = true
      const cappedDiff = Math.sign(allowedDiff) * Math.min(absDiff, SWIPE_THRESHOLD + 20)
      setSwipeOffset(cappedDiff)
    }
  }

  const handleTouchEnd = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }

    if (isSwiping.current && Math.abs(swipeOffset) >= SWIPE_THRESHOLD && onReply) {
      onReply()
    }
    setSwipeOffset(0)
    isSwiping.current = false
  }

  const handleContextMenu = (e: MouseEvent) => {
    e.preventDefault()
    setMenuPosition({ x: e.clientX, y: e.clientY })
    setMenuOpen(true)
  }

  const showReplyIndicator = Math.abs(swipeOffset) >= SWIPE_THRESHOLD

  if (isDeleted) {
    return (
      <div className={cn('flex gap-3 px-4 py-2', isOwn && 'flex-row-reverse')}>
        {!isOwn && (
          <Avatar className="h-8 w-8 shrink-0 mt-1 opacity-50">
            {isAI ? (
              <AvatarFallback className="bg-gradient-to-br from-blue-500 to-purple-500 text-white">
                <Bot className="h-4 w-4" />
              </AvatarFallback>
            ) : (
              <>
                <AvatarImage src={senderImage || undefined} />
                <AvatarFallback className="bg-primary/10 text-primary text-xs">
                  {displayName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </>
            )}
          </Avatar>
        )}
        <div className={cn('flex flex-col max-w-[70%]', isOwn && 'items-end')}>
          <div className={cn('flex items-center gap-2 mb-1', isOwn && 'flex-row-reverse')}>
            <span className="text-sm font-medium text-muted-foreground">{displayName}</span>
            <span className="text-[10px] text-muted-foreground">
              {format(new Date(createdAt), 'HH:mm')}
            </span>
          </div>
          <div className={cn(
            'rounded-2xl px-4 py-2 text-sm italic text-muted-foreground',
            'bg-muted/50 border border-dashed border-muted-foreground/30',
            isOwn ? 'rounded-tr-sm' : 'rounded-tl-sm'
          )}>
            <div className="flex items-center gap-2">
              <Ban className="h-4 w-4" />
              <span>This message was deleted</span>
            </div>
          </div>
        </div>
        {isOwn && (
          <Avatar className="h-8 w-8 shrink-0 mt-1 opacity-50">
            <AvatarImage src={senderImage || undefined} />
            <AvatarFallback className="bg-primary/10 text-primary text-xs">
              {displayName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        )}
      </div>
    )
  }

  return (
    <div
      className={cn('relative group', isOwn && 'flex justify-end')}
    >
      {swipeOffset !== 0 && (
        <div
          className={cn(
            'absolute top-1/2 -translate-y-1/2 flex items-center justify-center transition-opacity',
            isOwn ? 'right-0' : 'left-0',
            showReplyIndicator ? 'opacity-100' : 'opacity-50'
          )}
          style={{ [isOwn ? 'right' : 'left']: '8px' }}
        >
          <div className={cn(
            'w-8 h-8 rounded-full flex items-center justify-center transition-colors',
            showReplyIndicator ? 'bg-primary text-primary-foreground' : 'bg-muted'
          )}>
            <Reply className="h-4 w-4" />
          </div>
        </div>
      )}

      <div
        className={cn('flex gap-3 px-4 py-2 transition-transform')}
        style={{
          transform: `translateX(${swipeOffset}px)`,
          transition: swipeOffset === 0 ? 'transform 0.2s ease-out' : 'none',
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {!isOwn && (
          <div className="hidden md:flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity -ml-2 mr-1">
            {onReply && (
              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full" onClick={onReply}>
                <Reply className="h-4 w-4" />
              </Button>
            )}
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-7 w-7 rounded-full"
              onClick={(e) => {
                setMenuPosition({ x: e.clientX, y: e.clientY - 50 })
                setMenuOpen(true)
              }}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </div>
        )}

        {!isOwn && (
          <Avatar className="h-8 w-8 shrink-0 mt-1">
            {isAI ? (
              <AvatarFallback className="bg-gradient-to-br from-blue-500 to-purple-500 text-white">
                <Bot className="h-4 w-4" />
              </AvatarFallback>
            ) : (
              <>
                <AvatarImage src={senderImage || undefined} />
                <AvatarFallback className="bg-primary/10 text-primary text-xs">
                  {displayName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </>
            )}
          </Avatar>
        )}

        <div className={cn('flex flex-col max-w-[70%]', isOwn && 'items-end')}>
          <div className={cn('flex items-center gap-2 mb-1', isOwn && 'flex-row-reverse')}>
            <span className={cn('text-sm font-medium', isAI && 'text-blue-600 dark:text-blue-400')}>
              {displayName}
            </span>
            {isCreator && (
              <Badge variant="outline" className="h-4 px-1 text-[10px] gap-0.5 text-amber-600 border-amber-300">
                <Crown className="h-2 w-2" />
              </Badge>
            )}
            {isAdmin && !isCreator && (
              <Badge variant="outline" className="h-4 px-1 text-[10px] text-muted-foreground">
                Admin
              </Badge>
            )}
            <span className="text-[10px] text-muted-foreground">
              {format(new Date(createdAt), 'HH:mm')}
            </span>
            {editedAt && (
              <span className="text-[10px] text-muted-foreground italic">edited</span>
            )}
          </div>

          <div
            className={cn(
              'rounded-2xl px-4 py-2 text-sm cursor-pointer select-text',
              isOwn
                ? 'bg-primary text-primary-foreground rounded-tr-sm'
                : isAI
                ? 'bg-gradient-to-br from-blue-50 to-purple-50 dark:from-blue-950/50 dark:to-purple-950/50 border border-blue-200 dark:border-blue-800 rounded-tl-sm'
                : 'bg-muted rounded-tl-sm'
            )}
            onContextMenu={handleContextMenu}
          >
            {replyTo && (
              <div className={cn(
                'flex items-start gap-2 mb-2 p-2 rounded-lg text-left w-full -mx-1',
                isOwn ? 'bg-primary-foreground/10' : 'bg-background/50'
              )}>
                <div className={cn(
                  'w-0.5 h-full min-h-[28px] rounded-full shrink-0',
                  isOwn ? 'bg-primary-foreground/50' : 'bg-primary'
                )} />
                <div className="min-w-0 flex-1">
                  <p className={cn(
                    'text-xs font-medium truncate',
                    isOwn ? 'text-primary-foreground/70' : 'text-primary'
                  )}>
                    {replyTo.isAI ? 'Pulse' : (replyTo.senderName || 'Unknown')}
                  </p>
                  <p className={cn(
                    'text-xs truncate',
                    isOwn ? 'text-primary-foreground/60' : 'text-muted-foreground'
                  )}>
                    {replyTo.isDeleted ? 'This message was deleted' : replyTo.content}
                  </p>
                </div>
              </div>
            )}
            <p className="whitespace-pre-wrap break-words">{content}</p>
            {isStreaming && (
              <span className="inline-block w-2 h-4 bg-current animate-pulse ml-1" />
            )}
          </div>

          {/* Reactions Display */}
          {reactions.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {aggregateReactions(reactions, currentUserId).map((r) => (
                <button
                  key={r.emoji}
                  onClick={() => onReact?.(r.emoji)}
                  className={cn(
                    'flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-all',
                    r.hasOwn
                      ? 'bg-primary/10 border-primary/30'
                      : 'bg-muted border-transparent hover:border-border'
                  )}
                >
                  <span>{r.emoji}</span>
                  <span className="text-muted-foreground">{r.count}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {isOwn && (
          <Avatar className="h-8 w-8 shrink-0 mt-1">
            <AvatarImage src={senderImage || undefined} />
            <AvatarFallback className="bg-primary/10 text-primary text-xs">
              {displayName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        )}

        {isOwn && (
          <div className="hidden md:flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity -mr-2 ml-1">
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-7 w-7 rounded-full"
              onClick={(e) => {
                setMenuPosition({ x: e.clientX - 150, y: e.clientY })
                setMenuOpen(true)
              }}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
            {onReply && (
              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full" onClick={onReply}>
                <Reply className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </div>

      {menuOpen && (
        <div
          ref={menuRef}
          className="fixed z-50 bg-background border rounded-xl shadow-lg p-2 min-w-[180px]"
          style={{ 
            left: menuPosition.x, 
            top: menuPosition.y,
            maxHeight: 'calc(100vh - 16px)',
            overflowY: 'auto'
          }}
        >
          {/* Quick Reactions Row */}
          <div className="flex items-center gap-1 pb-2 mb-2 border-b">
            {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji) => (
              <button
                key={emoji}
                onClick={() => {
                  onReact?.(emoji)
                  setMenuOpen(false)
                }}
                className="p-1.5 rounded-full hover:bg-muted text-lg hover:scale-125 transition-all"
              >
                {emoji}
              </button>
            ))}
          </div>
          
          {/* Action Buttons */}
          <div className="space-y-1">
            <button
              onClick={handleCopy}
              className="flex items-center gap-2 w-full px-3 py-2 text-sm rounded-lg hover:bg-muted transition-colors"
            >
              <Copy className="h-4 w-4" />
              Copy
            </button>
            {onReply && (
              <button
                onClick={() => { onReply(); setMenuOpen(false); }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm rounded-lg hover:bg-muted transition-colors"
              >
                <Reply className="h-4 w-4" />
                Reply
              </button>
            )}
            {isOwn && canModify && onEdit && (
              <button
                onClick={() => { onEdit(); setMenuOpen(false); }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm rounded-lg hover:bg-muted transition-colors"
              >
                <Pencil className="h-4 w-4" />
                Edit
              </button>
            )}
            <div className="border-t my-1" />
            {onDeleteForMe && (
              <button
                onClick={() => { onDeleteForMe(); setMenuOpen(false); }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm rounded-lg hover:bg-muted transition-colors"
              >
                <Trash2 className="h-4 w-4" />
                Delete for me
              </button>
            )}
            {isOwn && canModify && onDeleteForAll && (
              <button
                onClick={() => { onDeleteForAll(); setMenuOpen(false); }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm rounded-lg hover:bg-destructive/10 text-destructive transition-colors"
              >
                <Trash2 className="h-4 w-4" />
                Delete for everyone
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
})
