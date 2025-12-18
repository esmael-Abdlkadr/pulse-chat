'use client'

import { useState, useRef, useEffect, useCallback, MouseEvent } from 'react'
import { Reply, Copy } from 'lucide-react'
import { toast } from 'sonner'

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏']
const LONG_PRESS_DURATION = 500

interface MessageActionsProps {
  messageId: string
  content: string
  onReply: () => void
  onReact: (emoji: string) => void
  isOwn?: boolean
  children: React.ReactNode
}

export function MessageActions({
  content,
  onReply,
  onReact,
  isOwn,
  children,
}: MessageActionsProps) {
  const [showActions, setShowActions] = useState(false)
  const [menuPosition, setMenuPosition] = useState({ x: 0, y: 0 })
  const longPressTimer = useRef<NodeJS.Timeout | null>(null)
  const touchStartPos = useRef({ x: 0, y: 0 })
  const containerRef = useRef<HTMLDivElement>(null)

  const handleContextMenu = useCallback((e: MouseEvent) => {
    e.preventDefault()
    const rect = containerRef.current?.getBoundingClientRect()
    if (rect) {
      setMenuPosition({
        x: isOwn ? rect.right - 200 : rect.left,
        y: rect.top - 50,
      })
    }
    setShowActions(true)
  }, [isOwn])

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartPos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    longPressTimer.current = setTimeout(() => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (rect) {
        setMenuPosition({
          x: isOwn ? rect.right - 200 : rect.left,
          y: rect.top - 50,
        })
      }
      setShowActions(true)
    }, LONG_PRESS_DURATION)
  }, [isOwn])

  const handleTouchEnd = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
  }, [])

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    const moveX = Math.abs(e.touches[0].clientX - touchStartPos.current.x)
    const moveY = Math.abs(e.touches[0].clientY - touchStartPos.current.y)
    if (moveX > 10 || moveY > 10) {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current)
        longPressTimer.current = null
      }
    }
  }, [])

  useEffect(() => {
    const handleClickOutside = (e: globalThis.MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowActions(false)
      }
    }

    if (showActions) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('touchstart', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [showActions])

  useEffect(() => {
    return () => {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current)
      }
    }
  }, [])

  const handleReaction = (emoji: string) => {
    onReact(emoji)
    setShowActions(false)
  }

  const handleReply = () => {
    onReply()
    setShowActions(false)
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(content)
    toast.success('Copied to clipboard')
    setShowActions(false)
  }

  return (
    <div
      ref={containerRef}
      className="relative select-text"
      onContextMenu={handleContextMenu}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchMove={handleTouchMove}
    >
      {showActions && (
        <div
          className="fixed z-50 flex items-center gap-1 bg-background border rounded-full shadow-lg px-2 py-1.5"
          style={{ left: menuPosition.x, top: menuPosition.y }}
        >
          <button
            onClick={handleReply}
            className="p-1.5 rounded-full hover:bg-muted transition-colors"
            title="Reply"
          >
            <Reply className="h-4 w-4 text-muted-foreground" />
          </button>
          
          <div className="w-px h-5 bg-border mx-1" />
          
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              onClick={() => handleReaction(emoji)}
              className="p-1 rounded-full hover:bg-muted text-lg hover:scale-125 transition-all"
            >
              {emoji}
            </button>
          ))}

          <div className="w-px h-5 bg-border mx-1" />
          
          <button
            onClick={handleCopy}
            className="p-1.5 rounded-full hover:bg-muted transition-colors"
            title="Copy"
          >
            <Copy className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>
      )}
      {children}
    </div>
  )
}

