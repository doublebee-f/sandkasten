// Untere Tab-Navigation der mobilen Oberflaeche.
//
// Quelle: original-source/myversion_app_firmware/sandtisch_projekt/_2_Software/_2_Frontend/src/lib/components/BottomNavigation.svelte
// Uebernommen: Tabs, feste Leiste am unteren Rand, aktiver Tab in der
// Akzentfarbe, Icons als einfache Symbole.
// Angepasst: React statt Svelte, deutsche Beschriftungen. Das Prototyptesting
// liegt als Modal hinter einem Button in den Einstellungen und hat deshalb
// keinen eigenen Tab mehr.

export type Tab = 'patterns' | 'control' | 'settings'

interface BottomNavigationProps {
  activeTab: Tab
  onTabChange: (tab: Tab) => void
}

const ITEMS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'patterns', label: 'Muster', icon: '✦' },
  { id: 'control', label: 'Steuerung', icon: '⌾' },
  { id: 'settings', label: 'Einstellungen', icon: '⚙' },
]

export function BottomNavigation({ activeTab, onTabChange }: BottomNavigationProps) {
  return (
    <nav className="tab-bar" aria-label="Hauptnavigation">
      <div className="tab-bar__inner">
        {ITEMS.map((item) => {
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              className={`tab-button${active ? ' tab-button--active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => onTabChange(item.id)}
            >
              <span className="tab-button__icon" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
