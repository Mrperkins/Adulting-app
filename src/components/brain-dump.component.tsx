import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Brain, 
  Plus, 
  Trash2, 
  CheckCircle,
  StickyNote,
  Sparkles
} from 'lucide-react';

interface Note {
  id: string;
  text: string;
}

export const BrainDump: React.FC = () => {
  const [notes, setNotes] = useState<Note[]>([]);
  const [currentNote, setCurrentNote] = useState('');

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentNote.trim()) return;
    setNotes([{ id: `${Date.now()}-${Math.random()}`, text: currentNote }, ...notes]);
    setCurrentNote('');
  };

  const removeNote = (id: string) => {
    setNotes(notes.filter((n) => n.id !== id));
  };

  return (
    <div className="space-y-8">
      <header className="text-center max-w-2xl mx-auto">
        <div className="inline-flex p-4 rounded-3xl bg-[#5A5A40]/5 text-[#5A5A40] mb-6">
          <Brain size={40} />
        </div>
        <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Brain Dump</h2>
        <p className="text-[#5A5A40]/60 mt-2">
          Get it out of your head and onto the screen. Don't worry about organizing yet—just clear the space.
        </p>
      </header>

      <form onSubmit={addNote} className="max-w-2xl mx-auto relative">
        <textarea
          value={currentNote}
          onChange={(e) => setCurrentNote(e.target.value)}
          placeholder="Type anything... a worry, a task, a random thought."
          className="w-full h-40 bg-white border border-[#5A5A40]/10 rounded-[2rem] p-8 text-lg focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20 transition-all shadow-sm resize-none"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              addNote(e);
            }
          }}
        />
        <button 
          type="submit"
          className="absolute bottom-6 right-6 btn-primary flex items-center gap-2"
        >
          <Plus size={18} />
          Dump
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence>
          {notes.map((note) => (
            <motion.div
              key={note.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="glass-card p-6 relative group"
            >
              <div className="flex items-start justify-between mb-4">
                <StickyNote size={20} className="text-[#5A5A40]/20" />
                <button
                  onClick={() => removeNote(note.id)}
                  className="p-1 text-[#5A5A40]/20 hover:text-red-400 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <p className="text-[#5A5A40] leading-relaxed">{note.text}</p>
              
              <div className="mt-6 pt-4 border-t border-[#5A5A40]/5 flex justify-between items-center">
                <button className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors flex items-center gap-1">
                  <Plus size={12} />
                  Make Task
                </button>
                <button className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors flex items-center gap-1">
                  <Sparkles size={12} />
                  AI Sort
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {notes.length === 0 && (
        <div className="text-center py-20 opacity-20">
          <p className="font-serif text-xl italic">Your mind is clear. For now.</p>
        </div>
      )}
    </div>
  );
};
