import { chooseAndroidFolder, saveAndroidBackup } from '@/lib/androidSave'
import { exportLocalProject } from './projectArchive'

export async function backupAndroidProjects(ids: readonly string[], progress: (done: number, total: number) => void) {
  if (!ids.length || !(await chooseAndroidFolder('backup')).selected) return null
  let saved = 0
  let failed = 0
  for (const id of ids) {
    progress(saved + failed + 1, ids.length)
    try {
      const file = await exportLocalProject(id)
      if ((await saveAndroidBackup(file.blob, file.filename)).saved) saved++
      else failed++
    } catch {
      failed++
    }
  }
  return { saved, failed }
}
