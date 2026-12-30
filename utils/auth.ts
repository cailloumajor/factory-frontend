import ky, { isHTTPError, SchemaValidationError } from "ky"
import * as z from "zod"

const userSchema = z.object({
  name: z.string(),
  roles: z.array(z.string()),
  method: z.union([z.literal("sso"), z.literal("badge")]),
})

/** Represents a logged user */
export type User = z.infer<typeof userSchema>

const authApi = ky.create({ baseUrl: "/api/auth/" })

/** Request the current user, returning null if not authenticated. */
async function me(): Promise<User | null> {
  try {
    return await authApi.get("me").json(userSchema)
  } catch (err) {
    if (isHTTPError(err) && err.response.status === 401) {
      return null
    }
    throw err
  }
}

/** Logs schema validation details, which are not part of the error message. */
function logSchemaIssues(err: unknown) {
  if (err instanceof SchemaValidationError) {
    // deno-lint-ignore no-console -- console is used by purpose
    console.error(err.issues)
  }
}

/**
 * Get the current user or authenticate with SSO.
 *
 * Returns null if not authenticated and SSO is disabled. Errors are rethrown.
 */
export async function init(): Promise<User | null> {
  try {
    const currentUser = await me()
    if (currentUser) {
      return currentUser
    }

    if (sessionStorage.getItem("no-sso")) {
      return null
    }

    return await authApi.get("sso").json(userSchema)
  } catch (err) {
    logSchemaIssues(err)
    throw err
  }
}

/** Authenticate with user badge, returning the logged user. Errors are rethrown. */
export async function loginWithBadge(uid: string): Promise<User> {
  try {
    const badgeUser = await authApi.post("badge", { json: { uid } }).json(userSchema)
    enableSso()
    return badgeUser
  } catch (err) {
    logSchemaIssues(err)
    throw err
  }
}

/** Logout and disable automatic SSO authentication for the session. */
export async function logout() {
  await authApi.post("logout")
  sessionStorage.setItem("no-sso", "1")
}

/** Enable automatic SSO authentication. */
export function enableSso() {
  sessionStorage.removeItem("no-sso")
}
