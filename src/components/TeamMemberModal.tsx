import * as React from 'react';
import { X, User, Shield, Mail, Phone, Info } from 'lucide-react';
import { Button } from './UI';
import { TeamMember } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface TeamMemberModalProps {
  isOpen: boolean;
  member: TeamMember | null;
  onClose: () => void;
  onSave: (member: TeamMember) => void;
  onDelete?: (id: string) => void;
}

export const TeamMemberModal = ({ isOpen, member, onClose, onSave, onDelete }: TeamMemberModalProps) => {
  const [formData, setFormData] = React.useState<Partial<TeamMember>>({
    name: '',
    role: 'Creatief Ontwerper',
    avatar: '', // We don't use photos, but keeping field for type compatibility
  });

  React.useEffect(() => {
    if (member) {
      setFormData(member);
    } else {
      setFormData({
        name: '',
        role: 'Creatief Ontwerper',
        avatar: '',
      });
    }
  }, [member, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...formData,
      id: member?.id || `TM-${Math.floor(Math.random() * 10000)}`,
    } as TeamMember);
    onClose();
  };

  const roles = [
    'Agency Beheerder',
    'Creatief Directeur',
    'Senior Ontwerper',
    'Junior Ontwerper',
    'Software Ontwikkelaar',
    'Projectmanager',
    'Copywriter',
    'Marketingspecialist'
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110] flex justify-end">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-ink/50" 
          />
          <motion.div 
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="relative w-full max-w-2xl bg-white shadow-overlay h-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="p-6 border-b border-line flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {member ? 'Bewerk Teamlid' : 'Nieuw Teamlid'}
            </h2>
            <p className="text-xs text-ink-muted font-semibold mt-1">Teambeheer</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-hover rounded-full text-ink-subtle transition-colors">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto min-h-0 flex flex-col">
          <div className="p-6 space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
                <User size={12} className="text-ink" />
                Volledige Naam
              </label>
              <input 
                required
                type="text" 
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                placeholder="Bijv. Sarah Peeters"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
                <Mail size={12} className="text-ink" />
                E-mailadres
              </label>
              <input 
                required
                type="email" 
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
                placeholder="sarah@agency.com"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-muted flex items-center gap-2">
                <Shield size={12} className="text-ink" />
                Rol / Functie
              </label>
              <select 
                required
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                className="w-full rounded-control min-h-11 px-3 py-1.5 sm:min-h-9 text-sm border border-line-strong bg-panel outline-none focus:border-ink focus:ring-2 focus:ring-ink/15"
              >
                {roles.map(role => (
                  <option key={role} value={role}>{role}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-6 border-t border-line bg-canvas flex flex-col md:flex-row items-center justify-between gap-6 sticky bottom-0">
             {member && onDelete && (
               <button 
                 type="button" 
                 onClick={() => {
                   if (confirm('Weet je zeker dat je dit teamlid wilt verwijderen?')) {
                     onDelete(member.id);
                     onClose();
                   }
                 }}
                 className="text-xs font-medium text-danger hover:underline"
               >
                 Teamlid verwijderen
               </button>
             )}
             
             {!member && <div className="flex-1" />}
             
             <div className="flex gap-4 w-full md:w-auto">
               <Button type="button" variant="secondary" className="flex-1 md:flex-none" onClick={onClose}>Annuleren</Button>
               <Button type="submit" className="flex-1 md:flex-none">
                 {member ? 'Wijzigingen Opslaan' : 'Teamlid Toevoegen'}
               </Button>
             </div>
          </div>
        </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
