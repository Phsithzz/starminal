import { expect, test } from 'vitest'
import { isSecretPath, maskSecrets } from '../src/index'

test.each([
  '.env', '.env.local', 'C:\\app\\.env\\dev.json', 'app/.env.production', 'server.pem', 'keys/app.key', '/home/me/.ssh/id_rsa',
  'id_ed25519.pub', 'credentials.json', 'config/secrets.yml', '.npmrc', 'release.keystore',
])('%s may hold secrets', path => expect(isSecretPath(path)).toBe(true))

test.each(['environment.ts', 'src/env.d.ts', 'keyboard.ts', 'monkey.tsx', 'docs/secrets-of-css.md', 'Credentials.tsx'])(
  '%s is an ordinary file', path => expect(isSecretPath(path)).toBe(false))

test.each([
  ['curl -H "Authorization: Bearer abc123.def" https://x.dev', 'curl -H "Authorization: Bearer •••" https://x.dev'],
  ['API_KEY=abc npm start', 'API_KEY=••• npm start'],
  ['export DB_PASSWORD="a b c"', 'export DB_PASSWORD=•••'],
  ['login --token abc --user me', 'login --token ••• --user me'],
  ['echo sk-ant-api03-abcdefghijklmnop', 'echo •••'],
  ['git clone https://me:pass@host.dev/x.git', 'git clone https://•••@host.dev/x.git'],
])('hides the secret in: %s', (command, shown) => expect(maskSecrets(command)).toBe(shown))

test('an ordinary command is not changed', () => {
  expect(maskSecrets('npm test -- --grep "token list"')).toBe('npm test -- --grep "token list"')
})
