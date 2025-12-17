import { ModelId } from './config'

export type PulseCommand =
  | { type: 'tasks'; filter?: { assignee?: string; status?: string } }
  | { type: 'done'; taskRef?: string }
  | { type: 'assign'; assignee: string; description: string }
  | { type: 'summarize'; period: 'today' | 'week' | 'month' }
  | { type: 'chat'; model: ModelId }

export function parsePulseCommand(message: string): PulseCommand | null {
  const lower = message.toLowerCase().trim()

  // @pulse:tasks [@user] [status]
  const tasksMatch = lower.match(/@pulse:tasks\s*(@\w+)?\s*(pending|in_progress|done)?/i)
  if (tasksMatch) {
    return {
      type: 'tasks',
      filter: {
        assignee: tasksMatch[1]?.slice(1),
        status: tasksMatch[2],
      },
    }
  }

  // @pulse:done [task reference]
  const doneMatch = message.match(/@pulse:done\s*(.*)?/i)
  if (doneMatch) {
    return {
      type: 'done',
      taskRef: doneMatch[1]?.trim() || undefined,
    }
  }

  // @pulse:assign @user description
  const assignMatch = message.match(/@pulse:assign\s+@(\w+)\s+(.+)/i)
  if (assignMatch) {
    return {
      type: 'assign',
      assignee: assignMatch[1],
      description: assignMatch[2].trim(),
    }
  }

  // @pulse:summarize [period]
  const summarizeMatch = lower.match(/@pulse:summarize\s*(today|week|month)?/i)
  if (summarizeMatch) {
    const period = (summarizeMatch[1] as 'today' | 'week' | 'month') || 'today'
    return {
      type: 'summarize',
      period,
    }
  }

  // @pulse:gemini or @pulse:openai or @pulse:gpt (model selection)
  if (/@pulse:(gemini|openai|gpt)/i.test(message)) {
    const model: ModelId = /@pulse:(openai|gpt)/i.test(message) ? 'openai' : 'gemini'
    return { type: 'chat', model }
  }

  // Plain @pulse (default chat)
  if (/@pulse\b/i.test(message) && !/@pulse:/i.test(message)) {
    return { type: 'chat', model: 'gemini' }
  }

  return null
}

export function isTaskCommand(message: string): boolean {
  return /@pulse:(tasks|done|assign|summarize)/i.test(message)
}

export function containsPulseMention(message: string): boolean {
  return /@pulse/i.test(message)
}

