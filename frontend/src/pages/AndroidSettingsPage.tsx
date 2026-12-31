import { ArrowLeft, Archive, Folder, Puzzle, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RestoreProjectButton } from '@/features/landing/LocalDesignsStrip'
import { msg } from '@/i18n/catalog'
import { chooseAndroidFolder, clearAndroidFolder, getAndroidFolders, resetAndroidApp, storeAndroidPlugin } from '@/lib/androidSave'
import { localRepository } from '@/lib/local'
import { backupAndroidProjects } from '@/lib/local/androidBackup'
import { safeGetItem, safeSetItem } from '@/lib/storage'
import { touchFeedback } from '@/lib/touchFeedback'
import { pickFiles } from '@/editor/engine/files'
import { Button, ConfirmDialog, useToast } from '@/ui'
import home from './AndroidHomePage.module.css'
import styles from './AndroidSettingsPage.module.css'

type Scope = 'designs' | 'templates' | 'uploads' | 'reset'
const PLUGINS_KEY = 'andoory.imported-plugins'
type ImportedPlugin = { id: string; name: string }

function readPlugins(): ImportedPlugin[] {
  try { return JSON.parse(safeGetItem(PLUGINS_KEY) ?? '[]') as ImportedPlugin[] } catch { return [] }
}

export default function AndroidSettingsPage() {
  const [folders, setFolders] = useState({ export: '', upload: '' })
  const [plugins, setPlugins] = useState(readPlugins)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Scope>()
  const [progress, setProgress] = useState('')
  const { toast } = useToast()
  useEffect(() => { void getAndroidFolders().then(setFolders).catch(() => undefined) }, [])

  const destructive = {
    designs: { title: msg('Permanently delete all designs'), description: msg('All editable designs on this device will be deleted. Templates and uploads will be kept.') },
    templates: { title: msg('Permanently delete all templates'), description: msg('All templates on this device will be deleted. Designs made from them will be kept.') },
    uploads: { title: msg('Permanently delete all uploads'), description: msg('Designs and templates that use these uploads will lose access to those files. Your original files outside Andoory will be kept.') },
    reset: { title: msg('Permanently delete everything and reset to factory settings'), description: msg('Andoory will close and erase its designs, templates, uploads, imported plugins, and settings, including your KLIPY key. Files you already exported or backed up will be kept.') },
  }

  const run = async (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    touchFeedback()
    try {
      await work()
    } catch (error) {
      toast({ title: msg('Couldn’t complete that action'), description: error instanceof Error ? error.message : msg('Please try again.'), variant: 'error' })
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  const backup = (kind?: 'template') => run(async () => {
    const designs = await localRepository.listDesigns(kind)
    if (!designs.length) {
      toast({ title: kind ? msg('There are no templates to back up') : msg('There are no designs to back up'), variant: 'info' })
      return
    }
    const result = await backupAndroidProjects(designs.map(({ id }) => id), (done, total) => {
      setProgress(msg('Backing up {done} of {total}', { done: String(done), total: String(total) }))
    })
    if (!result) return
    const { saved, failed } = result
    toast({
      title: msg('{count} project backups saved', { count: String(saved) }),
      description: failed ? msg('{count} could not be backed up. Check that the folder is writable and that the projects’ uploads are available.', { count: String(failed) }) : undefined,
      variant: failed ? 'warning' : 'success',
    })
  })

  return (
    <main id="main" className={`${home.home} ${styles.page}`} data-android-home="" tabIndex={-1}>
      <header className={styles.header}>
        <Link className={home.homeBack} to="/" aria-label={msg('Back to Home')}><ArrowLeft size={19} />{msg('Home')}</Link>
        <h1>{msg('Settings')}</h1>
      </header>
      <section className={styles.panel}>
        <h2><Archive size={18} />{msg('Backups')}</h2>
        <Button variant="secondary" disabled={busy} onClick={() => void backup()}>{msg('Back up all designs')}</Button>
        <Button variant="secondary" disabled={busy} onClick={() => void backup('template')}>{msg('Back up all templates')}</Button>
        <RestoreProjectButton />
        {progress ? <p role="status">{progress}</p> : null}
      </section>
      <section className={styles.panel}>
        <h2><Folder size={18} />{msg('File locations')}</h2>
        {(['export', 'upload'] as const).map((purpose) => (
          <div key={purpose} className={styles.folder}>
            <Button variant="secondary" disabled={busy} onClick={() => void run(async () => {
              const picked = await chooseAndroidFolder(purpose)
              if (picked.selected) setFolders(await getAndroidFolders())
            })}>{purpose === 'export' ? msg('Set default export location') : msg('Set default upload folder')}</Button>
            <p>{folders[purpose] || (purpose === 'export' ? msg('Downloads for Quick export, Android picker for other exports') : msg('Android file picker'))}</p>
            {folders[purpose] ? <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(async () => {
              await clearAndroidFolder(purpose)
              setFolders(await getAndroidFolders())
            })}>{purpose === 'export' ? msg('Reset export location') : msg('Reset upload folder')}</Button> : null}
          </div>
        ))}
      </section>
      <section className={styles.panel}>
        <h2><Puzzle size={18} />{msg('Plugins')}</h2>
        <p>{msg('Imported files are stored on this device. Plugin activation is not available yet.')}</p>
        <Button variant="secondary" disabled={busy} onClick={() => void run(async () => {
          const [file] = await pickFiles('*/*', false)
          if (!file) return
          const imported = await storeAndroidPlugin(file)
          const next = [...plugins, imported]
          if (!safeSetItem(PLUGINS_KEY, JSON.stringify(next))) throw new Error(msg('Couldn’t save the plugin list.'))
          setPlugins(next)
          toast({ title: msg('Plugin file imported'), variant: 'success' })
        })}>{msg('Import plugin file')}</Button>
        {plugins.length ? <ul className={styles.plugins}>{plugins.map((item) => <li key={item.id}>{item.name}</li>)}</ul> : null}
      </section>
      <section className={`${styles.panel} ${styles.danger}`}>
        <h2><Trash2 size={18} />{msg('Delete app data')}</h2>
        {(Object.keys(destructive) as Scope[]).map((scope) => (
          <button type="button" key={scope} disabled={busy} onClick={() => { touchFeedback(); setPending(scope) }}>
            {destructive[scope].title}
          </button>
        ))}
      </section>
      <ConfirmDialog open={!!pending} title={pending ? destructive[pending].title : ''}
        description={pending ? destructive[pending].description : ''} confirmLabel={pending === 'reset' ? msg('Reset Andoory') : msg('Permanently delete')}
        tone="danger" loading={busy} onCancel={() => setPending(undefined)} onConfirm={() => {
          if (!pending) return
          void run(async () => {
            if (pending === 'reset') await resetAndroidApp()
            else {
              await localRepository.deleteCollection(pending)
              setPending(undefined)
              toast({ title: msg('Deleted from this device'), variant: 'success' })
            }
          })
        }} />
    </main>
  )
}
