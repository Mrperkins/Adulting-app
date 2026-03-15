import React from 'react';
import { motion } from 'motion/react';
import { 
  Utensils, 
  ShoppingCart, 
  Clock, 
  Flame,
  Plus,
  ChevronRight,
  Heart
} from 'lucide-react';

export const Meals: React.FC = () => {
  const weekPlan = [
    { day: 'Mon', lunch: 'Quinoa Salad', dinner: 'Lentil Soup', prep: '15 min' },
    { day: 'Tue', lunch: 'Leftover Soup', dinner: 'Stir Fry', prep: '20 min' },
    { day: 'Wed', lunch: 'Hummus Wrap', dinner: 'Pasta Primavera', prep: '25 min' },
    { day: 'Thu', lunch: 'Leftover Pasta', dinner: 'Taco Night', prep: '15 min' },
    { day: 'Fri', lunch: 'Taco Salad', dinner: 'Homemade Pizza', prep: '30 min' },
  ];

  const suggestions = [
    { name: 'One-Pan Roasted Veggies', time: '30 min', difficulty: 'Easy', calories: '350 kcal' },
    { name: 'Creamy Mushroom Pasta', time: '20 min', difficulty: 'Medium', calories: '520 kcal' },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Meal Planning</h2>
          <p className="text-[#5A5A40]/60 mt-1">Nourish yourself. You deserve a good meal.</p>
        </div>
        <div className="flex gap-3">
          <button className="btn-secondary flex items-center gap-2">
            <ShoppingCart size={18} />
            Grocery List
          </button>
          <button className="btn-primary flex items-center gap-2">
            <Plus size={18} />
            Add Recipe
          </button>
        </div>
      </header>

      {/* Week View */}
      <section className="glass-card p-8 overflow-hidden">
        <h3 className="font-serif text-2xl font-bold text-[#5A5A40] mb-6">This Week's Menu</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {weekPlan.map((day, i) => (
            <motion.div 
              key={day.day}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.05 }}
              className="p-4 rounded-2xl bg-[#f5f5f0] border border-[#5A5A40]/5 hover:border-[#5A5A40]/20 transition-all"
            >
              <span className="text-xs font-bold text-[#5A5A40]/40 uppercase tracking-widest">{day.day}</span>
              <div className="mt-3 space-y-3">
                <div>
                  <p className="text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/30">Lunch</p>
                  <p className="text-sm font-medium text-[#5A5A40] truncate">{day.lunch}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/30">Dinner</p>
                  <p className="text-sm font-medium text-[#5A5A40] truncate">{day.dinner}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Quick Suggestions */}
        <section className="glass-card p-8">
          <h3 className="font-serif text-2xl font-bold text-[#5A5A40] mb-6">Low Energy Ideas</h3>
          <div className="space-y-4">
            {suggestions.map((recipe, i) => (
              <div key={i} className="flex items-center gap-4 p-4 rounded-2xl hover:bg-[#f5f5f0] transition-colors group cursor-pointer">
                <div className="w-16 h-16 rounded-2xl bg-white flex items-center justify-center text-[#5A5A40]">
                  <Utensils size={24} />
                </div>
                <div className="flex-1">
                  <h4 className="font-medium text-[#5A5A40]">{recipe.name}</h4>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="flex items-center gap-1 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/40">
                      <Clock size={10} />
                      {recipe.time}
                    </span>
                    <span className="flex items-center gap-1 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/40">
                      <Flame size={10} />
                      {recipe.calories}
                    </span>
                  </div>
                </div>
                <ChevronRight size={20} className="text-[#5A5A40]/20 group-hover:text-[#5A5A40] transition-colors" />
              </div>
            ))}
          </div>
        </section>

        {/* Pantry Check */}
        <section className="glass-card p-8 bg-[#5A5A40] text-white relative overflow-hidden">
          <div className="relative z-10">
            <h3 className="font-serif text-2xl font-bold mb-2">Pantry Essentials</h3>
            <p className="text-white/70 text-sm mb-6">Keep these stocked to make cooking easier when you're tired.</p>
            <ul className="space-y-2">
              {['Pasta & Rice', 'Canned Beans', 'Olive Oil', 'Frozen Veggies'].map((item) => (
                <li key={item} className="flex items-center gap-2 text-sm">
                  <div className="w-1.5 h-1.5 rounded-full bg-white/40" />
                  {item}
                </li>
              ))}
            </ul>
            <button className="mt-8 text-sm font-bold uppercase tracking-widest flex items-center gap-2 hover:gap-3 transition-all">
              Full Inventory <ChevronRight size={16} />
            </button>
          </div>
          <div className="absolute top-0 right-0 p-8 opacity-10">
            <Heart size={120} />
          </div>
        </section>
      </div>
    </div>
  );
};
