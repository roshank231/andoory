import { localRepository, type LocalDesign } from '@/lib/local'
import { preloadEditor } from './LazyEditor'

let prepared: LocalDesign | undefined

export function preparedDesign(id: string): LocalDesign | undefined {
  return prepared?.id === id ? prepared : undefined
}

export function releasePreparedDesign(id: string): void {
  if (prepared?.id === id) prepared = undefined
}

/** Keep Home visible while preparing the local record and editor code. */
export async function prepareLocalEditor(id: string, record?: LocalDesign): Promise<void> {
  const [design] = await Promise.all([
    record ?? localRepository.getDesign(id),
    preloadEditor(),
    import('@/pages/LocalEditorPage'),
  ])
  if (design) prepared = design
}
