import type { DraftSelection } from './draft.js'
import type { AgentInputContent } from './types.js'

interface DraftState {
  content: AgentInputContent
  selection: DraftSelection
}

const historyLimit = 20
const typingInterval = 750

export function createDraftHistory() {
  const entries: Array<{ before: DraftState; after: DraftState }> = []
  let position = 0
  let lastTypedAt: number | null = null

  function endTyping() {
    lastTypedAt = null
  }

  return {
    endTyping,
    record(before: DraftState, after: DraftState, typed: boolean) {
      const now = performance.now()
      const caret = before.selection.start
      const typing = typed && caret === before.selection.end && after.selection.start === after.selection.end
      const previous = entries[position - 1]
      if (typing && lastTypedAt !== null && now - lastTypedAt <= typingInterval &&
        previous?.after.selection.end === caret) {
        previous.after = after
      } else {
        entries.splice(position, entries.length - position, { before, after })
        if (entries.length > historyLimit) entries.shift()
        position = entries.length
      }
      lastTypedAt = typing ? now : null
    },
    move(direction: -1 | 1) {
      endTyping()
      const entry = entries[direction === -1 ? position - 1 : position]
      if (!entry) return
      position += direction
      return direction === -1 ? entry.before : entry.after
    },
    clear() {
      entries.length = 0
      position = 0
      endTyping()
    },
  }
}
