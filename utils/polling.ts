import ky from "ky"

/**
 * HTTP client for periodically polled APIs.
 *
 * Retries are disabled, as the next polling iteration acts as a retry, and request timeout is
 * disabled by default.
 */
export const pollingHttp = ky.create({ retry: 0, timeout: false })

/**
 * Runs `task` immediately, then again `intervalMillis` after each completion, until stopped.
 *
 * The task receives an abort signal, triggered when polling is stopped, which should be passed
 * to the requests it makes. The task is responsible for handling its own errors.
 *
 * Returns a function stopping the polling, suitable as an effect cleanup.
 */
export function poll(
  task: (signal: AbortSignal) => Promise<void>,
  intervalMillis: number,
): () => void {
  const abort = new AbortController()
  let timeoutHandle: number | undefined

  function run() {
    task(abort.signal).finally(() => {
      if (!abort.signal.aborted) {
        timeoutHandle = +setTimeout(run, intervalMillis)
      }
    })
  }

  run()

  return () => {
    clearTimeout(timeoutHandle)
    abort.abort()
  }
}
