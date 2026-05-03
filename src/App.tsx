import { useState, useRef, useEffect } from 'react';
import { 
  Camera, Upload, ShieldAlert, Info, RotateCcw, 
  Volume2, AlertTriangle, Languages, ChevronRight, Leaf,
  LayoutDashboard, History, Scan, Activity, TrendingUp, BarChart3,
  Calendar, MapPin, X, Cpu, Search, Database, Fingerprint,
  Bell, User as UserIcon, Home, CloudRain, PhoneCall, Users, HelpCircle,
  TrendingDown, Globe, Menu, Siren, CheckCircle2, Check, LogOut
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { analyzeCrop } from './services/geminiService';
import { CropDiagnosis, Severity, WeatherData, Expert, CropTip } from './types';
import { auth, db } from './lib/firebase';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  addDoc, 
  setDoc,
  doc,
  serverTimestamp
} from 'firebase/firestore';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

type ViewMode = 'WELCOME' | 'AUTH' | 'HOME' | 'REPORT' | 'RESULT' | 'HISTORY' | 'WEATHER' | 'EXPERTS' | 'TIPS' | 'HELP';

export default function App() {
  const [view, setView] = useState<ViewMode>('WELCOME');
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [lang, setLang] = useState<'EN' | 'HI' | 'KA'>('EN');
  const [history, setHistory] = useState<CropDiagnosis[]>([]);
  const [image, setImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [diagnosis, setDiagnosis] = useState<CropDiagnosis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isAuthReady, setIsAuthReady] = useState(false);

  const [weather] = useState<WeatherData>({
    temp: 28,
    condition: 'Light Rain',
    humidity: '72%',
    wind: '12 km/h',
    rainfall: '2.4 mm',
    alert: {
      type: 'Heavy Rain Alert',
      message: 'Heavy rain expected in your area from 20 May to 22 May. Protect your seedlings.',
      date: 'May 20 - 22'
    }
  });

  const [experts] = useState<Expert[]>([
    { id: '1', name: 'Dr. Ramesh Kumar', specialty: 'Agricultural Scientist', rating: 5.0, reviews: 120, distance: '1.2 km', avatar: 'https://i.pravatar.cc/150?u=1' },
    { id: '2', name: 'Krishi Seva Kendra', specialty: 'Agriculture Center', rating: 4.7, reviews: 98, distance: '2.5 km', avatar: 'https://i.pravatar.cc/150?u=2' },
    { id: '3', name: 'S. Patil', specialty: 'Crop Consultant', rating: 4.6, reviews: 76, distance: '3.1 km', avatar: 'https://i.pravatar.cc/150?u=3' },
  ]);

  const [tips] = useState<CropTip[]>([
    { id: '1', title: 'Organic Pest Control', description: 'Using Neem oil is effective against soft-bodied insects like aphids and mites.', category: 'Protection', readTime: '3 min' },
    { id: '2', title: 'Soil Nutrition Guide', description: 'Understand the N-P-K balance required for leafy greens in summer.', category: 'Nutrition', readTime: '5 min' },
    { id: '3', title: 'Smart Irrigation', description: 'Drip irrigation can save up to 40% water compared to surface watering.', category: 'Water', readTime: '4 min' },
  ]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
      if (u) {
        // Create user doc if it doesn't exist
        const userRef = doc(db, 'users', u.uid);
        setDoc(userRef, {
          uid: u.uid,
          email: u.email,
          name: u.displayName || 'Farmer',
          createdAt: serverTimestamp()
        }, { merge: true }).catch(err => console.error("Error updating user", err));
        
        if (view === 'WELCOME' || view === 'AUTH') setView('HOME');
      } else {
        if (view !== 'WELCOME') setView('AUTH');
      }
    });
    return () => unsubscribe();
  }, [view]);

  useEffect(() => {
    if (!user) {
      setHistory([]);
      return;
    }

    const q = query(
      collection(db, 'reports'),
      where('userId', '==', user.uid),
      orderBy('timestamp', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const reports = snapshot.docs.map(doc => ({
        ...doc.data().data,
        id: doc.id,
        timestamp: doc.data().timestamp,
        imageUrl: doc.data().imageUrl,
        status: doc.data().status
      })) as CropDiagnosis[];
      setHistory(reports);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, 'reports');
    });

    return () => unsubscribe();
  }, [user]);

  const handleLogin = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      setError("Login failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    signOut(auth);
  };

  const handleDiagnose = async () => {
    if (!image && !selectedCategory) {
      setError("Please provide an image or select a problem type.");
      return;
    }
    if (!user) {
      setError("Please sign in to save reports.");
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const result = await analyzeCrop({ 
        text: `Emergency report: ${selectedCategory || 'General issue'}. Please provide diagnosis and action plan.`, 
        image: image || undefined 
      });
      
      const reportData = {
        userId: user.uid,
        timestamp: Date.now(),
        issue: result.issue,
        severity: result.severity,
        imageUrl: image || null,
        status: 'open',
        data: result
      };

      await addDoc(collection(db, 'reports'), reportData);
      
      const enrichedResult = {
        ...result,
        id: 'new-report', // Firestore will provide real ID in snapshot
        timestamp: Date.now(),
        imageUrl: image || undefined
      };
      setDiagnosis(enrichedResult);
      setView('RESULT');
    } catch (err) {
      console.error(err);
      setError("Analysis failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const speak = (text: string) => {
    const utterance = new SpeechSynthesisUtterance(text);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-emerald-500 selection:text-white">
      <AnimatePresence mode="wait">
        
        {view === 'WELCOME' && (
          <motion.div 
            key="welcome"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] onboarding-gradient flex flex-col items-center justify-between p-10 text-center"
          >
            <div className="mt-20 space-y-6 flex flex-col items-center">
              <div className="w-32 h-32 bg-emerald-600 rounded-[2.5rem] flex items-center justify-center shadow-2xl relative overflow-hidden group">
                <Leaf className="w-16 h-16 text-white relative z-10" />
                <div className="absolute inset-0 bg-white/10 translate-y-full group-hover:translate-y-0 transition-transform duration-500" />
              </div>
              <div className="space-y-2">
                <h1 className="text-4xl font-black tracking-tighter text-emerald-900 leading-[0.9]">
                  Crop Emergency<br />Assistant
                </h1>
                <p className="text-slate-500 font-medium text-sm max-w-[200px] mx-auto py-2">
                  Smart help for your crops, when you need it most.
                </p>
              </div>
            </div>

            <div className="w-full space-y-4 mb-10 max-w-sm">
              <button 
                onClick={() => setView(user ? 'HOME' : 'AUTH')}
                className="w-full py-5 bg-emerald-700 text-white rounded-2xl font-black uppercase text-sm tracking-widest shadow-xl shadow-emerald-900/10 hover:bg-emerald-800 transition-all active:scale-95"
              >
                {lang === 'EN' ? 'Get Started' : lang === 'HI' ? 'शुरू करें' : 'ಪ್ರಾರಂಭಿಸಿ'}
              </button>
              <div className="flex gap-2">
                {['EN', 'HI', 'KA'].map((l) => (
                  <button 
                    key={l}
                    onClick={() => setLang(l as any)}
                    className={`flex-1 py-4 rounded-2xl font-black text-xs transition-all border ${
                      lang === l ? 'bg-emerald-600 border-emerald-600 text-white shadow-lg' : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {l === 'EN' ? 'English' : l === 'HI' ? 'हिन्दी' : 'ಕನ್ನಡ'}
                  </button>
                ))}
              </div>
            </div>
            
            <div className="absolute bottom-0 left-0 right-0 h-1/2 z-[-1] opacity-60">
              <img src="https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&q=80&w=1000" className="w-full h-full object-cover object-top" style={{ maskImage: 'linear-gradient(to top, white, transparent)' }} />
            </div>
          </motion.div>
        )}

        {view === 'AUTH' && (
          <motion.div 
            key="auth"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="fixed inset-0 z-[100] bg-white flex flex-col items-center justify-center p-10 text-center"
          >
            <div className="w-24 h-24 bg-emerald-100 rounded-3xl flex items-center justify-center mb-8 text-emerald-600">
              <UserIcon size={40} />
            </div>
            <h2 className="text-3xl font-black tracking-tighter text-slate-900 mb-2">Welcome to AgriScan</h2>
            <p className="text-slate-500 font-medium text-sm mb-12 max-w-[250px]">
              Sign in to save your crop history and get personalized help from experts.
            </p>
            
            <button 
              onClick={handleLogin}
              disabled={isLoading}
              className="w-full max-w-xs py-5 bg-emerald-700 text-white rounded-2xl font-black uppercase text-sm tracking-widest shadow-xl shadow-emerald-900/10 hover:bg-emerald-800 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3"
            >
              <Globe size={18} /> {isLoading ? 'Authenticating...' : 'Sign in with Google'}
            </button>
            
            <button 
              onClick={() => setView('WELCOME')}
              className="mt-6 text-xs font-black uppercase tracking-widest text-slate-400 hover:text-slate-600"
            >
              Back to Start
            </button>
          </motion.div>
        )}

        {view !== 'WELCOME' && view !== 'AUTH' && (
          <motion.div 
            key="main"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="pb-28"
          >
            {/* Header */}
            <header className="sticky top-0 z-[60] bg-white/80 backdrop-blur-xl border-b border-slate-100 px-6 h-16 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button className="p-2 -ml-2 text-slate-400 hover:text-slate-900 transition-colors">
                  <Menu className="w-6 h-6" />
                </button>
                <div className="flex flex-col">
                  <h2 className="text-sm font-black uppercase tracking-tighter text-emerald-900">Crop Assistant</h2>
                  <p className="text-[10px] technical-label !text-slate-400 font-bold uppercase">Field Ready</p>
                </div>
              </div>
              <button className="p-2 relative text-slate-400 hover:text-slate-900 transition-colors">
                <Bell className="w-6 h-6" />
                <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-rose-500 rounded-full border-2 border-white" />
              </button>
            </header>

            <main className="max-w-xl mx-auto px-6 pt-6">
              <AnimatePresence mode="wait">
                
                {view === 'HOME' && (
                  <motion.div 
                    key="home"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    className="space-y-8"
                  >
                    <div className="space-y-1">
                      <h3 className="text-2xl font-black text-slate-900">
                        {lang === 'EN' ? 'Hello, Farmer 👋' : lang === 'HI' ? 'नमस्ते, किसान 👋' : 'ನಮಸ್ಕಾರ, ರೈತರೆ 👋'}
                      </h3>
                      <p className="text-slate-500 text-sm font-medium">
                        {lang === 'EN' ? 'How can we help you today?' : lang === 'HI' ? 'आज हम आपकी क्या मदद कर सकते हैं?' : 'ಇಂದು ನಾವು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?'}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="glass-panel p-5 bg-gradient-to-br from-indigo-600 to-indigo-800 text-white rounded-3xl space-y-3 shadow-lg shadow-indigo-900/10">
                        <div className="flex items-center justify-between">
                          <TrendingUp className="w-5 h-5 text-indigo-200" />
                          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-200">Market</span>
                        </div>
                        <div>
                          <p className="text-2xl font-black">₹4,250</p>
                          <p className="text-[10px] font-bold text-indigo-100 uppercase">+12% this week</p>
                        </div>
                      </div>
                      <div className="glass-panel p-5 bg-white border border-slate-100 rounded-3xl space-y-3">
                         <div className="flex items-center justify-between">
                           <ShieldAlert className="w-5 h-5 text-rose-500" />
                           <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Outbreak</span>
                         </div>
                         <div>
                           <p className="text-lg font-black text-slate-900 leading-tight">Leaf Rust</p>
                           <p className="text-[10px] font-bold text-rose-500 uppercase">Alert in 5km radius</p>
                         </div>
                      </div>
                    </div>

                    <button 
                      onClick={() => setView('REPORT')}
                      className="w-full bg-emerald-700 text-white p-6 rounded-[2rem] flex items-center justify-between group transition-transform active:scale-[0.98] shadow-lg shadow-emerald-900/10"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-rose-500 rounded-2xl flex items-center justify-center font-black text-xs">
                          SOS
                        </div>
                        <div className="text-left">
                          <p className="font-black text-lg uppercase leading-none mb-1">Report an Emergency</p>
                          <p className="text-emerald-100 text-[10px] font-medium leading-tight">Get immediate help for crop related emergencies</p>
                        </div>
                      </div>
                      <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center group-hover:translate-x-1 transition-transform">
                        <ChevronRight className="w-6 h-6" />
                      </div>
                    </button>

                    <div className="space-y-4">
                      <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 ml-1">Quick Assistance</h2>
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          { id: 'REPORT', label: 'Identify Problem', sub: 'Diagnose issues', icon: Search, color: 'text-emerald-600', iconBg: 'bg-emerald-50' },
                          { id: 'TIPS', label: 'Pest & Disease', sub: 'Info & Solutions', icon: Activity, color: 'text-emerald-600', iconBg: 'bg-emerald-50' },
                          { id: 'WEATHER', label: 'Weather Alert', sub: 'Live updates', icon: CloudRain, color: 'text-blue-500', iconBg: 'bg-blue-50' },
                          { id: 'HELP', label: 'Helpline', sub: 'Call experts', icon: PhoneCall, color: 'text-emerald-600', iconBg: 'bg-emerald-50' },
                          { id: 'EXPERTS', label: 'Nearby Experts', sub: 'Find local help', icon: Users, color: 'text-emerald-600', iconBg: 'bg-emerald-50' },
                          { id: 'TIPS', label: 'Crop Care Tips', sub: 'Best practices', icon: Leaf, color: 'text-emerald-600', iconBg: 'bg-emerald-50' },
                        ].map((item) => (
                          <button 
                            key={item.label}
                            onClick={() => setView(item.id as ViewMode)}
                            className="flex flex-col items-center text-center p-3 py-5 rounded-[1.5rem] bg-white border border-slate-50 transition-all duration-300 group active:scale-95 shadow-[0_4px_20px_rgba(0,0,0,0.02)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.06)] hover:border-emerald-100 hover:translate-y-[-2px]"
                          >
                            <div className={`p-4 rounded-2xl mb-3 transition-all duration-300 group-hover:scale-110 shadow-sm ${item.iconBg} ${item.color}`}>
                              <item.icon className="w-5 h-5" />
                            </div>
                            <span className="text-[9px] font-black uppercase tracking-tight text-slate-900 leading-tight mb-1">
                              {item.label}
                            </span>
                            <span className="text-[7px] font-bold text-slate-400 uppercase tracking-tighter opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                              {item.sub}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}

                {view === 'REPORT' && (
                  <motion.div 
                    key="report"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="space-y-6"
                  >
                    <div className="flex items-center gap-4 mb-4">
                      <button onClick={() => setView('HOME')} className="p-2 -ml-2 text-slate-400 hover:text-slate-900 transition-colors">
                        <X className="w-6 h-6" />
                      </button>
                      <h2 className="text-xl font-black uppercase tracking-tighter">Report Emergency</h2>
                    </div>

                    <div className="space-y-3">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Select Crop</label>
                      <div className="relative group">
                        <select className="w-full p-5 bg-white border border-slate-100 rounded-[1.5rem] font-black text-sm appearance-none outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/5 transition-all shadow-sm group-hover:border-slate-200">
                          <option>Rice</option>
                          <option>Wheat</option>
                          <option>Maize</option>
                          <option>Tomato</option>
                          <option>Coffee</option>
                        </select>
                        <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 group-hover:text-emerald-600 transition-colors">
                          <ChevronRight className="w-5 h-5 rotate-90" />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Type of Problem</label>
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          { name: 'Pest Attack', icon: '🐛' },
                          { name: 'Disease', icon: '🦠' },
                          { name: 'Drought', icon: '🏜️' },
                          { name: 'Flood', icon: '🌊' },
                          { name: 'Hailstorm', icon: '🌨️' },
                          { name: 'Other', icon: '❓' }
                        ].map(cat => (
                          <button 
                            key={cat.name}
                            onClick={() => setSelectedCategory(cat.name)}
                            className={`flex flex-col items-center gap-3 p-4 rounded-[1.5rem] border-2 transition-all duration-300 active:scale-95 ${
                              selectedCategory === cat.name 
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-lg shadow-emerald-600/20 translate-y-[-2px]' 
                                : 'bg-white border-slate-50 text-slate-900 shadow-sm hover:border-emerald-100 hover:bg-emerald-50/30'
                            }`}
                          >
                            <span className="text-2xl drop-shadow-sm">{cat.icon}</span>
                            <span className="text-[9px] font-black uppercase tracking-tight text-center leading-tight">{cat.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3">
                       <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Upload Photo</label>
                       <div 
                         onClick={() => fileInputRef.current?.click()}
                         className="aspect-video rounded-[2rem] border-2 border-dashed border-slate-100 bg-white/50 flex flex-col items-center justify-center p-8 gap-4 hover:border-emerald-500 hover:bg-emerald-50/30 transition-all cursor-pointer overflow-hidden relative group"
                       >
                         {image ? (
                           <motion.img 
                             initial={{ opacity: 0, scale: 1.1 }}
                             animate={{ opacity: 1, scale: 1 }}
                             src={image} 
                             className="absolute inset-0 w-full h-full object-cover" 
                           />
                         ) : (
                           <>
                              <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center shadow-sm text-slate-300 group-hover:text-emerald-500 group-hover:scale-110 transition-all">
                                <Camera className="w-7 h-7" />
                              </div>
                              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 group-hover:text-emerald-600">Tap to upload photos</p>
                           </>
                         )}
                         <input type="file" ref={fileInputRef} onChange={(e) => {
                           const file = e.target.files?.[0];
                           if (file) {
                             const reader = new FileReader();
                             reader.onloadend = () => setImage(reader.result as string);
                             reader.readAsDataURL(file);
                           }
                         }} className="hidden" />
                       </div>
                       <p className="text-[9px] font-bold text-slate-400 px-2 italic text-center">Add clear images of the affected crop</p>
                    </div>

                    <button 
                      onClick={async () => {
                        if (!image && !selectedCategory) {
                          setError("Provide image or select category");
                          return;
                        }
                        setIsLocating(true);
                        await new Promise(r => setTimeout(r, 1500));
                        setIsLocating(false);
                        handleDiagnose();
                      }}
                      disabled={isLoading || isLocating}
                      className="w-full h-20 bg-emerald-700 text-white rounded-2xl font-black uppercase text-sm tracking-widest shadow-xl disabled:opacity-50 active:scale-95 transition-all relative overflow-hidden"
                    >
                      <AnimatePresence mode="wait">
                        {isLocating ? (
                          <motion.div 
                            key="locating"
                            initial={{ y: 20, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={{ y: -20, opacity: 0 }}
                            className="flex items-center justify-center gap-3"
                          >
                            <MapPin className="animate-bounce" /> Locating SOS Point...
                          </motion.div>
                        ) : (
                          <motion.span 
                            key="submit"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                          >
                            {isLoading ? 'AI Analyzing...' : 'Broadcast Emergency'}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>
                    {error && <p className="text-rose-500 text-[10px] font-black text-center mt-2 uppercase tracking-widest bg-rose-50 p-3 rounded-xl border border-rose-100">{error}</p>}
                  </motion.div>
                )}

                {view === 'RESULT' && diagnosis && (
                  <motion.div 
                    key="result"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="space-y-6"
                  >
                    <div className="flex items-center gap-4 mb-4">
                      <button onClick={() => setView('HOME')} className="p-2 -ml-2 text-slate-400 hover:text-slate-900 transition-colors">
                        <ChevronRight className="w-6 h-6 rotate-180" />
                      </button>
                      <h2 className="text-xl font-black uppercase tracking-tighter">Diagnosis Result</h2>
                    </div>

                    <div className="px-2 space-y-6">
                      <div className="glass-panel overflow-hidden rounded-[2.5rem] bg-white">
                        <div className="relative aspect-square sm:aspect-video">
                          {diagnosis.imageUrl ? (
                            <img src={diagnosis.imageUrl} className="w-full h-full object-cover" />
                          ) : (
                            <img src="https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=800" className="w-full h-full object-cover" />
                          )}
                          <div className="absolute top-4 left-4 bg-emerald-600/90 backdrop-blur-md px-3 py-1.5 rounded-xl flex items-center gap-2 text-[8px] font-black uppercase text-white shadow-lg">
                            <Leaf className="w-3 h-3" /> AI Analysis
                          </div>
                        </div>
                        
                        <div className="p-8 space-y-6">
                          <div className="space-y-4">
                            <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Possible Diagnosis</h4>
                            <div className="flex items-center justify-between">
                              <div>
                                <h3 className="text-2xl font-black text-slate-900 leading-tight">
                                  {lang === 'EN' ? diagnosis.issue : lang === 'HI' ? diagnosis.hindiTranslation.issue : diagnosis.kannadaTranslation.issue}
                                </h3>
                                <p className="text-[10px] font-bold text-slate-400 italic mt-1">(Spodoptera frugiperda)</p>
                              </div>
                              <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase shadow-sm ${diagnosis.severity === Severity.HIGH ? 'bg-rose-500 text-white' : 'bg-emerald-100 text-emerald-700'}`}>
                                {diagnosis.severity === Severity.HIGH ? 'High Risk' : 'Medium Risk'}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-4">
                            <div>
                              <h4 className="text-[10px] font-black uppercase text-slate-400 mb-2">About</h4>
                              <p className="text-sm font-medium text-slate-600 leading-relaxed">
                                {diagnosis.issue} is a destructive pest that feeds on leaves and can damage your crop seriously.
                              </p>
                            </div>
                            
                            <div className="space-y-4">
                              <h4 className="text-[10px] font-black uppercase text-slate-400">Recommended Solution</h4>
                              <ul className="space-y-3">
                                {(lang === 'EN' ? diagnosis.immediateActions : lang === 'HI' ? diagnosis.hindiTranslation.actions : diagnosis.kannadaTranslation.actions).slice(0, 3).map((act, i) => (
                                  <li key={i} className="flex items-center gap-4 text-xs font-bold text-slate-800">
                                    <div className="w-5 h-5 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                                      <CheckCircle2 size={12} fill="currentColor" className="text-emerald-100" />
                                      <Check size={10} className="absolute" />
                                    </div> 
                                    {act}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          <button 
                            onClick={() => setView('HOME')}
                            className="w-full py-5 bg-emerald-700 text-white rounded-2xl font-black uppercase text-sm tracking-widest shadow-lg shadow-emerald-900/10 hover:bg-emerald-800 transition-all active:scale-95"
                          >
                            View Full Details
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {view === 'HISTORY' && (
                  <motion.div 
                    key="history"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="space-y-6"
                  >
                    <div className="flex items-center gap-4 mb-4">
                      <button onClick={() => setView('HOME')} className="p-2 -ml-2 text-slate-400 hover:text-slate-900">
                        <ChevronRight className="w-6 h-6 rotate-180" />
                      </button>
                      <h2 className="text-xl font-black uppercase tracking-tighter">My Reports</h2>
                    </div>

                    <div className="flex gap-4 border-b border-slate-100 mb-6 px-2 overflow-x-auto scrollbar-hide">
                      {['All', 'Open', 'In Progress', 'Resolved'].map((tab, i) => (
                        <button key={tab} className={`pb-4 px-2 text-[10px] font-black uppercase whitespace-nowrap transition-all relative ${i === 0 ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-600'}`}>
                          {tab}
                          {i === 0 && <motion.div layoutId="tab-active" className="absolute bottom-0 inset-x-0 h-0.5 bg-emerald-600" />}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-4 px-1">
                      {history.length === 0 ? (
                        <div className="py-20 text-center space-y-4 bg-white rounded-[2rem] border border-slate-100 shadow-sm">
                          <History className="w-12 h-12 text-slate-200 mx-auto" />
                          <p className="text-slate-300 font-black uppercase text-[10px]">No History Found</p>
                        </div>
                      ) : (
                        history.map((h) => (
                          <div 
                            key={h.id} 
                            onClick={() => { setDiagnosis(h); setView('RESULT'); }}
                            className="glass-panel p-4 rounded-2xl flex items-center gap-4 transition-all hover:border-emerald-200 cursor-pointer group bg-white shadow-sm"
                          >
                            <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0 border border-slate-100">
                              {h.imageUrl ? <img src={h.imageUrl} className="w-full h-full object-cover" /> : <Leaf className="w-8 h-8 m-auto text-slate-300" />}
                            </div>
                            <div className="flex-1 pr-2">
                              <div className="flex items-start justify-between mb-2">
                                <div>
                                  <h4 className="font-black text-[13px] uppercase text-slate-900 group-hover:text-emerald-700 transition-colors leading-tight">{lang === 'EN' ? h.issue : lang === 'HI' ? h.hindiTranslation.issue : h.kannadaTranslation.issue}</h4>
                                  <p className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-tight">Reported Crop</p>
                                </div>
                                <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${
                                  h.severity === Severity.HIGH ? 'bg-orange-50 text-orange-600' : 'bg-emerald-50 text-emerald-600'
                                }`}>
                                  {h.severity === Severity.HIGH ? 'In Progress' : 'Resolved'}
                                </span>
                              </div>
                              <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest">{new Date(h.timestamp).toLocaleDateString()} • {new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}

                {view === 'WEATHER' && (
                  <motion.div 
                    key="weather"
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="space-y-6"
                  >
                    <div className="flex items-center gap-4 mb-4">
                      <button onClick={() => setView('HOME')} className="p-2 -ml-2 text-slate-400 hover:text-slate-900">
                        <ChevronRight className="w-6 h-6 rotate-180" />
                      </button>
                      <h2 className="text-xl font-black uppercase tracking-tighter">Weather Alert</h2>
                    </div>

                    <div className="space-y-6">
                      <div className="flex items-center gap-2 px-2">
                        <MapPin size={14} className="text-emerald-600" />
                        <span className="text-xs font-black uppercase tracking-widest text-slate-900">New Delhi, India</span>
                      </div>

                      <div className="glass-panel p-8 rounded-[2.5rem] bg-gradient-to-br from-[#62a1d8] to-[#2c72b5] text-white shadow-xl shadow-blue-900/10 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl" />
                        
                        <div className="flex justify-between items-center relative z-10">
                          <div className="flex items-center gap-4">
                            <CloudRain className="w-16 h-16 text-white" />
                            <div>
                              <span className="text-6xl font-black leading-none">{weather.temp}°C</span>
                              <p className="font-bold text-blue-100 mt-2">{weather.condition}</p>
                            </div>
                          </div>
                          <div className="text-right space-y-1">
                             <div className="flex items-center justify-end gap-3">
                               <span className="text-[10px] font-bold uppercase text-blue-200">Humidity</span>
                               <span className="text-[10px] font-black">{weather.humidity}</span>
                             </div>
                             <div className="flex items-center justify-end gap-3">
                               <span className="text-[10px] font-bold uppercase text-blue-200">Wind</span>
                               <span className="text-[10px] font-black">{weather.wind}</span>
                             </div>
                             <div className="flex items-center justify-end gap-3">
                               <span className="text-[10px] font-bold uppercase text-blue-200">Rainfall</span>
                               <span className="text-[10px] font-black">{weather.rainfall}</span>
                             </div>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-2">Alert</h4>
                        <div className="p-6 bg-rose-50 border border-rose-100 rounded-3xl">
                           <div className="flex items-start gap-4">
                             <div className="w-10 h-10 bg-rose-100 rounded-2xl flex items-center justify-center text-rose-500 shrink-0">
                               <AlertTriangle size={20} />
                             </div>
                             <div className="flex-1">
                               <h5 className="font-black text-rose-900 uppercase text-sm mb-1">{weather.alert?.type}</h5>
                               <p className="text-xs font-medium text-rose-700/80 leading-relaxed">{weather.alert?.message}</p>
                             </div>
                           </div>
                        </div>
                      </div>

                      <div className="space-y-4 pt-2">
                         <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-2">Impact on Crops</h4>
                         <div className="px-2">
                           <p className="text-xs font-bold text-slate-600 leading-relaxed mb-6">High chance of water logging in low lying areas. Protect your crops from excess moisture.</p>
                           <button className="w-full py-5 bg-white border border-slate-200 text-emerald-600 rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-3">
                             View Detailed Forecast <ChevronRight size={16} />
                           </button>
                         </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {view === 'EXPERTS' && (
                  <motion.div 
                    key="experts"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="space-y-6"
                  >
                    {user && (
                      <div className="glass-panel p-6 rounded-[2rem] bg-emerald-900 text-white flex items-center justify-between mb-8 shadow-xl shadow-emerald-900/10">
                        <div className="flex items-center gap-4">
                          <div className="relative">
                            <img src={user.photoURL || `https://i.pravatar.cc/150?u=${user.uid}`} className="w-14 h-14 rounded-2xl border-2 border-white/20" />
                            <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 border-2 border-emerald-900 rounded-full" />
                          </div>
                          <div>
                            <h4 className="font-black text-sm uppercase leading-none mb-1">{user.displayName || 'Farmer'}</h4>
                            <p className="text-[10px] font-bold text-emerald-300 uppercase tracking-widest truncate max-w-[150px]">{user.email}</p>
                          </div>
                        </div>
                        <button onClick={handleLogout} className="p-3 bg-white/10 hover:bg-white/20 rounded-2xl transition-all active:scale-90">
                          <LogOut size={18} />
                        </button>
                      </div>
                    )}

                    <div className="flex items-center justify-between px-2">
                       <div className="flex items-center gap-2">
                         <MapPin size={14} className="text-emerald-600" />
                         <span className="text-xs font-black uppercase tracking-widest text-slate-900">New Delhi, India</span>
                       </div>
                       <button className="text-[10px] font-black uppercase tracking-widest text-emerald-600 hover:text-emerald-700">Change</button>
                    </div>

                    <div className="space-y-4 px-1">
                       {experts.map((exp) => (
                         <div key={exp.id} className="glass-panel p-4 rounded-[2.5rem] flex items-center justify-between group hover:border-emerald-200 transition-all transition-duration-300 cursor-pointer bg-white shadow-sm hover:shadow-md">
                           <div className="flex items-center gap-4">
                             <div className="relative">
                               <img src={exp.avatar} className="w-16 h-16 rounded-[1.5rem] object-cover grayscale group-hover:grayscale-0 transition-all border-2 border-slate-50" />
                               <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-500 border-2 border-white rounded-full flex items-center justify-center">
                                 <Check size={10} className="text-white" />
                               </div>
                             </div>
                             <div>
                               <h4 className="font-black text-[13px] uppercase text-slate-900 leading-none mb-1.5">{exp.name}</h4>
                               <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">{exp.specialty}</p>
                               <div className="flex items-center gap-3 mt-2">
                                  <div className="flex items-center gap-1 text-amber-500 text-[10px] font-black">
                                    ★ {exp.rating.toFixed(1)} <span className="text-slate-300 font-bold ml-1 uppercase">({exp.reviews})</span>
                                  </div>
                               </div>
                             </div>
                           </div>
                           <div className="flex flex-col items-end gap-2 pr-2">
                              <p className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">{(Math.random() * 5).toFixed(1)} km</p>
                              <button className="w-10 h-10 bg-slate-50 text-emerald-600 rounded-full flex items-center justify-center transition-all group-hover:bg-emerald-600 group-hover:text-white shadow-sm">
                                <PhoneCall size={16} />
                              </button>
                           </div>
                         </div>
                       ))}

                       <button className="w-full py-5 mt-4 bg-white border border-slate-100 rounded-[2rem] font-black uppercase text-[10px] tracking-widest text-slate-600 hover:border-emerald-200 hover:text-emerald-600 transition-all shadow-sm">
                         View All Experts
                       </button>
                    </div>
                  </motion.div>
                )}

                {view === 'TIPS' && (
                  <motion.div 
                    key="tips"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-6"
                  >
                    <div className="flex items-center gap-4 mb-4">
                      <button onClick={() => setView('HOME')} className="p-2 -ml-2 text-slate-400 hover:text-slate-900">
                        <ChevronRight className="w-6 h-6 rotate-180" />
                      </button>
                      <h2 className="text-xl font-black uppercase tracking-tighter">Crop Care Tips</h2>
                    </div>
                    <div className="space-y-4">
                       {tips.map((tip) => (
                         <div key={tip.id} className="glass-panel p-6 rounded-[2.5rem] bg-white border border-slate-50 transition-all hover:bg-slate-50">
                            <div className="flex justify-between items-start mb-4">
                               <span className="px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-[9px] font-black uppercase tracking-widest">{tip.category}</span>
                               <span className="flex items-center gap-2 text-[9px] font-black text-slate-400 uppercase tracking-widest">{tip.readTime}</span>
                            </div>
                            <h4 className="text-lg font-black text-slate-900 leading-tight mb-3 uppercase tracking-tighter">{tip.title}</h4>
                            <p className="text-sm font-medium text-slate-500 leading-relaxed">{tip.description}</p>
                         </div>
                       ))}
                    </div>
                  </motion.div>
                )}

                {view === 'HELP' && (
                  <motion.div 
                    key="help"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="space-y-8"
                  >
                    <div className="flex items-center gap-4 mb-4">
                      <button onClick={() => setView('HOME')} className="p-2 -ml-2 text-slate-400 hover:text-slate-900">
                        <ChevronRight className="w-6 h-6 rotate-180" />
                      </button>
                      <h3 className="text-xl font-black uppercase tracking-tighter">Help & Support</h3>
                    </div>
                    <div className="grid grid-cols-1 gap-6">
                       <button className="glass-panel p-8 rounded-[2.5rem] flex items-center gap-6 text-left group">
                          <div className="w-16 h-16 bg-emerald-600 rounded-[1.5rem] flex items-center justify-center text-white shadow-lg"><PhoneCall size={32} /></div>
                          <div>
                            <h4 className="text-lg font-black uppercase text-slate-900 group-hover:text-emerald-600 transition-colors">Toll Free</h4>
                            <p className="text-sm font-bold text-slate-400 mt-1">1800-11-1552</p>
                          </div>
                       </button>
                    </div>
                  </motion.div>
                )}

              </AnimatePresence>
            </main>

            {/* Navigation Bar */}
            <nav className="fixed bottom-0 left-0 right-0 h-20 bg-white border-t border-slate-100 flex items-center justify-around px-2 z-[60] shadow-[0_-4px_20px_rgba(0,0,0,0.02)]">
               {[
                 { id: 'HOME', icon: Home, label: 'Home' },
                 { id: 'HISTORY', icon: History, label: 'History' },
                 { id: 'REPORT', icon: Siren, label: 'SOS', special: true },
                 { id: 'WEATHER', icon: Bell, label: 'Alerts' },
                 { id: 'EXPERTS', icon: UserIcon, label: 'Profile' }
               ].map((nav) => (
                 <button 
                  key={nav.id} 
                  onClick={() => setView(nav.id as ViewMode)}
                  className={`flex flex-col items-center gap-1 transition-all ${view === nav.id ? 'nav-active' : 'text-slate-300'} ${nav.special ? 'translate-y-[-24px]' : ''}`}
                 >
                   {nav.special ? (
                     <div className="w-14 h-14 bg-emerald-700 rounded-full flex items-center justify-center text-white shadow-xl shadow-emerald-900/20 active:scale-95 transition-transform border-4 border-white">
                       <Siren className="w-7 h-7" />
                     </div>
                   ) : (
                     <>
                        <nav.icon className={`w-6 h-6 transition-transform ${view === nav.id ? 'scale-110' : ''}`} />
                        <span className="text-[10px] font-black uppercase tracking-tighter">{nav.label}</span>
                     </>
                   )}
                 </button>
               ))}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
