import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Coffee, 
  Zap,
  Volume2,
  VolumeX
} from 'lucide-react';

export const FocusMode: React.FC = () => {
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [isActive, setIsActive] = useState(false);
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    let interval: any = null;
    if (isActive && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((time) => time - 1);
      }, 1000);
    } else if (timeLeft === 0) {
      setIsActive(false);
      // Play sound if not muted
      if (!isMuted) {
        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
        audio.play().catch(() => {});
      }
      // Switch mode
      if (mode === 'focus') {
        setMode('break');
        setTimeLeft(5 * 60);
      } else {
        setMode('focus');
        setTimeLeft(25 * 60);
      }
    }
    return () => clearInterval(interval);
  }, [isActive, timeLeft, mode, isMuted]);

  const toggleTimer = () => setIsActive(!isActive);
  
  const resetTimer = () => {
    setIsActive(false);
    setTimeLeft(mode === 'focus' ? 25 * 60 : 5 * 60);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const progress = (timeLeft / (mode === 'focus' ? 25 * 60 : 5 * 60)) * 100;

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-12">
      <div className="text-center space-y-2">
        <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">
          {mode === 'focus' ? 'Time to Focus' : 'Take a Breath'}
        </h2>
        <p className="text-[#5A5A40]/60">
          {mode === 'focus' 
            ? 'Deep work, no distractions. You can do anything for 25 minutes.' 
            : 'Step away from the screen. Stretch, hydrate, or just be.'}
        </p>
      </div>

      {/* Timer Display */}
      <div className="relative w-80 h-80 flex items-center justify-center">
        {/* Progress Circle */}
        <svg className="absolute inset-0 w-full h-full -rotate-90">
          <circle
            cx="160"
            cy="160"
            r="150"
            fill="none"
            stroke="#5A5A40"
            strokeWidth="8"
            strokeOpacity="0.05"
          />
          <motion.circle
            cx="160"
            cy="160"
            r="150"
            fill="none"
            stroke="#5A5A40"
            strokeWidth="8"
            strokeDasharray="942"
            animate={{ strokeDashoffset: 942 - (942 * progress) / 100 }}
            transition={{ duration: 1, ease: 'linear' }}
            strokeLinecap="round"
          />
        </svg>

        <div className="text-center z-10">
          <div className="text-7xl font-mono font-bold text-[#5A5A40] tracking-tighter">
            {formatTime(timeLeft)}
          </div>
          <div className="text-xs font-bold uppercase tracking-[0.3em] text-[#5A5A40]/40 mt-2">
            {mode === 'focus' ? 'Focus Session' : 'Short Break'}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-8">
        <button 
          onClick={() => setIsMuted(!isMuted)}
          className="p-4 rounded-full text-[#5A5A40]/40 hover:text-[#5A5A40] hover:bg-[#f5f5f0] transition-all"
        >
          {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
        </button>

        <button 
          onClick={toggleTimer}
          className="w-20 h-20 rounded-full bg-[#5A5A40] text-white flex items-center justify-center shadow-xl shadow-[#5A5A40]/20 hover:scale-105 active:scale-95 transition-all"
        >
          {isActive ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
        </button>

        <button 
          onClick={resetTimer}
          className="p-4 rounded-full text-[#5A5A40]/40 hover:text-[#5A5A40] hover:bg-[#f5f5f0] transition-all"
        >
          <RotateCcw size={24} />
        </button>
      </div>

      {/* Quick Settings */}
      <div className="flex gap-4">
        <button 
          onClick={() => { setMode('focus'); setTimeLeft(25 * 60); setIsActive(false); }}
          className={`px-6 py-2 rounded-full text-sm font-medium transition-all ${mode === 'focus' ? 'bg-[#5A5A40]/10 text-[#5A5A40]' : 'text-[#5A5A40]/40 hover:text-[#5A5A40]'}`}
        >
          Focus (25m)
        </button>
        <button 
          onClick={() => { setMode('break'); setTimeLeft(5 * 60); setIsActive(false); }}
          className={`px-6 py-2 rounded-full text-sm font-medium transition-all ${mode === 'break' ? 'bg-[#5A5A40]/10 text-[#5A5A40]' : 'text-[#5A5A40]/40 hover:text-[#5A5A40]'}`}
        >
          Break (5m)
        </button>
      </div>
    </div>
  );
};
