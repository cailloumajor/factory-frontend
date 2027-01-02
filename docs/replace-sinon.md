# Replacing `sinon` with `@std/testing`

Goal: use a single mocking tool, `@std/testing`, which some of the tests already use. `node:test`
was ruled out: `mock.module` is experimental, and Deno only provides the API through a compatibility
layer.

## Replacing `createStubInstance`

`@std/testing` has no equivalent of `createStubInstance`, but `Object.create` and `stub` are enough:

```ts
const fakeTimeline: Timeline = Object.create(Timeline.prototype)
const draw = stub(fakeTimeline, "draw")
stub(fakeTimeline, "setData")
stub(fakeTimeline, "free")
using _ctor = stub(moduleUtils, "newTimeline", () => fakeTimeline)
```

The constructor is not called, `instanceof` and types are preserved, and `stub` accepts methods
inherited from the prototype.

### Stub every called method

Unlike with `createStubInstance`, a method that is not stubbed runs the real code, on an
uninitialized instance. Stub every method called by the component, not only the ones to check:

| Class          | Methods                                    | If forgotten                   |
| -------------- | ------------------------------------------ | ------------------------------ |
| `Timeline`     | `setData`, `draw`, `free`                  | `null pointer passed to rust`  |
| `Centrifuge`   | `newSubscription`, `connect`, `disconnect` | `TypeError` (for `disconnect`) |
| `Subscription` | `subscribe`                                | Not checked                    |

### Do not use `using` for the instance stubs

`componentTesting()` is declared first, so it is disposed last. With `using`, the stubs would be
restored before the component is unmounted, which would then call the real `free()` or
`disconnect()`. The instance is disposable: there is nothing to restore.

`using` is still needed for shared objects: `moduleUtils`, `indirectImports`, `globalThis`.

### Emit real events

`on` and `emit` work on a `Centrifuge` instance created this way. Do not stub them, and replace
`on.withArgs("connected")` and `callArgWith(1, …)` with:

```ts
fakeCentrifuge.emit("connected", { transport: "sse" })
```

## Equivalents

| `sinon`                                 | `@std/testing`                                    |
| --------------------------------------- | ------------------------------------------------- |
| `sinon.stub(obj, "m").callsFake(f)`     | `using _m = stub(obj, "m", f)`                    |
| `sinon.stub(obj, "m").returns(v)`       | `using _m = stub(obj, "m", () => v)`              |
| `onFirstCall()`, `onSecondCall()`…      | `returnsNext([…])`, `resolvesNext([…])`           |
| `sinon.spy(obj, "m")`                   | `using m = spy(obj, "m")`                         |
| `sinon.assert.callCount(m, n)`          | `assertSpyCalls(m, n)`                            |
| `sinon.assert.calledOnceWithExactly(…)` | `assertSpyCalls(m, 1)` and `assertSpyCallArgs(…)` |
| `m.withArgs(…)`                         | Filter `m.calls` on `args`                        |
| `sinon.useFakeTimers()`                 | `using time = new FakeTime()`                     |
| `sinon.restore()`                       | `using` on each stub                              |

## Roadmap

One file per commit, running `mise run test:unit` at each step. New tests use `@std/testing`
directly.

- [X] **`Timeline.test.tsx`**: first, as it covers the trickiest cases (wasm and `ResizeObserver`).
- [ ] **`MachineDataLink.test.tsx`**: `Centrifuge` and `Subscription` instances, events sent with
      `emit`.
- [ ] **`Metrics.test.tsx`**: `fetch` and `indirectImports` stubs, `resolvesNext` for successive
      responses.
- [ ] **`ScanListener.test.tsx`**: `FakeTime` instead of `useFakeTimers`, spies on
      `addEventListener` and `removeEventListener`.
- [ ] **`tests/utils.ts`**: remove the `sinon` import and `sinon.restore()`, once the four files are
      migrated.
- [ ] **Dependencies**: remove `sinon` and `@types/sinon` from `deno.jsonc` and `renovate.json`,
      then update `deno.lock`.

## To be checked during the migration

- **`ResizeObserver`**: the test captures the callback passed to the constructor. A small fake class
  should be simpler than a stub.
- **`Subscription`**: `on` and `emit` were only tried on `Centrifuge`.
- **`emit` typing**: the trial used an `any` cast. The context object may have to be completed.
- **`FakeTime` in `ScanListener.test.tsx`**: `useFakeTimers` only replaces `setTimeout` and
  `clearTimeout` there, whereas `FakeTime` also replaces `Date` and intervals. The clock is created
  in `setup()`: each test will have to dispose of it.
