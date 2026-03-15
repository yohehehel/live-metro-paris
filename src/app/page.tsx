'use client';

import { useState, useEffect } from 'react';

type MetroLine = {
  id: string;
  name: string;
  shortName: string;
  color: string;
  textColor: string;
};

type Stop = {
  name: string;
  stopIds: string[];
};

type Departure = {
  direction: string;
  times: number[];
};

import { Public_Sans } from "next/font/google";
import Image from "next/image";

const publicSans = Public_Sans({ subsets: ["latin"] });

export default function Home() {
  const [lines, setLines] = useState<MetroLine[]>([]);
  const [selectedLine, setSelectedLine] = useState<MetroLine | null>(null);
  const [zoomingLine, setZoomingLine] = useState<MetroLine | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null);
  const [departures, setDepartures] = useState<Departure[] | null>(null);
  
  const [loadingLines, setLoadingLines] = useState(true);
  const [loadingStops, setLoadingStops] = useState(false);
  const [loadingDepartures, setLoadingDepartures] = useState(false);

  // --- Prefetch stations to eliminate delay during zoom transition ---
  const [allStopsCache, setAllStopsCache] = useState<Record<string, Stop[]>>({});

  useEffect(() => {
    fetch('/api/lines')
      .then(res => res.json())
      .then(data => {
        setLines(data);
        setLoadingLines(false);
        // Begin background pre-fetching of stops for all lines to make UI click instant
        data.forEach((line: MetroLine) => {
          fetch(`/api/stops?lineId=${line.id}`)
            .then(r => r.json())
            .then(stopsList => {
               setAllStopsCache(prev => ({...prev, [line.id]: stopsList}));
            })
            .catch(() => {});
        });
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (!selectedLine) {
      setStops([]);
      setSelectedStop(null);
      return;
    }
    
    // Use cached stops if available to eliminate loading spinner, otherwise fetch
    if (allStopsCache[selectedLine.id]) {
       setStops(allStopsCache[selectedLine.id]);
       setLoadingStops(false);
    } else {
       setLoadingStops(true);
       fetch(`/api/stops?lineId=${selectedLine.id}`)
         .then(res => res.json())
         .then(data => {
           setStops(data);
           setAllStopsCache(prev => ({...prev, [selectedLine.id]: data}));
           setLoadingStops(false);
         })
         .catch(console.error);
    }
    
    setSelectedStop(null);
    setDepartures(null);

  }, [selectedLine, allStopsCache]);

  useEffect(() => {
    if (!selectedLine || !selectedStop) {
      setDepartures(null);
      return;
    }

    setLoadingDepartures(true);
    
    // We poll every 30 seconds for real-time feel
    const fetchDepartures = () => {
        fetch(`/api/prim?lineId=${selectedLine.id}&stopIds=${selectedStop.stopIds.join(',')}`)
          .then(res => res.json())
          .then(data => {
            setDepartures(Array.isArray(data) ? data : []);
            setLoadingDepartures(false);
          })
          .catch(console.error);
    };
    
    fetchDepartures();
    const interval = setInterval(fetchDepartures, 30000);
    return () => clearInterval(interval);

  }, [selectedLine, selectedStop]);

  const handleLineClick = (line: MetroLine) => {
    // Start zoom animation
    setZoomingLine(line);
    setTimeout(() => {
      setSelectedLine(line);
      setZoomingLine(null);
    }, 1500); // Increased to 1500ms for a much longer, smoother transition
  };

  const handleBack = () => {
    setSelectedLine(null);
    setStops([]);
    setSelectedStop(null);
    setDepartures(null);
  };

  return (
    <div className={`min-h-screen ${publicSans.className} overflow-x-hidden relative transition-colors duration-[1500ms]`}>
      {/* Dynamic Background Overlay when a line is selected - SOLID COLOR NOW */}
      <div 
        className="fixed inset-0 z-0 transition-opacity duration-[1500ms] pointer-events-none"
        style={{ 
          // Do NOT use zoomingLine.color here! Keep it black while the circle itself is expanding.
          backgroundColor: selectedLine ? `#${selectedLine.color}` : '#0a0a0c',
          opacity: 1 // Full opacity to see the real color
        }}
      />
      
      {/* Content Container */}
      <div className="max-w-[1600px] mx-auto space-y-12 p-6 md:p-12 relative z-10 text-slate-200">
        
        {/* Header - Centered Logo (Always visible, decoupled from line states) */}
        <header className="flex justify-center mb-16 w-full relative z-20">
           <div className={`relative h-20 w-[204px] md:h-28 md:w-[285px] mt-10 rounded-2xl overflow-hidden shadow-[0_0_20px_rgba(0,0,0,0.5)] bg-[#111] p-2`}>
             <Image src="/logo.png" alt="Logo" fill className="object-contain" priority />
           </div>
        </header>

        {/* Dynamic Content */}
        {loadingLines ? (
            <div className="flex justify-center">
               <div className="text-slate-500 animate-pulse text-xl">Chargement du réseau...</div>
            </div>
        ) : (
            <div className="space-y-12">
              
              {/* Home Line Selector Grid (Hidden when a line is selected) */}
              {!selectedLine && (
                <section className="flex justify-center items-center w-full animate-fade-in-up">
                  <div className="grid grid-cols-4 md:grid-cols-8 gap-6 md:gap-x-12 md:gap-y-12 max-w-6xl mx-auto px-4 relative">
                    {lines.map((line) => {
                      const isZooming = zoomingLine?.id === line.id;
                      return (
                        <div key={line.id} className="relative flex items-center justify-center w-16 h-16 md:w-20 md:h-20">
                           {/* Invisible placeholder to keep grid layout intact while zooming element is fixed */}
                           
                           <button
                             onClick={() => handleLineClick(line)}
                             className={`rounded-full flex items-center justify-center text-2xl md:text-3xl font-bold font-sans transition-all duration-[1500ms] ease-in-out
                               ${isZooming 
                                   ? 'scale-[200] z-[100] cursor-default' // Massive scale to cover the screen fluidly
                                   : 'relative w-16 h-16 md:w-20 md:h-20 hover:scale-[1.3] hover:shadow-2xl hover:z-20 opacity-90 hover:opacity-100 active:scale-95 drop-shadow-xl'
                               }
                               ${zoomingLine && !isZooming ? 'opacity-0 scale-50' : ''}
                             `}
                             style={{
                               backgroundColor: `#${line.color}`,
                               color: `#${line.textColor}`,
                               boxShadow: isZooming ? 'none' : `0 0 30px #${line.color}aa`,
                               transformOrigin: 'center center'
                             }}
                           >
                             {/* Line Text disappears fast when expanding */}
                             <span className={isZooming ? 'opacity-0 transition-opacity duration-300' : 'opacity-100 transition-opacity duration-500 pointer-events-none'}>
                                {line.shortName}
                             </span>
                           </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Horizontal Map */}
              {selectedLine && (
                <section className="bg-slate-900/60 border border-slate-700/50 rounded-[3rem] p-8 md:p-12 backdrop-blur-3xl shadow-2xl relative overflow-hidden transition-all duration-[1000ms] animate-fade-in-up">
                  <div className="flex justify-between items-center mb-16">
                    <h2 className="text-3xl md:text-5xl font-black text-white flex items-center gap-6">
                      Ligne
                      <span 
                        className="w-16 h-16 md:w-20 md:h-20 rounded-full flex items-center justify-center text-2xl md:text-4xl font-bold shadow-lg"
                        style={{ backgroundColor: `#${selectedLine.color}`, color: `#${selectedLine.textColor}` }}
                      >
                        {selectedLine.shortName}
                      </span>
                    </h2>
                    <button 
                       onClick={handleBack}
                       className="px-6 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors flex items-center gap-2"
                       style={{ color: `#${selectedLine.color}` }}
                    >
                       ← Retour aux lignes
                    </button>
                  </div>
                  
                  {loadingStops ? (
                     <div className="flex justify-center py-20">
                       <div className="w-12 h-12 border-4 border-slate-600 border-t-white rounded-full animate-spin"></div>
                     </div>
                  ) : (
                     <div className="relative overflow-x-auto overflow-y-hidden pb-[180px] pt-8 custom-scrollbar">
                        <div className="flex flex-nowrap items-start min-w-max px-8 relative">
                           {stops.map((stop, i) => {
                             const isSelected = selectedStop?.name === stop.name;
                             return (
                               <div key={i} className="relative flex flex-col items-center flex-1 min-w-[100px] max-w-[160px] group cursor-pointer" onClick={() => setSelectedStop(stop)}>
                                  
                                  {/* Connecting Line Segment (draws from center of this dot to the next) */}
                                  {i < stops.length - 1 && (
                                    <div 
                                      className="absolute h-4 top-[26px] left-1/2 w-full opacity-100 z-0"
                                      style={{ backgroundColor: `#${selectedLine.color}` }}
                                    />
                                  )}

                                  {/* Node Dot */}
                                  <div 
                                    className={`w-8 h-8 mt-[20px] rounded-full border-[5px] z-10 transition-all duration-300 ${
                                      isSelected 
                                        ? 'bg-white scale-[1.8] ring-4 ring-white/30' 
                                        : 'bg-white group-hover:scale-125'
                                    }`}
                                    style={{ borderColor: `#${selectedLine.color}` }}
                                  />
                                  
                                  {/* Stop Name angled text - Bold per user request */}
                                  <div className={`absolute top-20 left-1/2 origin-top-left font-extrabold rotate-[40deg] text-[15px] md:text-lg whitespace-nowrap transition-colors ${
                                    isSelected ? 'text-white scale-110 drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]' : 'text-slate-300 group-hover:text-white'
                                  }`}>
                                    {stop.name}
                                  </div>
                               </div>
                             );
                           })}
                        </div>
                     </div>
                  )}
                </section>
              )}

              {/* Modern 2018+ SIEL Display */}
              {selectedLine && selectedStop && (
                 <section className="animate-fade-in-up w-full max-w-6xl mx-auto mt-4 px-4 pb-12">
                    <h2 className="text-xl font-semibold mb-8 text-slate-400 uppercase tracking-widest text-sm text-center">Prochains Passages - {selectedStop.name}</h2>
                    
                    {loadingDepartures ? (
                        <div className="flex items-center justify-center p-12 text-2xl animate-pulse tracking-[0.2em] font-bold text-white">
                            INTERROGATION DU RÉSEAU...
                        </div>
                    ) : departures && departures.length > 0 ? (
                        <div className="flex flex-col xl:flex-row gap-8 justify-center items-stretch w-full">
                          {departures.map((dep, idx) => (
                             <div key={idx} className="flex-1 max-w-[800px] w-full bg-black rounded-lg overflow-hidden border border-[#222] shadow-[0_20px_50px_rgba(0,0,0,0.5)] flex flex-col">
                                
                                {/* Top Header */}
                                <div className="flex items-center gap-4 bg-[#0a0a0a] p-4 md:p-6 border-b border-[#222]">
                                   {/* (M) Logo */}
                                   <div className="w-12 h-12 md:w-14 md:h-14 shrink-0 rounded-full border-[3px] border-white flex items-center justify-center">
                                      <span className="text-white font-bold text-2xl md:text-3xl font-sans leading-none mt-[2px]">M</span>
                                   </div>
                                   {/* Line Badge */}
                                   <div 
                                      className="w-12 h-12 md:w-14 md:h-14 shrink-0 rounded-full flex items-center justify-center text-2xl md:text-3xl font-bold font-sans leading-none"
                                      style={{ backgroundColor: `#${selectedLine.color}`, color: `#${selectedLine.textColor}` }}
                                   >
                                      {selectedLine.shortName}
                                   </div>
                                   {/* Direction / Terminus */}
                                   <h3 className="text-3xl md:text-4xl font-bold text-white truncate font-sans tracking-tight ml-2">
                                      {dep.direction.replace(/Direction /ig, '')}
                                   </h3>
                                </div>

                                {/* Main Screen */}
                                <div className="flex flex-1 min-h-[160px] md:min-h-[220px]">
                                   {/* Left: Timings */}
                                   <div className="flex-[2] flex flex-col justify-center px-6 md:px-12 py-6 border-r-2 border-[#222] relative bg-[#050505]">
                                      <div className="flex justify-between w-full text-slate-400 text-sm md:text-lg font-semibold mb-2 px-4 md:px-16">
                                         <span>1er métro</span>
                                         <span>2e métro</span>
                                      </div>
                                      <div className="flex justify-between items-center w-full font-black text-[5rem] md:text-[7.5rem] tracking-tighter" style={{ color: `#${selectedLine.color}` }}>
                                         <span className="w-1/3 text-center leading-none">{dep.times[0] !== undefined ? (dep.times[0] === 0 ? '0' : dep.times[0]) : '-'}</span>
                                         <span className="text-white font-light mx-2 md:mx-4 text-6xl md:text-8xl opacity-50 pb-4">|</span>
                                         <span className="w-1/3 text-center leading-none">{dep.times[1] !== undefined ? (dep.times[1] === 0 ? '0' : dep.times[1]) : '-'}</span>
                                      </div>
                                   </div>

                                   {/* Right: Info Panel */}
                                   <div className="flex-1 bg-[#333] hidden sm:flex flex-col items-end p-4 md:p-6 opacity-95">
                                      <div className="bg-[#111] text-[#ffb400] font-mono text-2xl md:text-3xl px-4 py-1 rounded shadow-inner" suppressHydrationWarning>
                                         {new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                      </div>
                                      {/* Traffic Info Placeholder text (Optional context like screenshot) */}
                                      <p className="text-white mt-8 text-base md:text-lg text-right px-2 leading-relaxed opacity-90 font-medium">
                                         Trafic régulier sur l&apos;ensemble de la ligne.
                                      </p>
                                   </div>
                                </div>

                                {/* Bottom Color Trim */}
                                <div 
                                   className="h-5 md:h-6 w-full"
                                   style={{ backgroundColor: `#${selectedLine.color}` }}
                                />
                             </div>
                          ))}
                        </div>
                    ) : (
                        <div className="flex items-center justify-center p-12 text-2xl animate-pulse tracking-[0.2em] font-bold text-[#ffb400]">
                            PAS DE SERVICE PREVU
                        </div>
                    )}
                 </section>
              )}
            </div>
        )}
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in-up {
          animation: fadeInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .animate-fade-in-down {
          animation: fadeInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) reverse forwards;
        }
        .custom-scrollbar::-webkit-scrollbar {
          height: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.05);
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.2);
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.3);
        }
      `}} />
    </div>
  );
}
