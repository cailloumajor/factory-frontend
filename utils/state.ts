import { createDefine } from "fresh"
import type { i18n as I18n, TFunction } from "i18next"

import type { AppConfig } from "./config.ts"

// TODO: Replace this interface with the upstream FreshI18nState type once it is released.
// https://github.com/i18next/i18next-http-middleware/pull/150
interface FreshI18nState {
  t: TFunction
  i18n: I18n
  language: string | undefined
  lng: string | undefined
  locale: string | undefined
  languages: string[]
}

export interface State extends FreshI18nState {
  appConfig: AppConfig
}

export const define = createDefine<State>()
