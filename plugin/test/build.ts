import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

export default function build() {
  execFileSync(process.execPath, [resolve(import.meta.dirname, '../../scripts/build-plugin.mjs'), '--no-page'], { stdio: 'inherit' })
}
