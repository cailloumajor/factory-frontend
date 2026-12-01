import { mdiChevronDown, mdiDataMatrixScan, mdiHome, mdiMenuClose, mdiMenuOpen } from "@mdi/js"
import { signal } from "@preact/signals"
import { getCookies } from "@std/http/cookie"
import { Flag, type FlagName } from "@tabler/flags-preact"

import { Icon } from "@/components/Icon.tsx"
import type { User as AuthUser } from "@/utils/auth.ts"
import { type Language, supportedLanguages } from "@/utils/i18n.ts"
import { define } from "@/utils/state.ts"

import { Alert } from "@/islands/Alert.tsx"
import { Clock } from "./(_islands)/Clock.tsx"
import { LanguageAnchor } from "./(_islands)/LanguageAnchor.tsx"
import { ScanListener } from "./(_islands)/ScanListener.tsx"
import { SideBarToggle } from "./(_islands)/SideBarToggle.tsx"
import { User } from "./(_islands)/User.tsx"

const flagByLanguage = {
  en: "gb",
  fr: "fr",
} satisfies Record<Language, FlagName>

/** An element of the sidebar menu. */
type MenuElement = {
  /** SVG path of the icon */
  iconSvg: string
  /** Name displayed in the menu */
  name: string
  /** Path to use as link target */
  path: string
}

export default define.layout(({ Component, req, state }) => {
  const drawerOpen = getCookies(req.headers)["floor-drawer"] === "open"

  // Side menu elements.
  const menuElements: MenuElement[] = [
    {
      iconSvg: mdiHome,
      name: state.t(($) => $.floorMenu.home),
      path: "/floor/home",
    },
    {
      iconSvg: mdiDataMatrixScan,
      name: state.t(($) => $.floorMenu.traceability),
      path: "/floor/traceability",
    },
  ]

  // Authentication state, created per request to avoid sharing it between users.
  const user = signal<AuthUser | null>(null)
  const authError = signal("")

  const langName = new Intl.DisplayNames(state.language, { type: "language", fallback: "code" })
  const currentLang = supportedLanguages.find((lang) => lang === state.language)
  const currentLangFlagName = currentLang !== undefined ? flagByLanguage[currentLang] : "unknown"

  const scanError = signal("")

  return (
    <div class="drawer drawer-open group/drawer">
      <SideBarToggle id="app-drawer" class="drawer-toggle" checked={drawerOpen} />

      <div class="drawer-content flex flex-col min-h-screen">
        <header class="navbar gap-3 bg-linear-45 from-primary to-secondary min-h-0">
          <label
            for="app-drawer"
            aria-label="toggle sidebar"
            class="btn btn-sm btn-square btn-primary btn-ghost text-white"
          >
            <Icon
              class="size-7 group-has-[>.drawer-toggle:checked]/drawer:hidden"
              iconSvg={mdiMenuClose}
            />
            <Icon
              class="hidden size-7 group-has-[>.drawer-toggle:checked]/drawer:block"
              iconSvg={mdiMenuOpen}
            />
          </label>
          <a href="/" class="navbar-start">
            <img src="/logo.svg" width="29" height="33" />
            <span class="font-brand text-white text-3xl leading-none font-bold ml-2">
              {state.appConfig.productName}
            </span>
          </a>
          <div class="navbar-end gap-2">
            {/* User authentication */}
            <User
              waitBadgeText={state.t(($) => $.waitBadge)}
              logoutText={state.t(($) => $.logout)}
              ssoConnectText={state.t(($) => $.ssoConnect)}
              errorText={authError}
              user={user}
              class="text-white btn-secondary"
            />
            {/* Language selector */}
            <div class="dropdown dropdown-end">
              <div
                tabindex={0}
                role="button"
                aria-label={state.t(($) => $.changeLang, { currentLang: state.language })}
                class="btn btn-sm btn-secondary btn-ghost text-white px-1"
              >
                <Flag name={currentLangFlagName} />
                <Icon iconSvg={mdiChevronDown} class="size-4" />
              </div>
              <ul
                tabindex={-1}
                class="dropdown-content menu bg-base-200 rounded-box shadow-md mt-1"
              >
                {supportedLanguages.filter((lang) => lang !== state.language).map((lang) => (
                  <li key={lang}>
                    <LanguageAnchor
                      langCode={lang}
                      flagName={flagByLanguage[lang]}
                      langName={langName.of(lang)}
                    />
                  </li>
                ))}
                <li key="automatic">
                  <LanguageAnchor
                    langCode={null}
                    flagName="unknown"
                    langName={state.t(($) => $.auto)}
                  />
                </li>
              </ul>
            </div>
            <img src="/logo-company.png" width="57" height="33" />
          </div>
        </header>

        <main class="grow">
          <Component />

          <div class="toast bottom-10">
            <Alert context="Authentication" errorText={authError} autoHideMillis={4000} />
            <Alert context="Code scanning" errorText={scanError} />
          </div>
        </main>

        <footer class="footer footer-horizontal bg-base-300 shadow-md items-center px-1">
          <ScanListener
            scanErrorText={scanError}
            authErrorText={authError}
            user={user}
            class="size-5"
          />
          <Clock class="justify-self-end text-base" refreshMillis={5000} />
        </footer>
      </div>

      <div class="drawer-side is-drawer-close:overflow-visible">
        <ul class="menu menu-lg floor-menu bg-base-200 min-h-full gap-1 font-medium is-drawer-open:w-60">
          {menuElements.map((el) => (
            <li key={el.path}>
              <a
                href={el.path}
                aria-label={el.name}
                class="is-drawer-close:px-2 is-drawer-close:tooltip is-drawer-close:tooltip-right"
                data-tip={el.name}
              >
                <Icon class="size-7" iconSvg={el.iconSvg} />
                <span class="is-drawer-close:hidden">{el.name}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
})
