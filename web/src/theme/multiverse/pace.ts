const SLOW_MS = 45
const IN_A_ROW = 12

/** Give it the time between frames. It says true when the computer has been too slow for a while. */
export function pace(): (gap: number) => boolean {
  let slow = 0
  return gap => {
    slow = gap > SLOW_MS ? slow + 1 : 0
    if (slow < IN_A_ROW) return false
    slow = 0
    return true
  }
}
