import { mdiAccountOff, mdiBadgeAccountOutline, mdiDomain, mdiLogout } from "@mdi/js"
import { signal } from "@preact/signals"
import { assertEquals } from "@std/assert"
import { stub } from "@std/testing/mock"
import { act, fireEvent, render, waitFor as tlWaitFor } from "@testing-library/preact"

import { componentTesting } from "@/tests/utils.ts"
import type { User as AuthUser } from "@/utils/auth.ts"

import { User } from "../User.tsx"

const ssoUser: AuthUser = { name: "SSO User", roles: ["operator"], method: "sso" }
const badgeUser: AuthUser = { name: "Badge User", roles: [], method: "badge" }

/** Fake responses, by "METHOD path" of the authentication API. */
type Routes = Record<string, () => Response>

const unauthorized = () => new Response(null, { status: 401 })

/**
 * Waits for the callback to pass, inside `act`.
 *
 * Outside of `act`, signal effects triggered by asynchronous updates are deferred to the next
 * animation frame, and could run after the assertions.
 */
function waitFor(callback: () => void) {
  return act(() => tlWaitFor(callback))
}

/** Lets pending requests settle. */
function settle() {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))
}

/** Stubs fetch with the given routes, recording the requested "METHOD path". */
function fakeFetch(routes: Routes) {
  const requests: string[] = []
  const fetchStub = stub(globalThis, "fetch", (input, init) => {
    const request = new Request(input, init)
    const route = `${request.method} ${new URL(request.url).pathname}`
    requests.push(route)
    const respond = routes[route]
    return Promise.resolve(respond ? respond() : new Response(null, { status: 404 }))
  })
  return { fetchStub, requests }
}

/** Renders the component, returning helpers to inspect it. */
function setup(initialError = "") {
  const errorText = signal(initialError)
  const user = signal<AuthUser | null>(null)
  const { container } = render(
    <User
      waitBadgeText="wait badge"
      logoutText="logout"
      ssoConnectText="SSO connect"
      errorText={errorText}
      user={user}
      class="custom-class"
    />,
  )

  const root = container.firstElementChild as HTMLDivElement
  const button = container.querySelector("button")!
  const icons = () => [...container.querySelectorAll("path")].map((p) => p.getAttribute("d"))
  const view = () => ({
    authIcon: icons()[0],
    text: container.querySelector("span")?.textContent,
    btnIcon: icons()[1],
    btnTooltip: button.dataset.tip,
  })

  return { button, errorText, root, user, view }
}

const loggedOut = {
  authIcon: mdiAccountOff,
  text: "wait badge",
  btnIcon: mdiDomain,
  btnTooltip: "SSO connect",
}

Deno.test("passes its class to the root element", async () => {
  await using _ctHandle = componentTesting()
  using _fetch = fakeFetch({ "GET /api/auth/me": () => Response.json(ssoUser) }).fetchStub

  const { root, user } = setup()
  await waitFor(() => assertEquals(user.value, ssoUser))

  assertEquals(root.classList.contains("custom-class"), true)
})

Deno.test("shows the current session user on mount", async () => {
  await using _ctHandle = componentTesting()
  const { fetchStub, requests } = fakeFetch({
    "GET /api/auth/me": () => Response.json(badgeUser),
  })
  using _fetch = fetchStub

  const { user, view } = setup()

  await waitFor(() => assertEquals(user.value, badgeUser))
  assertEquals(view(), {
    authIcon: mdiBadgeAccountOutline,
    text: "Badge User",
    btnIcon: mdiLogout,
    btnTooltip: "logout",
  })
  assertEquals(requests, ["GET /api/auth/me"])
})

Deno.test("authenticates with SSO on mount if there is no current session", async () => {
  await using _ctHandle = componentTesting()
  const { fetchStub, requests } = fakeFetch({
    "GET /api/auth/me": unauthorized,
    "GET /api/auth/sso": () => Response.json(ssoUser),
  })
  using _fetch = fetchStub

  const { user, view } = setup()

  await waitFor(() => assertEquals(user.value, ssoUser))
  assertEquals(view(), {
    authIcon: mdiDomain,
    text: "SSO User",
    btnIcon: mdiLogout,
    btnTooltip: "logout",
  })
  assertEquals(requests, ["GET /api/auth/me", "GET /api/auth/sso"])
})

Deno.test("waits for a badge on mount if SSO is disabled for the session", async () => {
  await using _ctHandle = componentTesting()
  const { fetchStub, requests } = fakeFetch({ "GET /api/auth/me": unauthorized })
  using _fetch = fetchStub
  sessionStorage.setItem("no-sso", "1")

  const { user, errorText, view } = setup()

  await waitFor(() => assertEquals(requests, ["GET /api/auth/me"]))
  await settle()
  assertEquals(user.value, null)
  assertEquals(errorText.value, "")
  assertEquals(view(), loggedOut)
})

Deno.test("shows an error on mount if authentication fails", async () => {
  await using _ctHandle = componentTesting()
  using _fetch = fakeFetch({
    "GET /api/auth/me": () => new Response(null, { status: 403, statusText: "Forbidden" }),
  }).fetchStub

  const { user, errorText, view } = setup()

  await waitFor(() => assertEquals(errorText.value.includes("403"), true))
  assertEquals(user.value, null)
  assertEquals(view(), loggedOut)
})

Deno.test("clears the error once a user is logged", async () => {
  await using _ctHandle = componentTesting()
  using _fetch = fakeFetch({ "GET /api/auth/me": () => Response.json(ssoUser) }).fetchStub

  const { user, errorText } = setup("previous error")

  await waitFor(() => assertEquals(user.value, ssoUser))
  assertEquals(errorText.value, "")
})

Deno.test("logs out on button click and disables SSO for the session", async () => {
  await using _ctHandle = componentTesting()
  const { fetchStub, requests } = fakeFetch({
    "GET /api/auth/me": () => Response.json(ssoUser),
    "POST /api/auth/logout": () => new Response(null, { status: 204 }),
  })
  using _fetch = fetchStub

  const { button, user, view } = setup()
  await waitFor(() => assertEquals(user.value, ssoUser))

  fireEvent.click(button)

  await waitFor(() => assertEquals(user.value, null))
  assertEquals(view(), loggedOut)
  assertEquals(sessionStorage.getItem("no-sso"), "1")
  assertEquals(requests, ["GET /api/auth/me", "POST /api/auth/logout"])
})

Deno.test("keeps the user and shows an error if logout fails", async () => {
  await using _ctHandle = componentTesting()
  using _fetch = fakeFetch({
    "GET /api/auth/me": () => Response.json(ssoUser),
    "POST /api/auth/logout": () => new Response(null, { status: 403, statusText: "Forbidden" }),
  }).fetchStub

  const { button, user, errorText } = setup()
  await waitFor(() => assertEquals(user.value, ssoUser))

  fireEvent.click(button)

  await waitFor(() => assertEquals(errorText.value.includes("403"), true))
  assertEquals(user.value, ssoUser)
  assertEquals(sessionStorage.getItem("no-sso"), null)
})

Deno.test("re-enables SSO and authenticates on button click when logged out", async () => {
  await using _ctHandle = componentTesting()
  const { fetchStub, requests } = fakeFetch({
    "GET /api/auth/me": unauthorized,
    "GET /api/auth/sso": () => Response.json(ssoUser),
  })
  using _fetch = fetchStub
  sessionStorage.setItem("no-sso", "1")

  const { button, user } = setup()
  await waitFor(() => assertEquals(requests, ["GET /api/auth/me"]))
  await settle()
  assertEquals(user.value, null)

  fireEvent.click(button)

  await waitFor(() => assertEquals(user.value, ssoUser))
  assertEquals(sessionStorage.getItem("no-sso"), null)
  assertEquals(requests, ["GET /api/auth/me", "GET /api/auth/me", "GET /api/auth/sso"])
})

Deno.test("updates its display when the user is changed from outside", async () => {
  await using _ctHandle = componentTesting()
  using _fetch = fakeFetch({ "GET /api/auth/me": unauthorized }).fetchStub
  sessionStorage.setItem("no-sso", "1")

  const { user, errorText, view } = setup("previous error")
  await settle()

  act(() => {
    user.value = badgeUser
  })

  assertEquals(view(), {
    authIcon: mdiBadgeAccountOutline,
    text: "Badge User",
    btnIcon: mdiLogout,
    btnTooltip: "logout",
  })
  assertEquals(errorText.value, "")
})
