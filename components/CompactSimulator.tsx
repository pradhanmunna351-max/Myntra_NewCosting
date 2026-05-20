
import React from 'react';
import * as XLSX from 'xlsx';
import { Brand, ArticleType, BusinessBuffers, Level, PricingResult, MarginType } from '../types';
import SearchableSelect from './SearchableSelect';

interface CompactSimulatorProps {
  brand: Brand;
  setBrand: (val: Brand) => void;
  articleType: ArticleType;
  setArticleType: (val: ArticleType) => void;
  level: Level;
  setLevel: (val: Level) => void;
  tpPrice: number;
  setTpPrice: (val: number) => void;
  targetSettlement: number;
  setTargetSettlement: (val: number) => void;
  buffers: BusinessBuffers;
  setBuffers: (val: BusinessBuffers) => void;
  result: PricingResult;
}

const InputField = ({ label, value, onChange, prefix = "", className = "", suffix = "" }: any) => {
  const [localValue, setLocalValue] = React.useState(value?.toString() || '');

  React.useEffect(() => {
    const numValue = Number(value);
    const numLocal = parseFloat(localValue);
    if (isNaN(numLocal) || Math.abs(numLocal - numValue) > 0.001) {
      setLocalValue(value === 0 ? '0' : (value?.toString() || ''));
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^0-9.]/g, ''); 
    setLocalValue(val);
    const num = parseFloat(val);
    if (!isNaN(num)) {
      onChange(num);
    } else if (val === '') {
      onChange(0);
    }
  };

  return (
    <div className={`flex flex-col gap-1 ${className || 'w-[70px]'}`}>
      <label className="text-[10px] font-black text-forest-leaf/50 uppercase tracking-widest whitespace-nowrap px-1">
        {label}
      </label>
      <div className="relative group/field flex items-center gap-1">
        <div className="flex-1 flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 shadow-inner focus-within:bg-white focus-within:border-forest-leaf transition-all dark:bg-forest-pine/60 dark:border-forest-leaf/20">
          {prefix && <span className="text-forest-leaf/30 font-black mr-0.5 text-[9px] italic">{prefix}</span>}
          <input 
            type="text"
            inputMode="decimal"
            value={localValue}
            onChange={handleChange}
            className="w-full bg-transparent outline-none font-black text-[10px] text-forest-pine dark:text-forest-mint"
          />
        </div>
        {suffix && <span className="text-[9px] font-black text-forest-leaf/40 italic whitespace-nowrap">{suffix}</span>}
      </div>
    </div>
  );
};

const CompactSimulator: React.FC<CompactSimulatorProps> = ({
  brand, setBrand,
  articleType, setArticleType,
  level, setLevel,
  tpPrice, setTpPrice,
  targetSettlement, setTargetSettlement,
  buffers, setBuffers,
  result
}) => {

  const marginValue = buffers.marginType === MarginType.PERCENT 
    ? (tpPrice * buffers.marginAdjustment) / 100 
    : buffers.marginAdjustment;

  const downloadTemplate = () => {
    const headers = ['Brand*', 'ASIN*', 'Amazon sku*', 'Myntra sku*', 'Sku id*', 'Style id*', 'Gender*', 'Article type*', 'TP (Cost)*'];
    const sampleData = [['CB-COLEBROOK', 'B0SAMPLE', 'AMZ-101', 'MYN-101', 'SKU-01', 'STYLE-A', 'Men', 'Trousers', 350]];
    const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleData]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, `Myntra_Template.xlsx`);
  };

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  return (
    <div className="w-full bg-white p-5 rounded-xl border border-forest-accent shadow-2xl dark:bg-forest-pine/40 dark:border-forest-leaf/20">
      {/* INPUT PANEL */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-forest-leaf/10">
        <div className="flex flex-wrap items-center gap-4">
          {/* BRAND & TYPE GROUP */}
          <div className="flex flex-row gap-2 border-r border-forest-accent/50 pr-4 dark:border-forest-leaf/20 shrink-0">
            <div className="flex flex-col gap-1 w-[90px]">
              <label className="text-[10px] font-black text-forest-leaf/40 uppercase tracking-widest px-1">Brand</label>
              <select 
                value={brand}
                onChange={(e) => setBrand(e.target.value as Brand)}
                className="bg-slate-100/50 border border-slate-200 rounded-md px-1.5 py-1 text-[10px] font-black text-forest-pine outline-none focus:ring-1 focus:ring-forest-leaf/10 shadow-sm dark:bg-forest-pine/60 dark:text-forest-mint"
              >
                {Object.values(Brand).map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1 w-[90px]">
              <label className="text-[10px] font-black text-forest-leaf/40 uppercase tracking-widest px-1">Type</label>
              <SearchableSelect
                value={articleType}
                onChange={(val) => setArticleType(val as ArticleType)}
                options={Object.values(ArticleType).map(t => ({ value: t, label: t }))}
                placeholder="Type"
                compact={true}
              />
            </div>
            <div className="flex flex-col gap-1 w-[90px]">
              <label className="text-[10px] font-black text-forest-leaf/40 uppercase tracking-widest px-1">Level</label>
              <div className="bg-forest-leaf text-white border border-forest-leaf text-[10px] font-black px-1.5 py-1 rounded-md text-center shrink-0 uppercase tracking-widest leading-normal">
                {level.replace('Level ', 'L')}
              </div>
            </div>
          </div>

          {/* PARAMETERS GROUP */}
          <div className="flex items-center gap-2 pr-4 border-r border-forest-accent/50 dark:border-forest-leaf/20">
            <InputField label="TP COST" value={tpPrice} onChange={setTpPrice} prefix="₹" />
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-black text-forest-leaf/50 uppercase tracking-widest px-1">Margin Type</label>
              <div className="flex bg-slate-100/50 p-0.5 rounded-md border border-slate-200 dark:bg-forest-pine/60">
                {(['PERCENT', 'VALUE'] as MarginType[]).map(type => (
                  <button 
                    key={type}
                    onClick={() => setBuffers({...buffers, marginType: type})}
                    className={`px-2 py-0.5 text-[10px] font-black uppercase rounded-sm transition-all ${buffers.marginType === type ? 'bg-forest-pine text-white shadow-sm dark:bg-forest-leaf' : 'text-forest-pine/40 hover:text-forest-pine'}`}
                  >
                    {type === 'PERCENT' ? '%' : '₹'}
                  </button>
                ))}
              </div>
            </div>
            <InputField 
              label={buffers.marginType === MarginType.PERCENT ? "MARGIN %" : "MARGIN ₹"} 
              value={buffers.marginAdjustment} 
              onChange={(v: any) => setBuffers({...buffers, marginAdjustment: v})} 
              suffix={buffers.marginType === MarginType.PERCENT ? `(₹${Math.round(marginValue)})` : ""}
              className="w-[100px]"
            />
          </div>

          {/* GOAL GROUP */}
          <div className="bg-forest-mint/10 p-2 rounded-md dark:bg-forest-leaf/5">
            <InputField 
              label="Payout Goal" 
              value={targetSettlement} 
              onChange={setTargetSettlement} 
              prefix="₹" 
              className="w-[90px]" 
            />
          </div>
        </div>

        {/* BULK UPLOAD ACTION */}
        <div className="flex items-center gap-2">
          <input 
            type="file" 
            id="bulk-upload-simulator"
            className="hidden" 
            accept=".xlsx, .xls, .csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file && (window as any).handleGlobalFileUpload) {
                (window as any).handleGlobalFileUpload(file);
              }
              e.target.value = '';
            }}
          />
          <button 
            onClick={downloadTemplate}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-forest-leaf/20 hover:bg-forest-mint/30 transition-all group shrink-0"
          >
            <svg className="w-4 h-4 text-forest-leaf/60 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
            <span className="text-[10px] font-black text-forest-leaf/60 uppercase tracking-tight">Template</span>
          </button>
          <button 
            onClick={() => document.getElementById('bulk-upload-simulator')?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-forest-leaf/40 bg-forest-leaf/5 hover:bg-forest-mint/30 transition-all group shrink-0"
          >
            <svg className="w-4 h-4 text-forest-leaf group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
            </svg>
            <span className="text-[10px] font-black text-forest-leaf uppercase tracking-tight">Bulk Upload</span>
          </button>
        </div>
      </div>

      {/* RESULTS GRID OF CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 pt-4">
        
        {/* Card 1: Revenue Structure */}
        <div className="bg-slate-50/50 p-3 rounded-lg border border-slate-100 dark:bg-forest-pine/20 dark:border-forest-leaf/10 flex flex-col justify-between h-full">
          <div className="flex justify-between items-start mb-1">
            <span className="text-[9px] font-black uppercase text-emerald-600 dark:text-emerald-400">Price Structure</span>
            <span className="text-[8px] font-bold text-slate-400">Invoice</span>
          </div>
          <div className="space-y-1 my-2">
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-500">Seller Price:</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">₹{Math.round(result.aisp - result.logisticsFee)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-500">GTA Shipping:</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">₹{Math.round(result.logisticsFee)}</span>
            </div>
          </div>
          <div className="border-t border-slate-200/50 pt-1.5 flex justify-between items-baseline mt-auto">
            <span className="text-[9px] font-black uppercase tracking-tight text-slate-700 dark:text-slate-300">Cust. Price:</span>
            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">₹{Math.round(result.aisp + result.logisticsFee)}</span>
          </div>
        </div>

        {/* Card 2: Commission Box */}
        <div className="bg-rose-50/20 p-3 rounded-lg border border-rose-100/50 dark:bg-rose-900/5 dark:border-rose-950/20 flex flex-col justify-between h-full">
          <div className="flex justify-between items-start mb-1">
            <span className="text-[9px] font-black uppercase text-rose-600 dark:text-rose-400">Platform Comm.</span>
            <span className="text-[8px] font-black bg-rose-50 dark:bg-rose-900/20 px-1 py-0.5 rounded text-rose-600 dark:text-rose-400">{result.commissionRate}%</span>
          </div>
          <div className="space-y-1 my-2">
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-500">Base Comm:</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">₹{result.baseCommission.toFixed(1)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-500">IGST (18%):</span>
              <span className="font-semibold text-rose-500">₹{(result.commission - result.baseCommission).toFixed(1)}</span>
            </div>
          </div>
          <div className="border-t border-rose-100 pt-1.5 flex justify-between items-baseline mt-auto dark:border-rose-950/20">
            <span className="text-[9px] font-bold text-slate-400">Total Comm:</span>
            <span className="text-xs font-black text-rose-600 dark:text-rose-400">₹{result.commission.toFixed(1)}</span>
          </div>
        </div>

        {/* Card 3: Fixed Fee Box */}
        <div className="bg-rose-50/20 p-3 rounded-lg border border-rose-100/50 dark:bg-rose-900/5 dark:border-rose-950/20 flex flex-col justify-between h-full">
          <div className="flex justify-between items-start mb-1">
            <span className="text-[9px] font-black uppercase text-rose-600 dark:text-rose-400">Fixed Fee</span>
            <span className="text-[8px] font-bold text-slate-400">Slab</span>
          </div>
          <div className="space-y-1 my-2">
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-500">Base Fixed:</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">₹{result.baseFixedFee.toFixed(1)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-500">IGST (18%):</span>
              <span className="font-semibold text-rose-500">₹{(result.fixedFee - result.baseFixedFee).toFixed(1)}</span>
            </div>
          </div>
          <div className="border-t border-rose-100 pt-1.5 flex justify-between items-baseline mt-auto dark:border-rose-950/20">
            <span className="text-[9px] font-bold text-slate-400">Total Fixed:</span>
            <span className="text-xs font-black text-rose-600 dark:text-rose-400">₹{result.fixedFee.toFixed(1)}</span>
          </div>
        </div>

        {/* Card 4: TCS & TDS Card */}
        <div className="bg-amber-50/20 p-3 rounded-lg border border-amber-100/50 dark:bg-amber-900/5 dark:border-amber-950/20 flex flex-col justify-between h-full">
          <div className="flex justify-between items-start mb-1">
            <span className="text-[9px] font-black uppercase text-amber-600 dark:text-amber-400">TCS & TDS</span>
            <span className="text-[8px] font-bold text-slate-400">Withhold</span>
          </div>
          <div className="space-y-1 my-2">
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-500">TCS (0.47%):</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">₹{result.tcs.toFixed(1)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-500">TDS (0.095%):</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">₹{result.tds.toFixed(1)}</span>
            </div>
          </div>
          <div className="border-t border-amber-100 pt-1.5 flex justify-between items-baseline mt-auto dark:border-amber-950/20">
            <span className="text-[9px] font-bold text-slate-400">Taxes:</span>
            <span className="text-xs font-black text-amber-600 dark:text-amber-400">₹{(result.tcs + result.tds).toFixed(1)}</span>
          </div>
        </div>

        {/* Card 6: Settlement & Profit Margin */}
        <div className={`p-3 rounded-lg border-2 flex flex-col justify-between h-full transition-all duration-300 relative overflow-hidden shadow-md ${result.totalActualSettlement - tpPrice >= 0 ? 'bg-emerald-50 border-emerald-500 dark:bg-emerald-900/20 dark:border-emerald-500' : 'bg-rose-50 border-rose-500 dark:bg-rose-900/20 dark:border-rose-500'}`}>
          <div className="flex justify-between items-center mb-1 pb-1 border-b border-dashed border-slate-200 dark:border-forest-leaf/20">
            <span className={`text-[10px] font-black uppercase tracking-wider ${result.totalActualSettlement - tpPrice >= 0 ? 'text-emerald-800 dark:text-emerald-400' : 'text-rose-800 dark:text-rose-400'}`}>NET SETTLEMENT</span>
            <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase tracking-tighter ${result.totalActualSettlement - tpPrice >= 0 ? 'bg-emerald-200 text-emerald-800' : 'bg-rose-200 text-rose-800'}`}>
              {result.totalActualSettlement - tpPrice >= 0 ? 'Profit' : 'Loss'}
            </span>
          </div>

          <div className="my-2 text-center py-1">
            <div className={`text-2xl font-black tracking-tight leading-none ${result.totalActualSettlement - tpPrice >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
              ₹{Math.round(result.totalActualSettlement)}
            </div>
            <span className="text-[8px] font-bold text-slate-500 uppercase tracking-widest mt-0.5 block">Estimated Payout</span>
          </div>

          <div className="border-t pt-1.5 flex justify-between items-center border-dashed border-slate-200/60 dark:border-forest-leaf/20 text-[10px]">
            <div className="flex flex-col text-left">
              <span className="text-[8px] text-slate-400 font-bold uppercase">Sourcing TP</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">₹{Math.round(tpPrice)}</span>
            </div>
            <div className="flex flex-col text-right">
              <span className="text-[8px] text-slate-400 font-bold uppercase">{result.totalActualSettlement - tpPrice >= 0 ? 'Margin' : 'Shortfall'}</span>
              <span className={`font-black ${result.totalActualSettlement - tpPrice >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}`}>
                ₹{Math.round(result.totalActualSettlement - tpPrice)}
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default CompactSimulator;
