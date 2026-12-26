import type { ComponentProps } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { paint } from '../lib/paint'
import { Words } from './Code'

const heading = 'mt-7 mb-2 font-hero leading-tight font-bold italic text-cap first:mt-0'

/** Pictures and links to files on the computer become plain words: the page loads nothing from other places. */
const PARTS: ComponentProps<typeof Markdown>['components'] = {
  h1: p => <h2 className={`${heading} text-3xl`}>{p.children}</h2>,
  h2: p => <h3 className={`${heading} text-2xl`}>{p.children}</h3>,
  h3: p => <h4 className={`${heading} text-xl`}>{p.children}</h4>,
  p: p => <p className="my-3">{p.children}</p>,
  ul: p => <ul className="my-3 list-disc space-y-1.5 pl-6 marker:text-cap">{p.children}</ul>,
  ol: p => <ol start={p.start} className="my-3 list-decimal space-y-1.5 pl-7 marker:text-cap">{p.children}</ol>,
  blockquote: p => <blockquote className="my-3 border-l-3 border-cap pl-4 text-soft">{p.children}</blockquote>,
  hr: () => <hr className="my-6 border-paper/20" />,
  a: p => /^https?:/.test(p.href ?? '') ? <a href={p.href} target="_blank" rel="noreferrer" className="text-cap underline underline-offset-3">{p.children}</a> : <>{p.children}</>,
  img: p => <>{p.alt}</>,
  table: p => <div className="thin-scroll my-4 overflow-x-auto"><table className="border-collapse text-left">{p.children}</table></div>,
  th: p => <th className="border border-paper/25 bg-panel px-3 py-1.5 font-semibold">{p.children}</th>,
  td: p => <td className="border border-paper/25 px-3 py-1.5 align-top">{p.children}</td>,
  pre: p => <pre className="thin-scroll my-4 overflow-x-auto border border-paper/20 bg-panel/60 px-4 py-3 font-mono text-[15px] leading-relaxed text-code [&_code]:bg-transparent [&_code]:p-0">{p.children}</pre>,
  code: p => {
    const language = /language-(\S+)/.exec(p.className ?? '')?.[1]
    const lines = language ? paint(`x.${language}`, String(p.children).trimEnd().split('\n').map(text => ({ sign: ' ', text }))) : null
    return <code className="bg-panel px-1.5 py-0.5 font-mono text-[0.9em] wrap-anywhere">{lines ? lines.map((bits, i) => <span key={i} className="block min-h-lh"><Words bits={bits} /></span>) : p.children}</code>
  },
}

/** What the AI wrote, with its headings, lists, tables and code. */
export default function Prose({ text }: { text: string }) {
  return <Markdown remarkPlugins={[remarkGfm]} components={PARTS}>{text}</Markdown>
}
