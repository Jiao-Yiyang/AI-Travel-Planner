import { useMemo, useState } from 'react'
import type { FC } from 'react'
import { useApp } from '../context/AppContext'
import { useTheme } from '../context/ThemeContext'
import AuthModal from './AuthModal'

interface HeaderProps {
  view: 'planner' | 'manage' | 'config'
  onNavigate: (next: 'planner' | 'manage' | 'config') => void
}

const Header: FC<HeaderProps> = ({ view, onNavigate }) => {
  const { savedPlans, isLoading, plan, currentUser, authLoading, signOut } = useApp()
  const { theme, toggleTheme } = useTheme()
  const [showAuth, setShowAuth] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)

  const statusText = useMemo(() => {
    if (isLoading) return '正在生成行程…'
    if (plan) return '已生成最新行程'
    return '等待你的旅行灵感'
  }, [isLoading, plan])

  const displayName = useMemo(() => {
    if (!currentUser) return ''
    return (currentUser.user_metadata?.full_name as string | undefined) || currentUser.email || '已登录用户'
  }, [currentUser])

  const handleLogout = async () => {
    setSignOutError(null)
    try {
      await signOut()
    } catch (error) {
      const message = error instanceof Error ? error.message : '退出登录失败，请稍后再试。'
      setSignOutError(message)
    }
  }

  return (
    <header className="app-header">
      <div className="app-header__brand">
        <span className="app-header__logo" />
        <div>
          <p className="app-header__subtitle">AI 智能行程规划工作室</p>
          <h1 className="app-header__title">Voyager Studio</h1>
        </div>
      </div>

      <nav className="header-nav" aria-label="页面切换">
        <button
          type="button"
          className={`pill ${view === 'planner' ? 'pill--accent' : ''}`}
          onClick={() => onNavigate('planner')}
        >
          规划
        </button>
        <button
          type="button"
          className={`pill ${view === 'manage' ? 'pill--accent' : ''}`}
          onClick={() => onNavigate('manage')}
        >
          已保存计划
        </button>
        <button
          type="button"
          className={`pill ${view === 'config' ? 'pill--accent' : ''}`}
          onClick={() => onNavigate('config')}
        >
          配置
        </button>
      </nav>

      <div className="app-header__actions">
        <button
          className="btn ghost theme-toggle"
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
        >
          {theme === 'dark' ? '浅色模式' : '深色模式'}
        </button>
        <div className="status-pill">
          <span className={`status-dot ${isLoading ? 'is-active' : ''}`} />
          {statusText}
        </div>
        <div className="status-pill muted">已收藏 {savedPlans.length} 个计划</div>
        <div className="user-menu">
          {authLoading ? (
            <span className="user-menu__name">账户同步中…</span>
          ) : currentUser ? (
            <>
              <span className="user-menu__name">{displayName}</span>
              <button className="btn ghost" type="button" onClick={handleLogout}>
                退出
              </button>
            </>
          ) : (
          <button className="btn" type="button" onClick={() => setShowAuth(true)}>
            登录 / 注册
          </button>
          )}
        </div>
        {signOutError && <span className="status-pill muted">{signOutError}</span>}
      </div>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </header>
  )
}

export default Header
