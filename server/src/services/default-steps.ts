import type { Service, StepKind } from '@prisma/client'
import type { Field } from './fields'

interface DefaultStep {
  key: string
  service: Service
  kind: StepKind
  title: string
  description: string
  fields?: Field[]
  dependsOn?: string[]
  hubspotProperty?: string
}

const f = (key: string, label: string, type: Field['type'], extra: Partial<Field> = {}): Field => ({ key, label, type, required: true, ...extra })
const optional = { required: false }

export const DEFAULT_STEPS: DefaultStep[] = [
  {
    key: 'kickoff', service: 'general', kind: 'form', title: 'Tell us about your project',
    description: 'The basics we need before the kickoff call. It takes about five minutes.',
    fields: [
      f('business_summary', 'What does your business do?', 'textarea'),
      f('goal', 'What should this project change for you?', 'textarea', { help: 'For example: fewer hours spent on invoices, or more bookings from the website.' }),
      f('audience', 'Who will use what we build?', 'multiselect', { options: ['Our customers', 'Our staff', 'Partners or vendors'] }),
      f('current_site', 'Current website', 'url', { ...optional, help: 'Skip this if you do not have one.' }),
      f('phone', 'Best phone number for you', 'text', optional),
      f('target_launch', 'When would you like to launch?', 'date'),
      f('fixed_deadline', 'Is that date fixed?', 'select', { options: ['Yes, it cannot move', 'No, it is a goal'] }),
      f('deadline_reason', 'What is the date tied to?', 'text', { showIf: { field: 'fixed_deadline', equals: 'Yes, it cannot move' } }),
    ],
  },
  {
    key: 'team', service: 'general', kind: 'form', title: 'Choose who we work with',
    description: 'One person who can approve work, and how you like to hear from us.',
    fields: [
      f('approver_name', 'Who approves finished work?', 'text'),
      f('approver_email', 'Their email', 'email'),
      f('channel', 'Best way to reach your team', 'select', { options: ['Email', 'Slack', 'Microsoft Teams', 'Phone'] }),
      f('update_rhythm', 'How often do you want updates?', 'select', { options: ['Weekly', 'Every two weeks', 'Only at milestones'] }),
    ],
  },
  {
    key: 'website_brief', service: 'website', kind: 'form', title: 'Plan your website',
    description: 'Pages, look and content. This is what our designers start from.',
    fields: [
      f('pages', 'Which pages do you need?', 'multiselect', { options: ['Home', 'About', 'Services', 'Pricing', 'Blog', 'Contact', 'Online store', 'Booking'] }),
      f('look', 'Which direction feels right?', 'select', { options: ['Clean and minimal', 'Bold and colorful', 'Warm and personal', 'Formal and established'] }),
      f('inspiration', 'A site you like', 'url', optional),
      f('has_brand', 'Do you have a logo and brand colors?', 'select', { options: ['Yes', 'No, we need them'] }),
      f('brand_link', 'Link to your brand files', 'url', { help: 'A Google Drive or Dropbox folder works.', showIf: { field: 'has_brand', equals: 'Yes' } }),
      f('copywriting', 'Who will write the text?', 'select', { options: ['We will', 'Launchpad', 'Split it'] }),
    ],
  },
  {
    key: 'website_design', service: 'website', kind: 'status', title: 'Website design and build',
    description: 'Our team designs and builds your site. We will message you when there is something to review.',
    dependsOn: ['website_brief'], hubspotProperty: 'lp_design_status',
  },
  {
    key: 'website_launch', service: 'website', kind: 'form', title: 'Get your domain ready',
    description: 'What we need to point your web address at the new site.',
    dependsOn: ['website_design'],
    fields: [
      f('domain', 'Domain for the new site', 'text', { help: 'For example: yourcompany.com' }),
      f('registrar', 'Where is it registered?', 'select', { options: ['GoDaddy', 'Namecheap', 'Cloudflare', 'Squarespace', 'Somewhere else', 'Not sure'] }),
      f('dns_help', 'Who will update the DNS records?', 'select', { options: ['We will, send instructions', 'Launchpad, we will invite you'], help: 'Please do not send passwords here. We will ask for an invite instead.' }),
      f('launch_ok', 'I have reviewed the site and it is ready to go live', 'checkbox'),
    ],
  },
  {
    key: 'software_requirements', service: 'software', kind: 'form', title: 'Describe the software you need',
    description: 'Who uses it, what it has to do first, and what it connects to.',
    fields: [
      f('problem', 'What are you doing by hand today?', 'textarea'),
      f('must_have', 'What must the first version do?', 'textarea', { help: 'Three to five things is plenty.' }),
      f('users', 'How many people will use it?', 'select', { options: ['1 to 10', '11 to 50', '51 to 250', 'More than 250'] }),
      f('platforms', 'Where will they use it?', 'multiselect', { options: ['Desktop browser', 'Phone browser', 'iPhone app', 'Android app'] }),
      f('sensitive_data', 'Will it hold sensitive data?', 'select', { options: ['No', 'Yes'] }),
      f('data_kinds', 'What kind of data?', 'multiselect', { options: ['Health records', 'Payment details', 'Government IDs', 'Employee records'], showIf: { field: 'sensitive_data', equals: 'Yes' } }),
    ],
  },
  {
    key: 'software_build', service: 'software', kind: 'status', title: 'Software build',
    description: 'We build in two-week rounds and share a working version at the end of each.',
    dependsOn: ['software_requirements'], hubspotProperty: 'lp_build_status',
  },
  {
    key: 'systems', service: 'automation', kind: 'form', title: 'Map your tools',
    description: 'The systems you use today and the work you want to hand off.',
    fields: [
      f('tools', 'Which tools do you use?', 'multiselect', { options: ['HubSpot', 'Salesforce', 'QuickBooks', 'Shopify', 'Stripe', 'Google Workspace', 'Microsoft 365', 'Slack'] }),
      f('other_tools', 'Anything else?', 'text', optional),
      f('repetitive_task', 'Which repeated task costs you the most time?', 'textarea'),
      f('hours', 'Hours a week it takes', 'select', { options: ['Under 5', '5 to 15', '16 to 40', 'More than 40'] }),
      f('failure_contact', 'Who should be alerted if an automation fails?', 'email'),
    ],
  },
  {
    key: 'automation_build', service: 'automation', kind: 'status', title: 'Integrations and automations build',
    description: 'We connect your tools and test each automation with sample data before turning it on.',
    dependsOn: ['systems'], hubspotProperty: 'lp_automation_status',
  },
  {
    key: 'signoff', service: 'general', kind: 'form', title: 'Sign off and launch',
    description: 'A last check together before we hand everything over.',
    dependsOn: ['website_design', 'website_launch', 'software_build', 'automation_build'],
    fields: [
      f('training', 'Would you like a training session?', 'select', { options: ['Yes, live', 'Yes, recorded', 'No'] }),
      f('support_plan', 'Support after launch', 'select', { options: ['Monthly plan', 'Pay as needed', 'We will handle it'] }),
      f('feedback', 'How did onboarding go?', 'textarea', optional),
      f('approved', 'I approve the finished work', 'checkbox'),
    ],
  },
]
