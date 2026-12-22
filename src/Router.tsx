import { lazy, Suspense } from 'react'
import App from './App'

const Admin = lazy(() => import('./Admin'))
const Page = window.location.pathname.replace(/\/$/, '') === '/admin' ? Admin : App

export default function Router() {
  return <Suspense fallback={<div className="admin-loading">Loading…</div>}><Page /></Suspense>
}
