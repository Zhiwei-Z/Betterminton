
import React, { useState, useRef, useEffect } from 'react';
import { AppState, AnalysisResult, AnalysisFrame, ReferenceTechnique } from './types';
import { GeminiService } from './services/geminiService';
import { BADMINTON_FOLDER } from './references';

const App: React.FC = () => {
  const [state, setState] = useState<AppState>(AppState.IDLE);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logEndRef = useRef<HTMLDivElement>(null);

  const addLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLogs(prev => [...prev, `[${timestamp}] ${msg}`]);
    console.log(msg);
  };

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  useEffect(() => {
    const checkInitialKey = async () => {
      const selected = await window.aistudio.hasSelectedApiKey();
      setHasKey(selected);
    };
    checkInitialKey();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      addLog(`Loaded video: ${file.name}`);
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      setState(AppState.IDLE);
      setAnalysis(null);
      setLogs([]);
    }
  };

  const handleOpenKeyDialog = async () => {
    addLog('Requesting API Key selection...');
    await window.aistudio.openSelectKey();
    setHasKey(true);
  };

  const extractFrame = (timestamp: number): Promise<string> => {
    return new Promise((resolve) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return resolve('');

      const performCapture = () => {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const MAX_WIDTH = 480; // Lower resolution for thumbnails to save memory
          const scale = Math.min(1, MAX_WIDTH / video.videoWidth);
          canvas.width = video.videoWidth * scale;
          canvas.height = video.videoHeight * scale;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.6).split(',')[1]);
        } else resolve('');
      };

      const onSeeked = () => {
        video.removeEventListener('seeked', onSeeked);
        setTimeout(performCapture, 150);
      };

      video.addEventListener('seeked', onSeeked);
      video.currentTime = Math.min(Math.max(0, timestamp), video.duration || 0);
      setTimeout(() => resolve(''), 4000);
    });
  };

  const runAnalysis = async () => {
    if (!videoFile) return;
    setError(null);
    setState(AppState.ANALYZING);
    setLoadingMsg("AI Coach is scanning movement vectors...");
    addLog('Connecting to Gemini 3 Pro scouting engine...');

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = (reader.result as string).split(',')[1];
        try {
          addLog('Searching reference folder for technique matches...');
          const result = await GeminiService.analyzeBadmintonVideo(base64, description);
          addLog(`Analysis complete. Found ${result.recommendedReferenceIds.length} matching drills.`);
          
          setLoadingMsg("Extracting technical highlights...");
          const updatedKeyframes: AnalysisFrame[] = [];
          for (let i = 0; i < result.keyframes.length; i++) {
            const kf = result.keyframes[i];
            addLog(`Capturing frame at ${kf.timestamp}s...`);
            const imageData = await extractFrame(kf.timestamp);
            updatedKeyframes.push({ ...kf, imageData });
          }
          
          setAnalysis({ ...result, keyframes: updatedKeyframes });
          setState(AppState.RESULTS);
          addLog('Coaching session ready.');
        } catch (err: any) {
          addLog(`Scouting Error: ${err.message}`);
          if (err.message?.includes("Requested entity was not found.")) {
            setHasKey(false);
            setError("Project mismatch. Please select an API key from a paid GCP project.");
            await window.aistudio.openSelectKey();
          } else {
            setError(err.message || "Movement analysis failed. Please try a shorter video.");
          }
          setState(AppState.ERROR);
        }
      };
      reader.readAsDataURL(videoFile);
    } catch (err: any) {
      setError("Initialization failed.");
      setState(AppState.ERROR);
    }
  };

  const matchedReferences = analysis?.recommendedReferenceIds
    .map(id => BADMINTON_FOLDER.find(r => r.id === id))
    .filter((r): r is ReferenceTechnique => !!r) || [];

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-8">
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-center mb-12 gap-6">
        <div className="text-center md:text-left">
          <h1 className="text-5xl font-black bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-500 mb-2 tracking-tighter">
            BADMINTON PRO
          </h1>
          <p className="text-slate-500 font-medium text-lg">Advanced Scouting & Technical Analysis</p>
        </div>
        
        <button 
          onClick={handleOpenKeyDialog}
          className={`group flex items-center gap-3 px-6 py-2.5 rounded-2xl border transition-all text-sm font-bold shadow-lg ${
            hasKey ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-amber-500/10 border-amber-500/30 text-amber-400 animate-pulse hover:scale-105'
          }`}
        >
          <div className={`w-2.5 h-2.5 rounded-full ${hasKey ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]'}`}></div>
          {hasKey ? 'Scouting Active' : 'Enable AI Engine'}
          <svg className="w-4 h-4 opacity-50 group-hover:rotate-12 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /></svg>
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left Control Column */}
        <div className="lg:col-span-4 space-y-8">
          <div className="bg-slate-800 p-8 rounded-[2.5rem] border border-slate-700/50 shadow-2xl backdrop-blur-sm">
            <h2 className="text-xl font-black mb-6 flex items-center gap-3 text-emerald-400">
              <span className="w-1.5 h-7 bg-emerald-500 rounded-full shadow-lg shadow-emerald-500/20"></span>
              Analysis Input
            </h2>
            
            <div className="relative group cursor-pointer mb-8">
              <input type="file" accept="video/*" onChange={handleFileChange} className="absolute inset-0 opacity-0 cursor-pointer z-10" />
              <div className={`border-2 border-dashed rounded-3xl p-10 text-center transition-all duration-300 ${videoFile ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-slate-700 group-hover:border-slate-500 bg-slate-900/50'}`}>
                {videoFile ? (
                  <div className="flex flex-col items-center">
                    <svg className="w-10 h-10 text-emerald-500 mb-2" fill="currentColor" viewBox="0 0 20 20"><path d="M2 6a2 2 0 012-2h12a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6zm14 1a1 1 0 00-1 1v4a1 1 0 001 1h1a1 1 0 001-1V8a1 1 0 00-1-1h-1z" /></svg>
                    <p className="text-emerald-400 font-bold truncate max-w-full text-sm">{videoFile.name}</p>
                  </div>
                ) : (
                  <div className="text-slate-500">
                    <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    <p className="font-black text-xs uppercase tracking-[0.15em]">Drop Movement Clip</p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3 mb-8">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Focus Areas</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. My overhead smash feels slow. Analyze my wrist pronation."
                className="w-full bg-slate-900 border border-slate-700 rounded-3xl p-5 text-sm focus:ring-2 focus:ring-emerald-500 h-32 outline-none text-slate-200 placeholder:text-slate-700 transition-all shadow-inner"
              />
            </div>

            <button
              onClick={runAnalysis}
              disabled={!videoFile || state === AppState.ANALYZING}
              className={`w-full py-5 rounded-3xl font-black text-lg transition-all shadow-xl active:scale-95 ${
                state === AppState.ANALYZING 
                  ? 'bg-slate-700 text-slate-500' 
                  : 'bg-gradient-to-br from-emerald-500 to-cyan-600 text-white hover:shadow-emerald-500/20 hover:scale-[1.01]'
              }`}
            >
              {state === AppState.ANALYZING ? 'Analysing Movement...' : 'Analyze Technique'}
            </button>
          </div>

          <div className="bg-slate-950 p-6 rounded-[2rem] border border-slate-800 shadow-inner h-72 flex flex-col group">
            <h3 className="text-[10px] font-black text-slate-600 uppercase tracking-widest mb-4 flex justify-between items-center">
              <span>Technical Log</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/50 animate-pulse"></span>
            </h3>
            <div className="flex-grow overflow-y-auto font-mono text-[10px] space-y-2 scrollbar-hide">
              {logs.length === 0 && <p className="text-slate-800 italic">Waiting for input telemetry...</p>}
              {logs.map((log, idx) => <div key={idx} className="text-slate-500/80 border-l border-slate-800 pl-3 leading-relaxed">{log}</div>)}
              <div ref={logEndRef} />
            </div>
          </div>
        </div>

        {/* Right Content Column */}
        <div className="lg:col-span-8 space-y-10">
          {videoUrl && state === AppState.IDLE && (
            <div className="bg-slate-800 p-2.5 rounded-[3rem] border border-slate-700/50 shadow-2xl overflow-hidden group">
              <video ref={videoRef} src={videoUrl} controls className="w-full rounded-[2.2rem] aspect-video bg-black shadow-inner" />
              <canvas ref={canvasRef} className="hidden" />
            </div>
          )}

          {state === AppState.ANALYZING && (
            <div className="bg-slate-800/30 border border-slate-700 rounded-[3rem] p-24 text-center min-h-[500px] flex flex-col items-center justify-center backdrop-blur-sm border-dashed">
              <div className="relative w-24 h-24 mb-10">
                <div className="absolute inset-0 border-4 border-emerald-500/10 rounded-full"></div>
                <div className="absolute inset-0 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <svg className="w-8 h-8 text-emerald-500 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                </div>
              </div>
              <h3 className="text-3xl font-black mb-3 tracking-tight">{loadingMsg}</h3>
              <p className="text-slate-500 text-sm max-w-sm mx-auto leading-relaxed">
                Gemini 3 Pro is conducting a frame-by-frame scout of your technique and searching the reference folder for coaching solutions.
              </p>
            </div>
          )}

          {state === AppState.ERROR && (
            <div className="bg-red-500/5 border border-red-500/20 rounded-[3rem] p-16 text-center animate-in zoom-in-95">
              <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-8 shadow-xl">
                 <svg className="w-10 h-10 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
              </div>
              <h3 className="text-2xl font-black text-red-400 mb-3">Scouting Interrupted</h3>
              <p className="text-slate-400 text-sm mb-10 max-w-md mx-auto">{error}</p>
              <button onClick={() => setState(AppState.IDLE)} className="px-10 py-4 bg-slate-800 hover:bg-slate-700 text-white font-black rounded-2xl transition-all border border-slate-700">Try Again</button>
            </div>
          )}

          {state === AppState.RESULTS && analysis && (
            <div className="space-y-12 animate-in fade-in slide-in-from-bottom-12 duration-700">
              {/* Summary Dashboard */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-2 bg-slate-800 p-10 rounded-[3rem] border border-slate-700 shadow-2xl relative overflow-hidden">
                  <div className="absolute -top-10 -right-10 w-40 h-40 bg-emerald-500/5 rounded-full blur-3xl"></div>
                  <h3 className="text-emerald-400 font-black text-xs uppercase tracking-[0.2em] mb-6">Pro Assessment</h3>
                  <p className="text-slate-100 text-lg font-medium leading-relaxed">{analysis.overallAssessment}</p>
                </div>
                
                <div className="bg-slate-800 p-8 rounded-[3rem] border border-slate-700 shadow-2xl space-y-4 flex flex-col justify-center">
                   <div className="p-4 bg-slate-900/50 rounded-2xl border border-slate-700/30">
                      <span className="text-[10px] font-black text-slate-500 uppercase block mb-1">Footwork Dynamics</span>
                      <p className="text-xs text-slate-300 leading-snug">{analysis.footworkAnalysis}</p>
                   </div>
                   <div className="p-4 bg-slate-900/50 rounded-2xl border border-slate-700/30">
                      <span className="text-[10px] font-black text-cyan-500/70 uppercase block mb-1">Kinetic Chain</span>
                      <p className="text-xs text-slate-300 leading-snug">{analysis.armMovementAnalysis}</p>
                   </div>
                </div>
              </div>

              {/* Recommended References Section */}
              <div className="space-y-8">
                <div className="flex items-center gap-4">
                  <h3 className="text-2xl font-black tracking-tight text-white">Recommended References</h3>
                  <div className="h-px bg-slate-800 flex-grow"></div>
                  <span className="px-3 py-1 bg-amber-500/10 text-amber-500 text-[10px] font-black rounded-full uppercase">Found in Library</span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {matchedReferences.map((drill) => (
                    <div key={drill.id} className="bg-slate-800 rounded-[3rem] border border-slate-700 p-8 hover:border-emerald-500/50 transition-all duration-300 group shadow-xl">
                      <div className="flex justify-between items-center mb-6">
                        <span className="px-4 py-1.5 bg-slate-900/80 text-emerald-400 text-[10px] font-black uppercase rounded-xl border border-emerald-500/20">
                          {drill.category}
                        </span>
                        <div className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center text-slate-600 group-hover:text-emerald-400 transition-colors">
                           <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        </div>
                      </div>
                      <h4 className="text-2xl font-black text-white mb-3 group-hover:text-emerald-400 transition-colors">{drill.title}</h4>
                      <p className="text-slate-400 text-sm leading-relaxed mb-8">{drill.description}</p>
                      
                      <div className="aspect-video bg-black rounded-[2rem] overflow-hidden border border-slate-700/50 group-hover:shadow-2xl group-hover:shadow-emerald-500/10 transition-all">
                        <iframe 
                          className="w-full h-full opacity-70 group-hover:opacity-100 transition-opacity" 
                          src={drill.videoUrl} 
                          title={drill.title} 
                          allowFullScreen
                        />
                      </div>
                    </div>
                  ))}
                  {matchedReferences.length === 0 && (
                    <div className="col-span-full py-12 text-center text-slate-600 italic font-medium">
                      The scout couldn't find exact matches in the local folder, but has provided general analysis.
                    </div>
                  )}
                </div>
              </div>

              {/* Technical Breakdown */}
              <div className="space-y-6">
                <h3 className="text-xl font-black text-slate-400 uppercase tracking-widest px-2">Key Sequence Breakdown</h3>
                <div className="grid grid-cols-1 gap-6">
                  {analysis.keyframes.map((kf, i) => (
                    <div key={i} className="bg-slate-800/40 hover:bg-slate-800 rounded-[2.5rem] border border-slate-700/40 p-5 flex flex-col md:flex-row gap-8 items-center transition-all group shadow-sm hover:shadow-xl">
                      <div className="w-full md:w-64 h-40 bg-slate-900 rounded-[2rem] flex-shrink-0 relative overflow-hidden shadow-inner">
                        {kf.imageData ? (
                          <img src={`data:image/jpeg;base64,${kf.imageData}`} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" alt="Moment" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-slate-950">
                            <span className="text-[10px] font-black text-slate-800 uppercase">Snapshot Lost</span>
                          </div>
                        )}
                        <span className="absolute bottom-3 right-3 bg-black/70 backdrop-blur-md px-3 py-1 rounded-xl text-[10px] font-black font-mono border border-white/5">{kf.timestamp.toFixed(2)}s</span>
                        <div className="absolute top-3 left-3">
                           <span className={`px-3 py-1 rounded-xl text-[9px] font-black uppercase shadow-lg ${
                             kf.type === 'good' ? 'bg-emerald-500 text-slate-950' : 
                             kf.type === 'improvement' ? 'bg-amber-500 text-slate-950' : 'bg-slate-700 text-white'
                           }`}>
                             {kf.type}
                           </span>
                        </div>
                      </div>
                      <div className="flex-grow">
                        <p className="text-slate-200 text-base leading-relaxed font-medium">{kf.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      
      <footer className="mt-32 pb-16 border-t border-slate-800 text-center">
         <div className="inline-flex items-center gap-4 mt-10 opacity-30">
            <div className="h-px w-8 bg-slate-500"></div>
            <p className="text-slate-500 text-[9px] font-black uppercase tracking-[0.4em]">Pro Scout Engine &bull; Reference Folder v1.0 &bull; Gemini 3</p>
            <div className="h-px w-8 bg-slate-500"></div>
         </div>
      </footer>
    </div>
  );
};

export default App;
