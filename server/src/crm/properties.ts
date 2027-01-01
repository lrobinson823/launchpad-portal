// The custom ticket properties the portal uses. Kept under 10 so it fits a free HubSpot account.
const statusOptions = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'in_review', label: 'Ready for review' },
  { value: 'complete', label: 'Complete' },
]

export const TICKET_PROPERTIES = [
  {
    name: 'lp_services', label: 'Launchpad services', type: 'enumeration', fieldType: 'checkbox',
    options: [
      { value: 'website', label: 'Website' },
      { value: 'software', label: 'Custom software' },
      { value: 'automation', label: 'Integrations & automations' },
    ],
  },
  { name: 'lp_design_status', label: 'Website design status', type: 'enumeration', fieldType: 'select', options: statusOptions },
  { name: 'lp_build_status', label: 'Software build status', type: 'enumeration', fieldType: 'select', options: statusOptions },
  { name: 'lp_automation_status', label: 'Automation build status', type: 'enumeration', fieldType: 'select', options: statusOptions },
  { name: 'lp_progress', label: 'Onboarding progress (%)', type: 'number', fieldType: 'number' },
  { name: 'lp_last_step', label: 'Last step completed', type: 'string', fieldType: 'text' },
  { name: 'lp_target_launch', label: 'Target launch date', type: 'date', fieldType: 'date' },
  { name: 'lp_portal_url', label: 'Client portal link', type: 'string', fieldType: 'text' },
]

export const PROPERTY_NAMES = TICKET_PROPERTIES.map((p) => p.name)
export const STATUS_PROPERTIES = ['lp_design_status', 'lp_build_status', 'lp_automation_status'] as const
