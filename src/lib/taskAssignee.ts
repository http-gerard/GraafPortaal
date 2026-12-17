import { saveTaskClients } from './portalApi';
import type { TeamMember } from '../types';

/** Waarde voor "een taak voor de klant, eender welke contactpersoon". */
export const ANY_CLIENT = 'client';

/**
 * `tasks.assignee_id` verwijst naar teamleden. Is de uitvoerder de klant, dan
 * blijft die kolom leeg en staat de keuze in de portaaldata (taskClients).
 */
export const teamAssigneeId = (id: string | undefined, team: TeamMember[]) => (team.some((m) => m.id === id) ? id! : null);

export const saveTaskClient = (taskId: string, id: string | undefined, team: TeamMember[]) =>
  saveTaskClients({ [taskId]: id && !teamAssigneeId(id, team) ? id : '' });

export const clientAssignee = (id: string, contactName?: string): TeamMember => ({
  id,
  name: contactName ? `${contactName} (klant)` : 'Klant',
  role: 'Klant Contact',
  avatar: '',
});
