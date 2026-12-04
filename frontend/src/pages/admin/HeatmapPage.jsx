import React, { useState, useEffect, useCallback } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, Circle, useMap } from 'react-leaflet';
import { 
  Flame, 
  MapPin, 
  AlertTriangle, 
  Layers, 
  ShieldAlert,
  SlidersHorizontal,
  CheckCircle2,
  Clock,
  Sparkles,
  Eye,
  Filter,
  Shield,
  Building,
  TreePine,
  Search,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Crosshair
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import SearchableSelect from '../../components/common/SearchableSelect';
import { MapAutoInvalidate, FastTileLayer, MapLayerSwitcher, getSavedProviderId } from '../../components/maps/MapConfig';

// Helper component to smoothly re-center Leaflet map
function MapRecenter({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.setView(center, zoom || map.getZoom(), { animate: true });
    }
  }, [center, zoom, map]);
  return null;
}

export default function HeatmapPage({ setCurrentRoute, setSelectedComplaintId }) {
  const { user } = useAuth();
  const isAuthorityUser = user?.role === 'admin' || user?.role === 'officer';
  const [currentProvider, setCurrentProvider] = useState(getSavedProviderId);
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeInspectorPoint, setActiveInspectorPoint] = useState(null);
  const [summaryMeta, setSummaryMeta] = useState({ total: 0, crimeCount: 0, shieldedCount: 0 });
  const [legendExpanded, setLegendExpanded] = useState(() => (typeof window !== 'undefined' ? window.innerWidth > 640 : true));
  const [mobileFiltersExpanded, setMobileFiltersExpanded] = useState(() => (typeof window !== 'undefined' ? window.innerWidth > 960 : true));

  // Map state
  const [mapCenter, setMapCenter] = useState([22.5726, 88.3639]); // Default West Bengal / Kolkata
  const [mapZoom, setMapZoom] = useState(11);

  // Cascading Location Option Lists
  const [districts, setDistricts] = useState([]);
  const [subdivisions, setSubdivisions] = useState([]);
  const [ulbs, setUlbs] = useState([]);
  const [wards, setWards] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [gramPanchayats, setGramPanchayats] = useState([]);
  const [policeStations, setPoliceStations] = useState([]);
  const [categories, setCategories] = useState([]);

  // Active Filter Selections
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedDistrictId, setSelectedDistrictId] = useState('');
  const [selectedSubdivision, setSelectedSubdivision] = useState('');
  const [selectedSubdivisionId, setSelectedSubdivisionId] = useState('');
  const [adminType, setAdminType] = useState('ALL'); // 'ALL' | 'Urban' | 'Rural'
  const [selectedULB, setSelectedULB] = useState('');
  const [selectedULBId, setSelectedULBId] = useState('');
  const [selectedWard, setSelectedWard] = useState('');
  const [selectedBlock, setSelectedBlock] = useState('');
  const [selectedBlockId, setSelectedBlockId] = useState('');
  const [selectedGP, setSelectedGP] = useState('');
  const [selectedGPId, setSelectedGPId] = useState('');
  const [selectedPS, setSelectedPS] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedPriority, setSelectedPriority] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedPincode, setSelectedPincode] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [viewType, setViewType] = useState('all'); // 'all' | 'civic' | 'crime'
  const [timeframe, setTimeframe] = useState('all'); // 'all' | '7d' | '30d' | '6m'
  const [showHotspots, setShowHotspots] = useState(true);
  const [hotspots, setHotspots] = useState([]);

  // Fetch initial West Bengal districts, police stations, departments, and hotspots
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const [distRes, psRes, hotRes, deptRes] = await Promise.all([
          api.get('/location/districts'),
          api.get('/location/police-stations'),
          api.get('/analytics/hotspots').catch(() => ({ data: { hotspots: [] } })),
          api.get('/departments').catch(() => ({ data: { departments: [] } }))
        ]);
        setDistricts(distRes.data.districts || []);
        setPoliceStations(psRes.data.police_stations || []);
        setHotspots((hotRes.data?.hotspots || []).filter(h => h.latitude && h.longitude && Math.abs(h.latitude) > 0.1));
        const deptNames = (deptRes.data?.departments || []).map(d => d.name).filter(Boolean);
        setCategories(deptNames);
      } catch (err) {
        console.error('Failed to load initial location datasets:', err);
      }
    };
    fetchInitialData();
  }, []);

  // Cascade Subdivisions, ULBs, Blocks, and Police Stations when District changes
  useEffect(() => {
    if (!selectedDistrictId) {
      setSubdivisions([]);
      setUlbs([]);
      setBlocks([]);
      setSelectedSubdivision('');
      setSelectedSubdivisionId('');
      setSelectedULB('');
      setSelectedULBId('');
      setSelectedWard('');
      setSelectedBlock('');
      setSelectedBlockId('');
      setSelectedGP('');
      setSelectedGPId('');
      return;
    }

    // Recenter map to district centroid if available
    const matchedDist = districts.find(d => d.id === Number(selectedDistrictId));
    if (matchedDist && matchedDist.center_lat && matchedDist.center_lng) {
      setMapCenter([matchedDist.center_lat, matchedDist.center_lng]);
      setMapZoom(11);
    }

    const fetchDistrictChildren = async () => {
      try {
        const [subRes, ulbRes, blkRes, psRes] = await Promise.all([
          api.get(`/location/subdivisions?district_id=${selectedDistrictId}`),
          api.get(`/location/ulbs?district_id=${selectedDistrictId}`),
          api.get(`/location/blocks?district_id=${selectedDistrictId}`),
          api.get(`/location/police-stations?district_id=${selectedDistrictId}`)
        ]);
        setSubdivisions(subRes.data.subdivisions || []);
        setUlbs(ulbRes.data.ulbs || []);
        setBlocks(blkRes.data.blocks || []);
        setPoliceStations(psRes.data.police_stations || []);
      } catch (err) {
        console.error('Failed cascading district children:', err);
      }
    };
    fetchDistrictChildren();
  }, [selectedDistrictId, districts]);

  // Cascade Wards when ULB changes
  useEffect(() => {
    if (!selectedULBId) {
      setWards([]);
      setSelectedWard('');
      return;
    }

    const matchedULB = ulbs.find(u => u.id === Number(selectedULBId));
    if (matchedULB && matchedULB.lat && matchedULB.lng) {
      setMapCenter([matchedULB.lat, matchedULB.lng]);
      setMapZoom(13);
    }

    const fetchWards = async () => {
      try {
        const res = await api.get(`/location/wards?ulb_id=${selectedULBId}`);
        setWards(res.data.wards || []);
      } catch (err) {
        console.error('Failed fetching wards:', err);
      }
    };
    fetchWards();
  }, [selectedULBId, ulbs]);

  // Cascade Gram Panchayats when Block changes
  useEffect(() => {
    if (!selectedBlockId) {
      setGramPanchayats([]);
      setSelectedGP('');
      setSelectedGPId('');
      return;
    }

    const matchedBlk = blocks.find(b => b.id === Number(selectedBlockId));
    if (matchedBlk && matchedBlk.lat && matchedBlk.lng) {
      setMapCenter([matchedBlk.lat, matchedBlk.lng]);
      setMapZoom(12);
    }

    const fetchGPs = async () => {
      try {
        const res = await api.get(`/location/gram-panchayats?block_id=${selectedBlockId}`);
        setGramPanchayats(res.data.gram_panchayats || []);
      } catch (err) {
        console.error('Failed fetching gram panchayats:', err);
      }
    };
    fetchGPs();
  }, [selectedBlockId, blocks]);

  // Main GIS Heatmap Fetching with Full Filter Query Params
  const fetchHeatmapData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedDistrict) params.append('district', selectedDistrict);
      if (selectedDistrictId) params.append('district_id', selectedDistrictId);
      if (selectedSubdivision) params.append('subdivision', selectedSubdivision);
      if (selectedSubdivisionId) params.append('subdivision_id', selectedSubdivisionId);
      if (adminType === 'Urban') {
        params.append('administrative_type', 'Urban');
        if (selectedULB) params.append('municipality', selectedULB);
        if (selectedULBId) params.append('ulb_id', selectedULBId);
        if (selectedWard) params.append('ward', selectedWard);
      } else if (adminType === 'Rural') {
        params.append('administrative_type', 'Rural');
        if (selectedBlock) params.append('block', selectedBlock);
        if (selectedBlockId) params.append('block_id', selectedBlockId);
        if (selectedGP) params.append('gram_panchayat', selectedGP);
      }
      if (selectedPS) params.append('police_station', selectedPS);
      if (selectedPincode) params.append('pincode', selectedPincode.trim());
      if (selectedCategory !== 'All') params.append('category', selectedCategory);
      if (selectedPriority !== 'All') params.append('priority', selectedPriority);
      if (selectedStatus !== 'All') params.append('status', selectedStatus);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (viewType !== 'all') params.append('view_type', viewType);
      if (timeframe !== 'all') params.append('timeframe', timeframe);

      const res = await api.get(`/analytics/gis-heatmap?${params.toString()}`);
      const pts = res.data.points || [];
      setPoints(pts);
      setSummaryMeta({
        total: res.data.total_points || pts.length,
        crimeCount: pts.filter(p => p.is_crime).length,
        shieldedCount: res.data.crime_shielded_count || 0
      });

      const hasNarrowFilter = Boolean(selectedDistrict || selectedPS || selectedPincode || selectedCategory !== 'All');
      if (res.data.center && res.data.center.lat && res.data.center.lng && hasNarrowFilter) {
        setMapCenter([res.data.center.lat, res.data.center.lng]);
        if (res.data.center.zoom) setMapZoom(res.data.center.zoom);
      }

      if (pts.length > 0) {
        setActiveInspectorPoint(pts[0]);
      } else {
        setActiveInspectorPoint(null);
      }
    } catch (err) {
      console.error('Heatmap query error:', err);
    } finally {
      setLoading(false);
    }
  }, [
    selectedDistrict,
    selectedDistrictId,
    selectedSubdivision,
    selectedSubdivisionId,
    adminType,
    selectedULB,
    selectedULBId,
    selectedWard,
    selectedBlock,
    selectedBlockId,
    selectedGP,
    selectedPS,
    selectedPincode,
    selectedCategory,
    selectedPriority,
    selectedStatus,
    startDate,
    endDate,
    viewType,
    timeframe
  ]);

  useEffect(() => {
    fetchHeatmapData();
  }, [fetchHeatmapData]);

  const resetFilters = () => {
    setSelectedDistrict('');
    setSelectedDistrictId('');
    setSelectedSubdivision('');
    setSelectedSubdivisionId('');
    setAdminType('ALL');
    setSelectedULB('');
    setSelectedULBId('');
    setSelectedWard('');
    setSelectedBlock('');
    setSelectedBlockId('');
    setSelectedGP('');
    setSelectedGPId('');
    setSelectedPS('');
    setSelectedPincode('');
    setSelectedCategory('All');
    setSelectedPriority('All');
    setSelectedStatus('All');
    setStartDate('');
    setEndDate('');
    setViewType('all');
    setTimeframe('all');
    setMapCenter([22.5726, 88.3639]);
    setMapZoom(10);
  };

  const criticalCount = points.filter(p => p.priority === 'CRITICAL').length;
  const highCount = points.filter(p => p.priority === 'HIGH').length;
  const resolvedCount = points.filter(p => p.status === 'Resolved').length;

  // Compute small deterministic offsets for overlapping markers so stacked cases remain individually clickable
  const renderedPoints = React.useMemo(() => {
    const coordSeen = new Map();
    return points.map(pt => {
      const key = `${Number(pt.lat).toFixed(4)},${Number(pt.lng).toFixed(4)}`;
      const idx = coordSeen.get(key) || 0;
      coordSeen.set(key, idx + 1);
      if (idx === 0) {
        return { ...pt, renderLat: pt.lat, renderLng: pt.lng };
      }
      const angle = idx * 2.39996; // Golden angle spiral
      const radius = 0.00045 * Math.sqrt(idx);
      return {
        ...pt,
        renderLat: pt.lat + Math.sin(angle) * radius,
        renderLng: pt.lng + Math.cos(angle) * radius
      };
    });
  }, [points]);

  const handleFitVisiblePins = () => {
    if (points.length === 0) return;
    const avgLat = points.reduce((s, p) => s + p.lat, 0) / points.length;
    const avgLng = points.reduce((s, p) => s + p.lng, 0) / points.length;
    setMapCenter([avgLat, avgLng]);
    setMapZoom(points.length === 1 ? 14 : 11);
  };

  const getHeatColor = (p) => {
    if (p.density_color) return p.density_color;
    if (p.is_crime || p.priority === 'CRITICAL') return '#8b5cf6'; // Purple for law enforcement/critical hotspot
    const count = p.density_count || 1;
    if (count >= 6) return '#ef4444'; // High density (6-10) -> Red
    if (count >= 3) return '#eab308'; // Medium density (3-5) -> Yellow
    return '#3b82f6'; // Low density (1-2) -> Blue
  };

  return (
    <div className="page-wrapper">
      <div className="container">
        
        {/* Top Header & Navigation */}
        <div className="heatmap-header">
          <div className="heatmap-header-left">
            <div className="heatmap-title-icon">
              <Flame size={22} />
            </div>
            <div>
              <h1 className="heatmap-page-title">
                West Bengal State GIS Incident Map
              </h1>
              <div className="heatmap-subtitle-row">
                <span className="heatmap-state-badge">
                  STATE: WEST BENGAL (23 DISTRICTS)
                </span>
                <span className="heatmap-subtitle-text">
                  Urban Municipal & Rural Panchayat Real-Time Geospatial Intelligence
                </span>
              </div>
            </div>
          </div>

          <div className="heatmap-header-actions">
            {points.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleFitVisiblePins}
                title="Center map on filtered incidents"
              >
                <Crosshair size={14} /> Center Pins
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={resetFilters}
              title="Reset all filters"
            >
              <RefreshCw size={14} /> Reset Filters
            </button>
          </div>
        </div>

        {/* Live Status & Privacy Shield Ribbon */}
        <div className="glass-card heatmap-stats-bar">
          <div className="heatmap-stats-primary">
            <span className="heatmap-live-dot" />
            <div>
              <strong className="heatmap-stats-title">
                Active Spatial Clusters: {points.length} Incident Vectors
              </strong>
              {selectedDistrict && (
                <span className="heatmap-stats-filter-tag">
                  (Filtered: {selectedDistrict} {selectedULB ? `• ${selectedULB}` : selectedBlock ? `• ${selectedBlock}` : ''})
                </span>
              )}
            </div>
          </div>

          <div className="heatmap-stats-metrics">
            <span className="heatmap-metric-chip is-critical">
              <span className="heatmap-metric-dot" />
              {criticalCount} Critical
            </span>
            <span className="heatmap-metric-chip is-high">
              <span className="heatmap-metric-dot" />
              {highCount} High
            </span>
            <span className="heatmap-metric-chip is-resolved">
              <span className="heatmap-metric-dot" />
              {resolvedCount} Resolved
            </span>
            {summaryMeta.crimeCount > 0 && (
              <span className="heatmap-crime-badge">
                <Shield size={12} /> {summaryMeta.crimeCount} Crime Stations Active
              </span>
            )}
          </div>
        </div>

        {/* GIS Command / Privacy Banner (High contrast in Light & Dark modes) */}
        <div className="heatmap-shield-banner">
          <ShieldAlert size={18} className="heatmap-shield-icon" />
          <span>
            {isAuthorityUser ? (
              <>
                <strong>Authorized GIS Command Mode:</strong> Displaying unmasked coordinates &amp; sensitive jurisdiction markers for law enforcement and administrators. Cases resolved ≥ 3 months ago are automatically cleared from the map.
              </>
            ) : (
              <>
                <strong>Public GIS Shielding Active:</strong> Sensitive crime incident locations are blurred to the nearest police station beat radius to safeguard citizen safety.
              </>
            )}
          </span>
        </div>

        {/* Split View: Map + Filter & Detail Sidebar */}
        <div className="heatmap-split-grid">

          {/* Main Map View */}
          <div className="heatmap-map-container">
            <MapLayerSwitcher
              currentProvider={currentProvider}
              onProviderChange={setCurrentProvider}
            />

            <MapContainer
              center={mapCenter}
              zoom={mapZoom}
              scrollWheelZoom={true}
              preferCanvas={true}
              style={{ width: '100%', height: '100%' }}
            >
              <MapAutoInvalidate extraDep={points.length} />
              <MapRecenter center={mapCenter} zoom={mapZoom} />
              <FastTileLayer providerId={currentProvider} />

              {renderedPoints.map(pt => (
                <React.Fragment key={pt.id}>
                  {/* Outer Intensity Halo */}
                  <Circle
                    center={[pt.renderLat, pt.renderLng]}
                    radius={pt.priority === 'CRITICAL' ? 240 : 140}
                    pathOptions={{
                      color: getHeatColor(pt),
                      fillColor: getHeatColor(pt),
                      fillOpacity: pt.is_crime ? 0.3 : 0.22,
                      weight: 1
                    }}
                  />

                  {/* Core Interactive Marker */}
                  <CircleMarker
                    center={[pt.renderLat, pt.renderLng]}
                    radius={pt.priority === 'CRITICAL' ? 9 : 7}
                    pathOptions={{
                      color: '#ffffff',
                      fillColor: getHeatColor(pt),
                      fillOpacity: 0.95,
                      weight: 2
                    }}
                    eventHandlers={{
                      click: () => setActiveInspectorPoint(pt)
                    }}
                  >
                    <Popup>
                      <div className="heatmap-popup-body">
                        <div className="heatmap-popup-header">
                          <span className="heatmap-popup-cat">
                            {pt.category} • {pt.priority}
                          </span>
                          {pt.is_crime && (
                            <span className="heatmap-popup-crime-tag">
                              🛡️ Law Enf.
                            </span>
                          )}
                        </div>

                        <div className="heatmap-popup-loc">
                          📍 {pt.district || 'West Bengal'} {pt.tracking_id ? `• #${pt.tracking_id}` : ''}
                        </div>

                        <p className="heatmap-popup-title">
                          {pt.title}
                        </p>

                        {setSelectedComplaintId && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ width: '100%', marginTop: '6px', fontSize: '0.76rem' }}
                            onClick={() => {
                              setSelectedComplaintId(pt.id);
                              setCurrentRoute('complaint-details');
                            }}
                          >
                            Inspect Full Audit Trail
                          </button>
                        )}
                      </div>
                    </Popup>
                  </CircleMarker>
                </React.Fragment>
              ))}

              {/* Civic Problem Hotspot Clusters Layer (Pulsing Halo Circles) */}
              {showHotspots && hotspots.map((h, i) => (
                <React.Fragment key={`hotspot-${i}`}>
                  {/* Outer Pulsing Zone */}
                  <Circle
                    center={[h.latitude, h.longitude]}
                    radius={(h.risk_level === 'CRITICAL' || h.risk_level === 'VERY HIGH') ? 1200 : 700}
                    pathOptions={{
                      color: h.badge_color || '#ef4444',
                      fillColor: h.badge_color || '#ef4444',
                      fillOpacity: 0.18,
                      weight: 2,
                      dashArray: '4, 6'
                    }}
                  />
                  {/* Inner Core Hotspot */}
                  <CircleMarker
                    center={[h.latitude, h.longitude]}
                    radius={13}
                    pathOptions={{
                      color: '#ffffff',
                      fillColor: h.badge_color || '#ef4444',
                      fillOpacity: 0.95,
                      weight: 3
                    }}
                  >
                    <Popup>
                      <div style={{ minWidth: '220px', padding: '6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px' }}>
                          <span style={{ fontWeight: 800, color: h.badge_color || '#ef4444', fontSize: '0.82rem' }}>
                            🔥 {h.risk_level} RISK HOTSPOT
                          </span>
                          <span style={{ fontSize: '0.72rem', background: 'rgba(239, 68, 68, 0.15)', color: h.badge_color || '#ef4444', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
                            {h.total_complaints} Incidents
                          </span>
                        </div>
                        <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)', display: 'block', marginBottom: '2px' }}>
                          📍 {h.area}
                        </strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                          {h.municipality} • {h.district}
                        </div>
                        <div style={{ fontSize: '0.8rem', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', padding: '6px 8px', borderRadius: '4px', marginBottom: '8px' }}>
                          Top Category: <strong style={{ color: 'var(--accent-primary)' }}>{h.top_category}</strong>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 600 }}>
                          ⚡ Action: {h.recommended_intervention}
                        </div>
                      </div>
                    </Popup>
                  </CircleMarker>
                </React.Fragment>
              ))}
            </MapContainer>

            {/* Collapsible Map Legend Overlay (Light & Dark Theme Friendly) */}
            <div className="heatmap-legend-wrapper">
              <button
                type="button"
                className="heatmap-legend-toggle"
                onClick={() => setLegendExpanded(prev => !prev)}
                aria-expanded={legendExpanded}
              >
                <Layers size={13} />
                <span>Legend</span>
                {legendExpanded ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
              </button>

              {legendExpanded && (
                <div className="heatmap-legend-box">
                  <span className="heatmap-legend-heading">DENSITY INTENSITY LEGEND</span>
                  <div className="heatmap-legend-row">
                    <span className="heatmap-legend-dot" style={{ background: '#3b82f6' }} />
                    <span>Low Density (1-2 Incidents)</span>
                  </div>
                  <div className="heatmap-legend-row">
                    <span className="heatmap-legend-dot" style={{ background: '#eab308' }} />
                    <span>Medium Density (3-5 Incidents)</span>
                  </div>
                  <div className="heatmap-legend-row">
                    <span className="heatmap-legend-dot" style={{ background: '#ef4444' }} />
                    <span>High Density (6-10 Incidents)</span>
                  </div>
                  <div className="heatmap-legend-row">
                    <span className="heatmap-legend-dot" style={{ background: '#8b5cf6' }} />
                    <span>Critical / Crime Hotspot</span>
                  </div>
                  {showHotspots && (
                    <div className="heatmap-legend-row heatmap-legend-hotspot-row">
                      <span className="heatmap-legend-halo-icon" />
                      <span className="heatmap-legend-hotspot-text">Civic Problem Hotspot Halo</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar: Cascading Filters & Selected Point Inspector */}
          <div className="heatmap-sidebar">
            
            {/* Filter Control Box */}
            <Card className="heatmap-filter-card" style={{ padding: '18px' }}>
              <div className="heatmap-filter-card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Filter size={16} color="var(--accent-primary)" />
                  <h3 style={{ fontSize: '1rem', margin: 0, color: 'var(--text-primary)' }}>State GIS Filters</h3>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                    {loading ? 'Updating...' : `${points.length} Results`}
                  </span>
                  <button
                    type="button"
                    className="heatmap-mobile-filter-toggle"
                    onClick={() => setMobileFiltersExpanded(prev => !prev)}
                  >
                    {mobileFiltersExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                </div>
              </div>

              {mobileFiltersExpanded && (
                <div className="heatmap-filter-fields">
                  {/* View Type Toggle (Civic vs Crime) */}
                  <div style={{ marginBottom: '14px' }}>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Sector View:</label>
                    <div className="heatmap-grid-3">
                      {[
                        { key: 'all', label: 'All Issues' },
                        { key: 'civic', label: 'Civic Only' },
                        { key: 'crime', label: 'Crime / Police' }
                      ].map(v => (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() => setViewType(v.key)}
                          className={`btn btn-sm heatmap-seg-btn ${viewType === v.key ? 'is-active' : ''}`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Timeframe Filter (7 Days, 30 Days, 6 Months, All Time) */}
                  <div style={{ marginBottom: '14px' }}>
                    <label className="form-label" style={{ fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Timeframe:</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Temporal Filter</span>
                    </label>
                    <div className="heatmap-grid-4">
                      {[
                        { key: 'all', label: 'All Time' },
                        { key: '7d', label: '7 Days' },
                        { key: '30d', label: '30 Days' },
                        { key: '6m', label: '6 Months' }
                      ].map(t => (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => setTimeframe(t.key)}
                          className={`btn btn-sm heatmap-seg-btn ${timeframe === t.key ? 'is-active-cyan' : ''}`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Civic Hotspot Overlay Toggle */}
                  <div style={{ marginBottom: '14px' }}>
                    <button
                      type="button"
                      onClick={() => setShowHotspots(!showHotspots)}
                      className={`btn btn-sm heatmap-hotspot-toggle ${showHotspots ? 'is-active' : ''}`}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                        <Flame size={14} color={showHotspots ? '#ef4444' : 'var(--text-muted)'} />
                        {showHotspots ? 'Civic Hotspots Layer (Active)' : 'Civic Hotspots Layer (Hidden)'}
                      </span>
                      <span className="heatmap-hotspot-count">
                        {hotspots.length}
                      </span>
                    </button>
                  </div>

                  {/* 1. District Cascading Dropdown */}
                  <div style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>West Bengal District:</label>
                    <SearchableSelect
                      options={districts.map(d => ({
                        value: String(d.id),
                        label: d.name,
                        secondary: `${d.division} Division • HQ: ${d.headquarters}`
                      }))}
                      labelKey="label"
                      valueKey="value"
                      secondaryKey="secondary"
                      value={selectedDistrictId}
                      onChange={(val, opt) => {
                        setSelectedDistrictId(val);
                        setSelectedDistrict(opt ? opt.label : '');
                      }}
                      placeholder="Select District (All 23)..."
                      searchPlaceholder="Search district..."
                      storageKey="gis_recent_districts"
                    />
                  </div>

                  {/* 2. Sub-Division Dropdown (Cascades from District) */}
                  {selectedDistrictId && subdivisions.length > 0 && (
                    <div style={{ marginBottom: '12px' }}>
                      <label className="form-label" style={{ fontSize: '0.78rem' }}>Subdivision:</label>
                      <SearchableSelect
                        options={subdivisions.map(s => ({
                          value: String(s.id),
                          label: s.name,
                          secondary: `Subdivision of ${selectedDistrict}`
                        }))}
                        labelKey="label"
                        valueKey="value"
                        secondaryKey="secondary"
                        value={selectedSubdivisionId}
                        onChange={(val, opt) => {
                          setSelectedSubdivisionId(val);
                          setSelectedSubdivision(opt ? opt.label : '');
                        }}
                        placeholder="All Subdivisions..."
                        searchPlaceholder="Search subdivision..."
                        storageKey="gis_recent_subdivisions"
                      />
                    </div>
                  )}

                  {/* 3. Administrative Type (Urban / Rural / All) */}
                  <div style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Local Body Category:</label>
                    <div className="heatmap-grid-3">
                      {[
                        { key: 'ALL', label: 'All Bodies' },
                        { key: 'Urban', label: 'Urban (ULB)' },
                        { key: 'Rural', label: 'Rural (GP)' }
                      ].map(tab => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setAdminType(tab.key)}
                          className={`btn btn-sm heatmap-seg-btn ${adminType === tab.key ? 'is-active' : ''}`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 4A. Urban Hierarchy: Municipality/Corporation & Ward */}
                  {(adminType === 'Urban' || adminType === 'ALL') && ulbs.length > 0 && (
                    <div style={{ marginBottom: '12px' }}>
                      <label className="form-label" style={{ fontSize: '0.78rem' }}>Municipality / ULB:</label>
                      <SearchableSelect
                        options={ulbs.map(u => ({
                          value: String(u.id),
                          label: u.name,
                          secondary: `${u.type} • ${u.wards_count || 0} Wards`
                        }))}
                        labelKey="label"
                        valueKey="value"
                        secondaryKey="secondary"
                        value={selectedULBId}
                        onChange={(val, opt) => {
                          setSelectedULBId(val);
                          setSelectedULB(opt ? opt.label : '');
                        }}
                        placeholder="Select ULB..."
                        searchPlaceholder="Search municipality..."
                        storageKey="gis_recent_ulbs"
                      />
                    </div>
                  )}

                  {selectedULBId && wards.length > 0 && (
                    <div style={{ marginBottom: '12px' }}>
                      <label className="form-label" style={{ fontSize: '0.78rem' }}>Ward:</label>
                      <SearchableSelect
                        options={wards.map(w => ({
                          value: w.ward_name,
                          label: w.ward_name,
                          secondary: `Ward in ${selectedULB}`
                        }))}
                        labelKey="label"
                        valueKey="value"
                        secondaryKey="secondary"
                        value={selectedWard}
                        onChange={(val) => setSelectedWard(val)}
                        placeholder="All Wards..."
                        searchPlaceholder="Search ward..."
                        storageKey="gis_recent_wards"
                      />
                    </div>
                  )}

                  {/* 4B. Rural Hierarchy: CD Block & Gram Panchayat */}
                  {(adminType === 'Rural' || adminType === 'ALL') && blocks.length > 0 && (
                    <div style={{ marginBottom: '12px' }}>
                      <label className="form-label" style={{ fontSize: '0.78rem' }}>CD Block:</label>
                      <SearchableSelect
                        options={blocks.map(b => ({
                          value: String(b.id),
                          label: b.name,
                          secondary: `Block HQ: ${b.headquarters || 'N/A'}`
                        }))}
                        labelKey="label"
                        valueKey="value"
                        secondaryKey="secondary"
                        value={selectedBlockId}
                        onChange={(val, opt) => {
                          setSelectedBlockId(val);
                          setSelectedBlock(opt ? opt.label : '');
                        }}
                        placeholder="Select CD Block..."
                        searchPlaceholder="Search block..."
                        storageKey="gis_recent_blocks"
                      />
                    </div>
                  )}

                  {selectedBlockId && gramPanchayats.length > 0 && (
                    <div style={{ marginBottom: '12px' }}>
                      <label className="form-label" style={{ fontSize: '0.78rem' }}>Gram Panchayat:</label>
                      <SearchableSelect
                        options={gramPanchayats.map(g => ({
                          value: String(g.id),
                          label: g.name,
                          secondary: `GP in ${selectedBlock}`
                        }))}
                        labelKey="label"
                        valueKey="value"
                        secondaryKey="secondary"
                        value={selectedGPId}
                        onChange={(val, opt) => {
                          setSelectedGPId(val);
                          setSelectedGP(opt ? opt.label : '');
                        }}
                        placeholder="All Gram Panchayats..."
                        searchPlaceholder="Search Gram Panchayat..."
                        storageKey="gis_recent_gps"
                      />
                    </div>
                  )}

                  {/* 5. Police Station Jurisdiction Filter */}
                  <div style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Police Station Jurisdiction:</label>
                    <SearchableSelect
                      options={policeStations.map(p => ({
                        value: p.name,
                        label: p.name,
                        secondary: p.commissionerate || 'District Police'
                      }))}
                      labelKey="label"
                      valueKey="value"
                      secondaryKey="secondary"
                      value={selectedPS}
                      onChange={(val) => setSelectedPS(val)}
                      placeholder="All Police Stations..."
                      searchPlaceholder="Search police station..."
                      storageKey="gis_recent_ps"
                    />
                  </div>

                  {/* 6. Pincode Filter */}
                  <div style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Pincode:</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. 743221, 700001..."
                      value={selectedPincode}
                      onChange={(e) => setSelectedPincode(e.target.value)}
                      style={{ fontSize: '0.8rem', padding: '7px 10px', width: '100%' }}
                    />
                  </div>

                  {/* 7. Status Filter */}
                  <div style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Status:</label>
                    <div className="heatmap-grid-4">
                      {['All', 'Pending', 'In Progress', 'Resolved'].map(s => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSelectedStatus(s)}
                          className={`btn btn-sm heatmap-seg-btn ${selectedStatus === s ? 'is-active' : ''}`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 8. Date Range Filter */}
                  <div style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Date Range:</label>
                    <div className="heatmap-date-grid">
                      <div style={{ minWidth: 0 }}>
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>From:</span>
                        <input
                          type="date"
                          className="form-input"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          style={{ fontSize: '0.76rem', padding: '6px 8px', width: '100%', minWidth: 0 }}
                        />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>To:</span>
                        <input
                          type="date"
                          className="form-input"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          style={{ fontSize: '0.76rem', padding: '6px 8px', width: '100%', minWidth: 0 }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* 9. Priority Filter */}
                  <div style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Priority:</label>
                    <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                      {['All', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map(p => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setSelectedPriority(p)}
                          className={`btn btn-sm heatmap-seg-btn heatmap-prio-pill ${selectedPriority === p ? 'is-active' : ''}`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 10. Category Filter */}
                  <div style={{ marginBottom: '4px' }}>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Category:</label>
                    <select
                      className="form-select"
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      style={{ fontSize: '0.82rem', padding: '7px 10px' }}
                    >
                      <option value="All">All Categories</option>
                      {(categories.length > 0 ? categories : [
                        'Roads & Public Works',
                        'Solid Waste Management',
                        'Street Lighting & Electrical',
                        'Water Supply',
                        'Drainage & Sewerage',
                        'Electricity & Power',
                        'Traffic & Road Safety',
                        'Police & Law Enforcement',
                        'Cyber Crime',
                        'Women & Child Safety',
                        'Fire & Emergency Services',
                        'Public Health & Sanitation'
                      ]).map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </Card>

            {/* Selected Incident Quick-Inspector */}
            {activeInspectorPoint ? (
              <Card className="heatmap-inspector-card" style={{ padding: '18px', borderLeft: `4px solid ${getHeatColor(activeInspectorPoint)}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                  {activeInspectorPoint.tracking_id ? (
                    <span style={{ fontFamily: 'monospace', fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                      #{activeInspectorPoint.tracking_id}
                    </span>
                  ) : <span />}
                  <Badge variant={activeInspectorPoint.priority}>
                    {activeInspectorPoint.priority}
                  </Badge>
                </div>

                <h4 style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px', lineHeight: 1.35 }}>
                  {activeInspectorPoint.title}
                </h4>

                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <MapPin size={13} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
                    <span>
                      {activeInspectorPoint.district || 'West Bengal'}
                      {activeInspectorPoint.subdivision && ` • ${activeInspectorPoint.subdivision} Subdiv`}
                    </span>
                  </div>
                  {(activeInspectorPoint.municipality || activeInspectorPoint.block) && (
                    <div style={{ paddingLeft: '18px', color: 'var(--text-muted)' }}>
                      {activeInspectorPoint.municipality ? (
                        <span>🏛️ ULB: {activeInspectorPoint.municipality}</span>
                      ) : (
                        <span>🌾 Block: {activeInspectorPoint.block} {activeInspectorPoint.gram_panchayat ? `(GP: ${activeInspectorPoint.gram_panchayat})` : ''}</span>
                      )}
                    </div>
                  )}
                  {activeInspectorPoint.police_station && (
                    <div style={{ paddingLeft: '18px', color: 'var(--accent-purple, #7c3aed)', fontSize: '0.74rem', fontWeight: 600 }}>
                      🚓 PS: {activeInspectorPoint.police_station}
                    </div>
                  )}
                  <div style={{ paddingLeft: '18px', fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                    Coords: {Number(activeInspectorPoint.lat).toFixed(4)}, {Number(activeInspectorPoint.lng).toFixed(4)}
                  </div>
                </div>

                <div className="heatmap-inspector-meta">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Category:</span>
                    <strong style={{ color: 'var(--text-primary)', textAlign: 'right' }}>{activeInspectorPoint.category}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Status:</span>
                    <strong style={{ color: 'var(--accent-primary)', textAlign: 'right' }}>{activeInspectorPoint.status || 'Active'}</strong>
                  </div>
                </div>

                {setSelectedComplaintId && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ width: '100%', fontSize: '0.8rem' }}
                    onClick={() => {
                      setSelectedComplaintId(activeInspectorPoint.id);
                      setCurrentRoute('complaint-details');
                    }}
                  >
                    <Eye size={13} /> Open Full Details & Timeline
                  </button>
                )}
              </Card>
            ) : (
              <Card style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                No incident markers match the current filters. Try adjusting filters or resetting.
              </Card>
            )}

          </div>
        </div>

      </div>
    </div>
  );
}
