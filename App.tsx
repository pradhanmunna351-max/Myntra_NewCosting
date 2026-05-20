
import React, { useState, useMemo, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { Level, Region, ArticleType, ReverseLogisticsMode, BusinessBuffers, Marketplace, Brand, ManualRateCard, MarginType, Gender } from './types';
import { findAISPForTarget, calculateBreakdown, calculateTargetFromTP, calculateBaseCost } from './services/calculatorService';
import { BRAND_FIXED_FEE_SLABS, REVERSE_LOGISTICS_FEES, ARTICLE_LEVEL_MAPPING, ARTICLE_SPECIFICATIONS } from './constants';
import CompactSimulator from './components/CompactSimulator';
import ResultCard from './components/ResultCard';
import BatchProcessor from './components/BatchProcessor';

const DEFAULT_BUFFERS: BusinessBuffers = {
  marginPercent: 20,
  marginType: MarginType.PERCENT,
  marginAdjustment: 15,
  adsPercent: 5,
  dealDiscountPercent: 10,
  reviewValue: 2,
  returnPercent: 5
};

const DEFAULT_MANUAL_RATE_CARD: ManualRateCard = {
  enabled: false,
  rules: []
};

const THEMES = [
  { id: 'forest', name: 'Forest', class: '', color: '#2D5A3A' },
  { id: 'midnight', name: 'Midnight', class: 'theme-midnight', color: '#102A43' },
  { id: 'cyberpunk', name: 'Cyberpunk', class: 'theme-cyberpunk', color: '#FF0055' },
  { id: 'royal', name: 'Royal', class: 'theme-royal', color: '#5A189A' },
  { id: 'ocean', name: 'Ocean', class: 'theme-ocean', color: '#0077B6' },
  { id: 'sakura', name: 'Sakura', class: 'theme-sakura', color: '#D81B60' },
  { id: 'desert', name: 'Desert', class: 'theme-desert', color: '#99582A' },
  { id: 'nordic', name: 'Nordic', class: 'theme-nordic', color: '#495057' },
  { id: 'volcano', name: 'Volcano', class: 'theme-volcano', color: '#FF4D00' },
  { id: 'coffee', name: 'Coffee', class: 'theme-coffee', color: '#3E2723' },
  { id: 'glass', name: 'Glass', class: 'theme-glass', color: '#0EA5E9' },
  { id: 'glass-blur', name: 'Glass Blur', class: 'theme-glass-blur', color: '#818CF8' }
];

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'single' | 'batch'>('single');
  const [brand, setBrand] = useState<Brand>(Brand.BELLSTONE);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('theme') as 'light' | 'dark') || 'light';
    }
    return 'light';
  });
  
  const [currentThemeClass, setCurrentThemeClass] = useState<string>(() => {
    return localStorage.getItem('visual-theme') || '';
  });

  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);

  const [tpPrice, setTpPrice] = useState<number>(300);
  const [targetSettlement, setTargetSettlement] = useState<number>(397.83);
  const [articleType, setArticleType] = useState<ArticleType>(ArticleType.TSHIRTS);
  const [level, setLevel] = useState<Level>(Level.LEVEL_2);
  const [isReverse, setIsReverse] = useState<boolean>(false);
  const [reverseRegion, setReverseRegion] = useState<Region>(Region.LOCAL);
  const [reverseMode, setReverseMode] = useState<ReverseLogisticsMode>(ReverseLogisticsMode.FIXED);
  const [reversePercent, setReversePercent] = useState<number>(10);
  
  const [marketplaceData, setMarketplaceData] = useState<Record<string, any[]>>({
    [Marketplace.MYNTRA]: []
  });

  const [buffers, setBuffers] = useState<BusinessBuffers>(DEFAULT_BUFFERS);
  const [manualRateCard, setManualRateCard] = useState<ManualRateCard>(DEFAULT_MANUAL_RATE_CARD);

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    
    THEMES.forEach(t => {
      if (t.class) root.classList.remove(t.class);
    });
    if (currentThemeClass) {
      root.classList.add(currentThemeClass);
    }

    localStorage.setItem('theme', theme);
    localStorage.setItem('visual-theme', currentThemeClass);
  }, [theme, currentThemeClass]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(event.target as Node)) {
        setIsThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const newTarget = calculateTargetFromTP(tpPrice, brand, articleType, buffers);
    setTargetSettlement(parseFloat(newTarget.toFixed(2)));
  }, [tpPrice, buffers.marginAdjustment, buffers.marginType]);

  useEffect(() => {
    if (ARTICLE_LEVEL_MAPPING[articleType]) {
      setLevel(ARTICLE_LEVEL_MAPPING[articleType]);
    }
  }, [articleType]);

  // Global File Upload Handler for Compact Simulator
  useEffect(() => {
    (window as any).handleGlobalFileUpload = (file: File) => {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const bstr = evt.target?.result;
          const wb = XLSX.read(bstr, { type: 'binary' });
          const wsname = wb.SheetNames[0];
          const ws = wb.Sheets[wsname];
          const json = XLSX.utils.sheet_to_json(ws) as any[];

          const rows = json.map(row => {
            let tp = parseFloat(String(row['TP COST*'] || row['TP (Cost)*'] || row['TP Cost'] || row['TP'] || 0).replace(/[₹,]/g, ''));
            return {
              tp: isNaN(tp) ? 0 : tp,
              brand: (Object.values(Brand).find(v => v.toLowerCase() === String(row['Brand*'] || row['Brand']).toLowerCase()) as Brand) || Brand.BELLSTONE,
              articleCode: row['ARTICLE CODE*'] || row['ARTICLE CODE'] || 'N/A',
              asin: row['ASIN*'] || row['ASIN'] || 'N/A',
              amazonSku: row['AMAZON SKU*'] || row['AMAZON SKU'] || row['Amazon sku*'] || 'N/A',
              myntraSku: row['Myntra sku*'] || row['Myntra SKU'] || 'N/A',
              skuId: row['Sku id*'] || row['Sku ID'] || 'N/A',
              styleId: row['Style id*'] || row['AJIO SKU*'] || row['Style ID'] || row['SKU'] || 'N/A',
              articleType: (Object.values(ArticleType).find(v => v.toLowerCase() === String(row['Article type*'] || row['Article Type']).toLowerCase()) as ArticleType) || ArticleType.TSHIRTS,
              gender: (Object.values(Gender).find(v => v.toLowerCase() === String(row['Gender*'] || row['Gender']).trim().toLowerCase()) as Gender) || Gender.UNISEX,
            };
          }).filter(r => r.tp > 0);

          setMarketplaceData(prev => ({ ...prev, [Marketplace.MYNTRA]: rows }));
          setActiveTab('batch');
        } catch (err) {
          console.error(err);
          alert("Excel error. Check file format.");
        }
      };
      reader.readAsBinaryString(file);
    };
  }, []);

  const handleRefreshApp = () => {
    if (window.confirm("REFRESH APP? This will clear all calculations and imported data.")) {
      setTpPrice(300);
      setArticleType(ArticleType.TSHIRTS);
      setLevel(Level.LEVEL_2);
      setBuffers(DEFAULT_BUFFERS);
      setBrand(Brand.BELLSTONE);
      setIsReverse(false);
      setReverseRegion(Region.LOCAL);
      setReverseMode(ReverseLogisticsMode.FIXED);
      setReversePercent(10);
      setMarketplaceData({
        [Marketplace.MYNTRA]: []
      });
      setManualRateCard(DEFAULT_MANUAL_RATE_CARD);
      setActiveTab('single');
    }
  };

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  const result = useMemo(() => {
    const aisp = findAISPForTarget(
      targetSettlement, 
      level, 
      articleType, 
      isReverse, 
      reverseRegion, 
      reverseMode, 
      reversePercent, 
      Marketplace.MYNTRA,
      brand,
      manualRateCard,
      buffers
    );
    return calculateBreakdown(
      aisp, 
      level, 
      articleType, 
      isReverse, 
      reverseRegion, 
      reverseMode, 
      reversePercent, 
      Marketplace.MYNTRA,
      brand,
      manualRateCard,
      buffers
    );
  }, [targetSettlement, level, articleType, isReverse, reverseRegion, reverseMode, reversePercent, brand, manualRateCard, buffers]);

  return (
    <div className="min-h-screen theme-transition bg-forest-mint text-forest-pine font-sans selection:bg-forest-leaf selection:text-white dark:bg-[#0F1A13] dark:text-forest-mint">
      <div className="w-full mx-auto px-4 py-6">
        <header className="mb-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-forest-pine rounded-md flex items-center justify-center text-forest-mint shadow-lg ring-1 ring-white/10 dark:bg-forest-leaf">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" /></svg>
            </div>
            <div>
              <h1 id="app-header-title" className="text-2xl font-black uppercase tracking-tight leading-none text-forest-pine dark:text-forest-mint italic">Myntra Costing</h1>
              <p className="text-[10px] text-forest-leaf font-bold tracking-[0.2em] uppercase mt-1 dark:text-forest-sage opacity-60">High-Performance Intelligence</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            
            <div className="flex items-center gap-2 relative">
              <div ref={themeMenuRef}>
                <button 
                  onClick={() => setIsThemeMenuOpen(!isThemeMenuOpen)}
                  className="flex items-center gap-2 px-4 py-2 bg-white border border-forest-accent rounded-md text-forest-leaf hover:bg-forest-pine hover:text-white transition-all shadow-md dark:bg-forest-pine dark:border-forest-leaf dark:text-forest-sage group"
                >
                  <span className="text-[10px] font-black uppercase tracking-widest hidden sm:inline">Visuals</span>
                  <svg className="w-4 h-4 group-hover:rotate-45 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
                  </svg>
                </button>
                
                {isThemeMenuOpen && (
                  <div className="absolute right-0 top-full mt-3 w-[260px] bg-white border border-forest-accent rounded-lg shadow-2xl z-[100] p-4 dark:bg-forest-pine dark:border-forest-leaf animate-in fade-in zoom-in duration-300">
                    <div className="mb-3 px-2 flex justify-between items-center">
                      <span className="text-[10px] font-black uppercase tracking-[0.2em] text-forest-leaf/50">Top 12 Themes</span>
                      <div className="w-1.5 h-1.5 bg-forest-leaf rounded-full animate-pulse"></div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {THEMES.map(t => (
                        <button
                          key={t.id}
                          onClick={() => {
                            setCurrentThemeClass(t.class);
                            setIsThemeMenuOpen(false);
                          }}
                          className={`flex items-center gap-3 p-2 rounded-md border-2 transition-all hover:bg-forest-accent/20 active:scale-95 ${currentThemeClass === t.class ? 'border-forest-pine bg-forest-mint/50 dark:border-white' : 'border-transparent bg-forest-mint/30'}`}
                        >
                          <div 
                            className="w-6 h-6 rounded-full border border-black/5" 
                            style={{ backgroundColor: t.color }}
                          />
                          <span className="text-[10px] font-bold text-forest-pine dark:text-forest-mint">{t.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button 
                onClick={toggleTheme}
                className="p-2.5 bg-white border border-forest-accent rounded-md text-forest-leaf hover:bg-forest-pine hover:text-white transition-all shadow-md dark:bg-forest-pine dark:border-forest-leaf dark:text-forest-sage"
              >
                {theme === 'light' ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 3v1m0 16v1m9-9h-1M4 9H3m15.364 6.364l-.707-.707M6.364 6.364l-.707-.707m12.728 0l-.707.707M6.364 15.364l-.707.707M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                )}
              </button>

              <button 
                onClick={handleRefreshApp}
                className="p-2.5 bg-white border border-forest-accent rounded-md text-forest-leaf hover:bg-rose-500 hover:text-white transition-all shadow-md group dark:bg-forest-pine dark:border-forest-leaf dark:text-forest-sage"
              >
                <svg className="w-4 h-4 group-hover:rotate-180 transition-transform duration-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </button>
            </div>
          </div>
        </header>

        <main className="space-y-6">
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
            <CompactSimulator 
              brand={brand}
              setBrand={setBrand}
              articleType={articleType} 
              setArticleType={setArticleType} 
              level={level}
              setLevel={setLevel}
              tpPrice={tpPrice} 
              setTpPrice={setTpPrice} 
              targetSettlement={targetSettlement} 
              setTargetSettlement={setTargetSettlement} 
              buffers={buffers} 
              setBuffers={setBuffers}
              result={result}
            />
          </div>
          
          <BatchProcessor 
            buffers={buffers} 
            setBuffers={setBuffers} 
            marketplaceData={marketplaceData} 
            setMarketplaceData={setMarketplaceData}
            manualRateCard={manualRateCard}
            isReverse={isReverse}
            reverseRegion={reverseRegion}
            reverseMode={reverseMode}
            reversePercent={reversePercent}
          />

        </main>
      </div>
    </div>
  );
};

export default App;
