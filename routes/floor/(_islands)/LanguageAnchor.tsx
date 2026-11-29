import { Flag, type FlagName } from "@tabler/flags-preact"
import type { HTMLAttributes } from "preact"

interface LanguageAnchorProps extends HTMLAttributes<HTMLAnchorElement> {
  /** The language code to set, or null to reset the language code. */
  langCode: string | null
  flagName: FlagName
  langName: string | undefined
}

/** An anchor setting or resetting the language cookie on click. To be included in language selection menu. */
export function LanguageAnchor(props: LanguageAnchorProps) {
  const onClick = () => {
    if (props.langCode == null) {
      cookieStore.delete("i18next").catch((err) => {
        // deno-lint-ignore no-console -- console is used by purpose
        console.error("Failed to reset language cookie:", err)
      })
    } else {
      cookieStore.set({
        name: "i18next",
        value: props.langCode,
        expires: Date.now() + 365 * 24 * 60 * 60 * 1000, // One year
      }).catch((err) => {
        // deno-lint-ignore no-console -- console is used by purpose
        console.error("Failed to set language cookie:", err)
      })
    }
    location.reload()
  }

  return (
    <a onClick={onClick}>
      <Flag name={props.flagName} />
      {props.langName}
    </a>
  )
}
