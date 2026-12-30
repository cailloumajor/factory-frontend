import { mdiAccountOff, mdiBadgeAccountOutline, mdiDomain, mdiLogout } from "@mdi/js"
import { type Signal, signal } from "@preact/signals"
import { assert, assertEquals } from "@std/assert"
import { assertSpyCalls, returnsNext, stub } from "@std/testing/mock"
import { fireEvent, render, waitFor } from "@testing-library/preact"

import { componentTesting } from "@/tests/utils.ts"
import type { User as AuthUser } from "@/utils/auth.ts"

import { indirectImports, User } from "../User.tsx"

const ssoUser: AuthUser = { name: "SSO User", roles: ["operator"], method: "sso" }
const badgeUser: AuthUser = { name: "Badge User", roles: [], method: "badge" }

function Wrapper(props: { errorText: Signal<string>; user: Signal<AuthUser | null> }) {
  return (
    <>
      <User
        waitBadgeText="wait badge"
        logoutText="logout"
        ssoConnectText="SSO connect"
        errorText={props.errorText}
        user={props.user}
        class="custom-class"
      />
      <div>{`Test Error: ${props.errorText.value}`}</div>
    </>
  )
}

Deno.test("passes its class to the root element", async () => {
  await using _ctHandle = componentTesting()

  using _initStub = stub(indirectImports, "init", () => Promise.resolve(null))

  const { getByTestId } = render(<Wrapper errorText={signal("")} user={signal(null)} />)

  await waitFor(() => {
    const root = getByTestId("user-root")
    assert(root.classList.contains("custom-class"))
  })
})

Deno.test("shows the user authenticated by badge on mount", async () => {
  await using _ctHandle = componentTesting()

  using _initStub = stub(indirectImports, "init", () => Promise.resolve(badgeUser))

  const { findByText, getByLabelText, getByTestId } = render(
    <Wrapper errorText={signal("")} user={signal(null)} />,
  )

  await findByText("Badge User")
  const root = getByTestId("user-root")
  const authIcon = root.querySelector(":scope > svg > path")
  assertEquals(authIcon?.getAttribute("d"), mdiBadgeAccountOutline)
  const btn = getByLabelText("logout")
  const btnIcon = btn.querySelector(":scope > svg > path")
  assertEquals(btnIcon?.getAttribute("d"), mdiLogout)
})

Deno.test("shows the user authenticated by SSO on mount", async () => {
  await using _ctHandle = componentTesting()

  using _initStub = stub(indirectImports, "init", () => Promise.resolve(ssoUser))

  const { findByText, getByLabelText, getByTestId } = render(
    <Wrapper errorText={signal("")} user={signal(null)} />,
  )

  await findByText("SSO User")
  const root = getByTestId("user-root")
  const authIcon = root.querySelector(":scope > svg > path")
  assertEquals(authIcon?.getAttribute("d"), mdiDomain)
  const btn = getByLabelText("logout")
  const btnIcon = btn.querySelector(":scope > svg > path")
  assertEquals(btnIcon?.getAttribute("d"), mdiLogout)
})

Deno.test("waits for a badge on mount if there is no authenticated user", async () => {
  await using _ctHandle = componentTesting()

  using _initStub = stub(indirectImports, "init", () => Promise.resolve(null))

  const { findByText, getByLabelText, getByTestId } = render(
    <Wrapper errorText={signal("")} user={signal(ssoUser)} />,
  )

  // Wait for the user to have been cleared.
  await findByText("wait badge")
  const root = getByTestId("user-root")
  const authIcon = root.querySelector(":scope > svg > path")
  assertEquals(authIcon?.getAttribute("d"), mdiAccountOff)
  const btn = getByLabelText("SSO connect")
  const btnIcon = btn.querySelector(":scope > svg > path")
  assertEquals(btnIcon?.getAttribute("d"), mdiDomain)
})

Deno.test("shows an error on mount if authentication fails", async () => {
  await using _ctHandle = componentTesting()

  using _initStub = stub(indirectImports, "init", () => Promise.reject("Init Error"))

  const { findByText, getByTestId, getByLabelText } = render(
    <Wrapper errorText={signal("")} user={signal(null)} />,
  )

  await findByText("Test Error: Init Error")
  const root = getByTestId("user-root")
  const authIcon = root.querySelector(":scope > svg > path")
  assertEquals(authIcon?.getAttribute("d"), mdiAccountOff)
  const btn = getByLabelText("SSO connect")
  const btnIcon = btn.querySelector(":scope > svg > path")
  assertEquals(btnIcon?.getAttribute("d"), mdiDomain)
})

Deno.test("clears the error once a user is logged", async () => {
  await using _ctHandle = componentTesting()

  using _initStub = stub(indirectImports, "init", () => Promise.resolve(ssoUser))

  const { findByText } = render(
    <Wrapper errorText={signal("Previous Error")} user={signal(null)} />,
  )

  await findByText("SSO User")
  await findByText("Test Error:")
})

Deno.test("logs out on button click", async () => {
  await using _ctHandle = componentTesting()

  using _initStub = stub(indirectImports, "init", () => Promise.resolve(ssoUser))
  using _enableSsoStub = stub(indirectImports, "enableSso")
  using _logoutStub = stub(indirectImports, "logout", () => Promise.resolve())

  const { getByRole, getByLabelText, getByTestId, findByText } = render(
    <Wrapper errorText={signal("")} user={signal(null)} />,
  )

  await findByText("SSO User")

  const button = getByRole("button")
  fireEvent.click(button)

  await findByText("wait badge")
  const root = getByTestId("user-root")
  const authIcon = root.querySelector(":scope > svg > path")
  assertEquals(authIcon?.getAttribute("d"), mdiAccountOff)
  const btn = getByLabelText("SSO connect")
  const btnIcon = btn.querySelector(":scope > svg > path")
  assertEquals(btnIcon?.getAttribute("d"), mdiDomain)
})

Deno.test("keeps the user and shows an error if logout fails", async () => {
  await using _ctHandle = componentTesting()

  using _initStub = stub(indirectImports, "init", () => Promise.resolve(ssoUser))
  using _enableSsoStub = stub(indirectImports, "enableSso")
  using _logoutStub = stub(indirectImports, "logout", () => Promise.reject("Logout Error"))

  const { getByRole, getByLabelText, getByTestId, findByText } = render(
    <Wrapper errorText={signal("")} user={signal(null)} />,
  )

  await findByText("SSO User")

  const button = getByRole("button")
  fireEvent.click(button)

  await findByText("Test Error: Logout Error")

  const root = getByTestId("user-root")
  const authIcon = root.querySelector(":scope > svg > path")
  assertEquals(authIcon?.getAttribute("d"), mdiDomain)
  const btn = getByLabelText("logout")
  const btnIcon = btn.querySelector(":scope > svg > path")
  assertEquals(btnIcon?.getAttribute("d"), mdiLogout)
})

Deno.test("re-enables SSO and authenticates on button click when logged out", async () => {
  await using _ctHandle = componentTesting()

  using _initStub = stub(
    indirectImports,
    "init",
    returnsNext([Promise.resolve(null), Promise.resolve(ssoUser)]),
  )
  using enableSsoStub = stub(indirectImports, "enableSso")
  using _logoutStub = stub(indirectImports, "logout", () => Promise.resolve())

  const { getByRole, findByText } = render(
    <Wrapper errorText={signal("")} user={signal(badgeUser)} />,
  )

  await findByText("wait badge")

  const button = getByRole("button")
  fireEvent.click(button)

  await findByText("SSO User")
  assertSpyCalls(enableSsoStub, 1)
})
