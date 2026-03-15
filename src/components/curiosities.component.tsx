import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  Sparkles, 
  Lightbulb, 
  Compass, 
  ArrowRight,
  RefreshCw,
  BookOpen,
  Coffee
} from 'lucide-react';

export const Curiosities: React.FC = () => {
  const [curiosities] = useState([
    { 
      title: "The 'Tax' Origin", 
      fact: "The word 'tax' comes from the Latin 'taxare', meaning 'to estimate'. In ancient times, it was often paid in grain or livestock.",
      category: "Finance"
    },
    { 
      title: "Why 25 Minutes?", 
      fact: "The Pomodoro Technique uses 25-minute intervals because it's long enough to make progress but short enough to maintain focus without fatigue.",
      category: "Productivity"
    },
    { 
      title: "Laundry Symbols", 
      fact: "A circle inside a square means 'tumble dry'. One dot means low heat, two dots mean medium, and three dots mean high.",
      category: "Home"
    }
  ]);

  const [activeTip, setActiveTip] = useState(0);

  return (
    <div className="space-y-12">
      <header className="text-center max-w-2xl mx-auto">
        <div className="inline-flex p-4 rounded-3xl bg-[#5A5A40]/5 text-[#5A5A40] mb-6">
          <Compass size={40} />
        </div>
        <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Daily Curiosities</h2>
        <p className="text-[#5A5A40]/60 mt-2">
          Small bits of knowledge to make the world of adulting feel a little less mysterious.
        </p>
      </header>

      {/* Main Curiosity Card */}
      <section className="max-w-4xl mx-auto">
        <motion.div 
          key={activeTip}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-card p-12 md:p-20 text-center relative overflow-hidden"
        >
          <div className="absolute top-0 left-0 w-full h-2 bg-[#5A5A40]/10">
            <motion.div 
              className="h-full bg-[#5A5A40]"
              initial={{ width: 0 }}
              animate={{ width: '100%' }}
              transition={{ duration: 10, repeat: Infinity }}
            />
          </div>

          <span className="inline-block px-4 py-1 rounded-full bg-[#5A5A40]/5 text-xs font-bold uppercase tracking-[0.2em] text-[#5A5A40] mb-8">
            {curiosities[activeTip].category}
          </span>
          
          <h3 className="font-serif text-5xl font-bold text-[#5A5A40] mb-8 leading-tight">
            {curiosities[activeTip].title}
          </h3>
          
          <p className="text-2xl text-[#5A5A40]/70 font-serif italic leading-relaxed max-w-2xl mx-auto">
            "{curiosities[activeTip].fact}"
          </p>

          <div className="mt-12 flex justify-center gap-4">
            <button 
              onClick={() => setActiveTip((activeTip + 1) % curiosities.length)}
              className="btn-primary flex items-center gap-2"
            >
              <RefreshCw size={18} />
              Next Curiosity
            </button>
          </div>

          <Sparkles className="absolute top-12 right-12 text-[#5A5A40]/10" size={80} />
          <Lightbulb className="absolute bottom-12 left-12 text-[#5A5A40]/10" size={80} />
        </motion.div>
      </section>

      {/* Quick Tips Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass-card p-8 bg-[#f5f5f0]/50">
          <div className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center text-[#5A5A40] shadow-sm mb-6">
            <BookOpen size={24} />
          </div>
          <h4 className="font-bold text-[#5A5A40] mb-2">Did you know?</h4>
          <p className="text-sm text-[#5A5A40]/60 leading-relaxed">Most libraries offer free access to digital newspapers, magazines, and even streaming services.</p>
        </div>

        <div className="glass-card p-8 bg-[#f5f5f0]/50">
          <div className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center text-[#5A5A40] shadow-sm mb-6">
            <Coffee size={24} />
          </div>
          <h4 className="font-bold text-[#5A5A40] mb-2">Pro Tip</h4>
          <p className="text-sm text-[#5A5A40]/60 leading-relaxed">Drinking water before your first coffee helps prevent the mid-morning caffeine crash.</p>
        </div>

        <div className="glass-card p-8 bg-[#f5f5f0]/50">
          <div className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center text-[#5A5A40] shadow-sm mb-6">
            <Sparkles size={24} />
          </div>
          <h4 className="font-bold text-[#5A5A40] mb-2">Life Hack</h4>
          <p className="text-sm text-[#5A5A40]/60 leading-relaxed">Turn your hangers backward. After a year, donate everything that's still backward—you haven't worn it.</p>
        </div>
      </div>
    </div>
  );
};
