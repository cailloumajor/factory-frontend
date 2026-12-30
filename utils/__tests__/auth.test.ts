import { assertEquals, assertRejects } from "@std/assert"
import { assertSpyCalls, stub } from "@std/testing/mock"
import { HTTPError, SchemaValidationError } from "ky"

import { componentTesting } from "@/tests/utils.ts"

import { enableSso, init, loginWithBadge, logout, type User } from "../auth.ts"

/** Fake responses, by "METHOD path". */
type Routes = Record<string, (request: Request) => Response | Promise<Response>>

/**
 * Stubs fetch with the given routes, recording the requested "METHOD path".
 *
 * Responds with 404 to unknown routes.
 */
function fakeFetch(routes: Routes) {
  const requests: string[] = []
  const fetchStub = stub(globalThis, "fetch", async (input, init) => {
    const request = new Request(input, init)
    const route = `${request.method} ${new URL(request.url).pathname}`
    requests.push(route)
    return await routes[route]?.(request) ?? new Response(null, { status: 404 })
  })
  return { fetchStub, requests }
}

const ssoUser: User = { name: "SSO User", roles: ["operator"], method: "sso" }
const badgeUser: User = { name: "Badge User", roles: [], method: "badge" }
const invalidUser = { name: "Invalid User", roles: [], method: "unknown" }

const unauthorized = () => new Response(null, { status: 401 })
const forbidden = () => new Response(null, { status: 403 })

Deno.test("init returns the current session user, without requesting SSO", async () => {
  await using _ctHandle = componentTesting()

  const { fetchStub, requests } = fakeFetch({ "GET /api/auth/me": () => Response.json(badgeUser) })
  using _fetch = fetchStub

  assertEquals(await init(), badgeUser)
  assertEquals(requests, ["GET /api/auth/me"])
})

Deno.test("init authenticates with SSO if there is no current session", async () => {
  await using _ctHandle = componentTesting()

  const { fetchStub, requests } = fakeFetch({
    "GET /api/auth/me": unauthorized,
    "GET /api/auth/sso": () => Response.json(ssoUser),
  })
  using _fetch = fetchStub

  assertEquals(await init(), ssoUser)
  assertEquals(requests, ["GET /api/auth/me", "GET /api/auth/sso"])
})

Deno.test("init returns null without requesting SSO if it is disabled", async () => {
  await using _ctHandle = componentTesting()

  const { fetchStub, requests } = fakeFetch({ "GET /api/auth/me": unauthorized })
  using _fetch = fetchStub
  sessionStorage.setItem("no-sso", "1")

  assertEquals(await init(), null)
  assertEquals(requests, ["GET /api/auth/me"])
})

Deno.test("init rejects without requesting SSO if the session request fails", async () => {
  await using _ctHandle = componentTesting()

  const { fetchStub, requests } = fakeFetch({ "GET /api/auth/me": forbidden })
  using _fetch = fetchStub

  await assertRejects(() => init(), HTTPError, "403")
  assertEquals(requests, ["GET /api/auth/me"])
})

Deno.test("init rejects if SSO authentication fails", async () => {
  await using _ctHandle = componentTesting()

  using _fetch = fakeFetch({
    "GET /api/auth/me": unauthorized,
    "GET /api/auth/sso": unauthorized,
  }).fetchStub

  await assertRejects(() => init(), HTTPError, "401")
})

Deno.test("init rejects and logs the issues if the user is invalid", async () => {
  await using _ctHandle = componentTesting()

  using _fetch = fakeFetch({ "GET /api/auth/me": () => Response.json(invalidUser) }).fetchStub
  using consoleError = stub(console, "error")

  await assertRejects(() => init(), SchemaValidationError)
  assertSpyCalls(consoleError, 1)
})

Deno.test("loginWithBadge sends the UID, returns the user and re-enables SSO", async () => {
  await using _ctHandle = componentTesting()

  let body: unknown
  using _fetch = fakeFetch({
    "POST /api/auth/badge": async (request) => {
      body = await request.json()
      return Response.json(badgeUser)
    },
  }).fetchStub
  sessionStorage.setItem("no-sso", "1")

  assertEquals(await loginWithBadge("04A1B2C3"), badgeUser)
  assertEquals(body, { uid: "04A1B2C3" })
  assertEquals(sessionStorage.getItem("no-sso"), null)
})

Deno.test("loginWithBadge rejects and keeps SSO disabled on failure", async () => {
  await using _ctHandle = componentTesting()

  using _fetch = fakeFetch({ "POST /api/auth/badge": forbidden }).fetchStub
  sessionStorage.setItem("no-sso", "1")

  await assertRejects(() => loginWithBadge("04A1B2C3"), HTTPError, "403")
  assertEquals(sessionStorage.getItem("no-sso"), "1")
})

Deno.test("loginWithBadge rejects and logs the issues if the user is invalid", async () => {
  await using _ctHandle = componentTesting()

  using _fetch = fakeFetch({ "POST /api/auth/badge": () => Response.json(invalidUser) }).fetchStub
  using consoleError = stub(console, "error")
  sessionStorage.setItem("no-sso", "1")

  await assertRejects(() => loginWithBadge("04A1B2C3"), SchemaValidationError)
  assertSpyCalls(consoleError, 1)
  assertEquals(sessionStorage.getItem("no-sso"), "1")
})

Deno.test("logout ends the session and disables SSO", async () => {
  await using _ctHandle = componentTesting()

  const { fetchStub, requests } = fakeFetch({
    "POST /api/auth/logout": () => new Response(null, { status: 204 }),
  })
  using _fetch = fetchStub

  await logout()

  assertEquals(requests, ["POST /api/auth/logout"])
  assertEquals(sessionStorage.getItem("no-sso"), "1")
})

Deno.test("logout rejects and keeps SSO enabled on failure", async () => {
  await using _ctHandle = componentTesting()

  using _fetch = fakeFetch({ "POST /api/auth/logout": forbidden }).fetchStub

  await assertRejects(() => logout(), HTTPError, "403")
  assertEquals(sessionStorage.getItem("no-sso"), null)
})

Deno.test("enableSso allows init to authenticate with SSO again", async () => {
  await using _ctHandle = componentTesting()

  using _fetch = fakeFetch({
    "GET /api/auth/me": unauthorized,
    "GET /api/auth/sso": () => Response.json(ssoUser),
    "POST /api/auth/logout": () => new Response(null, { status: 204 }),
  }).fetchStub
  await logout()
  assertEquals(await init(), null)

  enableSso()

  assertEquals(sessionStorage.getItem("no-sso"), null)
  assertEquals(await init(), ssoUser)
})
