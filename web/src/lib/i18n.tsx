import { createContext, useContext } from 'react'

export type Lang = 'th' | 'en'

const th = {
  tagline: 'ทุก session ของ AI ในหน้าเดียว',
  link: { connecting: 'กำลังเชื่อมต่อ', live: 'สด', lost: 'หลุดการเชื่อมต่อ กำลังลองใหม่', sample: 'ข้อมูลตัวอย่าง', locked: 'ยังเปิดหน้านี้ไม่ได้' },
  limit: { five_hour: 'โควตา 5 ชั่วโมง', seven_day: 'โควตารายสัปดาห์', other: 'โควตา', resetIn: (d: string) => `รีเซ็ตในอีก ${d}`, reset: 'รีเซ็ตแล้ว รอข้อมูลใหม่' },
  filter: { all: 'ทั้งหมด', working: 'กำลังทำ', waiting: 'รอคุณ', done: 'เสร็จ' },
  status: { working: 'กำลังทำ', waiting: 'รอคุณ', done: 'เสร็จแล้ว', closed: 'ปิดแล้ว' },
  app: { terminal: 'terminal', vscode: 'VS Code', desktop: 'แอป desktop', headless: 'รันอัตโนมัติ', unknown: 'ไม่ทราบแอป' },
  verb: { read: 'อ่าน', edit: 'แก้', run: 'รัน', test: 'เทส', agent: 'ใช้ sub-agent', other: 'ใช้' },
  thinking: 'กำลังคิด',
  noPrompt: 'ยังไม่ได้สั่งงาน',
  ready: 'พร้อมรับคำสั่งแรก',
  seenOnly: { title: 'เปิดไว้ก่อนมี Starminal', body: 'พิมพ์ /reload-plugins ใน session นั้น หรือปิดแล้วเปิดใหม่ จึงจะเห็นรายละเอียด' },
  asks: { question: (t: string) => `ถามว่า: ${t}`, permission: (t: string) => `ขออนุญาต: ${t}`, other: (_: string) => 'รอคำตอบจากคุณ' },
  waited: (d: string) => `รอ ${d}`,
  ago: (d: string) => `${d}ก่อน`,
  steps: (done: string | number, all: string | number) => `${done}/${all} ขั้น`,
  facts: { files: 'ไฟล์ที่แก้', lines: 'บรรทัด', cost: 'ค่าใช้จ่ายประเมิน', agents: 'Sub-agent' },
  context: (p: string | number) => `Context ใช้ไป ${p}%`,
  all: 'พหุจักรวาล',
  layout: { web: 'ใยจักรวาล', rings: 'ชั้นวงแหวน', tower: 'หอคอย' },
  zoomOut: 'ซูมออก',
  hint: { all: 'คลิกฟองเพื่อเข้าไปดู ลากเพื่อหมุน', session: 'คลิกชื่อไฟล์เพื่อดูใกล้ ๆ คลิกที่ว่างเพื่อออก', file: 'สีฟ้าคือบรรทัดที่เพิ่ม สีแดงคือบรรทัดที่ลบ', noFiles: 'ยังไม่มีไฟล์ที่แก้ คลิกที่ว่างเพื่อออก', seenOnly: 'session นี้เปิดไว้ก่อนมี Starminal จึงยังไม่เห็นไฟล์ของมัน' },
  waitsIn: (app: string) => `รอคุณอยู่ที่ ${app}`,
  finished: 'ทำเสร็จแล้ว', readSays: 'อ่านข้อความเต็มจอ', close: 'ปิด',
  file: { open: 'ดูโค้ด', close: 'ปิดโค้ด', read: 'อ่านโค้ดเต็มจอ', showAll: (n: string | number) => `ดูทั้งหมด ${n} บรรทัด`, less: 'ย่อ', nth: (a: string | number, b: string | number) => `ไฟล์ ${a}/${b}`, prev: '← ก่อนหน้า', next: 'ถัดไป →', hidden: 'ไฟล์นี้อาจมีรหัสลับ จึงไม่โชว์เนื้อหา', cut: 'ยาวเกินไป โชว์เฉพาะช่วงแรก', missing: (n: string | number) => `ไฟล์เก่ากว่านี้อีก ${n} ไฟล์ไม่ได้เก็บไว้` },
  alert: (name: string) => `${name} รอคุณอยู่!`,
  tab: (n: string | number) => `(${n} รอคุณ) `,
  pass: 'ผ่าน!', fail: 'เทสพัง!',
  noScene: 'โหลดภาพ 3D ไม่ได้ แต่รายการยังใช้ได้ตามปกติ',
  empty: { title: 'ยังไม่มี session', body: 'เปิด Claude Code แล้วสั่งงานสักอย่าง จักรวาลแรกจะโผล่ที่นี่เอง', filtered: 'ไม่มี session ในกลุ่มนี้' },
  locked: { title: 'หน้านี้ล็อกอยู่', body: 'พิมพ์ /starminal:open ใน Claude เพื่อเปิดหน้านี้' },
  label: { sessions: 'รายการ session', files: 'รายการไฟล์', filter: 'กรองรายการ', scene: 'ภาพ 3D ของทุก session', path: 'ระดับการซูม', layout: 'การจัดเรียง', lang: 'ภาษา' },
  units: { d: ' วัน', h: ' ชม.', m: ' นาที', s: ' วิ', onlyM: ' นาที' },
}

const en: typeof th = {
  tagline: 'Every AI session on one page',
  link: { connecting: 'Connecting', live: 'Live', lost: 'Connection lost, trying again', sample: 'Sample data', locked: 'This page is locked' },
  limit: { five_hour: '5-hour limit', seven_day: 'Weekly limit', other: 'Limit', resetIn: d => `Resets in ${d}`, reset: 'Reset, waiting for new data' },
  filter: { all: 'All', working: 'Working', waiting: 'Needs you', done: 'Done' },
  status: { working: 'Working', waiting: 'Needs you', done: 'Done', closed: 'Closed' },
  app: { terminal: 'terminal', vscode: 'VS Code', desktop: 'desktop app', headless: 'automatic run', unknown: 'unknown app' },
  verb: { read: 'Reading', edit: 'Editing', run: 'Running', test: 'Testing', agent: 'Sub-agent:', other: 'Using' },
  thinking: 'Thinking',
  noPrompt: 'No prompt yet',
  ready: 'Ready for its first task',
  seenOnly: { title: 'Opened before Starminal', body: 'Type /reload-plugins in it, or restart it, to see details' },
  asks: { question: t => `Asks: ${t}`, permission: t => `Asks to use: ${t}`, other: _ => 'Waits for your answer' },
  waited: d => `Waiting ${d}`,
  ago: d => `${d} ago`,
  steps: (done, all) => `${done}/${all} steps`,
  facts: { files: 'Files', lines: 'Lines', cost: 'Est. cost', agents: 'Sub-agents' },
  context: p => `Context ${p}% used`,
  all: 'Multiverse',
  layout: { web: 'Web', rings: 'Rings', tower: 'Tower' },
  zoomOut: 'Zoom out',
  hint: { all: 'Click a bubble to go in, drag to turn', session: 'Click a file name to look closer, click empty space to leave', file: 'Blue is lines added, red is lines removed', noFiles: 'No files changed yet, click empty space to leave', seenOnly: 'This session was open before Starminal, so its files are not here' },
  waitsIn: app => `Needs you in ${app}`,
  finished: 'Finished', readSays: 'Read the message on the whole screen', close: 'Close',
  file: { open: 'Show code', close: 'Close the code', read: 'Read the code on the whole screen', showAll: n => `Show all ${n} lines`, less: 'Show less', nth: (a, b) => `File ${a}/${b}`, prev: '← Previous', next: 'Next →', hidden: 'This file may hold secrets, so its content is not shown', cut: 'Too long, only the first part is shown', missing: n => `${n} older files are not kept` },
  alert: name => `${name} needs you!`,
  tab: n => `(${n} waiting) `,
  pass: 'PASS!', fail: 'TEST FAILED!',
  noScene: 'The 3D view could not load. The list still works.',
  empty: { title: 'No sessions yet', body: 'Open Claude Code and give it a task. Its universe will appear here.', filtered: 'No sessions in this group' },
  locked: { title: 'This page is locked', body: 'Type /starminal:open in Claude to open this page' },
  label: { sessions: 'Sessions', files: 'Files', filter: 'Filter the list', scene: '3D view of all sessions', path: 'Zoom level', layout: 'Layout', lang: 'Language' },
  units: { d: 'd', h: 'h', m: 'm', s: 's', onlyM: ' min' },
}

export const TEXT = { th, en }

const LangContext = createContext<Lang>('en')
export const LangProvider = LangContext.Provider
export const useLang = () => useContext(LangContext)
export const useText = () => TEXT[useLang()]
