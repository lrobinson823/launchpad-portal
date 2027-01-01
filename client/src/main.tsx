import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Navigate, createBrowserRouter, Link, RouterProvider, useParams } from 'react-router-dom'
import { Layout } from './components/layout'
import './index.css'
import { queryClient } from './lib/api'
import { PortalPage } from './pages/portal'
import { StaffClientsPage } from './pages/staff-clients'
import { StaffHubspotPage } from './pages/staff-hubspot'
import { StaffInboxPage } from './pages/staff-inbox'
import { StaffProjectPage } from './pages/staff-project'
import { StaffStepsPage } from './pages/staff-steps'
import { StartPage } from './pages/start'

/** Remounts per client, so open forms and typed messages never carry over to another one. */
function PerClient({ page: Page }: { page: () => React.ReactNode }) {
  return <Page key={useParams().id} />
}

const router = createBrowserRouter([
  { path: '/', element: <StartPage /> },
  { path: '/about', element: <Navigate to="/" replace /> },
  {
    element: <Layout />,
    children: [
      { path: '/portal/:id', element: <PerClient page={PortalPage} /> },
      { path: '/staff', element: <StaffClientsPage /> },
      { path: '/staff/projects/:id', element: <PerClient page={StaffProjectPage} /> },
      { path: '/staff/messages', element: <StaffInboxPage /> },
      { path: '/staff/steps', element: <StaffStepsPage /> },
      { path: '/staff/hubspot', element: <StaffHubspotPage /> },
      { path: '*', element: <p className="mx-auto max-w-6xl px-4 py-16">That page does not exist. <Link className="link" to="/">Go to the start page</Link></p> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
