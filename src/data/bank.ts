import { buildBank, parseQuestionModules } from './bankCore'
import type { QuestionBank } from '../types'

// The folder may not exist yet; the glob then returns {} and the bank is empty.
const modules = import.meta.glob('./questions/*.json', { eager: true, import: 'default' })

let cachedBank: QuestionBank | null = null

/** Memoised. An empty folder gives an empty bank, without throwing. */
export function getBank(): QuestionBank {
  if (cachedBank === null) {
    cachedBank = buildBank(parseQuestionModules(modules))
  }
  return cachedBank
}
