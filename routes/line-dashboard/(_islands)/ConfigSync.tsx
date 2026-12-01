import { type Signal, signal } from "@preact/signals"
import { SchemaValidationError } from "ky"
import { useEffect } from "preact/hooks"
import * as z from "zod"

import { poll, pollingHttp } from "@/utils/polling.ts"

export interface DashboardConfig {
  title: Signal<string>
  targetCycleTime: Signal<number>
  targetEfficiency: Signal<number>
}

export function createDashboardConfig(): DashboardConfig {
  return {
    title: signal("⏳"),
    targetCycleTime: signal(1),
    targetEfficiency: signal(1),
  }
}

const configKeys = Object.keys(createDashboardConfig()) as (keyof DashboardConfig)[]

const configSchema = z.compile(
  z.object({
    title: z.string(),
    targetCycleTime: z.number().positive(),
    targetEfficiency: z.number().positive(),
  }),
)

interface ConfigSyncProps {
  /** The URL of the API to fetch for data. */
  apiUrl: string
  /** The interval in milliseconds at which the config should be re-fetched. */
  refreshMillis: number
  /** The configuration object of reactive values. */
  config: DashboardConfig
  /** The error text to be displayed, if any. */
  errorText: Signal<string>
}

/**
 * Manages querying the configuration API for the dashboard.
 *
 * If an error occurs, renders an alert.
 */
export function ConfigSync(props: ConfigSyncProps) {
  useEffect(() =>
    poll(async (signal) => {
      try {
        const config = await pollingHttp.get(props.apiUrl, { signal }).json(configSchema)
        for (const k of configKeys) {
          props.config[k].value = config[k]
        }
        props.errorText.value = ""
      } catch (err) {
        if (err instanceof SchemaValidationError) {
          // deno-lint-ignore no-console -- console is used by purpose
          console.error(z.prettifyError(err))
          props.errorText.value = "Configuration format error (see console)"
        } else {
          props.errorText.value = err instanceof Error ? err.message : String(err)
        }
      }
    }, props.refreshMillis), [])

  return null
}
