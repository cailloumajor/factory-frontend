import { assert, assertEquals } from "@std/assert"
import { spy } from "@std/testing/mock"
import { FakeTime } from "@std/testing/time"

import { poll } from "../polling.ts"

Deno.test("runs the task immediately, then periodically", async () => {
  using time = new FakeTime()
  const task = spy(() => Promise.resolve())

  const stop = poll(task, 1000)
  assertEquals(task.calls.length, 1)

  await time.tickAsync(999)
  assertEquals(task.calls.length, 1)
  await time.tickAsync(1)
  assertEquals(task.calls.length, 2)
  await time.tickAsync(1000)
  assertEquals(task.calls.length, 3)

  stop()
})

Deno.test("waits for the task completion before scheduling the next run", async () => {
  using time = new FakeTime()
  const task = spy(() => new Promise<void>((resolve) => setTimeout(resolve, 500)))

  const stop = poll(task, 1000)

  await time.tickAsync(500)
  await time.tickAsync(999)
  assertEquals(task.calls.length, 1)
  await time.tickAsync(1)
  assertEquals(task.calls.length, 2)

  stop()
})

Deno.test("aborts the signal and stops running when stopped", async () => {
  using time = new FakeTime()
  const task = spy((_signal: AbortSignal) => Promise.resolve())

  const stop = poll(task, 1000)
  await time.tickAsync(1000)
  assertEquals(task.calls.length, 2)

  stop()
  assert(task.calls[0].args[0].aborted)

  await time.tickAsync(10000)
  assertEquals(task.calls.length, 2)
})

Deno.test("does not reschedule when stopped while the task is running", async () => {
  using time = new FakeTime()
  let finishTask = () => {}
  const task = spy(() => new Promise<void>((resolve) => finishTask = resolve))

  const stop = poll(task, 1000)
  stop()
  finishTask()

  await time.tickAsync(10000)
  assertEquals(task.calls.length, 1)
})
