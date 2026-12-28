import { expect, test } from 'vitest'
import { isSecretPath, maskLines, maskSecrets } from '../src/index'

/** Made up, and in two pieces, so that no scanner takes them for real ones. */
const KEYS: [string, string][] = [
  ['Anthropic', 'sk-ant-' + 'api03-FAKEfakeFAKEfake1234'], ['Stripe', 'sk_live_' + 'FAKEfake1234FAKE'], ['GitHub', 'ghp_' + 'FAKEfakeFAKEfakeFAKEfake123456'],
  ['GitHub, fine-grained', 'github_pat_' + 'FAKEfake1234FAKEfake'], ['GitLab', 'glpat-' + 'FAKEfake1234FAKEfake'], ['AWS', 'AKIA' + 'FAKEFAKEFAKE1234'],
  ['Google', 'AIza' + 'FAKEfakeFAKEfakeFAKEfakeFAKEfake123'], ['Slack', 'xoxb-' + '123456789012-FAKEfakeFAKE'], ['npm', 'npm_' + 'FAKEfakeFAKEfakeFAKEfakeFAKEfake1234'],
  ['a signed token', 'eyJ' + 'hbGciOiJIUzI1NiJ9.eyJ' + 'zdWIiOiJmYWtlIn0.FAKEfakeFAKE'],
]

test.each([
  '.env', '.env.local', 'C:\\app\\.env\\dev.json', 'app/.env.production', 'server.pem', 'keys/app.key', '/home/me/.ssh/id_rsa',
  'id_ed25519.pub', 'credentials.json', 'config/secrets.yml', '.npmrc', 'release.keystore',
  '/home/me/.aws/credentials', '.aws/config', '.ssh/config', '.git-credentials', '.pypirc', '.htpasswd', '.dev.vars', 'infra/prod.tfvars', 'terraform.tfstate',
  'kubeconfig', '.kube/config', '.docker/config.json', 'serviceAccountKey.json', 'service-account.json', 'shop-firebase-adminsdk-x1.json', 'client_secret_1.json',
])('%s may hold secrets', path => expect(isSecretPath(path)).toBe(true))

test.each(['environment.ts', 'src/env.d.ts', 'keyboard.ts', 'monkey.tsx', 'docs/secrets-of-css.md', 'Credentials.tsx', 'src/credentials/form.ts', '.docker/nginx.conf', 'serviceAccount.ts', 'config.json'])(
  '%s is an ordinary file', path => expect(isSecretPath(path)).toBe(false))

test.each([
  ['curl -H "Authorization: Bearer abc123.def" https://x.dev', 'curl -H "Authorization: Bearer •••" https://x.dev'],
  ['API_KEY=abc npm start', 'API_KEY=••• npm start'],
  ['export DB_PASSWORD="a b c"', 'export DB_PASSWORD=•••'],
  ['login --token abc --user me', 'login --token ••• --user me'],
  ['echo sk-ant-api03-abcdefghijklmnop', 'echo •••'],
  ['git clone https://me:pass@host.dev/x.git', 'git clone https://•••@host.dev/x.git'],
  ['Log in with password: hunter2 please', 'Log in with password: ••• please'],
  ['เข้าเว็บด้วยรหัสผ่าน: hunter2 นะ', 'เข้าเว็บด้วยรหัสผ่าน: ••• นะ'],
  ['a -----BEGIN RSA PRIVATE KEY----- MIIfake -----END RSA PRIVATE KEY----- b', 'a ••• b'],
  ['a -----BEGIN PRIVATE KEY----- MIIfake and cut off', 'a •••'],
])('hides the secret in: %s', (command, shown) => expect(maskSecrets(command)).toBe(shown))

test.each(KEYS)('hides a key of %s wherever it stands', (_, key) => {
  expect(maskSecrets(`Use ${key}, please`)).toBe('Use •••, please')
  expect(maskSecrets(`https://x.dev/?q=${key}`)).toBe('https://x.dev/?q=•••')
  expect(maskLines([`const k = "${key}"`], 'a.ts')).toEqual(['const k = "•••"'])
})

test.each(['npm test -- --grep "token list"', 'Add a password field to the form', 'npm_config_registry is wrong', 'drop pk_users_organizations', 'pip install sk-learn-extra-tools', 'ทำหน้าเปลี่ยนรหัสผ่านให้หน่อย'])(
  'ordinary words are not changed: %s', text => expect(maskSecrets(text)).toBe(text))

test.each([
  ['  password: "hunter2x",', '  password: "•••",'], ["const apiKey: string = 'abc123def'", "const apiKey: string = '•••'"], ['{"client_secret": "abc123def"}', '{"client_secret": "•••"}'],
  ['DB_PASSWORD=hunter2x', 'DB_PASSWORD=•••'], ['export API_TOKEN=abc123', 'export API_TOKEN=•••'], ['      - POSTGRES_PASSWORD=hunter2x', '      - POSTGRES_PASSWORD=•••'],
  ['const db = "postgres://me:hunter2x@db.dev/shop"', 'const db = "postgres://•••@db.dev/shop"'], ["Authorization: 'Bearer abcdefghij1234567890'", "Authorization: 'Bearer •••'"],
])('hides the secret in the code: %s', (line, shown) => expect(maskLines([line], 'a.ts')).toEqual([shown]))

test.each([
  '<li key="first-item">', '<input type="password" name="password" />', 'password: string', 'const token = readToken(req)', 'API_KEY = os.environ["API_KEY"]', 'TOKEN=$(cat token.txt)',
  'secret: process.env.SECRET', 'headers.Authorization = `Bearer ${token}`', 'const url = `https://${host}/a@b`', "password: 'Enter your password'", 'CONSTRAINT pk_users_organizations',
])('ordinary code is not changed: %s', line => expect(maskLines([line], 'a.ts')).toEqual([line]))

test('settings files need no quotes around a secret', () => {
  expect(maskLines(['password: hunter2x', 'name: shop', 'secret: ${SECRET}'], 'config/app.yml')).toEqual(['password: •••', 'name: shop', 'secret: ${SECRET}'])
  expect(maskLines(['db.password=hunter2x'], 'app.properties')).toEqual(['db.password=•••'])
})

test('a private key inside ordinary code is hidden line by line', () => {
  expect(maskLines(['const k = `-----BEGIN PRIVATE KEY-----', 'MIIfake', 'fake==', '-----END PRIVATE KEY-----`', 'go()'], 'a.ts')).toEqual(['const k = `•••', '•••', '•••', '•••', 'go()'])
})

test('a very long line takes no time', () => {
  const start = performance.now()
  for (const line of ['a'.repeat(500_000), '"'.repeat(200_000), 'key'.repeat(150_000), '-----BEGIN '.repeat(20_000)]) { maskLines([line], 'a.yml'); maskSecrets(line) }
  expect(performance.now() - start).toBeLessThan(1500)
})
