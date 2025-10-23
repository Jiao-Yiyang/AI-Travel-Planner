import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { createPortal } from 'react-dom'

interface AuthModalProps {
  onClose: () => void
}

type Mode = 'signin' | 'signup'

export default function AuthModal({ onClose }: AuthModalProps) {
  const { signIn, signUp, signInAsGuest, supabaseConfig } = useApp()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const supabaseReady = useMemo(() => Boolean(supabaseConfig), [supabaseConfig])

  useEffect(() => {
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = originalOverflow
    }
  }, [])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setMessage(null)

    if (!supabaseReady) {
      setMessage('请先在“配置”页面填写 Supabase 信息，或直接选择游客模式。')
      return
    }

    if (!email || !password) {
      setMessage('请填写邮箱和密码。')
      return
    }

    if (mode === 'signup' && password !== confirmPassword) {
      setMessage('两次输入的密码不一致。')
      return
    }

    setLoading(true)

    try {
      if (mode === 'signin') {
        await signIn(email, password)
        onClose()
      } else {
        const result = await signUp(email, password)
        if (result.needsVerification) {
          setMessage('注册成功，请前往邮箱完成验证后再登录。')
        } else {
          onClose()
        }
      }
    } catch (error) {
      const display = error instanceof Error ? error.message : '操作失败，请稍后再试。'
      setMessage(display)
    } finally {
      setLoading(false)
    }
  }

  const handleGuest = () => {
    signInAsGuest()
    onClose()
  }

  return createPortal(
    <div className="auth-modal" role="dialog" aria-modal="true">
      <div className="auth-modal__backdrop" onClick={onClose} aria-hidden="true" />
      <article
        className="auth-modal__dialog card"
        role="document"
        style={{ maxWidth: 'min(420px, 92vw)', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}
      >
        <header className="card__header" style={{ paddingBottom: 0 }}>
          <div>
            <p className="card__eyebrow">账户中心</p>
            <h2 className="card__title">{mode === 'signin' ? '登录 Voyager Studio' : '创建新账户'}</h2>
          </div>
          <button type="button" className="btn ghost" onClick={onClose} aria-label="关闭登录窗口">
            ✕
          </button>
        </header>

        <nav className="auth-modal__tabs" role="tablist" style={{ display: 'flex', gap: '0.5rem', padding: '0 1.5rem' }}>
          <button
            type="button"
            className={`pill ${mode === 'signin' ? 'pill--accent' : ''}`}
            onClick={() => setMode('signin')}
            role="tab"
            aria-selected={mode === 'signin'}
          >
            登录
          </button>
          <button
            type="button"
            className={`pill ${mode === 'signup' ? 'pill--accent' : ''}`}
            onClick={() => setMode('signup')}
            role="tab"
            aria-selected={mode === 'signup'}
          >
            注册
          </button>
        </nav>

        <div style={{ overflowY: 'auto', padding: '1.5rem', flex: '1 1 auto' }}>
          <p className="muted" style={{ margin: '0 0 0.75rem', fontSize: '13px' }}>
            新用户请选择“注册”标签创建账户；已有账号保持在“登录”标签即可直接登录，也可随时使用游客模式体验。
          </p>
          <form className="auth-modal__body" onSubmit={handleSubmit} style={{ display: 'grid', gap: '1rem' }}>
            {!supabaseReady && (
              <p className="muted">未配置 Supabase，暂无法用账号登录。可前往配置页面填写信息，或直接选择游客模式体验。</p>
            )}

            <label>
              <span>邮箱</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>

            <label>
              <span>密码</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="不少于 6 位"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                required
                minLength={6}
              />
            </label>

            {mode === 'signup' && (
              <label>
                <span>确认密码</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="再次输入密码"
                  autoComplete="new-password"
                  required
                  minLength={6}
                />
              </label>
            )}

            {message && <p className="form-error auth-modal__message">{message}</p>}

            <div className="auth-modal__actions" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn ghost" onClick={onClose} disabled={loading}>
                取消
              </button>
              <button type="button" className="btn ghost" onClick={handleGuest} disabled={loading}>
                游客模式
              </button>
              <button type="submit" className="btn" disabled={loading || !supabaseReady}>
                {loading ? '处理中…' : mode === 'signin' ? '登录' : '注册'}
              </button>
            </div>
          </form>
        </div>
      </article>
    </div>,
    document.body
  )
}
