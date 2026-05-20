
import React, { useState, useRef, useMemo, useEffect } from 'react';
// @ts-ignore
import * as XLSX from 'xlsx-js-style';
import { Level, Region, ArticleType, ReverseLogisticsMode, Gender, BusinessBuffers, Marketplace, Brand, ManualRateCard, MarginType } from '../types';
import { findAISPForTarget, calculateBreakdown, calculateTargetFromTP, calculateBaseCost } from '../services/calculatorService';
import { ARTICLE_SPECIFICATIONS, GST_RATE } from '../constants';

interface BatchProcessorProps {
  buffers: BusinessBuffers;
  setBuffers: (val: BusinessBuffers) => void;
  marketplaceData: Record<string, any[]>;
  setMarketplaceData: React.Dispatch<React.SetStateAction<Record<string, any[]>>>;
  manualRateCard: ManualRateCard;
  isReverse: boolean;
  reverseRegion: Region;
  reverseMode: ReverseLogisticsMode;
  reversePercent: number;
}

const BatchProcessor: React.FC<BatchProcessorProps> = ({ 
  buffers, 
  setBuffers, 
  marketplaceData, 
  setMarketplaceData,
  manualRateCard,
  isReverse,
  reverseRegion,
  reverseMode,
  reversePercent
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const currentMarketplace = Marketplace.MYNTRA;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const round = (num: number) => typeof num === 'number' && !isNaN(num) ? Math.round((num + Number.EPSILON) * 100) / 100 : 0;

  const bufferLabelMap: Record<string, string> = {
    adsPercent: 'ADS %',
    dealDiscountPercent: 'DEAL DISCOUNT %',
    reviewPercent: 'REVIEW %',
    profitMarginPercent: 'PROFIT %',
    returnPercent: 'RETURNS %'
  };

  const downloadTemplate = () => {
    const headers = ['Brand*', 'ASIN*', 'Amazon sku*', 'Myntra sku*', 'Sku id*', 'Style id*', 'Gender*', 'Article type*', 'TP (Cost)*'];
    const sampleData = [['BELLSTONE', 'B0SAMPLE', 'AMZ-101', 'MYN-101', 'SKU-01', 'STYLE-A', 'Men', 'Tshirts', 350]];
    const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleData]);
    
    // Set column spacing for template
    ws['!cols'] = [
      { wch: 15 }, { wch: 15 }, { wch: 18 }, { wch: 18 }, { wch: 15 }, { wch: 15 }, { wch: 12 }, { wch: 16 }, { wch: 14 }
    ];
    ws['!rows'] = [
      { hpt: 26 }, { hpt: 20 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, `Myntra_Bulk_Template.xlsx`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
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

        setMarketplaceData(prev => ({ ...prev, [currentMarketplace]: rows }));
      } catch (err) {
        console.error(err);
        alert("Excel error. Check file format.");
      } finally {
        setIsProcessing(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsBinaryString(file);
  };

  const results = useMemo(() => {
    const activeData = (marketplaceData[currentMarketplace] || []) as any[];

    return activeData.map(row => {
      const baseCost = calculateBaseCost(row.tp, row.brand, row.articleType, buffers);
      const target = calculateTargetFromTP(row.tp, row.brand, row.articleType, buffers);
      
      const roundedTarget = round(target);
      const markupAmount = round(roundedTarget - baseCost);

      const spec = ARTICLE_SPECIFICATIONS[row.articleType];
      const level = spec?.defaultLevel || Level.LEVEL_2;
      const aisp = findAISPForTarget(target, level, row.articleType, isReverse, reverseRegion, reverseMode, reversePercent, currentMarketplace, row.brand, manualRateCard, buffers);
      const breakdown = calculateBreakdown(aisp, level, row.articleType, isReverse, reverseRegion, reverseMode, reversePercent, currentMarketplace, row.brand, manualRateCard, buffers);
      breakdown.level = level;
      
      return { 
        ...row,
        ...breakdown, 
        baseTp: row.tp, 
        markupAmount, 
        targetSettlement: target
      };
    });
  }, [marketplaceData, currentMarketplace, buffers, manualRateCard, isReverse, reverseRegion, reverseMode, reversePercent]);

  const exportToExcel = () => {
    let wsData: any[][] = [];
    
    const headers = [
      'Brand*', 'ASIN*', 'Amazon sku*', 'Myntra sku*', 'Sku id*', 'Style id*', 'Gender*', 'Article type*', 'LEVEL', 'TP (Cost)*', 
      'MARKUP ADJ (%)', 'MARKUP AMT', 'Global Settlement Goal', 'MRP', 'Customer Price', 'GTA Fee (GT Charges)', 
      'AISP (Seller Price)', 'Commission % (Inc. GST)', 'Commission Amt (Inc. GST)', 
      'Fixed Fee (Excl. GST)', 'Fixed Fee GST AMT', 'TCS', 'TDS', 'Bank Settlement', 'Net Profit'
    ];

    // Gorgeous header styling (Light Mint Theme)
    const headerStyle = {
      fill: {
        patternType: 'solid',
        fgColor: { rgb: 'E2EFDA' } // Cute soft mint background
      },
      font: {
        name: 'Segoe UI',
        sz: 10,
        bold: true,
        color: { rgb: '244018' } // Dark forest text
      },
      alignment: {
        horizontal: 'center',
        vertical: 'center',
        wrapText: true
      },
      border: {
        top: { style: 'thin', color: { rgb: 'CAD5CD' } },
        bottom: { style: 'medium', color: { rgb: '244018' } },
        left: { style: 'thin', color: { rgb: 'CAD5CD' } },
        right: { style: 'thin', color: { rgb: 'CAD5CD' } }
      }
    };

    const headerRow = headers.map(h => ({
      t: 's',
      v: h,
      s: headerStyle
    }));
    wsData.push(headerRow);

    // Standard styling definitions
    const defaultStyle = {
      font: { name: 'Segoe UI', sz: 10, color: { rgb: '2D3748' } },
      alignment: { horizontal: 'left', vertical: 'center' },
      border: {
        top: { style: 'thin', color: { rgb: 'E2E8F0' } },
        bottom: { style: 'thin', color: { rgb: 'E2E8F0' } },
        left: { style: 'thin', color: { rgb: 'E2E8F0' } },
        right: { style: 'thin', color: { rgb: 'E2E8F0' } }
      }
    };

    const idStyle = {
      ...defaultStyle,
      alignment: { horizontal: 'center', vertical: 'center' },
      font: { name: 'Segoe UI', sz: 9, color: { rgb: '4A5568' } }
    };

    const numStyle = {
      ...defaultStyle,
      alignment: { horizontal: 'right', vertical: 'center' }
    };

    const goalStyle = {
      ...defaultStyle,
      fill: { patternType: 'solid', fgColor: { rgb: 'FFFBEA' } }, // light warm gold
      font: { name: 'Segoe UI', sz: 10, bold: true, color: { rgb: '7F6000' } },
      alignment: { horizontal: 'right', vertical: 'center' }
    };

    const aispStyle = {
      ...defaultStyle,
      fill: { patternType: 'solid', fgColor: { rgb: 'EDFBEF' } }, // light mint
      font: { name: 'Segoe UI', sz: 10, bold: true, color: { rgb: '137333' } },
      alignment: { horizontal: 'right', vertical: 'center' }
    };

    const settlementStyle = {
      ...defaultStyle,
      fill: { patternType: 'solid', fgColor: { rgb: 'F0F4FA' } }, // slate blue tint
      font: { name: 'Segoe UI', sz: 10, bold: true, color: { rgb: '1F497D' } },
      alignment: { horizontal: 'right', vertical: 'center' }
    };

    const profitStyle = {
      ...defaultStyle,
      fill: { patternType: 'solid', fgColor: { rgb: 'EAF6ED' } }, // soft green
      font: { name: 'Segoe UI', sz: 10, bold: true, color: { rgb: '274E13' } },
      alignment: { horizontal: 'right', vertical: 'center' }
    };

    const lossStyle = {
      ...defaultStyle,
      fill: { patternType: 'solid', fgColor: { rgb: 'FDF2F2' } }, // soft coral
      font: { name: 'Segoe UI', sz: 10, bold: true, color: { rgb: '990000' } },
      alignment: { horizontal: 'right', vertical: 'center' }
    };

    const textCell = (val: string, style = defaultStyle) => ({
      t: 's',
      v: val || 'N/A',
      s: style
    });

    const valCell = (val: number, formatStr: string, style = numStyle) => ({
      t: 'n',
      v: val,
      z: formatStr,
      s: style
    });

    const formulaCell = (formula: string, val: number, formatStr: string, style = numStyle) => ({
      t: 'n',
      f: formula,
      v: val,
      z: formatStr,
      s: style
    });
    
    results.forEach((item, idx) => {
      const rowIdx = idx + 2;
      const profit = round(item.totalActualSettlement - item.baseTp);
      
      // Column pointers for formula
      const tpCol = 'J';
      const adjRateCol = 'K';
      const goalCol = 'M';
      const custPriceCol = 'O';
      const aispCol = 'Q';
      const commRateCol = 'R';
      const commAmtCol = 'S';
      const fixedFeeCol = 'T';
      const ffGstCol = 'U';
      const tcsCol = 'V';
      const tdsCol = 'W';
      const settlementCol = 'X';

      let markupAdjustmentValue = buffers.marginAdjustment;
      let targetFormula = `ROUND(${tpCol}${rowIdx}*(1+${adjRateCol}${rowIdx}/100), 2)`;
      let adjFormat = '0.00';

      if (buffers.marginType === MarginType.PERCENT) {
        markupAdjustmentValue = buffers.marginAdjustment;
        targetFormula = `ROUND(${tpCol}${rowIdx}*(1+${adjRateCol}${rowIdx}/100), 2)`;
        adjFormat = '0.00"%"';
      } else {
        markupAdjustmentValue = buffers.marginAdjustment;
        targetFormula = `ROUND(${tpCol}${rowIdx}+${adjRateCol}${rowIdx}, 2)`;
        adjFormat = '"₹"#,##0.00';
      }

      // Safe evaluation of fixed fee components
      const baseFixedFeeValue = item.baseFixedFee ?? 0;
      const totalFixedFeeValue = item.fixedFee ?? 0;
      const fixedFeeGstValue = round(totalFixedFeeValue - baseFixedFeeValue);

      const row: any[] = [
        textCell(item.brand, defaultStyle), 
        textCell(item.asin, idStyle),
        textCell(item.amazonSku, idStyle),
        textCell(item.myntraSku, idStyle),
        textCell(item.skuId, idStyle),
        textCell(item.styleId, idStyle),
        textCell(item.gender, idStyle),
        textCell(item.articleType, idStyle),
        textCell(item.level, idStyle),
        valCell(round(item.baseTp), '"₹"#,##0.00', numStyle),
        valCell(markupAdjustmentValue, adjFormat, numStyle),
        formulaCell(`ROUND(${goalCol}${rowIdx}-${tpCol}${rowIdx}, 2)`, round(item.markupAmount), '"₹"#,##0.00', numStyle),
        formulaCell(targetFormula, round(item.targetSettlement), '"₹"#,##0.00', goalStyle),
        valCell(round(item.customerPrice * 1.5), '"₹"#,##0.00', numStyle), // MRP Estimate
        formulaCell(`ROUND(${aispCol}${rowIdx}+${item.logisticsFee}, 2)`, round(item.customerPrice), '"₹"#,##0.00', numStyle),
        valCell(round(item.logisticsFee), '"₹"#,##0.00', numStyle),
        valCell(round(item.aisp), '"₹"#,##0.00', aispStyle),
        valCell(item.commissionRate / 100, '0.00%', numStyle),
        formulaCell(`ROUND((${aispCol}${rowIdx}-P${rowIdx})*${commRateCol}${rowIdx}*1.18, 2)`, round(item.commission), '"₹"#,##0.00', numStyle),
        valCell(round(baseFixedFeeValue), '"₹"#,##0.00', numStyle),
        formulaCell(`ROUND(${fixedFeeCol}${rowIdx}*0.18, 2)`, fixedFeeGstValue, '"₹"#,##0.00', numStyle),
        formulaCell(`ROUND((${aispCol}${rowIdx}-P${rowIdx})*0.0047, 2)`, round(item.tcs || 0), '"₹"#,##0.00', numStyle),
        formulaCell(`ROUND((${aispCol}${rowIdx}-P${rowIdx})*0.00095, 2)`, round(item.tds || 0), '"₹"#,##0.00', numStyle),
        formulaCell(`ROUND(${aispCol}${rowIdx}-${commAmtCol}${rowIdx}-(${fixedFeeCol}${rowIdx}+${ffGstCol}${rowIdx})-${tcsCol}${rowIdx}-${tdsCol}${rowIdx}, 2)`, round(item.totalActualSettlement), '"₹"#,##0.00', settlementStyle),
        formulaCell(`ROUND(${settlementCol}${rowIdx}-${tpCol}${rowIdx}, 2)`, profit, '"₹"#,##0.00', profit >= 0 ? profitStyle : lossStyle)
      ];
      
      wsData.push(row);
    });

    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Apply clean layouts - Spacious columns
    ws['!cols'] = [
      { wch: 15 }, // Brand*
      { wch: 12 }, // ASIN*
      { wch: 16 }, // Amazon sku*
      { wch: 16 }, // Myntra sku*
      { wch: 14 }, // Sku id*
      { wch: 14 }, // Style id*
      { wch: 10 }, // Gender*
      { wch: 16 }, // Article type*
      { wch: 10 }, // LEVEL
      { wch: 14 }, // TP (Cost)*
      { wch: 16 }, // MARKUP ADJ (%)
      { wch: 14 }, // MARKUP AMT
      { wch: 22 }, // Global Settlement Goal
      { wch: 12 }, // MRP
      { wch: 16 }, // Customer Price
      { wch: 22 }, // GTA Fee (GT Charges)
      { wch: 20 }, // AISP (Seller Price)
      { wch: 24 }, // Commission % (Inc. GST)
      { wch: 26 }, // Commission Amt (Inc. GST)
      { wch: 22 }, // Fixed Fee (Excl. GST)
      { wch: 18 }, // Fixed Fee GST AMT
      { wch: 12 }, // TCS
      { wch: 12 }, // TDS
      { wch: 18 }, // Bank Settlement
      { wch: 14 }  // Net Profit
    ];

    // Set gorgeous tall heights for headers and data rows
    ws['!rows'] = [
      { hpt: 28 }, // Headers height
      ...results.map(() => ({ hpt: 21 })) // Data row heights (breathing space)
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "CalculationReport");
    XLSX.writeFile(wb, `Myntra_Detailed_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const [localMargin, setLocalMargin] = useState(buffers.marginAdjustment?.toString() || '0');
  useEffect(() => {
    if (parseFloat(localMargin) !== buffers.marginAdjustment) {
      setLocalMargin(buffers.marginAdjustment?.toString() || '0');
    }
  }, [buffers.marginAdjustment]);

  const hasAnyData = Object.values(marketplaceData).some((arr) => (arr as any[]).length > 0);
  const hasCurrentData = ((marketplaceData[currentMarketplace] || []) as any[]).length > 0;

  const clearAllData = () => {
    if (window.confirm("Are you sure you want to clear all imported data?")) {
      setMarketplaceData({
        [Marketplace.MYNTRA]: []
      });
    }
  };

  return (
    <div className="w-full flex flex-col items-stretch gap-6">
      {results.length > 0 && (
        <div className="w-full px-2 mt-4 space-y-4">
          <div className="flex justify-between items-center bg-white/50 p-3 rounded-lg border border-forest-accent/30 dark:bg-forest-pine/30">
            <div className="flex items-center gap-4">
              <div className="flex flex-col">
                <span className="text-[10px] font-black text-forest-leaf/50 uppercase tracking-widest">Queue Status</span>
                <span className="text-xl font-black text-forest-pine dark:text-forest-mint uppercase italic">{results.length} SKU processed successfully</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={clearAllData}
                className="px-4 py-2 text-[10px] font-black text-rose-500 uppercase tracking-widest border border-rose-200 rounded-md hover:bg-rose-50 transition-all outline-none"
              >
                Clear Results
              </button>
              <button 
                onClick={exportToExcel}
                className="px-6 py-2 bg-forest-pine text-white rounded-md font-black text-[10px] uppercase tracking-widest hover:scale-105 transition-all shadow-md dark:bg-forest-leaf"
              >
                Download Report
              </button>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-forest-accent shadow-xl ring-1 ring-white/60 dark:bg-forest-pine/40 dark:border-forest-leaf/20 overflow-hidden">
            <div className="overflow-x-auto min-w-full">
              <table className="w-full text-[10px] text-left border-collapse min-w-[1200px]">
                <thead className="bg-forest-mint/90 dark:bg-forest-pine/80 border-b border-forest-accent">
                  <tr className="divide-x divide-forest-accent/30 text-[10px] font-black uppercase text-forest-pine/60 dark:text-forest-sage">
                    <th className="px-4 py-3">Brand</th>
                    <th className="px-4 py-3">Amazon SKU</th>
                    <th className="px-4 py-3">Myntra SKU</th>
                    <th className="px-4 py-3">Article Type</th>
                    <th className="px-4 py-3">TP Cost</th>
                    <th className="px-4 py-3 bg-forest-mint/50">Target Goal</th>
                    <th className="px-4 py-3 bg-forest-mint/50">AISP (Selling)</th>
                    <th className="px-4 py-3">Payout</th>
                    <th className="px-4 py-3">Net Profit</th>
                    <th className="px-4 py-3">Comm %</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-forest-accent/20">
                  {results.slice(0, 50).map((row, idx) => {
                    const profit = round(row.totalActualSettlement - row.baseTp);
                    return (
                      <tr key={idx} className="hover:bg-forest-mint/80 dark:hover:bg-forest-pine/40 transition-all divide-x divide-forest-accent/10">
                        <td className="px-4 py-2.5 font-black text-forest-pine dark:text-forest-mint">{row.brand}</td>
                        <td className="px-4 py-2.5 text-forest-pine/60 dark:text-forest-sage/60">{row.amazonSku}</td>
                        <td className="px-4 py-2.5 text-forest-pine/60 dark:text-forest-sage/60">{row.myntraSku}</td>
                        <td className="px-4 py-2.5 text-forest-pine/60 dark:text-forest-sage/60 text-[10px]">{row.articleType}</td>
                        <td className="px-4 py-2.5 font-bold text-forest-pine dark:text-forest-mint">₹{row.baseTp.toFixed(0)}</td>
                        <td className="px-4 py-2.5 font-black text-forest-pine dark:text-forest-mint bg-forest-mint/40">₹{row.targetSettlement.toFixed(0)}</td>
                        <td className="px-4 py-2.5 font-black text-forest-pine text-[10px] dark:text-forest-mint bg-forest-mint/20">₹{row.aisp.toFixed(0)}</td>
                        <td className="px-4 py-2.5 font-black text-forest-leaf dark:text-forest-sage">₹{row.totalActualSettlement.toFixed(0)}</td>
                        <td className={`px-4 py-2.5 font-black ${profit >= 0 ? 'text-forest-leaf' : 'text-rose-500'}`}>₹{profit.toFixed(0)}</td>
                        <td className="px-4 py-2.5 font-bold text-forest-leaf dark:text-forest-sage">{row.commissionRate}%</td>
                        <td className="px-4 py-2.5 font-black text-right">
                          <span className={`px-2 py-0.5 rounded text-[10px] italic border ${profit >= 0 ? 'bg-forest-leaf/10 text-forest-leaf border-forest-leaf/30' : 'bg-rose-50 text-rose-500 border-rose-500/30'}`}>{profit >= 0 ? 'PROFIT' : 'LOSS'}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {results.length > 50 && (
                <div className="p-4 bg-slate-50 text-center text-forest-leaf/40 text-[10px] font-black uppercase tracking-[0.2em]">
                  Showing first 50 results. Download report for all {results.length} items.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BatchProcessor;
