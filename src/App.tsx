import { useState } from 'react'
import Header from './components/Header'
import PlannerPanel from './components/PlannerPanel'
import ConfigPage from './components/ConfigPage'
import ManagePlansPage from './components/ManagePlansPage'
import { AppProvider } from './context/AppContext'
import { ThemeProvider } from './context/ThemeContext'

type ViewKey = 'planner' | 'manage' | 'config'

export default function App() {
  const [view, setView] = useState<ViewKey>('planner')

  return (
    <ThemeProvider>
      <AppProvider>
        <div className="app-shell">
          <Header
            view={view}
            onNavigate={setView}
          />

          {view === 'planner' && <PlannerPanel />}

          {view === 'manage' && <ManagePlansPage />}

          {view === 'config' && <ConfigPage />}
        </div>
      </AppProvider>
    </ThemeProvider>
  )
}
