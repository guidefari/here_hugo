import { Dom, Subscription } from 'foldkit'

import { ChangedSystemColorScheme, Message } from './message'
import type { Model } from './model'

const colorSchemeChanges = Dom.streamFromEvent({
  target: () => window.matchMedia('(prefers-color-scheme: dark)'),
  type: 'change',
  mapEvent: event =>
    ChangedSystemColorScheme({
      systemColorScheme: event.matches ? 'Dark' : 'Light',
    }),
})

export const subscriptions = Subscription.make<Model, Message>()(() => ({
  colorSchemeChanges: Subscription.persistentEntry(colorSchemeChanges),
}))
