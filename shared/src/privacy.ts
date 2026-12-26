const SECRET_NAMES = [
  /^\.env/, /^\.npmrc$/, /^\.netrc$/, /^id_(rsa|dsa|ecdsa|ed25519)/, /^(credentials|secrets?)\.(json|ya?ml|toml|ini|txt|env)$/,
  /\.(pem|key|p12|pfx|jks|keystore)$/,
]

/** True when a file, or a folder it is in, usually holds passwords or keys. */
export function isSecretPath(path: string): boolean {
  return path.toLowerCase().split(/[\\/]+/).some(part => SECRET_NAMES.some(name => name.test(part)))
}

const HIDDEN = '•••'
const VALUE = String.raw`("[^"]*"|'[^']*'|[^\s"']+)`

/** Hides passwords and keys that are written inside a command. */
export function maskSecrets(command: string): string {
  return command
    .replace(/(\bBearer\s+)[^\s"']+/gi, `$1${HIDDEN}`)
    .replace(new RegExp(String.raw`(\b\w*(?:key|token|secret|password|passwd|pwd)=)${VALUE}`, 'gi'), `$1${HIDDEN}`)
    .replace(new RegExp(String.raw`(--(?:api-key|token|secret|password)[ =])${VALUE}`, 'gi'), `$1${HIDDEN}`)
    .replace(/(:\/\/)[^\s/@]+@/g, `$1${HIDDEN}@`)
    .replace(/\b(sk|pk|rk|ghp|gho|github_pat|xox[abp])[-_][\w-]{12,}/g, HIDDEN)
}
