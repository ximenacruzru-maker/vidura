// New-hire onboarding: the steps a new hire works through on their Training page in their first two weeks, alongside
// Farmers University. Each step is checked off per person in onboarding_progress, with the exact time. The employee
// handbook step is special: it is done when the handbook is downloaded, and Farmers University stays locked until it
// is. Kinds of step: a task they check off, a policy they read and agree to, or a certificate they upload.
// When every step is done and two weeks have passed since their start date, promote_new_hires() (daily) moves them
// to the SDR role and the full app; REQUIRED_STEPS must match the list in that function.
import { supabase } from './supabase'

export interface OnboardingStep {
  key: string
  title: string
  description: string
  /** a file the new hire downloads (served with the app) */
  attachment?: { label: string; href: string; file: string }
  steps?: string[]
  links?: { label: string; url: string }[]
  /** what checking it off says */
  doneLabel: string
  /** 'task' (default): checked off; 'ack': a policy to read and agree to; 'upload': a certificate to upload */
  kind?: 'task' | 'ack' | 'upload'
  /** the policy text, for 'ack' steps: paragraphs, or "• " lines as bullets */
  body?: string[]
}

/** How long onboarding lasts before a new hire can move to the full app. */
export const ONBOARDING_DAYS = 14

export const HANDBOOK_STEP = 'handbook'

/** The welcome at the top of a new hire's onboarding: who we are, and how pay works. */
export const WELCOME = {
  /** shown first, on its own: the one thing that decides whether pay is right */
  payNotice: 'Your timesheets and your sales are both tracked through AgencyZoom. It’s your responsibility to keep AgencyZoom up to date (clock in and out, and log every sale) so your pay is accurate.',
  who: [
    'Ironwood Insurance Agency is a Farmers agency in San Jose, California. We protect households and businesses with Farmers and Foremost auto, home, business, umbrella and life coverage, and place brokered business with partner carriers when that’s the better fit.',
    'Every new hire starts as an SDR: you’re the first voice our prospects hear. You’ll set up conversations, learn our products through Farmers University, and hand qualified customers to our producers.',
  ],
  pay: [
    { when: 'The 5th', what: 'Pays your hours from the 16th through the end of the previous month (the 30th or 31st).' },
    { when: 'The 20th', what: 'Pays your hours from the 1st through the 15th.' },
    { when: 'Commissions', what: 'Paid on the 20th, for the commissions you earned in the previous month.' },
  ],
  time: [
    { when: 'Clocking in', what: 'Clock in and out every day — including breaks — in AgencyZoom HR.' },
    { when: 'Paid time off', what: 'You earn 1 week of PTO on every work anniversary.' },
    { when: 'Unpaid time off', what: 'Needs at least 30 days’ notice.' },
    { when: 'Requests', what: 'Every PTO and time-off request goes through AgencyZoom HR, where it’s tracked and approved.' },
  ],
}

export const ONBOARDING: OnboardingStep[] = [
  {
    key: 'bookmarks',
    title: 'Set Up Your Agency Bookmarks in Chrome',
    description: 'Install the agency’s standard Chrome bookmarks so you have one-click access to the tools you’ll use every day. Importing them won’t change or delete any bookmarks you already have.',
    attachment: { label: 'agency_bookmarks.html', href: './onboarding/agency_bookmarks.html', file: 'agency_bookmarks.html' },
    steps: [
      'Download the attached file, agency_bookmarks.html.',
      'In Chrome, click the ⋮ menu (top right), then Bookmarks and lists, then Import bookmarks and settings.',
      'In the dropdown, choose “Bookmarks HTML File,” click Choose File, and select agency_bookmarks.html.',
      'Click Done. A folder named “Imported” or “Agency Tools” will appear on your bookmarks bar.',
      'Open each link once and sign in with the login your manager gave you.',
    ],
    links: [
      { label: 'Gmail', url: 'https://mail.google.com/' },
      { label: 'Farmers Agency Dashboard', url: 'https://eagent.farmersinsurance.com/' },
      { label: 'Ricochet', url: 'https://ricochet.me/' },
      { label: 'DocuSign', url: 'https://account.docusign.com/' },
      { label: 'AgencyZoom', url: 'https://app.agencyzoom.com/' },
      { label: 'Gusto (payroll)', url: 'https://app.gusto.com/login' },
    ],
    doneLabel: 'I’ve imported the bookmarks and signed in to each one',
  },
  {
    key: 'gusto',
    title: 'Set Up Your Payroll in Gusto',
    description: 'We run payroll through Gusto. Finish your Gusto profile so you’re paid on time — your first paycheck can’t go out until it’s complete.',
    steps: [
      'Open the invitation email from Gusto (check spam) and create your login — or sign in below if you already have one.',
      'Complete your personal details and an emergency contact.',
      'Fill out your federal W-4 and California DE 4 (tax withholding).',
      'Complete Section 1 of your I-9 by your first day, and bring your ID documents to your manager within 3 business days.',
      'Add your bank account for direct deposit.',
      'Review and sign any documents waiting for you in Gusto.',
    ],
    links: [{ label: 'Sign in to Gusto', url: 'https://app.gusto.com/login' }],
    doneLabel: 'I’ve finished my Gusto setup, including direct deposit',
  },
]

/** The Insurance Sales Lab (the agency's licensed sales method), worked through on playbook days 3–5. Shown as its own step
 *  before the sandbox; like the playbook it isn't one of the steps that gate the move to the full app. */
export const SALES_LAB_STEP: OnboardingStep = {
  key: 'sales_lab',
  title: 'Complete the Insurance Sales Lab',
  description: 'An online course that teaches you how to sell insurance, and our six-step sale: a coverage-first conversation, not a price quote. Work through it on playbook days 3–5, practice every part out loud, and finish with two scored mock calls before you observe live transfers.',
  steps: [
    'Open the Insurance Sales Lab below and sign in (ask your coach for your course login if you don’t have one).',
    'Opening: context and trust, the motivation for shopping, and verifying contact details. Practice your first 30 seconds and the opening objections.',
    'Discovery: value-first questions, multiline needs (auto, home, renters) and life protection questions, referring to a licensed producer when needed.',
    'Presenting: compare coverage without leaning on price, then present the cost and recap the value.',
    'Closing: ask for the sale and handle decision objections, then the wrap-up / onboarding appointment, referral ask and follow-up.',
    'Pass the six-step method knowledge check with your coach.',
    'Complete two full mock calls scored by your coach, with clean CRM notes.',
  ],
  links: [{ label: 'Insurance Sales Lab (course)', url: 'https://app.insurancesaleslab.com/' }],
  doneLabel: 'I’ve finished the Insurance Sales Lab modules, passed the knowledge check and completed two scored mock calls',
}

/** Practice quoting in Farmers' sandbox before Farmers University. Shown as its own step after the playbook; like the
 *  playbook it isn't one of the steps that gate the move to the full app (those must match promote_new_hires()). */
export const SANDBOX_STEP: OnboardingStep = {
  key: 'sandbox',
  title: 'Practice Quoting in the Farmers Sandbox',
  description: 'Before Farmers University, learn to quote on Farmers’ sandbox: practice data only, never a real client. Work through the same households as your playbook’s quoting days, then show your coach.',
  steps: [
    'Open the Farmers sign-in below and sign in with your Farmers login.',
    'On your Farmers dashboard, open the sandbox (practice) quoting app.',
    'First exercise: quote your own vehicle. You already know the car, the drivers and your current coverage, so you can check every answer and compare the result with what you pay today.',
    'Auto: then build 3 practice quotes, a basic household first, then multiple drivers and vehicles. Explain the BI/PD limits, deductibles and UM/UIM you chose.',
    'Home: build 2 practice quotes and compare Coverage A, deductibles and endorsements.',
    'Use only the sandbox’s practice data. Real client information never goes into practice quotes.',
    'Walk your coach through your practice quotes and notes.',
  ],
  links: [{ label: 'Farmers sign-in (sandbox)', url: 'https://farmers.okta.com/' }],
  doneLabel: 'I’ve quoted my own vehicle and practiced my auto and home quotes in the sandbox, and reviewed them with my coach',
}

/** Every step that has to be done before a new hire moves to the full app (must match promote_new_hires()). */
export const REQUIRED_STEPS = [HANDBOOK_STEP, ...ONBOARDING.map((s) => s.key)]

export interface Progress { step: string; done_at: string }
export const getProgress = (userId: string) =>
  supabase.from('onboarding_progress').select('step, done_at').eq('user_id', userId).then((r) => { if (r.error) throw r.error; return r.data as Progress[] })
export async function markStep(userId: string, step: string, done: boolean) {
  const q = done
    ? supabase.from('onboarding_progress').upsert({ user_id: userId, step, done_at: new Date().toISOString() }, { onConflict: 'agency_id,user_id,step' })
    : supabase.from('onboarding_progress').delete().eq('user_id', userId).eq('step', step)
  const { error } = await q
  if (error) throw error
}

/** A new hire's certificate upload: filed (admins only) under the agency's onboarding folder, then the step is checked off. */
export async function uploadCertificate(agencyId: string, userId: string, step: string, file: File, name: string) {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const id = `onb-${step}-${userId.slice(0, 8)}-${stamp}`
  const path = `${agencyId}/onboarding/${userId}/${id}-${file.name.replace(/[^A-Za-z0-9._-]+/g, '_')}`
  const up = await supabase.storage.from('documents').upload(path, file, { contentType: file.type || 'application/octet-stream' })
  if (up.error) throw up.error
  const { error } = await supabase.from('documents').insert({ id, category: 'onboarding', title: `${name} — ${step} certificate`, file_name: file.name, mime: file.type || 'application/octet-stream', storage_path: path, size_bytes: file.size, admin_only: true, uploaded: true })
  if (error) throw error
  await markStep(userId, step, true)
}
