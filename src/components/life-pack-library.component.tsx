import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  BookOpen, 
  Download, 
  Star, 
  Search, 
  Filter,
  ArrowRight,
  CheckCircle2,
  Lock
} from 'lucide-react';

interface LifePack {
  id: string;
  title: string;
  description: string;
  category: string;
  items: number;
  isPremium: boolean;
  rating: number;
}

export const LifePackLibrary: React.FC = () => {
  const [packs] = useState<LifePack[]>([
    { 
      id: '1', 
      title: 'First Apartment Essentials', 
      description: 'Everything you need to know about renting, utilities, and basic setup.',
      category: 'Home',
      items: 12,
      isPremium: false,
      rating: 4.8
    },
    { 
      id: '2', 
      title: 'Tax Season Survival', 
      description: 'A step-by-step guide to organizing your documents and filing on time.',
      category: 'Finance',
      items: 8,
      isPremium: false,
      rating: 4.9
    },
    { 
      id: '3', 
      title: 'Emergency Preparedness', 
      description: 'What to have in your kit and what to do when things go wrong.',
      category: 'Safety',
      items: 15,
      isPremium: true,
      rating: 4.7
    },
    { 
      id: '4', 
      title: 'Basic Car Maintenance', 
      description: 'Oil changes, tire pressure, and when to actually call a mechanic.',
      category: 'Travel',
      items: 10,
      isPremium: true,
      rating: 4.6
    },
    { 
      id: '5', 
      title: 'Meal Prep for Beginners', 
      description: 'Save money and eat better with these simple Sunday routines.',
      category: 'Health',
      items: 20,
      isPremium: false,
      rating: 4.9
    }
  ]);

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Life Pack Library</h2>
          <p className="text-[#5A5A40]/60 mt-1">Curated guides to help you master the art of being an adult.</p>
        </div>
        <div className="relative w-full md:w-64">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#5A5A40]/30" size={18} />
          <input 
            type="text" 
            placeholder="Search packs..."
            className="w-full bg-white border border-[#5A5A40]/10 rounded-full pl-12 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20"
          />
        </div>
      </header>

      {/* Featured Pack */}
      <section className="bg-[#5A5A40] rounded-[2.5rem] p-8 md:p-12 text-white relative overflow-hidden">
        <div className="relative z-10 max-w-xl">
          <span className="inline-block px-3 py-1 rounded-full bg-white/20 text-[10px] font-bold uppercase tracking-widest mb-4">Featured Pack</span>
          <h3 className="font-serif text-4xl font-bold mb-4">The "I Just Moved" Starter Kit</h3>
          <p className="text-white/80 mb-8 leading-relaxed">
            From changing your address to finding your local grocery store, we've mapped out your first 30 days in a new place.
          </p>
          <button className="bg-white text-[#5A5A40] px-8 py-4 rounded-full font-bold flex items-center gap-2 hover:bg-[#f5f5f0] transition-all">
            Get Started <ArrowRight size={20} />
          </button>
        </div>
        <div className="absolute top-0 right-0 p-12 opacity-10 hidden lg:block">
          <BookOpen size={240} />
        </div>
      </section>

      {/* Categories */}
      <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
        {['All', 'Home', 'Finance', 'Health', 'Safety', 'Travel', 'Career'].map((cat) => (
          <button 
            key={cat}
            className={`px-6 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${cat === 'All' ? 'bg-[#5A5A40] text-white' : 'bg-white border border-[#5A5A40]/10 text-[#5A5A40] hover:bg-[#f5f5f0]'}`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {packs.map((pack, i) => (
          <motion.div
            key={pack.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="glass-card p-6 flex flex-col group cursor-pointer hover:shadow-lg transition-all"
          >
            <div className="flex justify-between items-start mb-4">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#5A5A40]/40">{pack.category}</span>
              {pack.isPremium && <Lock size={14} className="text-amber-500" />}
            </div>
            
            <h4 className="font-serif text-xl font-bold text-[#5A5A40] mb-2 group-hover:text-[#4a4a35] transition-colors">{pack.title}</h4>
            <p className="text-sm text-[#5A5A40]/60 mb-6 flex-1">{pack.description}</p>
            
            <div className="flex items-center justify-between pt-4 border-t border-[#5A5A40]/5">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 text-xs font-bold text-amber-500">
                  <Star size={12} fill="currentColor" />
                  {pack.rating}
                </div>
                <span className="text-[10px] font-bold text-[#5A5A40]/30 uppercase tracking-widest">{pack.items} Items</span>
              </div>
              <button className="p-2 rounded-xl bg-[#f5f5f0] text-[#5A5A40] hover:bg-[#5A5A40] hover:text-white transition-all">
                <Download size={18} />
              </button>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
};
