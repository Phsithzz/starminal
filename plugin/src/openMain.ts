import { openHome } from '@starminal/server/home'
import { ensureServerNow } from './launch'
import { browse, openPage, passWith } from './open'

const home = openHome()
console.log(await openPage({ start: () => ensureServerNow(home), getPass: passWith(home.token), browse }))
process.exit(0)
