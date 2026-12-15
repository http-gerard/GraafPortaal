import { Briefcase, Calendar, ClipboardCheck, FileText, LayoutDashboard, LayoutGrid, Ticket, Users } from 'lucide-react';

export const agencyNavItems = [
  { id: 'overview', label: 'Overzicht', icon: LayoutDashboard },
  { id: 'projects', label: 'Projecten', icon: LayoutGrid },
  { id: 'tasks', label: 'Taken', icon: ClipboardCheck },
  { id: 'offertes', label: 'Offertes', icon: FileText },
  { id: 'tickets', label: 'Tickets', icon: Ticket },
  { id: 'agenda', label: 'Agenda', icon: Calendar },
  { id: 'team', label: 'Klanten', icon: Users },
  { id: 'intern', label: 'Intern', icon: Briefcase },
];

export const clientNavItems = [
  { id: 'portal', label: 'Portaal', icon: LayoutDashboard },
  { id: 'projects', label: 'Projecten', icon: LayoutGrid },
];

/** Detailschermen en subtabs: welk menu-item blijft actief. */
export const parentTab: Record<string, string> = {
  'project-details': 'projects',
  'client-details': 'team',
  'meeting-actions': 'tasks',
  balance: 'intern',
  btw: 'intern',
  monthly: 'intern',
};
