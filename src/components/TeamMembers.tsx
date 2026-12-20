import * as React from 'react';
import { Plus, UserPlus, MoreVertical, Search, Filter, Mail, Shield, Users, PlusCircle } from 'lucide-react';
import { Card, Badge, Button } from './UI';
import { useDatabase } from '../contexts/DatabaseContext';
import { supabase } from '../lib/supabase';
import { TeamMemberModal } from './TeamMemberModal';
import { TeamMember } from '../types';
import { AnimatePresence } from 'motion/react';

export const TeamMembers = () => {
  const { teamMembers, refreshData } = useDatabase();

  const [members, setMembers] = React.useState<TeamMember[]>(teamMembers);
  React.useEffect(() => {
    setMembers(teamMembers);
  }, [teamMembers]);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [selectedMember, setSelectedMember] = React.useState<TeamMember | null>(null);

  const handleOpenAdd = () => {
    setSelectedMember(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (member: TeamMember) => {
    setSelectedMember(member);
    setIsModalOpen(true);
  };

  const handleSave = async (member: any) => {
    try {
      if (member.id.startsWith('new-') || member.id.length < 10) {
        
        // 1. Stuur uitnodiging via server
        if (member.email) {
          const res = await fetch('/api/auth/invite', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              email: member.email,
              data: { role: 'agency', name: member.name }
            })
          });
          if (!res.ok) {
            console.error("Fout bij uitnodigen:", await res.text());
          }
        }

        // 2. Opslaan in database
        const { error } = await supabase.from('team_members').insert([{
          name: member.name,
          role: member.role,
          avatar: member.avatar
        }]);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('team_members').update({
          name: member.name,
          role: member.role,
          avatar: member.avatar
        }).eq('id', member.id);
        if (error) throw error;
      }
      await refreshData();
      setIsModalOpen(false);
    } catch(err) {
      console.error(err);
      alert('Fout bij opslaan teamlid: ' + err.message);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const { error } = await supabase.from('team_members').delete().eq('id', id);
      if (error) throw error;
      await refreshData();
      setIsModalOpen(false);
    } catch(err) {
      console.error(err);
      alert('Fout bij verwijderen teamlid: ' + err.message);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex justify-between items-start">
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl font-semibold text-ink leading-none mb-4">Mijn Team</h2>
          <p className="text-ink-muted max-w-2xl text-sm leading-relaxed">Beheer je interne talenten, wijs rollen toe en organiseer je agency slagkracht.</p>
        </div>
        <Button onClick={handleOpenAdd} className="gap-3">
          <Plus size={16} />
          Nieuw Teamlid
        </Button>
      </header>

      <section className="flex flex-col items-end gap-6">
        <div className="flex items-center gap-3">
           <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-card border border-line text-ink-subtle">
             <Search size={16} />
             <input type="text" placeholder="Zoek teamleden..." className="bg-transparent border-none text-sm font-semibold outline-none placeholder:text-ink-subtle w-32" />
           </div>
           <Button variant="secondary" size="sm" className="gap-2 px-4">
              <Filter size={16} />
              <span className="text-xs">Filter</span>
           </Button>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {members.map((member) => (
          <Card 
            key={member.id} 
            className="group hover:ring-2 hover:ring-ink/15 border-none p-6 relative overflow-hidden transition-colors duration-300"
          >
            <div className="absolute top-0 right-0 p-6 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
              <button 
                onClick={() => handleOpenEdit(member)}
                className="p-2 hover:bg-hover rounded-control text-ink-subtle transition-colors"
              >
                <MoreVertical size={20} />
              </button>
            </div>
            
            <div className="flex flex-col items-center text-center gap-6">
              <div className="w-20 h-20 rounded-card bg-hover flex items-center justify-center text-ink transition-transform duration-200">
                <Users size={32} />
              </div>
              
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-ink">{member.name}</h3>
                <div className="flex items-center justify-center gap-2">
                  <Badge variant="default" className="text-xs bg-selected border-none text-ink-muted">
                    {member.role}
                  </Badge>
                </div>
              </div>

              <div className="w-full flex items-center justify-between pt-6 border-t border-line">
                <div className="flex flex-col items-start gap-1">
                  <span className="text-xs font-semibold text-ink-subtle">Toegewezen Taken</span>
                  <span className="text-sm font-semibold text-ink">12 Actief</span>
                </div>
                <button 
                  onClick={() => handleOpenEdit(member)}
                  className="px-3.5 min-h-11 py-1.5 sm:min-h-9 bg-ink text-white text-xs font-medium rounded-control hover:bg-ink transition-colors"
                >
                  Profiel Bewerken
                </button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <TeamMemberModal 
            isOpen={isModalOpen}
            member={selectedMember}
            onClose={() => setIsModalOpen(false)}
            onSave={handleSave}
            onDelete={handleDelete}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
