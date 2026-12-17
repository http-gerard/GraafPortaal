export interface BillitOrder {
  orderId: string;
  orderNumber: string;
  orderType: 'Invoice' | 'Offer' | 'CreditNote' | string;
  counterPartyName: string;
  vatNumber: string;
  orderDate: string | null;
  expiryDate: string | null;
  totalExcl: number;
  totalVat: number;
  totalIncl: number;
  toPay: number;
  isSent: boolean;
  deliveryStatus: string;
  deliveryDate: string | null;
  paid: boolean;
  paidDate: string | null;
  overdue: boolean;
  daysOverdue: number;
  orderStatus: string;
  reference: string;
}

export interface ProjectPhaseItem {
  id: string;
  name: string;
  description: string;
  status: 'Gepland' | 'Actief' | 'Afgerond';
  startDate?: string;
  endDate?: string;
  deliverables: string[];
  clientVisible: boolean;
}

export interface ProjectChangeRequest {
  id: string;
  projectId: string;
  phaseName?: string;
  pageName?: string;
  device?: 'Desktop' | 'Mobiel' | 'Beide';
  screenshotOneDriveId?: string;
  screenshotUrl?: string; // tijdelijke link, komt van de server
  screenshotDataUrl?: string;
  title: string;
  description: string;
  author: string;
  authorRole: 'client' | 'agency';
  status: 'Nieuw' | 'In behandeling' | 'Verwerkt' | 'Afgewezen';
  agencyReply?: string;
  createdAt: string;
}

export interface SharedNote {
  id: string;
  title: string;
  folder: string;
  content: string;
  author: string;
  pinned: boolean;
  tags: string[];
  updatedAt: string;
  createdAt: string;
}

export interface LeaveEntry {
  id: string;
  person: string;
  type: 'Verlof' | 'Ziekte' | 'Thuiswerk' | 'Afwezig';
  startDate: string;
  endDate: string;
  dayPart: 'Volledige dag' | 'Voormiddag' | 'Namiddag';
  note: string;
  createdAt: string;
}

export interface BalanceEntry {
  id: string;
  board: 'reimbursement' | 'personal';
  person: string;
  description: string;
  amount: number;
  category: string;
  date: string;
  entryType?: 'expense' | 'topup';
  note?: string;
  createdAt: string;
}

export interface TicketCreditTransaction {
  id: string;
  clientId: string;
  type: 'subscription' | 'topup' | 'usage' | 'adjustment';
  minutes: number;
  creditsDelta: number;
  fromMonthly?: number;
  fromPurchased?: number;
  ticketId?: string;
  ticketTitle?: string;
  note: string;
  author: string;
  month?: string;
  createdAt: string;
}

export interface TicketCreditAccount {
  clientId: string;
  clientName: string;
  hasSubscription: boolean;
  monthlyCredits: number;
  monthlyRemaining: number;
  purchasedCredits: number;
  rollover: boolean;
  currentBalance: number;
  lastGrantMonth?: string;
  transactions: TicketCreditTransaction[];
}

export interface MonthlyProject {
  id: string;
  clientId?: string;
  clientName: string;
  projectId?: string;
  projectName?: string;
  quoteId?: string;
  quoteNumber?: string;
  title: string;
  services: string[];
  monthlyAmount: number;
  billingCycle: 'monthly' | 'yearly';
  startDate: string;
  minMonths: number;
  endDate?: string; // JJJJ-MM-DD, leeg = doorlopend
  status: 'Actief' | 'Gepauzeerd' | 'Opgezegd';
  owner: string;
  billitMatchName?: string;
  deliverables: { id: string; title: string }[];
  completedByMonth: Record<string, string[]>;
  notes?: string;
  createdAt: string;
}

export interface BtwSubItem {
  id: string;
  label: string;
  amountIncl: number;
  vatRate: number;
  paid: boolean;
}

export interface BtwLineItem {
  id: string;
  description: string;
  mode: 'standard' | 'account_balance';
  exclVat: number;
  vatAmount: number;
  inclVat: number;
  vatRate: number;
  deductiblePct: number;
  source?: 'manual' | 'billit';
  billitOrderId?: string;
  billitNumber?: string;
  billitDate?: string;
  billitPaid?: boolean;
  subItems?: BtwSubItem[];
}

export interface BtwPeriod {
  id: string;
  label: string;
  year: number;
  quarter: number;
  incomes: BtwLineItem[];
  costs: BtwLineItem[];
  dismissedBillitIds?: string[];
  socialAmount?: number;
  socialPaid?: boolean;
  notes?: string;
  updatedAt: string;
}

export interface PortalState {
  taskPhases: Record<string, string>;
  taskClients?: Record<string, string>; // taak-id -> contactpersoon-id of "client"
  projectPhases: Record<string, ProjectPhaseItem[]>;
  projectChangeRequests: ProjectChangeRequest[];
  projectBillitLinks: Record<string, string[]>;
  projectStagingUrls?: Record<string, string>;
  quoteBillitLinks: Record<string, string>;
  sharedNotes: SharedNote[];
  leaveEntries: LeaveEntry[];
  leaveAllowances?: Record<string, number>;
  balance: {
    reimbursementTargets: Record<string, number>;
    entries: BalanceEntry[];
  };
  ticketAccounts: Record<string, TicketCreditAccount>;
  monthlyProjects: MonthlyProject[];
  btwPeriods?: Record<string, BtwPeriod>;
}

export async function fetchPortalState(): Promise<PortalState> {
  const res = await fetch('/api/portal/state');
  const json = await res.json();
  if (!json.success) throw new Error(json.error || 'Kon portaaldata niet laden');
  return json.data;
}

/** Bewaart welke taken voor de klant zijn. Een lege waarde maakt er weer een gewone taak van. */
export async function saveTaskClients(taskClients: Record<string, string>) {
  const res = await fetch('/api/portal/task-clients', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ taskClients }),
  });
  if (!res.ok) throw new Error('Kon niet bewaren dat deze taak voor de klant is');
}

/** Warre krijgt één mail per afgerond project; de server controleert de status zelf. */
export function notifyProjectCompleted(projectId: string) {
  return fetch('/api/portal/project-completed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId }),
  }).catch((err) => console.error('Melding bij afronding mislukt:', err));
}

export async function fetchBillitOrders(forceRefresh = false): Promise<BillitOrder[]> {
  const res = await fetch(`/api/billit/orders${forceRefresh ? '?refresh=1' : ''}`);
  const json = await res.json();
  return Array.isArray(json.orders) ? json.orders : [];
}

export async function fetchBillitStatus(): Promise<{
  connected: boolean;
  companyName?: string;
  partyId?: string;
  reason?: string;
  counts?: { total: number; invoices: number; paid: number; unpaid: number; overdue: number; offers: number };
}> {
  const res = await fetch('/api/billit/status');
  return res.json();
}

export function formatCredits(credits: number): string {
  const sign = credits < 0 ? '-' : '';
  const abs = Math.abs(credits);
  const rounded = Math.round(abs * 100) / 100;
  const totalMinutes = Math.round(abs * 60);
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const timeStr = hrs > 0 && mins > 0 ? `${hrs}u ${mins}m` : hrs > 0 ? `${hrs}u` : `${mins}m`;
  return `${sign}${rounded.toFixed(2).replace('.', ',')} cr (${sign}${timeStr})`;
}

export function formatEuro(amount: number): string {
  return new Intl.NumberFormat('nl-BE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
}
