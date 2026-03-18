import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Camera, 
  Scan, 
  FileText, 
  Wrench, 
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { GoogleGenAI } from "@google/genai";

interface ScanResult {
  brand?: string;
  type?: string;
  tips?: string[];
  manualAdvice?: string;
  error?: string;
}

export const ApplianceScanner: React.FC = () => {
  const [image, setImage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImage(reader.result as string);
        scanAppliance(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const scanAppliance = async (base64Image: string) => {
    setIsScanning(true);
    setResult(null);
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const base64Data = base64Image.split(',')[1];
      
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            parts: [
              { text: "Identify this appliance. Provide the likely brand, model type, and 3 common maintenance tips. Also suggest what to look for in a manual. Format as JSON with keys: brand, type, tips (array), manualAdvice." },
              { inlineData: { mimeType: "image/jpeg", data: base64Data } }
            ]
          }
        ],
        config: { responseMimeType: "application/json" }
      });
      
      let data: ScanResult;
      try {
        data = JSON.parse(response.text || '{}');
      } catch {
        data = { error: "Could not parse appliance data. Try a clearer photo." };
      }
      setResult(data);
    } catch (error) {
      console.error("Scan Error:", error);
      setResult({ error: "Could not identify appliance. Try a clearer photo of the logo or model plate." });
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <header className="text-center">
        <div className="inline-flex p-4 rounded-3xl bg-[#5A5A40]/5 text-[#5A5A40] mb-6">
          <Scan size={40} />
        </div>
        <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Appliance Scanner</h2>
        <p className="text-[#5A5A40]/60 mt-2">
          Take a photo of an appliance or its model plate to find manuals and maintenance tips.
        </p>
      </header>

      <div className="glass-card p-8 flex flex-col items-center justify-center border-2 border-dashed border-[#5A5A40]/20 min-h-[300px] relative overflow-hidden">
        {image ? (
          <div className="w-full space-y-6">
            <div className="relative aspect-video rounded-2xl overflow-hidden bg-black">
              <img src={image} alt="Appliance" className="w-full h-full object-contain" />
              {isScanning && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <div className="flex flex-col items-center gap-4">
                    <RefreshCw className="animate-spin text-white" size={40} />
                    <span className="text-white font-bold tracking-widest uppercase text-xs">Analyzing...</span>
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-center">
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary flex items-center gap-2"
              >
                <Camera size={18} />
                Retake Photo
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center space-y-6">
            <div className="w-20 h-20 rounded-full bg-[#f5f5f0] flex items-center justify-center mx-auto text-[#5A5A40]/30">
              <Camera size={40} />
            </div>
            <div>
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="btn-primary flex items-center gap-2 mx-auto"
              >
                <Camera size={20} />
                Upload or Take Photo
              </button>
              <p className="text-xs text-[#5A5A40]/40 mt-4 uppercase tracking-widest font-bold">Supports JPG, PNG</p>
            </div>
          </div>
        )}
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleImageUpload} 
          accept="image/*" 
          className="hidden" 
        />
      </div>

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {result.error ? (
              <div className="p-6 rounded-3xl bg-red-50 text-red-800 flex items-start gap-4">
                <AlertCircle className="shrink-0 mt-1" size={20} />
                <p className="text-sm font-medium">{result.error}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="glass-card p-8">
                  <div className="flex items-center gap-3 mb-6 text-[#5A5A40]">
                    <CheckCircle2 size={24} />
                    <h3 className="font-serif text-2xl font-bold">Identified</h3>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/40">Brand</p>
                      <p className="text-xl font-bold text-[#5A5A40]">{result.brand}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/40">Type</p>
                      <p className="text-lg text-[#5A5A40]">{result.type}</p>
                    </div>
                    <button className="w-full btn-secondary flex items-center justify-center gap-2 mt-4">
                      <Search size={16} />
                      Search for Manual
                    </button>
                  </div>
                </div>

                <div className="glass-card p-8">
                  <div className="flex items-center gap-3 mb-6 text-[#5A5A40]">
                    <Wrench size={24} />
                    <h3 className="font-serif text-2xl font-bold">Maintenance</h3>
                  </div>
                  <ul className="space-y-3">
                    {result.tips?.map((tip: string, i: number) => (
                      <li key={i} className="flex items-start gap-3 text-sm text-[#5A5A40]/70">
                        <div className="w-1.5 h-1.5 rounded-full bg-[#5A5A40]/30 mt-1.5 shrink-0" />
                        {tip}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-6 p-4 bg-[#f5f5f0] rounded-2xl">
                    <div className="flex items-center gap-2 text-[#5A5A40] mb-2">
                      <FileText size={16} />
                      <span className="text-xs font-bold uppercase tracking-widest">Manual Advice</span>
                    </div>
                    <p className="text-xs text-[#5A5A40]/60 leading-relaxed">{result.manualAdvice}</p>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
