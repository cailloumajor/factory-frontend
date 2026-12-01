import { clsx } from "clsx"
import type { HTMLAttributes } from "preact"
import { mdiAlertCircle } from "@mdi/js"
import { type Signal, useSignalEffect } from "@preact/signals"

import { Icon } from "@/components/Icon.tsx"

interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  /** The error message context. */
  context: string
  /** The error text that should be displayed. If empty, the alert will be hidden. */
  errorText: Signal<string>
  /** If set, the error text is cleared after this delay, restarted on each new error. */
  autoHideMillis?: number
}

/** An alert display, only displayed if error message is not empty. */
export function Alert(props: AlertProps) {
  useSignalEffect(() => {
    if (props.autoHideMillis === undefined || !props.errorText.value) {
      return
    }

    const timer = setTimeout(() => {
      props.errorText.value = ""
    }, props.autoHideMillis)

    return () => {
      clearTimeout(timer)
    }
  })

  return (
    <div
      role="alert"
      class={clsx("alert", "alert-error", !props.errorText.value && "hidden", props.class)}
    >
      <Icon class="size-5" iconSvg={mdiAlertCircle}></Icon>
      <span class="font-medium">{props.context}</span>
      <span>{props.errorText}</span>
    </div>
  )
}
