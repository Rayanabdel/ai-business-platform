import { useEffect, useState } from 'react'
import { supabase, configured } from './supabase.js'

const INVITE_KEY = 'pending_invite'
const getInviteFromUrl = () => new URLSearchParams(window.location.search).get('invite')
const saveInvite = (t) => { try { localStorage.setItem(INVITE_KEY, t) } catch { /* ignore */ } }
const loadInvite = () => { try { return localStorage.getItem(INVITE_KEY) } catch { return null } }
const clearInvite = () => {
  try { localStorage.removeItem(INVITE_KEY) } catch { /* ignore */ }
  window.history.replaceState({}, '', window.location.pathname)
}

function Marketing({ onStart }) {
  return (
    <main className="wrap">
      <header className="top">
        <strong className="brand">Ai Business Platform</strong>
        <button className="btn" onClick={onStart}>Sign in</button>
      </header>
      <section className="hero">
        <h1>Win back the customers your business is quietly losing.</h1>
        <p>See who is drifting away, understand why, and send the right message before they leave for good.</p>
        <button className="btn primary" onClick={onStart}>Register your business</button>
      </section>
    </main>
  )
}

function Auth({ onBack, invited }) {
  const [mode, setMode] = useState(invited ? 'up' : 'in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')

  async function submit(e) {
    e.preventDefault()
    setMsg('')
    if (!configured) return setMsg('Supabase is not set up. Add your URL and anon key to .env.')
    const { error } = mode === 'in'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password })
    setMsg(error ? error.message : mode === 'up' ? 'Check your email to confirm your account, then sign in.' : '')
  }

  return (
    <main className="wrap narrow">
      <button className="link" onClick={onBack}>Back</button>
      {invited && <p className="note">You were invited to join a business. Sign in or register with the email that received the invite.</p>}
      <h2>{mode === 'in' ? 'Sign in' : 'Create your account'}</h2>
      <form onSubmit={submit} className="stack">
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="btn primary">{mode === 'in' ? 'Sign in' : 'Create account'}</button>
      </form>
      {msg && <p className="note">{msg}</p>}
      <button className="link" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
        {mode === 'in' ? 'Need an account? Register' : 'Have an account? Sign in'}
      </button>
    </main>
  )
}

function CreateBusiness({ user, onCreated }) {
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setMsg('')
    const { error } = await supabase.from('businesses').insert({ name: name.trim(), created_by: user.id }).select().single()
    setBusy(false)
    if (error) setMsg(error.message); else onCreated()
  }

  return (
    <main className="wrap narrow">
      <h2>Create your business</h2>
      <p className="muted">This creates your private workspace. You become its owner.</p>
      <form onSubmit={submit} className="stack">
        <label>Business name<input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create business'}</button>
      </form>
      {msg && <p className="note">{msg}</p>}
      <button className="link" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </main>
  )
}

function Team({ business }) {
  const [roles, setRoles] = useState([])
  const [members, setMembers] = useState([])
  const [invites, setInvites] = useState([])
  const [email, setEmail] = useState('')
  const [roleId, setRoleId] = useState('')
  const [link, setLink] = useState('')
  const [msg, setMsg] = useState('')

  async function load() {
    const [r, m, i] = await Promise.all([
      supabase.from('business_roles').select('id,name').eq('business_id', business.id).neq('name', 'Owner').order('name'),
      supabase.from('business_memberships').select('id,user_id,role').eq('business_id', business.id),
      supabase.from('business_invitations').select('id,email,status,expires_at').eq('business_id', business.id).eq('status', 'pending'),
    ])
    setRoles(r.data ?? []); setMembers(m.data ?? []); setInvites(i.data ?? [])
    if (r.data?.length && !roleId) setRoleId(r.data[0].id)
  }
  useEffect(() => { load() }, [business.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function invite(e) {
    e.preventDefault(); setMsg(''); setLink('')
    const { data, error } = await supabase.rpc('create_business_invitation', {
      target_business_id: business.id, invitee_email: email, target_role_id: roleId,
    })
    if (error) return setMsg(error.message)
    setLink(`${window.location.origin}/?invite=${data}`)
    setEmail(''); load()
  }

  async function revoke(id) {
    const { error } = await supabase.rpc('revoke_business_invitation', { target_invitation_id: id })
    if (error) setMsg(error.message); else load()
  }

  return (
    <div className="stack">
      <h3>Invite a team member</h3>
      <form onSubmit={invite} className="stack">
        <label>Their email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Role
          <select value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <button className="btn primary">Create invite link</button>
      </form>
      {msg && <p className="note">{msg}</p>}
      {link && (
        <div className="card">
          <p><strong>Send this link to them.</strong> It works once, for that email only, and expires in 7 days. It is shown only now.</p>
          <input readOnly value={link} onFocus={(e) => e.target.select()} />
        </div>
      )}
      <h3>Members ({members.length})</h3>
      {members.map((m) => (
        <div key={m.id} className="card">{m.user_id === business.me ? 'You' : 'Team member'} · {m.role}</div>
      ))}
      <h3>Pending invites ({invites.length})</h3>
      {invites.map((i) => (
        <div key={i.id} className="card row">
          <span>{i.email}</span>
          <button className="link" onClick={() => revoke(i.id)}>Revoke</button>
        </div>
      ))}
    </div>
  )
}

const TABS = ['Overview', 'Customers', 'Insights', 'Recovery', 'Team', 'Billing']

function Dashboard({ user, business }) {
  const [tab, setTab] = useState('Overview')
  const b = { ...business, me: user.id }
  return (
    <div className="app">
      <nav className="nav">
        <strong className="brand">{business.name}</strong>
        {TABS.map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}
        <button onClick={() => supabase.auth.signOut()}>Sign out</button>
      </nav>
      <section className="content">
        <h2>{tab}</h2>
        <p className="muted">Signed in as {user.email}</p>
        {tab === 'Team' ? <Team business={b} />
          : tab === 'Overview' ? <p>Your workspace is ready. Customers come next.</p>
          : <p>{tab} is not built yet.</p>}
      </section>
    </div>
  )
}

function Workspace({ user }) {
  const [state, setState] = useState({ loading: true, business: null, note: '' })

  async function load(note = '') {
    const { data, error } = await supabase.from('businesses').select('id,name').order('created_at').limit(1)
    if (error) setState({ loading: false, business: null, note: error.message })
    else setState({ loading: false, business: data[0] ?? null, note })
  }

  useEffect(() => {
    (async () => {
      const token = getInviteFromUrl() || loadInvite()
      let note = ''
      if (token) {
        const { error } = await supabase.rpc('accept_business_invitation', { invite_token: token })
        note = error ? 'Invite could not be accepted: ' + error.message : 'Invite accepted.'
        clearInvite()
      }
      load(note)
    })()
  }, [user.id])

  if (state.loading) return <p className="wrap">Loading…</p>
  if (!state.business) return (
    <>
      {state.note && <p className="wrap note">{state.note}</p>}
      <CreateBusiness user={user} onCreated={() => load()} />
    </>
  )
  return <Dashboard user={user} business={state.business} />
}

export default function App() {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(!configured)
  const [screen, setScreen] = useState(getInviteFromUrl() ? 'auth' : 'home')

  useEffect(() => {
    const t = getInviteFromUrl()
    if (t) saveInvite(t)
    if (!configured) return
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!ready) return <p className="wrap">Loading…</p>
  if (user) return <Workspace user={user} />
  return screen === 'auth'
    ? <Auth onBack={() => setScreen('home')} invited={Boolean(loadInvite())} />
    : <Marketing onStart={() => setScreen('auth')} />
}
