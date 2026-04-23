"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

export default function LandingPage() {
  const router = useRouter();
  const [userName, setUserName] = useState("");
  const [stars, setStars] = useState<{ x: number, y: number, size: number, delay: number }[]>([]);

  useEffect(() => {
    const s = Array.from({ length: 80 }).map(() => ({
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 2 + 0.5,
      delay: Math.random() * 5
    }));
    setStars(s);
  }, []);

  const handleStart = () => {
    if (!userName.trim()) {
      alert("이름을 입력해주세요!");
      return;
    }
    // Navigate to game with name as a query parameter
    router.push(`/game?name=${encodeURIComponent(userName.trim())}`);
  };

  return (
    <main className="relative flex flex-col items-center justify-center min-h-screen w-full select-none overflow-hidden bg-[#050510]">
      {/* Background Stars */}
      {stars.map((s, i) => (
        <div 
          key={i} 
          className="star" 
          style={{ 
            left: `${s.x}%`, 
            top: `${s.y}%`, 
            width: `${s.size}px`, 
            height: `${s.size}px`,
            animationDelay: `${s.delay}s`,
            opacity: Math.random() * 0.7 + 0.3
          }} 
        />
      ))}

      <div className="relative z-10 flex flex-col items-center max-w-4xl w-full text-center px-6 py-8">
        {/* Mascot Container */}
        <div className="relative mb-8 animate-float">
          <div className="relative w-56 h-56 md:w-64 md:h-64 group">
            <div className="absolute inset-0 bg-gradient-to-tr from-[#00f2ff]/30 to-[#bc13fe]/30 rounded-full blur-[50px] opacity-60" />
            
            <div className="absolute inset-0 flex items-center justify-center rounded-full border-2 border-white/10 backdrop-blur-md overflow-hidden bg-white/5 shadow-[0_0_40px_rgba(0,242,255,0.2)]">
               <Image
                src="/inu.png"
                alt="INU Mascot"
                fill
                className="object-contain z-10 p-4"
                priority
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  const fallback = e.currentTarget.parentElement?.querySelector('.placeholder-content');
                  if (fallback) fallback.classList.remove('hidden');
                }}
              />
              <div className="placeholder-content hidden z-0 flex flex-col items-center">
                <div className="w-24 h-24 bg-gradient-to-br from-[#00f2ff] to-[#bc13fe] rounded-full mb-4 animate-pulse flex items-center justify-center shadow-inner">
                  <span className="text-3xl font-black text-white italic">INU</span>
                </div>
                <p className="text-[9px] text-white/40 font-bold uppercase tracking-widest text-center px-4">
                  Please save image as<br/>public/inu.png
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Title Section */}
        <div className="space-y-2 mb-10">
          <h1 className="text-5xl md:text-6xl font-black tracking-tighter leading-none italic">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[#00f2ff] to-white bg-[length:200%_auto] animate-gradient-shift">
              INU
            </span>
            <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-b from-white to-white/40 drop-shadow-[0_10px_10px_rgba(0,0,0,0.5)]">
              벽돌깨기
            </span>
          </h1>
          <p className="text-xs md:text-sm text-white/40 font-bold tracking-[0.4em] uppercase">
            Space Adventure with Mascot
          </p>
        </div>

        {/* Integrated Login & Start UI */}
        <div className="w-full max-w-sm glass-panel p-8 space-y-6 border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.5)]">
          <div className="space-y-2">
            <label className="block text-[10px] font-black uppercase tracking-[0.3em] text-[#00f2ff] text-left ml-1">
              Pilot Designation
            </label>
            <input 
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleStart()}
              placeholder="ENTER YOUR NAME"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-5 py-4 text-center text-white font-bold placeholder:text-white/10 focus:outline-none focus:border-[#00f2ff] focus:bg-white/10 transition-all shadow-inner"
            />
          </div>

          <button 
            onClick={handleStart}
            className="group relative w-full h-16 bg-gradient-to-r from-[#00f2ff] to-[#bc13fe] rounded-xl font-black text-xl transition-all hover:scale-[1.02] active:scale-[0.98] shadow-[0_10px_30px_rgba(0,242,255,0.3)] overflow-hidden"
          >
            <span className="relative z-10 text-white tracking-widest">MISSION START</span>
            <div className="absolute inset-0 bg-white/20 translate-x-[-100%] group-hover:translate-x-0 transition-transform duration-500"></div>
          </button>
        </div>

        {/* Footer Info */}
        <div className="mt-12 flex items-center gap-6 text-[9px] uppercase tracking-[0.4em] text-white/20 font-bold">
          <span>Ver 1.2</span>
          <span className="w-1 h-1 bg-white/10 rounded-full" />
          <span>Powered by Next.js</span>
        </div>
      </div>

      {/* Decorative Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-[#00f2ff]/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-[#bc13fe]/5 blur-[120px] rounded-full pointer-events-none" />

      {/* Student Info Footer */}
      <div className="absolute bottom-6 right-8 text-[13px] font-bold text-white/70 tracking-widest pointer-events-none">
        세무회계학과 202301794 강지우
      </div>

      <style jsx>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-20px) rotate(2deg); }
        }
        @keyframes gradient-shift {
          0% { background-position: 0% center; }
          100% { background-position: 200% center; }
        }
        .animate-float {
          animation: float 5s ease-in-out infinite;
        }
        .animate-gradient-shift {
          animation: gradient-shift 4s linear infinite;
        }
      `}</style>
    </main>
  );
}
