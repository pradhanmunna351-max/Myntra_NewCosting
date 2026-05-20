import React, { useState, useRef, useEffect, useMemo } from 'react';

interface Option {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  compact?: boolean;
}

const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  options,
  onChange,
  className = '',
  placeholder = 'Select option...',
  compact = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close when clicked outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Clear search on open / focus input
  useEffect(() => {
    if (isOpen) {
      setSearch('');
      // Delay slightly for render cycles to complete
      const timer = setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const filteredOptions = useMemo(() => {
    const query = search.toLowerCase().trim();
    if (!query) return options;
    return options.filter((opt) =>
      opt.label.toLowerCase().includes(query) || opt.value.toLowerCase().includes(query)
    );
  }, [options, search]);

  const selectedOption = useMemo(() => {
    return options.find((opt) => opt.value === value);
  }, [options, value]);

  const handleSelect = (val: string) => {
    onChange(val);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative select-none ${className}`}>
      {/* Trigger Button */}
      <div
        id={`searchable-select-trigger-${placeholder.replace(/\s+/g, '-').toLowerCase()}`}
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center justify-between border cursor-pointer select-none transition-all duration-150 rounded-lg ${
          compact
            ? 'bg-slate-100/50 border-slate-200 px-1.5 py-1 text-[10px] font-black text-forest-pine dark:bg-forest-pine/60 dark:text-forest-mint dark:border-forest-leaf/20'
            : 'bg-white border-forest-accent rounded-lg px-2.5 py-1.5 text-xs font-bold text-gray-900 dark:bg-white dark:border-forest-leaf/40 shadow-sm'
        } ${isOpen ? 'ring-1 ring-forest-leaf' : ''}`}
      >
        <span className="truncate">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        {/* Chevron Icon */}
        <div className={`text-forest-leaf opacity-40 transition-transform duration-150 shrink-0 ${isOpen ? 'rotate-180' : ''}`}>
          <svg className={compact ? "w-2 h-2 ml-1" : "w-2.5 h-2.5 ml-1"} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {/* Dropdown Panel */}
      {isOpen && (
        <div 
          id={`searchable-select-dropdown-${placeholder.replace(/\s+/g, '-').toLowerCase()}`}
          className="absolute left-0 right-0 z-[100] mt-1 bg-white border border-forest-accent rounded-lg shadow-xl overflow-hidden flex flex-col dark:bg-slate-900 dark:border-forest-leaf/30"
          style={{ minWidth: '180px', maxHeight: '280px' }}
        >
          {/* Search Input block */}
          <div className="p-1 px-1.5 border-b border-slate-100 dark:border-forest-leaf/10 bg-slate-50 dark:bg-slate-950 flex items-center">
            {/* Search Icon */}
            <svg className="w-3 h-3 text-slate-400 dark:text-forest-sage mr-1 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="w-full bg-transparent outline-none border-none py-1 text-xs text-gray-800 dark:text-forest-mint font-semibold placeholder:text-slate-400 placeholder:font-normal leading-normal"
            />
            {search && (
              <button 
                onClick={() => setSearch('')}
                className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-slate-400 dark:text-forest-sage"
              >
                <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="overflow-y-auto flex-1 py-1 max-h-[220px]">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-[10px] text-slate-400 dark:text-forest-sage/60 font-medium italic text-center">
                No match found
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <div
                    key={opt.value}
                    onClick={() => handleSelect(opt.value)}
                    className={`px-3 py-1.5 text-xs text-left cursor-pointer transition-all duration-100 select-none ${
                      isSelected
                        ? 'bg-forest-leaf text-white font-black'
                        : 'text-slate-700 dark:text-forest-mint hover:bg-slate-100 dark:hover:bg-forest-pine/40 font-bold'
                    }`}
                  >
                    {opt.label}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SearchableSelect;
