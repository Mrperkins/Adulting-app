import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  HelpCircle, 
  Sparkles, 
  Send, 
  RefreshCw,
  Lightbulb,
  Heart
} from 'lucide-react';
import { GoogleGenAI } from "@google/genai";
import ReactMarkdown from 'react-markdown';

export const Unstuck: React.FC = () => {
  const [input, setInput] = useState('');
  const [response, setResponse] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const getHelp = async () => {
    if (!input.trim()) return;
    
    setIsLoading(true);
    setResponse(null);
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const result = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: input,
        config: {
          systemInstruction: "You are the 'Adulting Companion', a supportive, non-judgmental life admin organizer. Your goal is to help users who are feeling overwhelmed or 'stuck'. Provide small, actionable first steps. Use a warm, encouraging tone. Break down complex tasks into tiny, manageable pieces. If they are feeling emotional, validate their feelings first.",
        },
      });
      
      setResponse(result.text || "I'm here to help, but I couldn't find the right words just now. Try again?");
    } catch (error) {
      console.error("AI Error:", error);
      setResponse("I'm having a little trouble connecting right now. Remember to take a deep breath—you're doing great regardless.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <header className="text-center">
        <div className="inline-flex p-4 rounded-3xl bg-[#5A5A40]/5 text-[#5A5A40] mb-6">
          <HelpCircle size={40} />
        </div>
        <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Feeling Stuck?</h2>
        <p className="text-[#5A5A40]/60 mt-2">
          Tell me what's overwhelming you. I'll help you find the very first, smallest step.
        </p>
      </header>

      <div className="glass-card p-8 space-y-6">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g., 'I have a mountain of laundry and I don't know where to start' or 'I need to find a new doctor but it feels impossible'"
          className="w-full h-32 bg-[#f5f5f0]/50 border border-[#5A5A40]/10 rounded-2xl p-6 text-lg focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20 transition-all resize-none"
        />
        
        <div className="flex justify-end">
          <button 
            onClick={getHelp}
            disabled={isLoading || !input.trim()}
            className="btn-primary flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? <RefreshCw className="animate-spin" size={18} /> : <Sparkles size={18} />}
            {isLoading ? 'Thinking...' : 'Help me start'}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {response && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card p-8 bg-white border-2 border-[#5A5A40]/20"
          >
            <div className="flex items-center gap-3 mb-6 text-[#5A5A40]">
              <Lightbulb size={24} />
              <h3 className="font-serif text-2xl font-bold">Your First Step</h3>
            </div>
            
            <div className="prose prose-stone max-w-none text-[#5A5A40] leading-relaxed">
              <ReactMarkdown>{response}</ReactMarkdown>
            </div>

            <div className="mt-8 pt-6 border-t border-[#5A5A40]/10 flex items-center justify-between">
              <p className="text-xs italic text-[#5A5A40]/60">You've got this. Just one small thing.</p>
              <button 
                onClick={() => { setInput(''); setResponse(null); }}
                className="text-xs font-bold uppercase tracking-widest text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors"
              >
                Start Over
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-12">
        <div className="p-6 rounded-3xl bg-emerald-50 text-emerald-800 flex items-start gap-4">
          <Heart className="shrink-0 mt-1" size={20} />
          <div>
            <h4 className="font-bold text-sm">Self-Compassion First</h4>
            <p className="text-xs mt-1 opacity-80">Being stuck is a normal part of being human. It doesn't mean you're failing.</p>
          </div>
        </div>
        <div className="p-6 rounded-3xl bg-blue-50 text-blue-800 flex items-start gap-4">
          <Sparkles className="shrink-0 mt-1" size={20} />
          <div>
            <h4 className="font-bold text-sm">The 5-Minute Rule</h4>
            <p className="text-xs mt-1 opacity-80">Commit to just 5 minutes. You can stop after that if you want to.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
