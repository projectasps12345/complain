import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Reusable horizontal table scroll container providing:
 * 1. Top synchronized scrollbar track (visible without scrolling down 20 rows)
 * 2. Clickable & press-and-hold Left/Right arrow buttons
 * 3. Mouse cursor drag-to-scroll (grab / grabbing) & Shift+Wheel horizontal scroll
 * 4. Keyboard ArrowLeft / ArrowRight / Home / End navigation when focused
 */
export default function HorizontalScrollTable({ children, hint = 'Scroll or use arrows' }) {
  const topScrollRef = useRef(null);
  const mainScrollRef = useRef(null);
  const syncSourceRef = useRef(null);
  const holdTimerRef = useRef(null);
  const suppressNextClickRef = useRef(false);

  const [isDragging, setIsDragging] = useState(false);
  const [metrics, setMetrics] = useState({
    scrollWidth: 0,
    clientWidth: 0,
    hasOverflow: false,
    canScrollLeft: false,
    canScrollRight: false
  });

  const updateMetrics = useCallback(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    const scrollWidth = el.scrollWidth || 0;
    const clientWidth = el.clientWidth || 0;
    const maxScroll = Math.max(0, scrollWidth - clientWidth);
    const left = el.scrollLeft || 0;
    const hasOverflow = maxScroll > 2;

    setMetrics((prev) => {
      const next = {
        scrollWidth,
        clientWidth,
        hasOverflow,
        canScrollLeft: hasOverflow && left > 2,
        canScrollRight: hasOverflow && left < maxScroll - 2
      };
      if (
        prev.scrollWidth === next.scrollWidth &&
        prev.clientWidth === next.clientWidth &&
        prev.hasOverflow === next.hasOverflow &&
        prev.canScrollLeft === next.canScrollLeft &&
        prev.canScrollRight === next.canScrollRight
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;

    updateMetrics();
    const raf = requestAnimationFrame(updateMetrics);

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateMetrics);
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }
    window.addEventListener('resize', updateMetrics);

    return () => {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateMetrics);
    };
  }, [children, updateMetrics]);

  const stopHoldScroll = useCallback(() => {
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    window.removeEventListener('mouseup', stopHoldScroll);
    window.removeEventListener('touchend', stopHoldScroll);
    window.removeEventListener('touchcancel', stopHoldScroll);
  }, []);

  useEffect(() => {
    return () => stopHoldScroll();
  }, [stopHoldScroll]);

  const handleTopScroll = () => {
    if (syncSourceRef.current === 'main') return;
    const topEl = topScrollRef.current;
    const mainEl = mainScrollRef.current;
    if (!topEl || !mainEl) return;
    syncSourceRef.current = 'top';
    mainEl.scrollLeft = topEl.scrollLeft;
    updateMetrics();
    requestAnimationFrame(() => {
      if (syncSourceRef.current === 'top') syncSourceRef.current = null;
    });
  };

  const handleMainScroll = () => {
    updateMetrics();
    if (syncSourceRef.current === 'top') return;
    const topEl = topScrollRef.current;
    const mainEl = mainScrollRef.current;
    if (!topEl || !mainEl) return;
    syncSourceRef.current = 'main';
    topEl.scrollLeft = mainEl.scrollLeft;
    requestAnimationFrame(() => {
      if (syncSourceRef.current === 'main') syncSourceRef.current = null;
    });
  };

  const scrollByStep = useCallback((delta, smooth = true) => {
    const el = mainScrollRef.current;
    if (!el) return;
    if (smooth && typeof el.scrollBy === 'function') {
      el.scrollBy({ left: delta, behavior: 'smooth' });
    } else {
      el.scrollLeft += delta;
    }
  }, []);

  const startHoldScroll = (direction) => {
    stopHoldScroll();
    const step = () => Math.max(180, Math.round((mainScrollRef.current?.clientWidth || 500) * 0.42));
    scrollByStep(direction * step(), true);
    try {
      mainScrollRef.current?.focus({ preventScroll: true });
    } catch (_) {}

    window.addEventListener('mouseup', stopHoldScroll, { once: true });
    window.addEventListener('touchend', stopHoldScroll, { once: true });
    window.addEventListener('touchcancel', stopHoldScroll, { once: true });

    holdTimerRef.current = setInterval(() => {
      const el = mainScrollRef.current;
      if (!el) {
        stopHoldScroll();
        return;
      }
      const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
      if ((direction < 0 && el.scrollLeft <= 0) || (direction > 0 && el.scrollLeft >= maxLeft)) {
        stopHoldScroll();
        return;
      }
      scrollByStep(direction * 140, false);
    }, 110);
  };

  const handleMouseDown = (e) => {
    if (e.button !== 0 || !metrics.hasOverflow) return;
    const target = e.target;
    if (target && target.closest('button, a, input, select, textarea, option, [role="button"]')) {
      return;
    }
    const el = mainScrollRef.current;
    if (!el) return;

    const startX = e.clientX;
    const startLeft = el.scrollLeft;
    let moved = false;

    const onMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      if (!moved && Math.abs(dx) >= 5) {
        moved = true;
        setIsDragging(true);
      }
      if (moved) {
        moveEvent.preventDefault();
        el.scrollLeft = startLeft - dx;
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (moved) {
        suppressNextClickRef.current = true;
        setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 50);
      } else {
        try {
          el.focus({ preventScroll: true });
        } catch (_) {}
      }
      setIsDragging(false);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleClickCapture = (e) => {
    if (suppressNextClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextClickRef.current = false;
    }
  };

  const handleKeyDown = (e) => {
    if (!metrics.hasOverflow) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag)) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      scrollByStep(200, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      scrollByStep(-200, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      mainScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
    } else if (e.key === 'End') {
      e.preventDefault();
      const el = mainScrollRef.current;
      if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
    }
  };

  const handleWheel = (e) => {
    if (!metrics.hasOverflow) return;
    if (e.shiftKey && Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      scrollByStep(e.deltaY, false);
    }
  };

  return (
    <div className="horizontal-table-shell">
      {metrics.hasOverflow && (
        <div className="table-scroll-toolbar">
          <div
            ref={topScrollRef}
            className="table-top-scrollbar"
            onScroll={handleTopScroll}
            aria-label="Top horizontal table scrollbar"
          >
            <div style={{ width: `${metrics.scrollWidth}px`, height: '1px' }} />
          </div>

          <div className="table-scroll-controls">
            <span className="table-scroll-hint">{hint}</span>
            <div className="table-scroll-arrows">
              <button
                type="button"
                className="table-scroll-arrow-btn"
                aria-label="Scroll table left"
                title="Scroll left (or click table & press ←)"
                disabled={!metrics.canScrollLeft}
                onMouseDown={() => startHoldScroll(-1)}
                onMouseUp={stopHoldScroll}
                onMouseLeave={stopHoldScroll}
                onTouchStart={(e) => {
                  e.preventDefault();
                  startHoldScroll(-1);
                }}
                onTouchEnd={stopHoldScroll}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    scrollByStep(-220, true);
                  }
                }}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="table-scroll-arrow-btn"
                aria-label="Scroll table right"
                title="Scroll right (or click table & press →)"
                disabled={!metrics.canScrollRight}
                onMouseDown={() => startHoldScroll(1)}
                onMouseUp={stopHoldScroll}
                onMouseLeave={stopHoldScroll}
                onTouchStart={(e) => {
                  e.preventDefault();
                  startHoldScroll(1);
                }}
                onTouchEnd={stopHoldScroll}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    scrollByStep(220, true);
                  }
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        ref={mainScrollRef}
        tabIndex={metrics.hasOverflow ? 0 : undefined}
        onScroll={handleMainScroll}
        onMouseDown={handleMouseDown}
        onClickCapture={handleClickCapture}
        onKeyDown={handleKeyDown}
        onWheel={handleWheel}
        className={`table-responsive table-interactive-scroll ${metrics.hasOverflow ? 'has-overflow' : ''} ${isDragging ? 'is-dragging' : ''}`}
      >
        {children}
      </div>
    </div>
  );
}
