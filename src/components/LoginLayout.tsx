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
        <img src="/kennix-banner.jpg" alt="KENNIX" className="login-banner"/>
        <p className="login-portal">{portal}</p>
        <h1 id="login-title" className="login-title">{title}</h1>
        <p className="login-subtitle">{subtitle}</p>
        <div className="login-body">{children}</div>
      </section>
      <p className="login-footer"><strong>KENNIX Real Estate</strong> · Connecting People, Creating Places Together.<br/>{note}</p>
    </div>
  </main>
}
