import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  Shield, 
  Lock, 
  FileText, 
  Key, 
  Plus, 
  Search, 
  MoreVertical,
  Eye,
  EyeOff,
  Copy,
  ExternalLink
} from 'lucide-react';

interface VaultItem {
  id: string;
  title: string;
  type: 'Document' | 'Password' | 'Code' | 'Note';
  value: string;
  isSensitive: boolean;
}

export const Vault: React.FC = () => {
  const [items] = useState<VaultItem[]>([
    { id: '1', title: 'Passport Number', type: 'Document', value: 'A12345678', isSensitive: true },
    { id: '2', title: 'WiFi Password', type: 'Password', value: 'super-secret-wifi', isSensitive: true },
    { id: '3', title: 'Insurance Policy #', type: 'Code', value: 'POL-998877', isSensitive: false },
    { id: '4', title: 'Emergency Contact', type: 'Note', value: 'Mom: 555-0199', isSensitive: false },
  ]);

  const [showSensitive, setShowSensitive] = useState<Record<string, boolean>>({});

  const toggleSensitive = (id: string) => {
    setShowSensitive(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">The Vault</h2>
          <p className="text-[#5A5A40]/60 mt-1">Secure storage for your most important adulting details.</p>
        </div>
        <button className="btn-primary flex items-center gap-2">
          <Plus size={18} />
          Add Secure Item
        </button>
      </header>

      {/* Security Banner */}
      <div className="p-6 rounded-3xl bg-[#5A5A40] text-white flex items-center gap-6 relative overflow-hidden">
        <div className="p-4 rounded-2xl bg-white/10 shrink-0">
          <Shield size={32} />
        </div>
        <div className="relative z-10">
          <h3 className="font-bold text-lg">End-to-End Encrypted</h3>
          <p className="text-white/70 text-sm">Your data never leaves this device. We use industry-standard encryption to keep your secrets safe.</p>
        </div>
        <Lock size={120} className="absolute -right-4 -bottom-4 opacity-10 rotate-12" />
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#5A5A40]/30" size={18} />
          <input 
            type="text" 
            placeholder="Search vault..."
            className="w-full bg-white border border-[#5A5A40]/10 rounded-2xl pl-12 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20"
          />
        </div>
        <div className="flex gap-2">
          {['All', 'Docs', 'Passwords', 'Notes'].map(f => (
            <button key={f} className="px-4 py-2 rounded-xl border border-[#5A5A40]/10 text-xs font-bold uppercase tracking-widest text-[#5A5A40]/60 hover:bg-[#f5f5f0] transition-all">
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Vault Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item, i) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
            className="glass-card p-6 flex items-center justify-between group"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#f5f5f0] flex items-center justify-center text-[#5A5A40] shrink-0">
                {item.type === 'Document' && <FileText size={20} />}
                {item.type === 'Password' && <Key size={20} />}
                {item.type === 'Code' && <Lock size={20} />}
                {item.type === 'Note' && <FileText size={20} />}
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-[#5A5A40] truncate">{item.title}</h4>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40]/30">{item.type}</span>
                  <div className="w-1 h-1 rounded-full bg-[#5A5A40]/10" />
                  <p className="text-sm font-mono text-[#5A5A40]/60 truncate">
                    {item.isSensitive && !showSensitive[item.id] ? '••••••••' : item.value}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              {item.isSensitive && (
                <button 
                  onClick={() => toggleSensitive(item.id)}
                  className="p-2 text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors"
                >
                  {showSensitive[item.id] ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              )}
              <button className="p-2 text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors">
                <Copy size={18} />
              </button>
              <button className="p-2 text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors">
                <MoreVertical size={18} />
              </button>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Security Tip */}
      <div className="p-8 border border-[#5A5A40]/10 rounded-[2.5rem] bg-[#f5f5f0]/30 flex flex-col md:flex-row items-center gap-8">
        <div className="w-24 h-24 rounded-full bg-white flex items-center justify-center text-[#5A5A40] shadow-sm shrink-0">
          <Key size={40} />
        </div>
        <div>
          <h4 className="font-serif text-2xl font-bold text-[#5A5A40] mb-2">Master Password Tip</h4>
          <p className="text-[#5A5A40]/60 text-sm leading-relaxed">
            Use a passphrase of 4 random words. It's easier to remember and harder for computers to crack. 
            Example: <span className="font-mono font-bold text-[#5A5A40]">correct-horse-battery-staple</span>
          </p>
          <button className="mt-4 text-xs font-bold uppercase tracking-widest text-[#5A5A40] flex items-center gap-2 hover:gap-3 transition-all">
            Security Checklist <ExternalLink size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
