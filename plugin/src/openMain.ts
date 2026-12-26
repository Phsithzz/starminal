import { openHome } from '@starminal/server/home'
import { ensureServerNow } from './launch'
import { browse, openPage } from './open'

const home = openHome()
console.log(await openPage({ key: home.token, start: () => ensureServerNow(home), browse }))
process.exit(0)
