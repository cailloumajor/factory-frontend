import { mdiAlertCircle, mdiBarcodeOff, mdiBarcodeScan, mdiCheckCircle } from "@mdi/js"
import { type Signal, useSignal } from "@preact/signals"
import { clsx } from "clsx"
import type { HTMLAttributes } from "preact"
import { useEffect } from "preact/hooks"

import { Icon } from "@/components/Icon.tsx"
import { loginWithBadge, type User } from "@/utils/auth.ts"
import { classify, initialScanState, step } from "@/utils/scanner.ts"

function isEditable(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null
  return !!e &&
    (e.isContentEditable ||
      e.tagName === "INPUT" ||
      e.tagName === "TEXTAREA" ||
      e.tagName === "SELECT")
}

interface ScanListenerProps extends HTMLAttributes<SVGSVGElement> {
  /** The scanning error text to be displayed, if any. */
  scanErrorText: Signal<string>
  /** The authentication error text. */
  authErrorText: Signal<string>
  /** The logged user, updated on badge scan. */
  user: Signal<User | null>
}

/**
 * Manages listening and dispatching scanned codes (badge, datamatrix, …).
 *
 * Renders an icon representing the status.
 */
export function ScanListener(props: ScanListenerProps) {
  const icon = useSignal("")
  const iconColor = useSignal("")

  const setListening = () => {
    icon.value = mdiBarcodeScan
    iconColor.value = "fill-base-content"
  }
  const setPaused = () => {
    icon.value = mdiBarcodeOff
    iconColor.value = "fill-base-content/50"
  }
  const setScanOk = () => {
    icon.value = mdiCheckCircle
    iconColor.value = "fill-success"
  }
  const setError = () => {
    icon.value = mdiAlertCircle
    iconColor.value = "fill-error"
  }

  useEffect(() => {
    let state = initialScanState
    let resetTimer: ReturnType<typeof setTimeout> | undefined
    /** Whether a transient status (scan result) is displayed. */
    let transient = false
    /** Whether scans are ignored, because an editable element has the focus. */
    let paused = isEditable(document.activeElement)

    /** Shows the durable status. */
    const showBase = () => paused ? setPaused() : setListening()

    /** Updates the paused flag, the display waits for the end of a transient status. */
    const updatePaused = (value: boolean) => {
      paused = value
      if (!transient) {
        showBase()
      }
    }

    const endTransient = () => {
      transient = false
      props.scanErrorText.value = ""
      showBase()
    }

    /** Shows a transient status, replacing the previous one, then returns to the durable status. */
    const showTransient = (setStatus: () => void, durationMillis: number) => {
      clearTimeout(resetTimer)
      props.scanErrorText.value = ""
      transient = true
      setStatus()
      resetTimer = setTimeout(endTransient, durationMillis)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      // The keystroke target reveals the focus, even if a focus event was missed
      // (e.g. no focusout when a focused element is removed from the DOM).
      const editable = isEditable(e.target)
      if (editable !== paused) {
        updatePaused(editable)
      }

      if (editable || e.ctrlKey || e.altKey || e.metaKey) {
        return
      }

      const result = step(state, e)
      state = result.state

      if (result.prevent) {
        e.preventDefault()
      }

      if (!result.raw) {
        return
      }

      const scanned = classify(result.raw)

      if (scanned != null) {
        showTransient(setScanOk, 1000)
      } else if (result.raw.length >= 8) {
        showTransient(setError, 4000)
        props.scanErrorText.value = `Unknown scanned code: ${result.raw}`
      }

      if (scanned?.kind === "badge") {
        loginWithBadge(scanned.uid).then((badgeUser) => {
          props.user.value = badgeUser
        }).catch((err) => {
          props.authErrorText.value = String(err)
        })
      }
      if (scanned?.kind === "part") {
        // TODO
      }
    }

    const onFocusIn = (e: FocusEvent) => {
      updatePaused(isEditable(e.target))
    }
    const onFocusOut = (e: FocusEvent) => {
      // Moving between editable elements keeps the paused status, without flickering.
      updatePaused(isEditable(e.relatedTarget))
    }

    addEventListener("keydown", onKeyDown, { capture: true })
    addEventListener("focusin", onFocusIn, { capture: true })
    addEventListener("focusout", onFocusOut, { capture: true })
    showBase()

    return () => {
      removeEventListener("keydown", onKeyDown, { capture: true })
      removeEventListener("focusin", onFocusIn, { capture: true })
      removeEventListener("focusout", onFocusOut, { capture: true })
      clearTimeout(resetTimer)
      props.scanErrorText.value = ""
      setPaused()
    }
  }, [])

  return <Icon iconSvg={icon.value} class={clsx(props.class, iconColor.value)} />
}
