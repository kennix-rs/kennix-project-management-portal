import type { ReactNode } from 'react'

/** Full-page sign-in: the KENNIX logo, the portal's name and the form on a card over a KENNIX project photo. */
export function LoginLayout({ portal, title, subtitle, note = 'KENNIX internal system · Authorised team members only', children }: {
  portal: string
  title: string
  subtitle: ReactNode
  note?: string
  children: ReactNode
}) {
  return <main className="login-page">
    <div className="login-shell">
      <section className="login-card" aria-labelledby="login-title">
        <img src="/kennix-logo.png" alt="KENNIX Real Estate" className="login-logo"/>
        <p className="login-portal">{portal}</p>
        <h1 id="login-title" className="login-title">{title}</h1>
        <p className="login-subtitle">{subtitle}</p>
        <div className="login-body">{children}</div>
      </section>
      <p className="login-footer"><strong>KENNIX Real Estate</strong> · Connecting People, Creating Places Together.<br/>{note}</p>
    </div>
  </main>
}

export interface PreviewAccount { key: string; name: string; detail: string; choose: () => void }

/** The preview sign-ins, picked with one click (only shown where the portal offers them). */
export function PreviewAccounts({ label = 'Preview accounts', accounts, hint }: { label?: string; accounts: PreviewAccount[]; hint?: ReactNode }) {
  if (accounts.length === 0) return null
  return <div>
    <p className="login-divider">{label}</p>
    <div className="login-accounts">{accounts.map(account => <button key={account.key} type="button" className="login-account" onClick={account.choose}><strong>{account.name}</strong><span>{account.detail}</span></button>)}</div>
    {hint && <p className="login-hint">{hint}</p>}
  </div>
}
