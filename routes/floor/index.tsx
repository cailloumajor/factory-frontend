import { getCookies } from "@std/http"
import * as posix from "@std/path/posix"

import { define } from "@/utils/state.ts"

export const handler = define.handlers({
  GET(ctx) {
    const subpath = getCookies(ctx.req.headers)["floor-subpath"]
    const target = posix.join(ctx.url.pathname, subpath || "home")

    return ctx.redirect(target)
  },
})
