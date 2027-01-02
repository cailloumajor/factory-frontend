import type { Timeline } from "@cailloumajor/frontend-utils-wasm"
import { useSignal } from "@preact/signals"
import { assert, assertEquals, assertFalse, assertMatch } from "@std/assert"
import { assertSpyCallArgs, assertSpyCalls, returnsNext, spy, stub } from "@std/testing/mock"
import { FakeTime } from "@std/testing/time"
import { render, waitFor } from "@testing-library/preact"

import { componentTesting } from "@/tests/utils.ts"

import { deps, TimelineDisplay } from "../Timeline.tsx"

function Wrapper() {
  const errorText = useSignal("")

  return (
    <div>
      <div data-testid="error-text">{errorText}</div>
      <TimelineDisplay
        apiUrl="/fake-api-url"
        refreshMillis={10000}
        legendItems={[
          { colorClass: "firstColor", text: "First color" },
          { colorClass: "secondColor", text: "Second color" },
        ]}
        xIntervalMinutes={61}
        xOffsetMinutes={45}
        emphasisLabels={["firstLabel", "secondLabel"]}
        errorText={errorText}
      />
    </div>
  )
}

Deno.test("instantiates the timeline object", async () => {
  await using _ctHandle = componentTesting()

  globalThis.document.body.style.fontFamily = "some font for testing"
  const legendStyle = globalThis.document.createElement("style")
  legendStyle.innerText += `.firstColor { background-color: blue; }`
  legendStyle.innerText += `.secondColor { background-color: red; }`
  globalThis.document.head.appendChild(legendStyle)

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(new Response()))
  using fakeTimeline = stub(deps, "Timeline", () => ({
    setData() {},
    draw() {},
    free() {},
    [Symbol.dispose]() {},
  } satisfies Timeline))

  const { findByLabelText } = render(<Wrapper />)

  const canvas = await findByLabelText("status timeline") as HTMLCanvasElement

  await waitFor(() => {
    assertSpyCalls(fakeTimeline, 1)
    assertSpyCallArgs(fakeTimeline, 0, [
      canvas,
      {
        fontFamily: '"some font for testing"',
        palette: ["blue", "red"],
        opacity: 0.7,
        xIntervalMinutes: 61,
        xOffsetMinutes: 45,
        emphasisLabels: ["firstLabel", "secondLabel"],
      },
    ])
  })
})

Deno.test("shows fetch error", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.reject("fetch error for tests"))
  using _fakeTimeline = stub(deps, "Timeline", () => ({
    setData() {},
    draw() {},
    free() {},
    [Symbol.dispose]() {},
  } satisfies Timeline))

  const { getByLabelText, getByTestId } = render(<Wrapper />)

  await waitFor(() => {
    assertEquals(getByTestId("error-text").innerText, "fetch error for tests")
    assert(getByLabelText("status timeline").classList.contains("skeleton"))
  })
})

Deno.test("shows HTTP error", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(
    globalThis,
    "fetch",
    () => Promise.resolve(new Response(null, { status: 500 })),
  )
  using _fakeTimeline = stub(deps, "Timeline", () => ({
    setData() {},
    draw() {},
    free() {},
    [Symbol.dispose]() {},
  } satisfies Timeline))

  const { findByText, getByLabelText } = render(<Wrapper />)

  await findByText(/HTTPError: Request failed with status code 500/)

  assert(getByLabelText("status timeline").classList.contains("skeleton"))
})

Deno.test("shows setData error", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(new Response()))
  const fakeDraw = spy()
  using _fakeTimeline = stub(deps, "Timeline", () => ({
    setData: spy(() => {
      throw new Error("setData error for tests")
    }),
    draw: fakeDraw,
    free() {},
    [Symbol.dispose]() {},
  } satisfies Timeline))

  const { findByText, getByLabelText } = render(<Wrapper />)

  await findByText(/setData error for tests/)

  assert(getByLabelText("status timeline").classList.contains("skeleton"))
  // Check that draw method is not called if we have a setData error.
  assertSpyCalls(fakeDraw, 0)
})

Deno.test("shows draw error", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(new Response()))
  using _fakeTimeline = stub(deps, "Timeline", () => ({
    setData() {},
    draw: spy(() => {
      throw new Error("draw error for tests")
    }),
    free() {},
    [Symbol.dispose]() {},
  } satisfies Timeline))

  const { findByText, getByLabelText } = render(<Wrapper />)

  await findByText(/draw error for tests/)

  assert(getByLabelText("status timeline").classList.contains("skeleton"))
})

Deno.test("calls setData function periodically", async () => {
  await using _ctHandle = componentTesting()

  const body = new Uint8Array([0xde, 0xad, 0xbe, 0xef])

  using fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(new Response(body)))
  const fakeSetData = spy(
    returnsNext(["first", "second", "third"].map((s) => new Error(`${s} sentinel`))),
  )
  using _fakeTimeline = stub(deps, "Timeline", () => ({
    setData: fakeSetData,
    draw() {},
    free() {},
    [Symbol.dispose]() {},
  } satisfies Timeline))

  const { findByText } = render(<Wrapper />)

  const errorDisplay = await findByText(/first sentinel/)

  fakeTime.tick(10001)
  await waitFor(() => {
    assertMatch(errorDisplay.innerText, /second sentinel/)
  })

  fakeTime.tick(10001)
  await waitFor(() => {
    assertMatch(errorDisplay.innerText, /third sentinel/)
    assertSpyCallArgs(fakeSetData, 0, [body])
    assertSpyCallArgs(fakeSetData, 1, [body])
    assertSpyCallArgs(fakeSetData, 2, [body])
  })
})

Deno.test("clears error upon successful draw", async () => {
  await using _ctHandle = componentTesting()

  using fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(new Response()))
  using _fakeTimeline = stub(deps, "Timeline", () => ({
    setData() {},
    draw: spy(returnsNext([new Error("an error"), undefined])),
    free() {},
    [Symbol.dispose]() {},
  } satisfies Timeline))

  const { findByText, getByLabelText } = render(<Wrapper />)

  const errorDisplay = await findByText(/an error/)

  fakeTime.tick(10001)

  await waitFor(() => {
    assertEquals(errorDisplay.innerText, "")
    assertFalse(getByLabelText("status timeline").classList.contains("skeleton"))
  })
})

Deno.test("resizes canvas and redraws when window resizes", async () => {
  await using _ctHandle = componentTesting()

  using fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(new Response()))
  const fakeDraw = spy(returnsNext([new Error("draw sentinel")]))
  using _fakeTimeline = stub(deps, "Timeline", () => ({
    setData() {},
    draw: fakeDraw,
    free() {},
    [Symbol.dispose]() {},
  } satisfies Timeline))

  let callback!: ResizeObserverCallback

  class FakeResizeObserver implements ResizeObserver {
    constructor(cb: ResizeObserverCallback) {
      callback = cb
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  Object.defineProperty(globalThis, "ResizeObserver", {
    value: FakeResizeObserver,
    configurable: true,
    writable: true,
  })

  const { findByLabelText, findByText } = render(<Wrapper />)

  const canvas = await findByLabelText("status timeline") as HTMLCanvasElement

  const entries: ResizeObserverEntry[] = [
    {
      borderBoxSize: [],
      contentBoxSize: [{ blockSize: 0, inlineSize: 480 }],
      contentRect: new DOMRectReadOnly(),
      devicePixelContentBoxSize: [],
      target: canvas.parentElement!,
    },
  ]

  await findByText(/draw sentinel/)

  callback(entries, {} as ResizeObserver)

  fakeTime.tick(501)

  await waitFor(() => {
    // Default height is 768 with `happy-dom`.
    assertEquals(canvas.height, 192)
    assertEquals(canvas.width, 480)
    assertSpyCalls(fakeDraw, 2)
  })
})

Deno.test("displays the legend", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(new Response()))
  using _fakeTimeline = stub(deps, "Timeline", () => ({
    setData() {},
    draw() {},
    free() {},
    [Symbol.dispose]() {},
  } satisfies Timeline))

  const { findAllByText, findByLabelText } = render(<Wrapper />)

  await findByLabelText("status timeline")

  const legendTexts = await findAllByText(/(First|Second) color/)
  assertEquals(legendTexts.length, 2)
  assert(legendTexts[0].previousElementSibling?.classList.contains("firstColor"))
  assert(legendTexts[1].previousElementSibling?.classList.contains("secondColor"))
})

Deno.test("frees the timeline resources when unmounted", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(new Response()))
  const fakeFree = spy()
  using _fakeTimeline = stub(deps, "Timeline", () => ({
    setData() {},
    draw() {},
    free: fakeFree,
    [Symbol.dispose]() {},
  } satisfies Timeline))

  const { findByLabelText, unmount } = render(<Wrapper />)

  await findByLabelText("status timeline")

  await waitFor(() => {
    assertSpyCalls(fakeFree, 0)
  })

  unmount()

  await waitFor(() => {
    assertSpyCalls(fakeFree, 1)
  })
})
