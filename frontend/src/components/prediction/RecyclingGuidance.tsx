import React, { useState } from "react";
import { RecyclingRecommendation } from "@/types/prediction";
import { Recycle, Lightbulb, MapPin, CheckSquare } from "lucide-react";

interface RecyclingGuidanceProps {
  recommendation: RecyclingRecommendation;
  predictedClass: string;
}

export function RecyclingGuidance({ recommendation, predictedClass }: RecyclingGuidanceProps) {
  const [lang, setLang] = useState<"EN" | "BN">("EN");

  const binSplit = recommendation.bin.split(" ");
  const binEmoji = binSplit[0];
  const binName = binSplit.slice(1).join(" ");

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-sm">
      <div className="flex flex-row items-center justify-between p-5 pb-3 border-b border-slate-800/80">
        <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
          <Recycle className="h-4 w-4 text-eco-400" />
          Disposal Action Plan — {predictedClass}
        </h3>
        <div className="flex bg-slate-950 rounded-sm p-0.5 border border-slate-800">
          <button 
            onClick={() => setLang("EN")} 
            className={`px-3 py-1 text-[10px] font-mono rounded-sm transition-colors ${lang === "EN" ? "bg-slate-800 text-white font-semibold" : "text-slate-400 hover:text-slate-200"}`}
          >
            ENG
          </button>
          <button 
            onClick={() => setLang("BN")} 
            className={`px-3 py-1 text-[10px] font-mono rounded-sm transition-colors ${lang === "BN" ? "bg-eco-700 text-white font-semibold" : "text-slate-400 hover:text-slate-200"}`}
          >
            বাংলা
          </button>
        </div>
      </div>

      <div className="space-y-4 p-5">
        {/* Recommended Bin */}
        <div className="bg-slate-950 p-4 rounded-sm border border-slate-800 flex items-center gap-4">
          <div className="text-3xl bg-slate-900 h-14 w-14 flex items-center justify-center rounded-sm border border-slate-800">{binEmoji}</div>
          <div>
            <div className="text-[10px] text-slate-500 font-mono tracking-widest uppercase">Target Receptacle</div>
            <div className="text-lg font-bold text-slate-100 font-display tracking-tight">{binName}</div>
          </div>
        </div>

        {/* Action Checklist */}
        <div className="text-xs text-slate-300 space-y-2 bg-slate-950/60 p-4 rounded-sm border border-slate-800/80">
          <div className="font-semibold text-slate-500 font-mono text-[10px] tracking-widest uppercase mb-2">Checklist</div>
          
          <div className="flex items-start gap-2.5">
             <CheckSquare className="w-4 h-4 text-eco-400 mt-0.5 shrink-0" />
             <span className={lang === "BN" ? "font-bangla text-sm text-slate-200" : "leading-relaxed text-slate-300"}>
               {lang === "EN" ? recommendation.general_instruction : "এই বর্জ্যটি ফেলার আগে ভালোভাবে পরিষ্কার করে নিন। যদি কোনো প্লাস্টিক কোট থাকে, তাহলে তা আলাদা করুন।"}
             </span>
          </div>
        </div>

        {/* Bangladesh Local Context Note */}
        {recommendation.bangladesh_note && (
          <div className="flex items-start gap-3 text-xs bg-eco-950/40 p-4 rounded-sm border border-eco-500/20 text-emerald-100">
            <div className="relative mt-0.5 shrink-0">
              <MapPin className="h-4 w-4 text-eco-400" />
            </div>
            <div>
              <strong className="block text-eco-400 font-mono text-[10px] tracking-widest uppercase mb-1">Local Context (BD)</strong>
              <div className={lang === "BN" ? "font-bangla text-[13px] leading-relaxed text-slate-300" : "leading-relaxed text-slate-300"}>
                {lang === "EN" ? recommendation.bangladesh_note : "স্থানীয় ভাঙ্গারি বা কারখানায় এটি বিক্রি করা যেতে পারে। বাংলাদেশে এর ভালো রিসাইকেল মূল্য রয়েছে।"}
              </div>
            </div>
          </div>
        )}

        {/* Eco Tip */}
        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500 pt-2 border-t border-slate-800/80">
          <Lightbulb className="h-3 w-3 text-amber-400 flex-shrink-0" />
          <span>PRO TIP: CLEAN, SEPARATED MATERIALS YIELD HIGHER RECOVERY RATES.</span>
        </div>
      </div>
    </div>
  );
}
