/** A recognized scan. */
export type Scan =
  | {
    readonly kind: "badge"
    readonly uid: string
  }
  | {
    readonly kind: "part"
    readonly id: string
  }

export interface ScanState {
  /** Characters accumulated so far. */
  readonly buf: string
  /** Timestamp of the last considered keystroke. */
  readonly last: number
}

export interface Step {
  readonly state: ScanState
  /** Whether the keystroke belongs to a scan and must not reach the page. */
  readonly prevent: boolean
  /** Raw content, set when the keystroke terminates a scan. */
  readonly raw: string | null
}

export const initialScanState: ScanState = { buf: "", last: 0 }

// Beyond this time, we have human keystrokes.
const maxGapMillis = 80

// Physical key codes → character lookup table.
const codeToChar: Record<string, string> = {}
for (const digit of "0123456789") {
  codeToChar[`Digit${digit}`] = digit
}
const letters = Array(26).keys().map((i) => String.fromCharCode(i + 65))
for (const letter of letters) {
  codeToChar[`Key${letter}`] = letter
}

/** Advances the scan state machine by one keystroke. */
export function step(state: ScanState, key: Pick<KeyboardEvent, "code" | "timeStamp">): Step {
  // Readers typing uppercase letters press Shift before each of them.
  if (key.code === "ShiftLeft" || key.code === "ShiftRight") {
    return { state, prevent: false, raw: null }
  }

  const buf = key.timeStamp - state.last > maxGapMillis ? "" : state.buf
  const next = (buf: string): ScanState => ({ buf, last: key.timeStamp })

  const char = codeToChar[key.code]
  if (char) {
    return { state: next(buf + char), prevent: buf !== "", raw: null }
  }
  if (key.code === "Space" && buf) {
    return { state: next(buf), prevent: true, raw: null }
  }
  if ((key.code === "Enter" || key.code === "NumpadEnter") && buf) {
    return { state: next(""), prevent: true, raw: buf }
  }
  return { state: next(""), prevent: false, raw: null }
}

/** Identifies the kind of a raw scan, or returns null if it matches no known format. */
export function classify(raw: string): Scan | null {
  // 4, 7 or 10 bytes.
  const isBadgeUidLength = (l: number) => l === 8 || l === 14 || l === 20
  if (/^[0-9A-F]+$/.test(raw) && isBadgeUidLength(raw.length)) {
    return { kind: "badge", uid: raw }
  }
  if (/^[0-9A-Z]{23}$/.test(raw)) {
    return { kind: "part", id: raw }
  }
  return null
}
