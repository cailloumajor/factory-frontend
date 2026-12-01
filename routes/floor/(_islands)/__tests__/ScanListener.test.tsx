import { mdiAlertCircle, mdiBarcodeOff, mdiBarcodeScan, mdiCheckCircle } from "@mdi/js"
import { signal } from "@preact/signals"
import { assertEquals, assertFalse } from "@std/assert"
import { act, render } from "@testing-library/preact"
import sinon from "sinon"

import { componentTesting } from "@/tests/utils.ts"

import { ScanListener } from "../ScanListener.tsx"

const badgeUid = "04A1B2C3"
const partId = "0123456789ABCDEFGHIJKLM"
const unknownCode = "0123456789ABCDEFG"

/** Fast enough for the listener to consider keystrokes coming from a reader. */
const readerGapMillis = 10

/** Returns the physical key code for an alphanumeric character. */
function codeFor(char: string): string {
  return /\d/.test(char) ? `Digit${char}` : `Key${char.toUpperCase()}`
}

interface PressOptions extends KeyboardEventInit {
  target?: EventTarget
}

/** Dispatches a keydown event with a controlled timestamp, returns the dispatched event. */
function press(code: string, timeStamp: number, options: PressOptions = {}): KeyboardEvent {
  const { target = document.body, ...init } = options
  const event = new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true, ...init })
  Object.defineProperty(event, "timeStamp", { value: timeStamp })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

interface ScanOptions extends PressOptions {
  start?: number
}

/** Simulates a reader typing the sequence on the page, followed by Enter. */
function scan(sequence: string, { start = 1000, ...options }: ScanOptions = {}) {
  const codes = [...sequence].map(codeFor)
  for (const [i, code] of [...codes, "Enter"].entries()) {
    press(code, start + i * readerGapMillis, options)
  }
}

/** Renders the listener, with fake timers to control the status duration. */
function setup() {
  const clock = sinon.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  const errorText = signal("")
  const authErrorText = signal("")
  const user = signal(null)
  const { container, unmount } = render(
    <ScanListener
      scanErrorText={errorText}
      authErrorText={authErrorText}
      user={user}
      class="size-5"
    />,
  )

  /** Returns the displayed icon, and its color class. */
  const status = () => {
    const svg = container.querySelector("svg")
    return {
      icon: svg?.querySelector("path")?.getAttribute("d"),
      color: [...svg?.classList ?? []].find((c) => c.startsWith("fill-")),
    }
  }

  /** Advances the fake clock, applying the resulting renders. */
  const tick = (millis: number) => {
    act(() => {
      clock.tick(millis)
    })
  }

  return { clock, container, errorText, status, tick, unmount }
}

const listening = { icon: mdiBarcodeScan, color: "fill-base-content" }
const scanOk = { icon: mdiCheckCircle, color: "fill-success" }
const error = { icon: mdiAlertCircle, color: "fill-error" }
const paused = { icon: mdiBarcodeOff, color: "fill-base-content/50" }

Deno.test("shows the listening status once mounted", async () => {
  await using _ctHandle = componentTesting()

  const { status, errorText } = setup()

  assertEquals(status(), listening)
  assertEquals(errorText.value, "")
})

Deno.test("passes its class to the icon", async () => {
  await using _ctHandle = componentTesting()

  const { container } = setup()

  assertEquals(container.querySelector("svg")?.classList.contains("size-5"), true)
})

for (const [kind, code] of [["badge", badgeUid], ["part", partId]]) {
  Deno.test(`shows a successful ${kind} scan for 1 s`, async () => {
    await using _ctHandle = componentTesting()

    const { status, tick, errorText } = setup()

    scan(code)
    assertEquals(status(), scanOk)
    assertEquals(errorText.value, "")

    tick(999)
    assertEquals(status(), scanOk)

    tick(1)
    assertEquals(status(), listening)
  })
}

Deno.test("shows an error for 4 s on an unknown code", async () => {
  await using _ctHandle = componentTesting()

  const { status, tick, errorText } = setup()

  scan(unknownCode)
  assertEquals(status(), error)
  assertEquals(errorText.value, `Unknown scanned code: ${unknownCode}`)

  tick(3999)
  assertEquals(status(), error)
  assertEquals(errorText.value, `Unknown scanned code: ${unknownCode}`)

  tick(1)
  assertEquals(status(), listening)
  assertEquals(errorText.value, "")
})

Deno.test("replaces an error with a later successful scan", async () => {
  await using _ctHandle = componentTesting()

  const { status, tick, errorText } = setup()

  scan(unknownCode)
  tick(500)
  scan(badgeUid, { start: 2000 })
  assertEquals(status(), scanOk)
  assertEquals(errorText.value, "")

  // The success lasts its full duration, the error timer doesn't interfere.
  tick(999)
  assertEquals(status(), scanOk)
  tick(1)
  assertEquals(status(), listening)
  tick(10_000)
  assertEquals(status(), listening)
  assertEquals(errorText.value, "")
})

Deno.test("keeps a later error for its full duration after a successful scan", async () => {
  await using _ctHandle = componentTesting()

  const { status, tick, errorText } = setup()

  scan(badgeUid)
  tick(500)
  scan(unknownCode, { start: 2000 })

  // The success timer would have expired here.
  tick(3999)
  assertEquals(status(), error)
  assertEquals(errorText.value, `Unknown scanned code: ${unknownCode}`)

  tick(1)
  assertEquals(status(), listening)
  assertEquals(errorText.value, "")
})

Deno.test("keeps a later error message for its full duration after a previous error", async () => {
  await using _ctHandle = componentTesting()

  const { status, tick, errorText } = setup()

  scan(unknownCode)
  tick(2000)
  scan("ABCDEFGH", { start: 2000 })

  // The first error timer would have expired here.
  tick(3999)
  assertEquals(status(), error)
  assertEquals(errorText.value, "Unknown scanned code: ABCDEFGH")

  tick(1)
  assertEquals(status(), listening)
  assertEquals(errorText.value, "")
})

Deno.test("cancels the pending timer and clears the error when unmounted", async () => {
  await using _ctHandle = componentTesting()

  const { clock, errorText, unmount } = setup()

  scan(unknownCode)
  assertEquals(clock.countTimers(), 1)

  unmount()

  assertEquals(clock.countTimers(), 0)
  assertEquals(errorText.value, "")
})

Deno.test("shows an error on an unknown code of exactly 8 characters", async () => {
  await using _ctHandle = componentTesting()

  const { status, errorText } = setup()

  scan("ABCDEFGH")

  assertEquals(status(), error)
  assertEquals(errorText.value, "Unknown scanned code: ABCDEFGH")
})

Deno.test("ignores an unknown code shorter than 8 characters", async () => {
  await using _ctHandle = componentTesting()

  const { status, errorText } = setup()

  scan("ABCDEFG")

  assertEquals(status(), listening)
  assertEquals(errorText.value, "")
})

Deno.test("relies on physical key codes, regardless of keyboard layout", async () => {
  await using _ctHandle = componentTesting()

  const { status } = setup()

  // On an AZERTY layout, Digit keys produce symbols without Shift.
  scan(badgeUid, { key: "&" })

  assertEquals(status(), scanOk)
})

Deno.test("accepts uppercase letters typed with Shift", async () => {
  await using _ctHandle = componentTesting()

  const { status } = setup()

  let t = 1000
  for (const char of partId) {
    if (/[A-Z]/.test(char)) {
      press("ShiftLeft", t++, { shiftKey: true })
      press(codeFor(char), t++, { shiftKey: true })
    } else {
      press(codeFor(char), t++)
    }
  }
  press("Enter", t)

  assertEquals(status(), scanOk)
})

for (const modifier of ["ctrlKey", "altKey", "metaKey"]) {
  Deno.test(`ignores keystrokes with ${modifier} modifier`, async () => {
    await using _ctHandle = componentTesting()

    const { status, errorText } = setup()

    scan(unknownCode, { [modifier]: true })

    assertEquals(status(), listening)
    assertEquals(errorText.value, "")
  })
}

Deno.test("ignores a modified keystroke without breaking an ongoing scan", async () => {
  await using _ctHandle = componentTesting()

  const { status } = setup()

  press("Digit0", 1000)
  press("Digit4", 1010)
  const modified = press("KeyC", 1020, { ctrlKey: true })
  scan("A1B2C3", { start: 1030 })

  assertFalse(modified.defaultPrevented)
  assertEquals(status(), scanOk)
})

/** Editable elements, during which scans are paused. */
const editableElements = [
  ["an input", () => document.createElement("input")],
  ["a textarea", () => document.createElement("textarea")],
  ["a select", () => document.createElement("select")],
  ["a contenteditable element", () => {
    const div = document.createElement("div")
    div.contentEditable = "true"
    return div
  }],
] as const

/** Creates an element and attaches it to the document. */
function attach(create: () => HTMLElement): HTMLElement {
  const element = create()
  document.body.appendChild(element)
  return element
}

/** Dispatches a focus event, as the browser would when the focus moves. */
function dispatchFocus(
  type: "focusin" | "focusout",
  target: EventTarget,
  relatedTarget: EventTarget | null = null,
) {
  act(() => {
    target.dispatchEvent(new FocusEvent(type, { bubbles: true, relatedTarget }))
  })
}

for (const [name, create] of editableElements) {
  Deno.test(`ignores keystrokes targeting ${name}, showing the paused status`, async () => {
    await using _ctHandle = componentTesting()

    const { status, errorText } = setup()
    const target = attach(create)

    scan(unknownCode, { target })

    assertEquals(status(), paused)
    assertEquals(errorText.value, "")
  })

  Deno.test(`shows the paused status while ${name} has the focus`, async () => {
    await using _ctHandle = componentTesting()

    const { status } = setup()
    const target = attach(create)

    dispatchFocus("focusin", target)
    assertEquals(status(), paused)

    dispatchFocus("focusout", target)
    assertEquals(status(), listening)
  })
}

Deno.test("follows real focus changes", async () => {
  await using _ctHandle = componentTesting()

  const { status } = setup()
  const input = attach(() => document.createElement("input"))

  act(() => input.focus())
  assertEquals(status(), paused)

  act(() => input.blur())
  assertEquals(status(), listening)
})

Deno.test("shows the paused status on mount if an editable element has the focus", async () => {
  await using _ctHandle = componentTesting()

  const input = attach(() => document.createElement("input"))
  input.focus()

  const { status } = setup()

  assertEquals(status(), paused)
})

Deno.test("stays paused while the focus moves between editable elements", async () => {
  await using _ctHandle = componentTesting()

  const { status } = setup()
  const first = attach(() => document.createElement("input"))
  const second = attach(() => document.createElement("textarea"))

  dispatchFocus("focusin", first)
  dispatchFocus("focusout", first, second)
  assertEquals(status(), paused)

  dispatchFocus("focusin", second)
  assertEquals(status(), paused)
})

Deno.test("shows the listening status when the focus moves to a non-editable element", async () => {
  await using _ctHandle = componentTesting()

  const { status } = setup()
  const input = attach(() => document.createElement("input"))
  const button = attach(() => document.createElement("button"))

  dispatchFocus("focusin", input)
  dispatchFocus("focusout", input, button)
  dispatchFocus("focusin", button)

  assertEquals(status(), listening)
})

Deno.test("receives focus events even if propagation is stopped by the page", async () => {
  await using _ctHandle = componentTesting()

  const { status } = setup()
  const input = attach(() => document.createElement("input"))
  input.addEventListener("focusin", (e) => e.stopPropagation())

  dispatchFocus("focusin", input)

  assertEquals(status(), paused)
})

Deno.test("resumes listening on a keystroke, if the focused element vanished silently", async () => {
  await using _ctHandle = componentTesting()

  const { status } = setup()
  const input = attach(() => document.createElement("input"))

  dispatchFocus("focusin", input)
  // No focusout is dispatched, as in Chrome when a focused element is removed.
  input.remove()
  assertEquals(status(), paused)

  scan(badgeUid)
  assertEquals(status(), scanOk)
})

Deno.test("shows the paused status after a transient success, if focused meanwhile", async () => {
  await using _ctHandle = componentTesting()

  const { status, tick } = setup()
  const input = attach(() => document.createElement("input"))

  scan(badgeUid)
  tick(500)
  dispatchFocus("focusin", input)
  assertEquals(status(), scanOk)

  tick(500)
  assertEquals(status(), paused)
})

Deno.test("keeps the error message for its full duration across focus changes", async () => {
  await using _ctHandle = componentTesting()

  const { status, tick, errorText } = setup()
  const input = attach(() => document.createElement("input"))

  scan(unknownCode)
  tick(1000)
  dispatchFocus("focusin", input)
  tick(1000)
  dispatchFocus("focusout", input)

  assertEquals(status(), error)
  assertEquals(errorText.value, `Unknown scanned code: ${unknownCode}`)

  tick(2000)
  assertEquals(status(), listening)
  assertEquals(errorText.value, "")
})

Deno.test("applies preventDefault as decided by the state machine", async () => {
  await using _ctHandle = componentTesting()

  setup()

  assertFalse(press("Digit0", 1000).defaultPrevented)
  assertEquals(press("KeyZ", 1010).defaultPrevented, true)
})

Deno.test("receives keystrokes even if propagation is stopped by the page", async () => {
  await using _ctHandle = componentTesting()

  const { status } = setup()
  const target = document.createElement("button")
  target.addEventListener("keydown", (e) => e.stopPropagation())
  document.body.appendChild(target)

  scan(badgeUid, { target })

  assertEquals(status(), scanOk)
})

Deno.test("removes its listeners when unmounted", async () => {
  await using _ctHandle = componentTesting()

  const addSpy = sinon.spy(globalThis, "addEventListener")
  const removeSpy = sinon.spy(globalThis, "removeEventListener")

  const { unmount } = setup()

  const types = ["keydown", "focusin", "focusout"]
  const addCalls = types.map((type) => addSpy.getCalls().find((c) => c.args[0] === type))
  for (const [i, type] of types.entries()) {
    sinon.assert.match(addCalls[i]?.args[2], { capture: true })
    sinon.assert.notCalled(removeSpy.withArgs(type))
  }

  unmount()

  for (const [i, type] of types.entries()) {
    sinon.assert.calledOnceWithExactly(
      removeSpy.withArgs(type),
      type,
      addCalls[i]!.args[1],
      { capture: true },
    )
  }
})
