/** Names of files and folders that usually hold passwords or keys. */
const SECRET_NAMES = [
  /^\.env/, /^\.(npmrc|netrc|git-credentials|pypirc|htpasswd|dev\.vars)$/, /^\.(aws|ssh|gnupg|kube)$/, /^kubeconfig$/, /^id_(rsa|dsa|ecdsa|ed25519)/,
  /^(credentials|secrets?)\.(json|ya?ml|toml|ini|txt|env)$/, /^(.*firebase-adminsdk|service[-_]?account|client_secret).*\.json$/,
  /\.(pem|key|p12|pfx|jks|keystore|tfvars|tfstate)$/,
]
/** Names that say nothing by themselves, only at the end of the path. */
const SECRET_ENDS = /(^|\/)(credentials|\.docker\/config\.json)$/

/** True when a file, or a folder it is in, usually holds passwords or keys. */
export function isSecretPath(path: string): boolean {
  const parts = path.toLowerCase().split(/[\\/]+/)
  return SECRET_ENDS.test(parts.join('/')) || parts.some(part => SECRET_NAMES.some(name => name.test(part)))
}

const HIDDEN = '•••'

/** Keys that can be told by their look, wherever they stand. A digit is asked for where the beginning is also an ordinary word. */
const KEYS = new RegExp([
  String.raw`-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,30}PRIVATE KEY-----|$)`,
  String.raw`\b[spr]k_(?:live|test)_\w{10,}`, String.raw`\b[spr]k-(?=[\w-]*\d)[\w-]{12,}`, String.raw`\bwhsec_[\w+/=]{12,}`,
  String.raw`\b(?:gh[pousr]|github_pat)_\w{12,}`, String.raw`\bglpat-[\w-]{12,}`, String.raw`\bxox[a-z]-[\w-]{10,}`, String.raw`\b(?:npm|hf)_[A-Za-z0-9]{30,}`,
  String.raw`\b(?:AKIA|ASIA)[A-Z0-9]{12,}`, String.raw`\bAIza[\w-]{30,}`, String.raw`\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]*`,
].join('|'), 'g')

const VALUE = String.raw`("[^"]*"|'[^']*'|[^\s"']+)`
const IN_WORDS: [RegExp, string][] = [
  [/(\bBearer\s+)[^\s"']+/gi, `$1${HIDDEN}`],
  [new RegExp(String.raw`(\b\w*(?:key|token|secret|password|passwd|pwd)=)${VALUE}`, 'gi'), `$1${HIDDEN}`],
  [new RegExp(String.raw`(--(?:api-key|token|secret|password)[ =])${VALUE}`, 'gi'), `$1${HIDDEN}`],
  [new RegExp(String.raw`((?:\b(?:password|passwd|pwd)|รหัสผ่าน)\s?:\s?)${VALUE}`, 'gi'), `$1${HIDDEN}`],
  [/(:\/\/)[^\s/@]+@/g, `$1${HIDDEN}@`],
]

/** Hides passwords and keys in a command or in what somebody wrote. */
export const maskSecrets = (text: string): string => replaceAll(text.replace(KEYS, HIDDEN), IN_WORDS)

/* ---------- code ---------- */

const NAME = String.raw`(?<![\w-])["'\x60]?[\w.-]{0,60}(?:api[-_]?key|access[-_]?key|secret[-_]?key|private[-_]?key|secret|token|password|passwd|pwd)["'\x60]?`
/** Code is full of names like `token`, so only a written value counts, never one that is read from somewhere. */
const IN_CODE: [RegExp, string][] = [
  [/(\bBearer\s+)[\w.~+/-]{16,}=*/g, `$1${HIDDEN}`],
  [new RegExp(String.raw`(${NAME}\s{0,9}(?::\s{0,9}\w{1,40}\s{0,9})?(?:=>|:=|[:=])\s{0,9})(["'\x60])[^\s"'\x60$]{6,}\2`, 'gi'), `$1$2${HIDDEN}$2`],
  [/^([\s-]{0,40}(?:export\s+)?[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PWD)=)[^\s"'`$<{(]\S*/, `$1${HIDDEN}`],
  [/(:\/\/)[^\s/@:"'`]+:[^\s/@"'`$]+@/g, `$1${HIDDEN}@`],
]
const SETTINGS_FILE = /\.(ya?ml|properties|ini|conf|cfg|toml)$/i
const IN_SETTINGS: [RegExp, string][] = [[new RegExp(String.raw`^([\s-]{0,40}${NAME}\s{0,9}[:=]\s{0,9})[^\s"'$<{(#]\S*`, 'i'), `$1${HIDDEN}`]]

/** The page shows only the beginning of a line, so what is far behind it needs no look. */
const FAR = 4000

/** Hides passwords and keys that are written in the lines of a file. */
export function maskLines(lines: string[], path: string): string[] {
  const rules = SETTINGS_FILE.test(path) ? [...IN_CODE, ...IN_SETTINGS] : IN_CODE
  let isInKey = false
  return lines.map(full => {
    const line = full.slice(0, FAR), wasInKey = isInKey
    if (/-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----/.test(line)) isInKey = true
    if (/-----END [A-Z ]{0,30}PRIVATE KEY-----/.test(line)) isInKey = false
    return wasInKey ? HIDDEN : replaceAll(line.replace(KEYS, HIDDEN), rules)
  })
}

const replaceAll = (text: string, rules: [RegExp, string][]) => rules.reduce((t, [find, put]) => t.replace(find, put), text)
