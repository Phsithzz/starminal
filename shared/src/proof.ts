/**
 * How a server shows that it has the key of this person, before anybody sends it the key or a prompt. On a computer with
 * several users another program may have the port. The answer fits only one question, so nobody can keep it for later, and
 * only one port, so nobody can pass it on.
 */
export async function proofOf(key: string, port: number, question: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`proof ${port} ${question} ${key}`))
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}

export const newQuestion = (): string => crypto.randomUUID()

/** `answer` is what a server said about itself. */
export async function isOurs(answer: unknown, key: string, port: number, question: string): Promise<boolean> {
  const { app, proof } = (answer ?? {}) as { app?: unknown; proof?: unknown }
  return app === 'starminal' && proof === await proofOf(key, port, question)
}
