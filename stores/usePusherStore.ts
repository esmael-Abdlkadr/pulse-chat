import { create } from 'zustand'
import type { Channel } from 'pusher-js'

type PusherState = {
  isConnected: boolean
  subscribedChannels: Map<string, Channel>
}

type PusherActions = {
  setConnected: (connected: boolean) => void
  addChannel: (name: string, channel: Channel) => void
  removeChannel: (name: string) => void
  getChannel: (name: string) => Channel | undefined
  clearChannels: () => void
}

export const usePusherStore = create<PusherState & PusherActions>((set, get) => ({
  isConnected: false,
  subscribedChannels: new Map(),

  setConnected: (connected) => set({ isConnected: connected }),

  addChannel: (name, channel) => {
    const channels = new Map(get().subscribedChannels)
    channels.set(name, channel)
    set({ subscribedChannels: channels })
  },

  removeChannel: (name) => {
    const channels = new Map(get().subscribedChannels)
    channels.delete(name)
    set({ subscribedChannels: channels })
  },

  getChannel: (name) => get().subscribedChannels.get(name),

  clearChannels: () => set({ subscribedChannels: new Map() }),
}))

