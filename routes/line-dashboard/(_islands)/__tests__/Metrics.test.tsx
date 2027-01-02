import { signal, useSignal } from "@preact/signals"
import { assertEquals, assertInstanceOf } from "@std/assert"
import { assertSpyCalls, resolvesNext, stub } from "@std/testing/mock"
import { FakeTime } from "@std/testing/time"
import { render, waitFor } from "@testing-library/preact"

import { componentTesting } from "@/tests/utils.ts"

import { createDashboardConfig, type DashboardConfig } from "../ConfigSync.tsx"
import { createMachineData, type MachineData } from "../MachineDataLink.tsx"
import type { Metric } from "../Metric.tsx"
import { deps, Metrics } from "../Metrics.tsx"

function MetricStub(props: Parameters<typeof Metric>[0]) {
  return (
    <div>
      <div data-testid={`metric-value-${props.title}`}>{props.value}</div>
      <div data-testid={`metric-color-${props.title}`}>{props.colorClass}</div>
      <div data-testid={`metric-loading-${props.title}`}>{props.loading.value ? "yes" : "no"}</div>
    </div>
  )
}

function StatusCardStub() {
  return <div></div>
}

function Wrapper(
  props: {
    config: DashboardConfig
    configError: string
    machineData: MachineData
  },
) {
  const performanceError = useSignal("")

  return (
    <>
      <Metrics
        titles={{
          goodParts: "a",
          averageCycleTime: "b",
          targetCycleTime: "c",
          scrapParts: "d",
          performance: "e",
        }}
        statusTexts={{
          runAtCadence: "",
          runUnderCadence: "",
          campaignChange: "",
          stopped: "",
          since: "",
        }}
        config={props.config}
        configError={signal(props.configError)}
        machineData={props.machineData}
        performanceApiUrl="/fake-performance-api"
        performanceRefreshMillis={54000}
        performanceError={performanceError}
      />
      <div data-testid="performance-error">{performanceError}</div>
    </>
  )
}

Deno.test("applies loading state to machine data metrics", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(Response.json(42)))
  using _fakeMetric = stub(deps, "Metric", MetricStub)
  using _fakeStatusCard = stub(deps, "StatusCard", StatusCardStub)

  const config = createDashboardConfig()
  const machineData = createMachineData()

  const { getByTestId } = render(
    <Wrapper
      config={config}
      configError=""
      machineData={machineData}
    />,
  )

  // This prevent clearing the update timeout before setting it.
  await waitFor(() => {
    assertEquals(getByTestId("metric-value-e").innerText, "42.0")
  })

  assertEquals(getByTestId("metric-loading-a").innerText, "yes")
  assertEquals(getByTestId("metric-loading-b").innerText, "yes")
  assertEquals(getByTestId("metric-loading-c").innerText, "no")
  assertEquals(getByTestId("metric-loading-d").innerText, "yes")
  assertEquals(getByTestId("metric-loading-e").innerText, "no")
})

Deno.test("applies loading state to config API metrics on error", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(Response.json(42)))
  using _fakeMetric = stub(deps, "Metric", MetricStub)
  using _fakeStatusCard = stub(deps, "StatusCard", StatusCardStub)

  const config = createDashboardConfig()
  const machineData = createMachineData()

  machineData.invalid.value = false

  const { getByTestId } = render(
    <Wrapper
      config={config}
      configError="some error"
      machineData={machineData}
    />,
  )

  // This prevent clearing the update timeout before setting it.
  await waitFor(() => {
    assertEquals(getByTestId("metric-value-e").innerText, "42.0")
  })

  assertEquals(getByTestId("metric-loading-a").innerText, "no")
  assertEquals(getByTestId("metric-loading-b").innerText, "no")
  assertEquals(getByTestId("metric-loading-c").innerText, "yes")
  assertEquals(getByTestId("metric-loading-d").innerText, "no")
  assertEquals(getByTestId("metric-loading-e").innerText, "no")
})

Deno.test("renders good cycle time", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(Response.json(42)))
  using _fakeMetric = stub(deps, "Metric", MetricStub)
  using _fakeStatusCard = stub(deps, "StatusCard", StatusCardStub)

  const config = createDashboardConfig()
  const machineData = createMachineData()

  config.targetCycleTime.value = 95.5
  machineData.val.averageCycleTime.value = 95.4

  const { getByTestId } = render(
    <Wrapper
      config={config}
      configError=""
      machineData={machineData}
    />,
  )

  // This prevent clearing the update timeout before setting it.
  await waitFor(() => {
    assertEquals(getByTestId("metric-value-e").innerText, "42.0")
  })

  assertEquals(getByTestId("metric-value-b").innerText, "95.4")
  assertEquals(getByTestId("metric-color-b").innerText, "text-success")
})

Deno.test("renders warning cycle time", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(Response.json(42)))
  using _fakeMetric = stub(deps, "Metric", MetricStub)
  using _fakeStatusCard = stub(deps, "StatusCard", StatusCardStub)

  const config = createDashboardConfig()
  const machineData = createMachineData()

  config.targetCycleTime.value = 28.7
  machineData.val.averageCycleTime.value = 30.2

  const { getByTestId } = render(
    <Wrapper
      config={config}
      configError=""
      machineData={machineData}
    />,
  )

  // This prevent clearing the update timeout before setting it.
  await waitFor(() => {
    assertEquals(getByTestId("metric-value-e").innerText, "42.0")
  })

  assertEquals(getByTestId("metric-value-b").innerText, "30.2")
  assertEquals(getByTestId("metric-color-b").innerText, "text-warning")
})

Deno.test("renders bad cycle time", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(Response.json(42)))
  using _fakeMetric = stub(deps, "Metric", MetricStub)
  using _fakeStatusCard = stub(deps, "StatusCard", StatusCardStub)

  const config = createDashboardConfig()
  const machineData = createMachineData()

  config.targetCycleTime.value = 45.2
  machineData.val.averageCycleTime.value = 49.8

  const { getByTestId } = render(
    <Wrapper
      config={config}
      configError=""
      machineData={machineData}
    />,
  )

  // This prevent clearing the update timeout before setting it.
  await waitFor(() => {
    assertEquals(getByTestId("metric-value-e").innerText, "42.0")
  })

  assertEquals(getByTestId("metric-value-b").innerText, "49.8")
  assertEquals(getByTestId("metric-color-b").innerText, "text-error")
})

Deno.test("renders relevant metrics in localized format", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(Response.json(54)))
  using _fakeUsePreferredLanguages = stub(
    deps,
    "usePreferredLanguages",
    () => signal(["fr", ...navigator.languages]),
  )
  using _fakeMetric = stub(deps, "Metric", MetricStub)
  using _fakeStatusCard = stub(deps, "StatusCard", StatusCardStub)

  const config = createDashboardConfig()
  const machineData = createMachineData()

  config.targetCycleTime.value = 45.2
  machineData.val.averageCycleTime.value = 49.8

  const { getByTestId } = render(
    <Wrapper
      config={config}
      configError=""
      machineData={machineData}
    />,
  )

  // This prevent clearing the update timeout before setting it.
  await waitFor(() => {
    assertEquals(getByTestId("metric-value-e").innerText, "54,0")
  })

  assertEquals(getByTestId("metric-value-b").innerText, "49,8")
  assertEquals(getByTestId("metric-value-c").innerText, "45,2")
})

Deno.test("renders zero scrap part", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(Response.json(42)))
  using _fakeMetric = stub(deps, "Metric", MetricStub)
  using _fakeStatusCard = stub(deps, "StatusCard", StatusCardStub)

  const config = createDashboardConfig()
  const machineData = createMachineData()

  const { getByTestId } = render(
    <Wrapper
      config={config}
      configError=""
      machineData={machineData}
    />,
  )

  // This prevent clearing the update timeout before setting it.
  await waitFor(() => {
    assertEquals(getByTestId("metric-value-e").innerText, "42.0")
  })

  assertEquals(getByTestId("metric-value-d").innerText, "0")
  assertEquals(getByTestId("metric-color-d").innerText, "text-success")
})

Deno.test("renders at least one scrap parts", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.resolve(Response.json(42)))
  using _fakeMetric = stub(deps, "Metric", MetricStub)
  using _fakeStatusCard = stub(deps, "StatusCard", StatusCardStub)

  const config = createDashboardConfig()
  const machineData = createMachineData()

  machineData.val.scrapParts.value = 2

  const { getByTestId } = render(
    <Wrapper
      config={config}
      configError=""
      machineData={machineData}
    />,
  )

  // This prevent clearing the update timeout before setting it.
  await waitFor(() => {
    assertEquals(getByTestId("metric-value-e").innerText, "42.0")
  })

  assertEquals(getByTestId("metric-value-d").innerText, "2")
  assertEquals(getByTestId("metric-color-d").innerText, "text-error")
})

Deno.test("renders and updates the performance metric", async () => {
  await using _ctHandle = componentTesting()

  using fakeTime = new FakeTime()
  using fakeFetch = stub(
    globalThis,
    "fetch",
    resolvesNext([Response.json(63.0), Response.json(63.1), Response.json(70.1)]),
  )
  using _fakeMetric = stub(deps, "Metric", MetricStub)
  using _fakeStatusCard = stub(deps, "StatusCard", StatusCardStub)

  const config = createDashboardConfig()
  const machineData = createMachineData()

  config.targetEfficiency.value = 0.7

  const { getByTestId } = render(
    <Wrapper
      config={config}
      configError=""
      machineData={machineData}
    />,
  )

  const performanceValueEl = getByTestId("metric-value-e")
  const performanceColorEl = getByTestId("metric-color-e")

  await waitFor(() => {
    assertEquals(performanceValueEl.innerText, "63.0")
    assertEquals(performanceColorEl.innerText, "text-error")
  })

  fakeTime.tick(540001)

  await waitFor(() => {
    assertEquals(performanceValueEl.innerText, "63.1")
    assertEquals(performanceColorEl.innerText, "text-warning")
  })

  fakeTime.tick(540001)

  await waitFor(() => {
    assertEquals(performanceValueEl.innerText, "70.1")
    assertEquals(performanceColorEl.innerText, "text-success")
  })

  assertSpyCalls(fakeFetch, 3)
  for (const call of fakeFetch.calls) {
    const [request] = call.args
    assertInstanceOf(request, Request)
    assertEquals(new URL(request.url).pathname, "/fake-performance-api")
    // This is the value implemented by `happy-dom`.
    assertEquals(request.headers.get("Client-Timezone"), "UTC")
  }
})

Deno.test("applies loading state to performance metric on fetch error", async () => {
  await using _ctHandle = componentTesting()

  using _fakeTime = new FakeTime()
  using _fakeFetch = stub(globalThis, "fetch", () => Promise.reject("fake error for tests"))
  using _fakeMetric = stub(deps, "Metric", MetricStub)
  using _fakeStatusCard = stub(deps, "StatusCard", StatusCardStub)

  const config = createDashboardConfig()
  const machineData = createMachineData()

  machineData.invalid.value = false

  const { getByTestId } = render(
    <Wrapper
      config={config}
      configError=""
      machineData={machineData}
    />,
  )

  await waitFor(() => {
    assertEquals(getByTestId("performance-error").innerText, "fake error for tests")
  })

  assertEquals(getByTestId("metric-loading-a").innerText, "no")
  assertEquals(getByTestId("metric-loading-b").innerText, "no")
  assertEquals(getByTestId("metric-loading-c").innerText, "no")
  assertEquals(getByTestId("metric-loading-d").innerText, "no")
  assertEquals(getByTestId("metric-loading-e").innerText, "yes")
})
