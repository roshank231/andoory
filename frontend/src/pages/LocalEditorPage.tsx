import { msg } from '@/i18n/catalog'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { useAuthModal } from '@/features/auth/AuthModalProvider'
import { createGuestAdapter, type MigrationProgress } from '@/features/editor/adapters'
import { EditorHomeLink } from '@/features/editor/EditorHomeLink'
import { EditorProblemPage, EditorSkeleton } from '@/features/editor/EditorStates'
import { GuestBanner } from '@/features/editor/GuestBanner'
import { LazyEditor } from '@/features/editor/LazyEditor'
import { preparedDesign, releasePreparedDesign } from '@/features/editor/openLocalEditor'
import { MigrationOverlay } from '@/features/editor/MigrationOverlay'
import { ANDROID_BUILD } from '@/lib/android'
import { MAX_UPLOAD_BYTES } from '@/editor/engine/assets'
import { getLocalDesign, localRepository, type LocalDesign } from '@/lib/local'
import { useStorageMode } from '@/lib/local/useStorageMode'
import { registerE2eHook } from '@/lib/e2eHooks'
import { useLatest } from '@/lib/useLatest'
import { hasUnsavedChanges, useUnsavedGuard } from '@/lib/useUnsavedGuard'
import { usePageMeta } from '@/lib/usePageMeta'
import type { EditorHandle, SaveInput, SaveState } from '@/types/adapter'
import { useToast } from '@/ui'

type Load = { kind: 'loading' } | { kind: 'ready'; design: LocalDesign } | { kind: 'missing' } | { kind: 'error' }

/** `/local/:localId`: the guest editor. Everything lives in this browser until the user signs up. */
export default function LocalEditorPage({ template = false }: { template?: boolean }) {
  const { localId = '' } = useParams()
  const navigate = useNavigate()
  const { status, config } = useAuth()
  const { openAuthModal } = useAuthModal()
  const { toast } = useToast()
  const storageMode = useStorageMode()
  const [prepared] = useState(() => ANDROID_BUILD ? preparedDesign(localId) : undefined)
  const [load, setLoad] = useState<Load>(() => prepared && ((prepared.kind === 'template') === template)
    ? { kind: 'ready', design: prepared } : { kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [title, setTitle] = useState(prepared?.title ?? '')
  const [saveState, setSaveState] = useState<SaveState | null>(null)
  const [migration, setMigration] = useState<{ active: boolean; progress: MigrationProgress | null }>({ active: false, progress: null })
  const editorRef = useRef<EditorHandle>(null)

  useEffect(() => {
    if (prepared?.id === localId && (prepared.kind === 'template') === template && attempt === 0) {
      releasePreparedDesign(localId)
      return
    }
    let active = true
    getLocalDesign(localId)
      .then((design) => {
        if (!active) return
        if (design && (design.kind === 'template') === template) {
          setTitle(design.title)
          setLoad({ kind: 'ready', design })
        } else setLoad({ kind: 'missing' })
      })
      .catch(() => active && setLoad({ kind: 'error' }))
    return () => {
      active = false
    }
  }, [localId, attempt, template, prepared])

  usePageMeta({ title: title || 'Design', noindex: true })

  // The adapter must stay referentially stable (the editor is mounted with it), so it reads the latest
  // handlers through a ref instead of closing over per-render values.
  const handlers = useLatest({ openAuthModal, navigate, toast })
  const maxUploadBytes = ANDROID_BUILD ? MAX_UPLOAD_BYTES : config.limits.max_upload_bytes

  const adapter = useMemo(
    () =>
      createGuestAdapter({
        localId,
        maxUploadBytes,
        ensureSignedIn: (reason) => ANDROID_BUILD ? Promise.resolve(false) : handlers.get().openAuthModal({ reason }),
        onMigrationStart: () => setMigration({ active: true, progress: null }),
        onMigrationProgress: (progress) => setMigration({ active: true, progress }),
        onMigrationWarning: (message) => handlers.get().toast({ title: msg("Some images were left out"), description: message, variant: 'warning', duration: 9000 }),
        onMigrated: (designId) => {
          setMigration({ active: false, progress: null })
          handlers.get().toast({ title: msg("Saved to your account"), description: msg("Your design is now safe in the cloud."), variant: 'success' })
          handlers.get().navigate(`/design/${designId}`, { replace: true })
        },
        onMigrationError: (error, retry) => {
          setMigration({ active: false, progress: null })
          handlers.get().toast({
            title: msg("We couldn’t save to your account"),
            description: `${error.message} Your design is still safe in this browser.`,
            variant: 'error',
            duration: 0,
            action: { label: msg("Try again"), onClick: () => void retry() },
          })
        },
      }),
    [localId, maxUploadBytes, handlers],
  )

  // Without browser storage the design only lives in this tab; and a change that could not be written yet is as good as lost.
  useUnsavedGuard(storageMode === 'memory' || hasUnsavedChanges(saveState))

  const navigation = useBlocker(() => ANDROID_BUILD && !!editorRef.current?.isDirty())
  useEffect(() => {
    if (navigation.state !== 'blocked') return
    const editor = editorRef.current
    let active = true
    void (async () => {
      try {
        await editor?.saveNow()
        if (!active) return
        if (editor?.isDirty()) throw new Error('The design is still unsaved.')
        navigation.proceed()
      } catch {
        if (!active) return
        navigation.reset()
        toast({ title: msg('Couldn’t save this design'), description: msg('Try again or export a project backup before leaving.'), variant: 'error' })
      }
    })()
    return () => { active = false }
  }, [navigation, toast])

  const saveAction = useLatest(() => saveToAccount())
  useEffect(() => registerE2eHook('saveToAccount', () => saveAction.get()()), [saveAction])

  async function saveToAccount() {
    const handle = editorRef.current
    const snapshot = async (): Promise<SaveInput> => {
      await handle?.saveNow().catch(() => undefined)
      const stored = await localRepository.getDesign(localId)
      return { document: handle?.getDocument() ?? stored?.document ?? (load.kind === 'ready' ? load.design.document : (await Promise.reject(new Error('No design loaded')))), title, thumbnail: stored?.thumbnail }
    }
    await adapter.requireAccount('save', snapshot)
  }

  const initialMeta = useMemo(() => (load.kind === 'ready' ? { id: load.design.id, title: load.design.title, mode: 'guest' as const } : null), [load])

  if (load.kind === 'loading') return <EditorSkeleton label={msg("Opening your design")} />
  if (load.kind === 'missing') return <EditorProblemPage problem="local-missing" />
  if (load.kind === 'error') return <EditorProblemPage problem="error" onRetry={() => setAttempt((value) => value + 1)} />
  if (!initialMeta) return null

  return (
    <>
      <LazyEditor
        editorRef={editorRef}
        document={load.design.document}
        meta={initialMeta}
        adapter={adapter}
        onTitleChange={setTitle}
        onSaveStateChange={setSaveState}
        topBarStart={<EditorHomeLink to="/" />}
        topBarEnd={ANDROID_BUILD
          ? <>{template ? <span data-template-editing="">{msg('Editing template')}</span> : null}
            {storageMode === 'memory' ? <span role="alert">{msg('Device storage unavailable')}</span> : null}</>
          : <GuestBanner signedIn={status === 'authenticated'} memoryOnly={storageMode === 'memory'} busy={migration.active} onSave={() => void saveToAccount()} />}
      />
      <MigrationOverlay open={migration.active} progress={migration.progress} />
    </>
  )
}
