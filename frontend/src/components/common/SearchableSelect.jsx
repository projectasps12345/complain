import React, { useState, useEffect, useRef } from 'react';
import { Search, ChevronDown, X, Check, Clock } from 'lucide-react';

/**
 * Premium Searchable Combobox for CivicPulse AI
 * Supports:
 * - Live typing & fuzzy search
 * - Keyboard navigation (Arrow keys, Enter, Escape)
 * - Recent selections stored in localStorage
 * - Clear selection button
 * - Placeholder & disabled state
 */
export default function SearchableSelect({
  options = [],
  value,
  onChange,
  placeholder = 'Select option...',
  searchPlaceholder = 'Search...',
  disabled = false,
  storageKey = null, // key to persist recent selections
  labelKey = 'name',
  valueKey = 'id',
  secondaryKey = null,
  emptyMessage = 'No matching options found'
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [recentItems, setRecentItems] = useState([]);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Load recent selections from localStorage
  useEffect(() => {
    if (storageKey) {
      try {
        const stored = localStorage.getItem(`recent_sel_${storageKey}`);
        if (stored) {
          setRecentItems(JSON.parse(stored).slice(0, 3));
        }
      } catch (e) {
        // ignore storage errors
      }
    }
  }, [storageKey]);

  // Click outside listener
  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getOptLabel = (opt) => (opt ? (opt[labelKey] ?? opt.label ?? opt.name ?? '') : '');
  const getOptValue = (opt) => (opt ? (opt[valueKey] ?? opt.value ?? opt.id ?? '') : '');
  const getOptSecondary = (opt) => (opt ? (secondaryKey ? opt[secondaryKey] : opt.secondary) : '');

  // Filter options based on search query
  const filteredOptions = options.filter(opt => {
    const label = String(getOptLabel(opt)).toLowerCase();
    const secondary = String(getOptSecondary(opt) || '').toLowerCase();
    const q = searchQuery.toLowerCase().trim();
    return label.includes(q) || secondary.includes(q);
  });

  // Currently selected item
  const selectedItem = options.find(opt => String(getOptValue(opt)) === String(value));

  const handleSelect = (item) => {
    onChange(item ? getOptValue(item) : '', item || null);
    setIsOpen(false);
    setSearchQuery('');

    // Save to recents
    if (storageKey && item) {
      try {
        const itemVal = String(getOptValue(item));
        const updated = [item, ...recentItems.filter(r => String(getOptValue(r)) !== itemVal)].slice(0, 3);
        setRecentItems(updated);
        localStorage.setItem(`recent_sel_${storageKey}`, JSON.stringify(updated));
      } catch (e) {
        // ignore
      }
    }
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange('', null);
    setSearchQuery('');
  };

  const handleKeyDown = (e) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        setIsOpen(true);
        e.preventDefault();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev < filteredOptions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev > 0 ? prev - 1 : filteredOptions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        handleSelect(filteredOptions[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div 
      ref={containerRef} 
      style={{ position: 'relative', width: '100%' }}
      onKeyDown={handleKeyDown}
    >
      {/* Combobox Trigger Box */}
      <div
        className={`searchable-select-trigger ${isOpen ? 'is-open' : ''} ${disabled ? 'is-disabled' : ''}`}
        onClick={() => {
          if (!disabled) {
            setIsOpen(prev => !prev);
            setTimeout(() => inputRef.current?.focus(), 50);
          }
        }}
      >
        <span className="searchable-select-value">
          {selectedItem ? (
            <span className="searchable-select-selected-label">
              {getOptLabel(selectedItem)}
              {getOptSecondary(selectedItem) ? (
                <span className="searchable-select-selected-secondary">
                  ({getOptSecondary(selectedItem)})
                </span>
              ) : null}
            </span>
          ) : (
            <span className="searchable-select-placeholder">{placeholder}</span>
          )}
        </span>

        <div className="searchable-select-controls">
          {selectedItem && !disabled && (
            <button
              type="button"
              className="searchable-select-clear"
              onClick={handleClear}
              title="Clear selection"
            >
              <X size={14} />
            </button>
          )}
          <ChevronDown
            size={15}
            className="searchable-select-chevron"
            style={{
              transform: isOpen ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.2s ease'
            }}
          />
        </div>
      </div>

      {/* Dropdown Popup */}
      {isOpen && !disabled && (
        <div className="searchable-select-dropdown">
          {/* Search Input */}
          <div className="searchable-select-search-box">
            <Search size={14} className="searchable-select-search-icon" />
            <input
              ref={inputRef}
              type="text"
              className="searchable-select-search-input"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setHighlightedIndex(0);
              }}
              placeholder={searchPlaceholder}
            />
            {searchQuery && (
              <button
                type="button"
                className="searchable-select-search-clear"
                onClick={() => setSearchQuery('')}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="searchable-select-list">
            {/* Recent Items section if no query */}
            {!searchQuery && recentItems.length > 0 && (
              <div className="searchable-select-recents">
                <span className="searchable-select-recents-title">
                  <Clock size={10} /> Recent Selections
                </span>
                {recentItems.map((item, idx) => (
                  <div
                    key={`recent-${idx}`}
                    className="searchable-select-recent-item"
                    onClick={() => handleSelect(item)}
                  >
                    <span>{getOptLabel(item)}</span>
                    <span className="searchable-select-recent-tag">Recent</span>
                  </div>
                ))}
              </div>
            )}

            {filteredOptions.length === 0 ? (
              <div className="searchable-select-empty">
                {emptyMessage}
              </div>
            ) : (
              filteredOptions.map((opt, index) => {
                const isSelected = String(getOptValue(opt)) === String(value);
                const isHighlighted = index === highlightedIndex;

                return (
                  <div
                    key={String(getOptValue(opt)) || index}
                    className={`searchable-select-option ${isSelected ? 'is-selected' : ''} ${isHighlighted ? 'is-highlighted' : ''}`}
                    onClick={() => handleSelect(opt)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                  >
                    <div className="searchable-select-option-text">
                      <span className="searchable-select-option-label">
                        {getOptLabel(opt)}
                      </span>
                      {getOptSecondary(opt) && (
                        <span className="searchable-select-option-secondary">
                          {getOptSecondary(opt)}
                        </span>
                      )}
                    </div>

                    {isSelected && (
                      <Check size={14} className="searchable-select-check" />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
