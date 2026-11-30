import { assertEquals } from "@std/assert"

import { classify, initialScanState, type Step, step } from "../scanner.ts"

interface Key {
  code: string
  timeStamp: number
}

/** Fast enough for keystrokes to be considered as coming from a reader. */
const readerGapMillis = 10

/** Returns the physical key code for an alphanumeric character. */
function codeFor(char: string): string {
  return /\d/.test(char) ? `Digit${char}` : `Key${char.toUpperCase()}`
}

/**
 * Converts a sequence into key codes.
 *
 * Other keys can be passed as key codes inside brackets, e.g. `"12[Space]34"`.
 */
function codesOf(sequence: string): string[] {
  return [...sequence.matchAll(/\[(\w+)\]|([0-9a-zA-Z])/g)].map(([, code, char]) =>
    code ?? codeFor(char)
  )
}

interface ScanOptions {
  start?: number
  gap?: number
  enterCode?: string
}

/** Returns the keystrokes of a reader typing a sequence, followed by Enter. */
function scanKeys(
  sequence: string,
  { start = 1000, gap = readerGapMillis, enterCode = "Enter" }: ScanOptions = {},
): Key[] {
  return [...codesOf(sequence), enterCode].map((code, i) => ({ code, timeStamp: start + i * gap }))
}

/** Feeds keystrokes to `step`, starting from the initial state, and returns every step. */
function feed(keys: Key[]): Step[] {
  let state = initialScanState
  return keys.map((key) => {
    const result = step(state, key)
    state = result.state
    return result
  })
}

/** Returns the raw scans emitted while feeding the keystrokes. */
function rawsOf(keys: Key[]): string[] {
  return feed(keys).flatMap((s) => s.raw !== null ? [s.raw] : [])
}

// ---------------------------------------------------------------------------
// step()
// ---------------------------------------------------------------------------

Deno.test("step: emits a hexadecimal scan", () => {
  assertEquals(rawsOf(scanKeys("04A1B2C3")), ["04A1B2C3"])
})

Deno.test("step: emits a scan containing any letter", () => {
  assertEquals(rawsOf(scanKeys("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ")), [
    "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  ])
})

Deno.test("step: emits nothing until the terminator", () => {
  const steps = feed(scanKeys("04A1B2C3"))
  assertEquals(steps.slice(0, -1).map((s) => s.raw), Array(8).fill(null))
})

Deno.test("step: accepts NumpadEnter as terminator", () => {
  assertEquals(rawsOf(scanKeys("04A1B2C3", { enterCode: "NumpadEnter" })), ["04A1B2C3"])
})

Deno.test("step: ignores a terminator without preceding characters", () => {
  assertEquals(feed([{ code: "Enter", timeStamp: 1000 }]), [
    { state: { buf: "", last: 1000 }, prevent: false, raw: null },
  ])
})

Deno.test("step: ignores human typing speed", () => {
  assertEquals(rawsOf(scanKeys("04A1B2C3", { gap: 81 })), [])
})

Deno.test("step: accepts keystrokes exactly at the maximum gap", () => {
  assertEquals(rawsOf(scanKeys("04A1B2C3", { gap: 80 })), ["04A1B2C3"])
})

Deno.test("step: ignores a terminator coming too late", () => {
  const keys = [
    ...codesOf("04A1B2C3").map((code, i) => ({ code, timeStamp: 1000 + i * readerGapMillis })),
    { code: "Enter", timeStamp: 2000 },
  ]
  const steps = feed(keys)
  assertEquals(steps.at(-1), { state: { buf: "", last: 2000 }, prevent: false, raw: null })
})

Deno.test("step: discards slowly typed characters preceding a scan", () => {
  const keys = [
    { code: "KeyF", timeStamp: 500 },
    { code: "KeyZ", timeStamp: 700 },
    ...scanKeys("04A1B2C3", { start: 900 }),
  ]
  assertEquals(rawsOf(keys), ["04A1B2C3"])
})

Deno.test("step: resets the buffer on a non-alphanumeric key", () => {
  assertEquals(rawsOf(scanKeys("FFZZ[Minus]04A1B2C3")), ["04A1B2C3"])
})

Deno.test("step: tolerates spaces inside a scan", () => {
  assertEquals(rawsOf(scanKeys("04[Space]A1[Space]B2[Space]C3")), ["04A1B2C3"])
})

for (const shift of ["ShiftLeft", "ShiftRight"]) {
  Deno.test(`step: ignores ${shift} inside a scan`, () => {
    assertEquals(rawsOf(scanKeys(`[${shift}]A0[${shift}]B[${shift}]Z`)), ["A0BZ"])
  })

  Deno.test(`step: leaves the state unchanged on ${shift}`, () => {
    const state = { buf: "A0", last: 1000 }
    assertEquals(step(state, { code: shift, timeStamp: 1010 }), {
      state,
      prevent: false,
      raw: null,
    })
  })
}

Deno.test("step: measures the gap between characters, regardless of Shift", () => {
  // Each gap between two characters is 120 ms, even though Shift splits it in two 60 ms halves.
  const keys = [
    { code: "KeyA", timeStamp: 1000 },
    { code: "ShiftLeft", timeStamp: 1060 },
    { code: "KeyB", timeStamp: 1120 },
    { code: "Enter", timeStamp: 1130 },
  ]
  assertEquals(rawsOf(keys), ["B"])
})

Deno.test("step: resets the buffer after a terminator", () => {
  const steps = feed(scanKeys("04A1B2C3"))
  assertEquals(steps.at(-1)?.state.buf, "")
})

Deno.test("step: emits successive scans independently", () => {
  const keys = [
    ...scanKeys("04A1B2C3"),
    ...scanKeys("ABC", { start: 2000 }),
    ...scanKeys("0123456789ABCDEFGHIJKLM", { start: 3000 }),
  ]
  assertEquals(rawsOf(keys), ["04A1B2C3", "ABC", "0123456789ABCDEFGHIJKLM"])
})

Deno.test("step: prevents default only for keystrokes belonging to a scan", () => {
  const prevented = feed([
    // Isolated keys must keep their default behavior.
    { code: "Enter", timeStamp: 100 },
    { code: "Space", timeStamp: 200 },
    // The first character can't be distinguished from human typing yet.
    { code: "Digit0", timeStamp: 1000 },
    // Following keystrokes are swallowed, except Shift, which has no default behavior.
    { code: "KeyZ", timeStamp: 1010 },
    { code: "Space", timeStamp: 1020 },
    { code: "ShiftLeft", timeStamp: 1025 },
    { code: "KeyA", timeStamp: 1030 },
    { code: "Enter", timeStamp: 1040 },
    // A non-alphanumeric key ends the scan and is left alone.
    { code: "Digit1", timeStamp: 2000 },
    { code: "Minus", timeStamp: 2010 },
  ]).map((s) => s.prevent)

  assertEquals(prevented, [false, false, false, true, true, false, true, true, false, false])
})

// ---------------------------------------------------------------------------
// classify()
// ---------------------------------------------------------------------------

for (
  const [bytes, uid] of [[4, "04A1B2C3"], [7, "04A1B2C3D4E5F6"], [
    10,
    "0123456789ABCDEF0123",
  ]] as const
) {
  Deno.test(`classify: recognizes a ${bytes}-byte badge UID`, () => {
    assertEquals(classify(uid), { kind: "badge", uid })
  })
}

for (
  const [reason, raw] of [
    ["odd number of hex digits", "04A1B2C"],
    ["3 bytes", "04A1B2"],
    ["5 bytes", "04A1B2C3D4"],
    ["11 bytes", "0123456789ABCDEF012345"],
    ["non-hexadecimal letter", "04A1B2CG"],
    ["lowercase", "04a1b2c3"],
  ]
) {
  Deno.test(`classify: rejects an invalid badge UID (${reason})`, () => {
    assertEquals(classify(raw), null)
  })
}

for (
  const [reason, id] of [
    ["any letter", "0123456789ABCDEFGHIJKLM"],
    ["only hexadecimal characters", "0123456789ABCDEF0123456"],
    ["only digits", "01234567890123456789012"],
  ]
) {
  Deno.test(`classify: recognizes a part ID (${reason})`, () => {
    assertEquals(classify(id), { kind: "part", id })
  })
}

for (
  const [reason, raw] of [
    ["22 characters", "0123456789ABCDEFGHIJKL"],
    ["24 characters", "0123456789ABCDEFGHIJKLMN"],
    ["lowercase", "0123456789abcdefghijklm"],
    ["special character", "0123456789ABCDEFGHIJKL-"],
  ]
) {
  Deno.test(`classify: rejects an invalid part ID (${reason})`, () => {
    assertEquals(classify(raw), null)
  })
}

Deno.test("classify: rejects an empty scan", () => {
  assertEquals(classify(""), null)
})
