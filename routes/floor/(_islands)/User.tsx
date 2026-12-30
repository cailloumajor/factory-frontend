import { mdiAccountOff, mdiBadgeAccountOutline, mdiDomain, mdiLogout } from "@mdi/js"
import { type Signal, useComputed, useSignalEffect } from "@preact/signals"
import { clsx } from "clsx"
import type { HTMLAttributes } from "preact"
import { useEffect } from "preact/hooks"

import { Icon } from "@/components/Icon.tsx"
import { enableSso, init, logout, type User as AuthUser } from "@/utils/auth.ts"

// Add a level of import indirection to allow stubbing in tests.
export const indirectImports = {
  enableSso,
  init,
  logout,
}

interface UserProps extends HTMLAttributes<HTMLDivElement> {
  /** The text to be displayed when waiting for user badge. */
  waitBadgeText: string
  /** Logout button tooltip text. */
  logoutText: string
  /** SSO connection button tooltip text. */
  ssoConnectText: string
  /** The error text to be displayed, if any. */
  errorText: Signal<string>
  /** The logged user, if any. */
  user: Signal<AuthUser | null>
}

/** Visual interaction of user management. */
export function User(props: UserProps) {
  const authTypeSvg = useComputed(() =>
    props.user.value == null
      ? mdiAccountOff
      : props.user.value.method === "sso"
      ? mdiDomain
      : mdiBadgeAccountOutline
  )
  const userText = useComputed(() =>
    props.user.value == null ? props.waitBadgeText : props.user.value.name
  )
  const btnSvg = useComputed(() => props.user.value === null ? mdiDomain : mdiLogout)
  const btnTooltip = useComputed(() =>
    props.user.value === null ? props.ssoConnectText : props.logoutText
  )

  /** Authenticates with the current session or SSO, resetting the user on failure. */
  const login = () => {
    indirectImports.init().then((currentUser) => {
      props.user.value = currentUser
    }).catch((err) => {
      props.user.value = null
      props.errorText.value = String(err)
    })
  }

  const onBtnClick = () => {
    if (props.user.value === null) {
      indirectImports.enableSso()
      login()
    } else {
      indirectImports.logout().then(() => {
        props.user.value = null
      }).catch((err) => {
        props.errorText.value = String(err)
      })
    }
  }

  useSignalEffect(() => {
    if (props.user.value != null) {
      props.errorText.value = ""
    }
  })

  useEffect(login, [])

  return (
    <div class={clsx(props.class, "flex", "items-center", "gap-1")} data-testid="user-root">
      <Icon iconSvg={authTypeSvg.value} class="size-6" />
      <span>{userText}</span>
      <button
        type="button"
        class="btn btn-sm btn-square btn-ghost text-inherit tooltip tooltip-bottom"
        aria-label={btnTooltip}
        data-tip={btnTooltip}
        onClick={onBtnClick}
      >
        <Icon iconSvg={btnSvg.value} class="size-6" />
      </button>
    </div>
  )
}
