import { createDefine } from "fresh"
import type { FreshI18nState } from "i18next-http-middleware/esm"

import type { AppConfig } from "./config.ts"

export interface State extends FreshI18nState {
  appConfig: AppConfig
}

export const define = createDefine<State>()
