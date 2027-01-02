import { mdiHelp, mdiLinkOff, mdiSwapHorizontal } from "@mdi/js"
import { useComputed, useSignal } from "@preact/signals"
import { assert, assertEquals } from "@std/assert"
import { assertSpyCallArgs, assertSpyCalls, stub } from "@std/testing/mock"
import { FakeTime } from "@std/testing/time"
import { render, waitFor } from "@testing-library/preact"
import { Centrifuge, Subscription, type TransportEndpoint } from "centrifuge"

import { componentTesting } from "@/tests/utils.ts"

import { createMachineData, deps, LinkStatus, MachineDataLink } from "../MachineDataLink.tsx"

function Wrapper() {
  const machineData = createMachineData()
  const errorText = useSignal("")
  const dataValid = useComputed(() => machineData.invalid.value ? "no" : "yes")

  return (
    <div>
      <div data-testid="data-valid">{dataValid}</div>
      {Object.entries(machineData.val).map(([k, v]) => (
        <span data-testid={"val-" + k} key={k}>{v}</span>
      ))}
      {Object.entries(machineData.ts).map(([k, v]) => (
        <span data-testid={"ts-" + k} key={k}>{v}</span>
      ))}
      <div data-testid="error-text">{errorText}</div>
      <MachineDataLink
        centrifugoBasePath="/fake-path"
        centrifugoNamespace="fake-ns"
        partnerId="fake-partner"
        machineData={machineData}
        plcTimeoutMillis={50000}
        debug
        errorText={errorText}
      />
    </div>
  )
}

/** Assert that the provided icon element represents the provided expected status. */
function assertStatusIcon(icon: HTMLElement, expected: LinkStatus) {
  const expectedPath = {
    [LinkStatus.Unknown]: mdiHelp,
    [LinkStatus.Down]: mdiLinkOff,
    [LinkStatus.Up]: mdiSwapHorizontal,
  }[expected]
  const expectedClass = {
    [LinkStatus.Unknown]: "fill-warning",
    [LinkStatus.Down]: "fill-error",
    [LinkStatus.Up]: "fill-success",
  }[expected]

  assertEquals(icon.querySelector("path")?.getAttribute("d"), expectedPath)
  assert(icon.classList.contains(expectedClass))
}

Deno.test("instantiates Centrifuge", async () => {
  await using _ctHandle = componentTesting()

  const fakeSubscription: Subscription = Object.create(Subscription.prototype)
  stub(fakeSubscription, "subscribe")
  const fakeCentrifuge: Centrifuge = Object.create(Centrifuge.prototype)
  stub(fakeCentrifuge, "newSubscription", () => fakeSubscription)
  stub(fakeCentrifuge, "connect")
  stub(fakeCentrifuge, "disconnect")
  using fakeCentrifugeCtor = stub(deps, "Centrifuge", () => fakeCentrifuge)

  render(<Wrapper />)

  const expectedEndpoints: TransportEndpoint[] = [
    {
      transport: "websocket",
      endpoint: "ws://testing.com/fake-path/connection/websocket",
    },
    {
      transport: "sse",
      endpoint: "http://testing.com/fake-path/connection/sse",
    },
  ]

  await waitFor(() => {
    assertSpyCalls(fakeCentrifugeCtor, 1)
    assertSpyCallArgs(fakeCentrifugeCtor, 0, [
      expectedEndpoints,
      {
        name: "Frontend (fake-partner)",
        debug: true,
        emulationEndpoint: "http://testing.com/fake-path/emulation",
        maxReconnectDelay: 5000,
      },
    ])
  })
})

Deno.test("connects Centrifuge", async () => {
  await using _ctHandle = componentTesting()

  const fakeSubscription: Subscription = Object.create(Subscription.prototype)
  stub(fakeSubscription, "subscribe")
  const fakeCentrifuge: Centrifuge = Object.create(Centrifuge.prototype)
  stub(fakeCentrifuge, "newSubscription", () => fakeSubscription)
  const fakeConnect = stub(fakeCentrifuge, "connect")
  stub(fakeCentrifuge, "disconnect")
  using _fakeCentrifugeCtor = stub(deps, "Centrifuge", () => fakeCentrifuge)

  render(<Wrapper />)

  await waitFor(() => {
    assertSpyCalls(fakeConnect, 1)
  })
})

Deno.test("disconnects Centrifuge when unmounted", async () => {
  await using _ctHandle = componentTesting()

  const fakeSubscription: Subscription = Object.create(Subscription.prototype)
  stub(fakeSubscription, "subscribe")
  const fakeCentrifuge: Centrifuge = Object.create(Centrifuge.prototype)
  stub(fakeCentrifuge, "newSubscription", () => fakeSubscription)
  stub(fakeCentrifuge, "connect")
  const fakeDisconnect = stub(fakeCentrifuge, "disconnect")
  using _fakeCentrifugeCtor = stub(deps, "Centrifuge", () => fakeCentrifuge)

  const { unmount } = render(<Wrapper />)

  await waitFor(() => {
    assertSpyCalls(fakeDisconnect, 0)
  })

  unmount()

  await waitFor(() => {
    assertSpyCalls(fakeDisconnect, 1)
  })
})

Deno.test("changes Centrifugo link status upon connection and disconnection", async () => {
  await using _ctHandle = componentTesting()

  const fakeSubscription: Subscription = Object.create(Subscription.prototype)
  stub(fakeSubscription, "subscribe")
  const fakeCentrifuge: Centrifuge = Object.create(Centrifuge.prototype)
  stub(fakeCentrifuge, "newSubscription", () => fakeSubscription)
  stub(fakeCentrifuge, "connect")
  stub(fakeCentrifuge, "disconnect")
  using _fakeCentrifugeCtor = stub(deps, "Centrifuge", () => fakeCentrifuge)

  const { getByTestId } = render(<Wrapper />)

  const centrifugoStatus = getByTestId("centrifugo-status-icon")
  const centrifugoTransport = getByTestId("centrifugo-transport")

  await waitFor(() => {
    assertStatusIcon(centrifugoStatus, LinkStatus.Unknown)

    assertEquals(centrifugoTransport.innerText, "")
  })

  fakeCentrifuge.emit("connected", { client: "", transport: "sse" })

  await waitFor(() => {
    assertStatusIcon(centrifugoStatus, LinkStatus.Up)

    assertEquals(centrifugoTransport.innerText, "(SSE)")
    assert(centrifugoTransport.classList.contains("text-warning"))
  })

  fakeCentrifuge.emit("connected", { client: "", transport: "websocket" })

  await waitFor(() => {
    assertEquals(centrifugoTransport.innerText, "(WS)")
    assert(centrifugoTransport.classList.contains("text-success"))
  })

  fakeCentrifuge.emit("disconnected", { code: 0, reason: "" })

  await waitFor(() => {
    assertStatusIcon(centrifugoStatus, LinkStatus.Down)

    assertEquals(centrifugoTransport.innerText, "")
  })
})

Deno.test("sets an error message ans shows disconnected on Centrifuge error", async () => {
  await using _ctHandle = componentTesting()

  const fakeSubscription: Subscription = Object.create(Subscription.prototype)
  stub(fakeSubscription, "subscribe")
  const fakeCentrifuge: Centrifuge = Object.create(Centrifuge.prototype)
  stub(fakeCentrifuge, "newSubscription", () => fakeSubscription)
  stub(fakeCentrifuge, "connect")
  stub(fakeCentrifuge, "disconnect")
  using _fakeCentrifugeCtor = stub(deps, "Centrifuge", () => fakeCentrifuge)

  const { getByTestId } = render(<Wrapper />)

  const centrifugoStatus = getByTestId("centrifugo-status-icon")
  const errorText = getByTestId("error-text")

  fakeCentrifuge.emit("connected", { client: "", transport: "" })

  await waitFor(() => {
    assertStatusIcon(centrifugoStatus, LinkStatus.Up)
  })

  fakeCentrifuge.emit("error", { type: "error-type", error: { code: 0, message: "fake-error" } })

  await waitFor(() => {
    assertStatusIcon(centrifugoStatus, LinkStatus.Down)
    assertEquals(errorText.innerText, "Centrifuge error (error-type): fake-error")
  })

  fakeCentrifuge.emit("connected", { client: "", transport: "" })

  await waitFor(() => {
    assertStatusIcon(centrifugoStatus, LinkStatus.Up)
    assertEquals(errorText.innerText, "")
  })
})

Deno.test("subscribes to Centrifuge data change", async () => {
  await using _ctHandle = componentTesting()

  const fakeSubscription: Subscription = Object.create(Subscription.prototype)
  const fakeSubscribe = stub(fakeSubscription, "subscribe")
  const fakeCentrifuge: Centrifuge = Object.create(Centrifuge.prototype)
  const fakeNewSubscription = stub(fakeCentrifuge, "newSubscription", () => fakeSubscription)
  stub(fakeCentrifuge, "connect")
  stub(fakeCentrifuge, "disconnect")
  using _fakeCentrifugeCtor = stub(deps, "Centrifuge", () => fakeCentrifuge)

  render(<Wrapper />)

  await waitFor(() => {
    assertSpyCalls(fakeNewSubscription, 1)
    assertSpyCallArgs(fakeNewSubscription, 0, ["fake-ns:fake-partner"])
    assertSpyCalls(fakeSubscribe, 1)
  })
})

Deno.test("updates the data upon successful subscription", async () => {
  await using _ctHandle = componentTesting()

  const fakeSubscription: Subscription = Object.create(Subscription.prototype)
  stub(fakeSubscription, "subscribe")
  const fakeCentrifuge: Centrifuge = Object.create(Centrifuge.prototype)
  stub(fakeCentrifuge, "newSubscription", () => fakeSubscription)
  stub(fakeCentrifuge, "connect")
  stub(fakeCentrifuge, "disconnect")
  using _fakeCentrifugeCtor = stub(deps, "Centrifuge", () => fakeCentrifuge)

  const { getByTestId } = render(<Wrapper />)

  const scrapPartsVal = getByTestId("val-scrapParts")
  const avgCycleTimeVal = getByTestId("val-averageCycleTime")
  const partRefVal = getByTestId("val-partRef")
  const scrapPartsTs = getByTestId("ts-scrapParts")
  const partRefTs = getByTestId("ts-partRef")

  await waitFor(() => {
    assertEquals(scrapPartsVal.innerText, "0")
    assertEquals(avgCycleTimeVal.innerText, "0")
    assertEquals(partRefVal.innerText, "?")
    assertEquals(scrapPartsTs.innerText, "")
    assertEquals(partRefTs.innerText, "")
  })

  fakeSubscription.emit("subscribed", {
    channel: "",
    recoverable: false,
    positioned: false,
    wasRecovering: false,
    recovered: false,
    hasRecoveredPublications: false,
    data: {
      val: {
        scrapParts: 42,
        averageCycleTime: 375,
        partRef: "fake-ref",
      },
      ts: {
        scrapParts: "fake-scrap-ts",
        partRef: "fake-part-ts",
      },
    },
  })

  await waitFor(() => {
    assertEquals(scrapPartsVal.innerText, "42")
    assertEquals(avgCycleTimeVal.innerText, "37.5")
    assertEquals(partRefVal.innerText, "fake-ref")
    assertEquals(scrapPartsTs.innerText, "fake-scrap-ts")
    assertEquals(partRefTs.innerText, "fake-part-ts")
  })
})

Deno.test("sets an error message on subscription error", async () => {
  await using _ctHandle = componentTesting()

  const fakeSubscription: Subscription = Object.create(Subscription.prototype)
  stub(fakeSubscription, "subscribe")
  const fakeCentrifuge: Centrifuge = Object.create(Centrifuge.prototype)
  stub(fakeCentrifuge, "newSubscription", () => fakeSubscription)
  stub(fakeCentrifuge, "connect")
  stub(fakeCentrifuge, "disconnect")
  using _fakeCentrifugeCtor = stub(deps, "Centrifuge", () => fakeCentrifuge)

  const { getByTestId } = render(<Wrapper />)

  const errorText = getByTestId("error-text")

  fakeSubscription.emit("error", {
    channel: "",
    type: "subscribe",
    error: { code: 0, message: "fake-error" },
  })

  await waitFor(() => {
    assertEquals(errorText.innerText, "Centrifuge subscription error (subscribe): fake-error")
  })

  fakeSubscription.emit("subscribed", {
    channel: "",
    recoverable: false,
    positioned: false,
    wasRecovering: false,
    recovered: false,
    hasRecoveredPublications: false,
  })

  await waitFor(() => {
    assertEquals(errorText.innerText, "")
  })
})

Deno.test("changes PLC link status and data link signal according to events", async () => {
  await using _ctHandle = componentTesting()

  using fakeTime = new FakeTime()

  const fakeSubscription: Subscription = Object.create(Subscription.prototype)
  stub(fakeSubscription, "subscribe")
  const fakeCentrifuge: Centrifuge = Object.create(Centrifuge.prototype)
  stub(fakeCentrifuge, "newSubscription", () => fakeSubscription)
  stub(fakeCentrifuge, "connect")
  stub(fakeCentrifuge, "disconnect")
  using _fakeCentrifugeCtor = stub(deps, "Centrifuge", () => fakeCentrifuge)

  const { getByTestId } = render(<Wrapper />)

  const plcStatus = getByTestId("plc-status-icon")
  const dataValid = getByTestId("data-valid")

  fakeCentrifuge.emit("connected", { client: "", transport: "" })

  await waitFor(() => {
    assertStatusIcon(plcStatus, LinkStatus.Down)
    assertEquals(dataValid.innerText, "no")
  })

  fakeSubscription.emit("publication", {
    channel: "",
    data: {
      val: {
        goodParts: 42,
      },
    },
  })

  await waitFor(() => {
    assertStatusIcon(plcStatus, LinkStatus.Up)
    assertEquals(dataValid.innerText, "yes")
  })

  fakeTime.tick(50001)

  await waitFor(() => {
    assertStatusIcon(plcStatus, LinkStatus.Down)
    assertEquals(dataValid.innerText, "no")
  })

  fakeCentrifuge.emit("disconnected", { code: 0, reason: "" })

  await waitFor(() => {
    assertStatusIcon(plcStatus, LinkStatus.Unknown)
    assertEquals(dataValid.innerText, "no")
  })
})

Deno.test("updates the data upon Centrifugo publication", async () => {
  await using _ctHandle = componentTesting()

  const fakeSubscription: Subscription = Object.create(Subscription.prototype)
  stub(fakeSubscription, "subscribe")
  const fakeCentrifuge: Centrifuge = Object.create(Centrifuge.prototype)
  stub(fakeCentrifuge, "newSubscription", () => fakeSubscription)
  stub(fakeCentrifuge, "connect")
  stub(fakeCentrifuge, "disconnect")
  using _fakeCentrifugeCtor = stub(deps, "Centrifuge", () => fakeCentrifuge)

  const { getByTestId } = render(<Wrapper />)

  const scrapPartsVal = getByTestId("val-scrapParts")
  const partRefVal = getByTestId("val-partRef")
  const scrapPartsTs = getByTestId("ts-scrapParts")
  const partRefTs = getByTestId("ts-partRef")

  await waitFor(() => {
    assertEquals(scrapPartsVal.innerText, "0")
    assertEquals(partRefVal.innerText, "?")
    assertEquals(scrapPartsTs.innerText, "")
    assertEquals(partRefTs.innerText, "")
  })

  fakeSubscription.emit("publication", {
    channel: "",
    data: {
      val: {
        scrapParts: 651,
        partRef: "somepart",
      },
      ts: {
        scrapParts: "long-ago",
        partRef: "soon",
      },
    },
  })

  await waitFor(() => {
    assertEquals(scrapPartsVal.innerText, "651")
    assertEquals(partRefVal.innerText, "somepart")
    assertEquals(scrapPartsTs.innerText, "long-ago")
    assertEquals(partRefTs.innerText, "soon")
  })
})
