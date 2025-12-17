import Pusher from 'pusher'

let pusherInstance: Pusher | null = null

function getPusherServer(): Pusher {
  if (!pusherInstance) {
    if (!process.env.PUSHER_APP_ID || !process.env.PUSHER_SECRET || !process.env.NEXT_PUBLIC_PUSHER_KEY || !process.env.NEXT_PUBLIC_PUSHER_CLUSTER) {
      throw new Error('Pusher environment variables are not set')
    }
    pusherInstance = new Pusher({
      appId: process.env.PUSHER_APP_ID,
      key: process.env.NEXT_PUBLIC_PUSHER_KEY,
      secret: process.env.PUSHER_SECRET,
      cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER,
      useTLS: true,
    })
  }
  return pusherInstance
}

export const pusherServer = new Proxy({} as Pusher, {
  get: (target, prop, receiver) => {
    return Reflect.get(getPusherServer(), prop, receiver)
  },
})

export async function triggerEvent(channel: string, event: string, data: unknown) {
  return pusherServer.trigger(channel, event, data)
}

export async function triggerUserEvent(userId: string, event: string, data: unknown) {
  return pusherServer.trigger(`private-user-${userId}`, event, data)
}

export async function triggerSessionEvent(sessionId: string, event: string, data: unknown) {
  return pusherServer.trigger(`private-session-${sessionId}`, event, data)
}

export async function triggerGroupEvent(groupId: string, event: string, data: unknown) {
  return pusherServer.trigger(`private-group-${groupId}`, event, data)
}

