/**
 * What each role does in Muna, straight from SRS 2.1 ("What they do") and
 * 5.2 (workflow by role). The dashboard shows ALL of a role's work:
 *   - "ready" tasks are live links (built screens);
 *   - "soon" tasks are shown with a "Coming soon" label and are not links, so
 *     nobody lands on a missing page. They become links automatically when
 *     their route's NAV_ITEMS entry is flipped to "ready" in src/lib/nav.ts.
 */
import {
  BellRing,
  ClipboardList,
  FileUp,
  FlaskConical,
  HeartPulse,
  History,
  ListOrdered,
  NotebookPen,
  PackagePlus,
  Pill,
  Printer,
  Receipt,
  ScrollText,
  Search,
  Siren,
  Stethoscope,
  TestTube,
  UserCog,
  UserPlus,
  UserRound,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { NAV_ITEMS } from '@/lib/nav';
import type { Role } from '@/lib/roles';

export type TaskKey =
  | 'findPatient'
  | 'registerPatient'
  | 'printCard'
  | 'addToQueue'
  | 'paperCatchUp'
  | 'seeQueue'
  | 'recordVitals'
  | 'markPriority'
  | 'callNext'
  | 'patientHistory'
  | 'consultation'
  | 'labRequests'
  | 'prescribe'
  | 'labWorklist'
  | 'sampleTaken'
  | 'enterResults'
  | 'attachFiles'
  | 'pendingPrescriptions'
  | 'drugLibrary'
  | 'receiveStock'
  | 'stockAlerts'
  | 'staffAccounts'
  | 'accessLog'
  | 'catalogues'
  | 'invoices'
  | 'dailyTotal'
  | 'myProfile';

export interface Task {
  key: TaskKey;
  icon: LucideIcon;
  /** The screen that does it (SRS 10). */
  href: string;
}

export interface ResolvedTask extends Task {
  ready: boolean;
}

const TASKS: Record<TaskKey, Task> = {
  findPatient: { key: 'findPatient', icon: Search, href: '/patients' },
  registerPatient: { key: 'registerPatient', icon: UserPlus, href: '/patients/new' },
  printCard: { key: 'printCard', icon: Printer, href: '/patients' },
  addToQueue: { key: 'addToQueue', icon: ListOrdered, href: '/queue' },
  paperCatchUp: { key: 'paperCatchUp', icon: NotebookPen, href: '/downtime' },
  seeQueue: { key: 'seeQueue', icon: ListOrdered, href: '/queue' },
  recordVitals: { key: 'recordVitals', icon: HeartPulse, href: '/queue' },
  markPriority: { key: 'markPriority', icon: Siren, href: '/queue' },
  callNext: { key: 'callNext', icon: Stethoscope, href: '/queue' },
  patientHistory: { key: 'patientHistory', icon: History, href: '/patients' },
  consultation: { key: 'consultation', icon: ClipboardList, href: '/queue' },
  labRequests: { key: 'labRequests', icon: FlaskConical, href: '/queue' },
  prescribe: { key: 'prescribe', icon: Pill, href: '/queue' },
  labWorklist: { key: 'labWorklist', icon: FlaskConical, href: '/lab' },
  sampleTaken: { key: 'sampleTaken', icon: TestTube, href: '/lab' },
  enterResults: { key: 'enterResults', icon: ClipboardList, href: '/lab' },
  attachFiles: { key: 'attachFiles', icon: FileUp, href: '/lab' },
  pendingPrescriptions: { key: 'pendingPrescriptions', icon: Pill, href: '/pharmacy' },
  drugLibrary: { key: 'drugLibrary', icon: ClipboardList, href: '/pharmacy/drugs' },
  receiveStock: { key: 'receiveStock', icon: PackagePlus, href: '/pharmacy/drugs' },
  stockAlerts: { key: 'stockAlerts', icon: BellRing, href: '/pharmacy/alerts' },
  staffAccounts: { key: 'staffAccounts', icon: UserCog, href: '/admin/users' },
  accessLog: { key: 'accessLog', icon: ScrollText, href: '/admin/audit' },
  catalogues: { key: 'catalogues', icon: ClipboardList, href: '/pharmacy/drugs' },
  invoices: { key: 'invoices', icon: Receipt, href: '/billing' },
  dailyTotal: { key: 'dailyTotal', icon: Wallet, href: '/billing' },
  myProfile: { key: 'myProfile', icon: UserRound, href: '/profile' },
};

/** SRS 5.2, in the order each role works through their day. */
const ROLE_TASKS: Record<Role, readonly TaskKey[]> = {
  receptionist: ['findPatient', 'registerPatient', 'printCard', 'addToQueue', 'paperCatchUp'],
  nurse: ['seeQueue', 'recordVitals', 'markPriority', 'findPatient'],
  doctor: ['callNext', 'patientHistory', 'consultation', 'labRequests', 'prescribe', 'paperCatchUp'],
  lab_tech: ['labWorklist', 'sampleTaken', 'enterResults', 'attachFiles'],
  pharmacist: ['pendingPrescriptions', 'drugLibrary', 'receiveStock', 'stockAlerts'],
  admin: ['staffAccounts', 'accessLog', 'catalogues', 'findPatient', 'registerPatient', 'paperCatchUp'],
  cashier: ['invoices', 'dailyTotal'],
};

/** Consultation, vitals and lab-request screens open from the queue (SRS 10). */
function isReady(href: string): boolean {
  return NAV_ITEMS.some((item) => item.href === href && item.status === 'ready');
}

/** The role's work: ready tasks first, then coming-soon tasks, then "My profile". */
export function getRoleTasks(role: Role): ResolvedTask[] {
  const tasks = ROLE_TASKS[role].map((key) => ({ ...TASKS[key], ready: isReady(TASKS[key].href) }));
  return [...tasks.filter((task) => task.ready), ...tasks.filter((task) => !task.ready), { ...TASKS.myProfile, ready: true }];
}
