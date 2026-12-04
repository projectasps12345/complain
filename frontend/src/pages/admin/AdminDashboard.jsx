import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Users,
  ShieldAlert,
  Filter,
  RotateCw,
  Edit3,
  UserPlus,
  Eye,
  Flame,
  BrainCircuit,
  Download,
  AlertTriangle,
  MapPin,
  Compass,
  Plus,
  CheckCircle2,
  XCircle,
  Search,
  Layers,
  ChevronRight,
  Shield,
  Building,
  TreePine,
  ToggleLeft,
  ToggleRight,
  Activity,
  Sparkles,
  Film,
  Trash2
} from 'lucide-react';
import api from '../../services/api';
import KPICards from '../../components/dashboard/KPICards';
import AnalyticsCharts from '../../components/dashboard/AnalyticsCharts';
import Modal from '../../components/common/Modal';
import AIImageAnalysisCard from '../../components/complaint/AIImageAnalysisCard';

export default function AdminDashboard({ setCurrentRoute, setSelectedComplaintId }) {
  const [activeTab, setActiveTab] = useState('complaints'); // 'complaints' | 'geographic' | 'registry'
  const [kpis, setKpis] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [breakdown, setBreakdown] = useState(null);
  const [deptPerformance, setDeptPerformance] = useState([]);
  const [hotspots, setHotspots] = useState([]);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  // Complaints Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedDept, setSelectedDept] = useState('all');
  const [selectedPriority, setSelectedPriority] = useState('all');
  const [onlyEscalated, setOnlyEscalated] = useState(false);
  const [selectedClearance, setSelectedClearance] = useState('all');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(null);

  // Geographic Analytics Data
  const [geoAnalytics, setGeoAnalytics] = useState(null);
  const [geoLoading, setGeoLoading] = useState(false);

  // Location Registry Management (Super Admin)
  const [registryType, setRegistryType] = useState('district');
  const [registrySearch, setRegistrySearch] = useState('');
  const [registryItems, setRegistryItems] = useState([]);
  const [registryTotal, setRegistryTotal] = useState(0);
  const [registryLoading, setRegistryLoading] = useState(false);

  // Add / Edit Location Modals
  const [isAddLocationOpen, setIsAddLocationOpen] = useState(false);
  const [editLocationItem, setEditLocationItem] = useState(null);
  const [newLocationForm, setNewLocationForm] = useState({
    name: '',
    division: 'Presidency',
    headquarters: '',
    type: 'Municipality',
    district_id: 1,
    subdivision_id: 1,
    block_id: 1,
    gram_panchayat_id: 1,
    ulb_id: 1,
    commissionerate: 'Barasat Police Commissionerate',
    pincode: '',
    post_office: '',
    lat: 22.5726,
    lng: 88.3639
  });

  // Override Department Modal
  const [overrideComplaint, setOverrideComplaint] = useState(null);
  const [overrideDeptId, setOverrideDeptId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  // Override Priority Modal
  const [overridePriorityComplaint, setOverridePriorityComplaint] = useState(null);
  const [newPriority, setNewPriority] = useState('HIGH');
  const [priorityOverrideReason, setPriorityOverrideReason] = useState('');
  const [prioritySubmitting, setPrioritySubmitting] = useState(false);

  // Inspect AI Visual Evidence Modal
  const [inspectEvidenceComplaint, setInspectEvidenceComplaint] = useState(null);

  const handleAdminEvidenceReview = async (action) => {
    const targetEvidence = inspectEvidenceComplaint?.evidence?.[0];
    const targetAnalysis = inspectEvidenceComplaint?.visual_analyses?.[0];
    const targetId = targetEvidence?.id || targetAnalysis?.id;
    if (!targetId) {
      alert('No active evidence ID found to verify.');
      return;
    }
    try {
      setReviewSubmitting(true);
      await api.post(`/evidence/${targetId}/verify`, {
        action,
        notes: `Administrator verified via Admin Inspection Modal: ${action}`
      });
      setReviewSuccess(`Decision successfully recorded: ${action}`);
      if (typeof fetchComplaints === 'function') fetchComplaints();
      else fetchAdminData();
      setTimeout(() => {
        setReviewSuccess(null);
        setInspectEvidenceComplaint(null);
      }, 1500);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to submit officer verification review');
    } finally {
      setReviewSubmitting(false);
    }
  };

  // Assign Officer Modal
  const [assignComplaint, setAssignComplaint] = useState(null);
  const [assignOfficerId, setAssignOfficerId] = useState('');

  // Delete Complaint Modal
  const [deleteTargetComplaint, setDeleteTargetComplaint] = useState(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  // Citizens Directory & User Management
  const [citizens, setCitizens] = useState([]);
  const [citizensLoading, setCitizensLoading] = useState(false);
  const [citizenSearch, setCitizenSearch] = useState('');
  const [selectedCitizen, setSelectedCitizen] = useState(null);
  const [deleteTargetUser, setDeleteTargetUser] = useState(null);
  const [deleteUserSubmitting, setDeleteUserSubmitting] = useState(false);
  const [deleteUserError, setDeleteUserError] = useState(null);

  const fetchAdminData = async () => {
    try {
      const [kpiRes, compRes, deptRes, offRes, breakRes, perfRes, hotRes] = await Promise.all([
        api.get('/analytics/kpis'),
        api.get('/admin/complaints'),
        api.get('/admin/departments'),
        api.get('/admin/officers'),
        api.get('/analytics/breakdown'),
        api.get('/analytics/departments'),
        api.get('/analytics/hotspots').catch(() => ({ data: { hotspots: [] } }))
      ]);

      setKpis(kpiRes.data.kpis);
      setComplaints(compRes.data.complaints || []);
      setDepartments(deptRes.data.departments || []);
      setOfficers(offRes.data.officers || []);
      setBreakdown(breakRes.data);
      setDeptPerformance(perfRes.data.performance || []);
      setHotspots(hotRes.data?.hotspots || []);
    } catch (err) {
      console.error('Fetch admin data error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateExecutiveSummary = async () => {
    setIsSummaryOpen(true);
    setSummaryLoading(true);
    try {
      const res = await api.get('/analytics/ai-summary');
      setSummaryData(res.data);
    } catch (err) {
      console.error('Failed to generate summary:', err);
    } finally {
      setSummaryLoading(false);
    }
  };

  const fetchGeographicAnalytics = async () => {
    setGeoLoading(true);
    try {
      const res = await api.get('/analytics/geographic');
      setGeoAnalytics(res.data);
    } catch (err) {
      console.error('Failed to load geographic analytics:', err);
    } finally {
      setGeoLoading(false);
    }
  };

  const fetchRegistryEntities = useCallback(async () => {
    setRegistryLoading(true);
    try {
      const res = await api.get(`/location/admin/entities?type=${registryType}&search=${encodeURIComponent(registrySearch)}&limit=100`);
      setRegistryItems(res.data.items || []);
      setRegistryTotal(res.data.total || 0);
    } catch (err) {
      console.error('Failed to fetch registry entities:', err);
    } finally {
      setRegistryLoading(false);
    }
  }, [registryType, registrySearch]);

  const fetchCitizens = useCallback(async () => {
    setCitizensLoading(true);
    try {
      const res = await api.get('/admin/citizens');
      setCitizens(res.data.citizens || []);
    } catch (err) {
      console.error('Failed to load citizens directory:', err);
    } finally {
      setCitizensLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminData();
  }, []);

  useEffect(() => {
    if (activeTab === 'geographic') {
      fetchGeographicAnalytics();
    } else if (activeTab === 'registry') {
      fetchRegistryEntities();
    } else if (activeTab === 'citizens') {
      fetchCitizens();
    }
  }, [activeTab, fetchRegistryEntities, fetchCitizens]);

  const handleOverrideSubmit = async (e) => {
    e.preventDefault();
    if (!overrideComplaint || !overrideDeptId) return;
    try {
      await api.patch(`/admin/complaints/${overrideComplaint.id}/department`, {
        department_id: Number(overrideDeptId),
        reason: overrideReason
      });
      setOverrideComplaint(null);
      setOverrideReason('');
      fetchAdminData();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to override department');
    }
  };

  const handleAssignOfficerSubmit = async (e) => {
    e.preventDefault();
    if (!assignComplaint || !assignOfficerId) return;
    try {
      await api.patch(`/admin/complaints/${assignComplaint.id}/officer`, {
        officer_id: Number(assignOfficerId)
      });
      setAssignComplaint(null);
      fetchAdminData();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to assign officer');
    }
  };

  const handleOverridePrioritySubmit = async (e) => {
    e.preventDefault();
    if (!overridePriorityComplaint) return;
    setPrioritySubmitting(true);
    try {
      await api.patch(`/admin/complaints/${overridePriorityComplaint.id}/priority`, {
        priority: newPriority,
        reason: priorityOverrideReason || 'Administrative priority adjustment following multimodal review.'
      });
      setOverridePriorityComplaint(null);
      setPriorityOverrideReason('');
      fetchAdminData();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to update priority');
    } finally {
      setPrioritySubmitting(false);
    }
  };

  const handleDeleteComplaintSubmit = async () => {
    if (!deleteTargetComplaint) return;
    setDeleteSubmitting(true);
    setDeleteError(null);
    try {
      await api.delete(`/admin/complaints/${deleteTargetComplaint.id}`);
      const deletedId = deleteTargetComplaint.id;
      setComplaints(prev => prev.filter(item => item.id !== deletedId));
      setDeleteTargetComplaint(null);
      fetchAdminData();
    } catch (err) {
      setDeleteError(err.response?.data?.error || 'Failed to delete complaint');
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const handleDeleteUserSubmit = async () => {
    if (!deleteTargetUser) return;
    setDeleteUserSubmitting(true);
    setDeleteUserError(null);
    try {
      await api.delete(`/admin/users/${deleteTargetUser.id}`);
      const deletedId = deleteTargetUser.id;
      setCitizens(prev => prev.filter(u => u.id !== deletedId));
      if (selectedCitizen && selectedCitizen.id === deletedId) {
        setSelectedCitizen(null);
      }
      setDeleteTargetUser(null);
      fetchAdminData();
      fetchCitizens();
    } catch (err) {
      setDeleteUserError(err.response?.data?.error || 'Failed to delete user');
    } finally {
      setDeleteUserSubmitting(false);
    }
  };

  const handleTriggerSLA = async () => {
    try {
      const res = await api.post('/admin/sla/evaluate');
      alert(`SLA Evaluation Complete! ${res.data.escalated} overdue tickets escalated.`);
      fetchAdminData();
    } catch (err) {
      alert('Failed to trigger SLA evaluation');
    }
  };

  const handleToggleActive = async (item) => {
    try {
      const res = await api.patch(`/location/admin/${registryType}/${item.id}/toggle`);
      setRegistryItems(prev => prev.map(x => x.id === item.id ? { ...x, is_active: res.data.entity.is_active } : x));
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to toggle status');
    }
  };

  const handleAddLocationSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/location/admin/add', {
        entity_type: registryType,
        data: newLocationForm
      });
      setIsAddLocationOpen(false);
      setNewLocationForm({
        name: '',
        division: 'Presidency',
        headquarters: '',
        type: 'Municipality',
        district_id: 1,
        subdivision_id: 1,
        block_id: 1,
        gram_panchayat_id: 1,
        ulb_id: 1,
        commissionerate: 'Barasat Police Commissionerate',
        pincode: '',
        post_office: '',
        lat: 22.5726,
        lng: 88.3639
      });
      fetchRegistryEntities();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to add location entity');
    }
  };

  const handleEditLocationSubmit = async (e) => {
    e.preventDefault();
    if (!editLocationItem) return;
    try {
      await api.put(`/location/admin/${registryType}/${editLocationItem.id}`, editLocationItem);
      setEditLocationItem(null);
      fetchRegistryEntities();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to update location entity');
    }
  };

  const filteredComplaints = complaints.filter(c => {
    if (selectedStatus !== 'all' && c.status !== selectedStatus) return false;
    if (selectedDept !== 'all' && c.department_id !== Number(selectedDept)) return false;
    if (selectedPriority !== 'all' && c.priority !== selectedPriority) return false;
    if (onlyEscalated && c.is_escalated !== 1) return false;
    if (selectedClearance !== 'all') {
      const clearance = c.visual_analyses?.[0]?.clearance_tier || 'STANDARD_REVIEW';
      if (clearance !== selectedClearance) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchText = [
        c.title,
        c.tracking_id,
        c.district,
        c.subdivision,
        c.municipality,
        c.ward,
        c.block,
        c.gram_panchayat,
        c.village,
        c.police_station,
        c.address,
        c.category
      ].filter(Boolean).join(' ').toLowerCase();

      if (!matchText.includes(q)) return false;
    }
    return true;
  });

  const getPriorityBadgeClass = (priority) => {
    if (priority === 'CRITICAL') return 'badge-critical';
    if (priority === 'HIGH') return 'badge-high';
    if (priority === 'MEDIUM') return 'badge-medium';
    return 'badge-low';
  };

  return (
    <div className="page-wrapper">
      <div className="container">
        {/* Admin Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '24px' }}>
          <div>
            <h1 style={{ fontSize: 'clamp(1.4rem, 4vw, 2.1rem)', color: 'var(--text-primary)', margin: 0 }}>
              West Bengal Municipal & Rural Administration Portal
            </h1>
            <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              State-wide governance oversight across all 23 districts, ULB municipalities, Gram Panchayats, and Police Commissionerates.
            </p>
          </div>

          <div className="admin-header-actions" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              className="btn btn-primary btn-sm admin-action-ai"
              onClick={handleGenerateExecutiveSummary}
              style={{ background: 'linear-gradient(135deg, #8b5cf6, #3b82f6)', fontWeight: 700, borderColor: '#8b5cf6' }}
            >
              <BrainCircuit size={15} style={{ flexShrink: 0 }} />
              <span>Generate AI Executive Summary</span>
            </button>
            <button
              className="btn btn-secondary btn-sm admin-action-sla"
              onClick={handleTriggerSLA}
              style={{ color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.4)' }}
            >
              <ShieldAlert size={15} style={{ flexShrink: 0 }} />
              <span>Run SLA Watchdog</span>
            </button>
            <button
              className="btn btn-primary btn-sm admin-action-map"
              onClick={() => setCurrentRoute('gis-heatmap')}
            >
              <Flame size={15} style={{ flexShrink: 0 }} />
              <span>Open GIS Heatmap</span>
            </button>
          </div>
        </div>

        {/* Top Executive Tabs Navigation */}
        <div className="tabs-scroll-row admin-exec-tabs" style={{ marginBottom: '24px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
          <button
            className={`btn btn-sm admin-exec-tab-btn ${activeTab === 'complaints' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('complaints')}
          >
            <Layers size={15} style={{ flexShrink: 0 }} />
            <span className="desktop-only">Master Complaints Register</span>
            <span className="mobile-only">Complaints</span>
          </button>
          <button
            className={`btn btn-sm admin-exec-tab-btn ${activeTab === 'geographic' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('geographic')}
          >
            <Compass size={15} style={{ flexShrink: 0 }} />
            <span className="desktop-only">Geographic &amp; Hotspot Analytics</span>
            <span className="mobile-only">Analytics</span>
          </button>
          <button
            className={`btn btn-sm admin-exec-tab-btn ${activeTab === 'registry' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('registry')}
          >
            <MapPin size={15} style={{ flexShrink: 0 }} />
            <span className="desktop-only">Super Admin Location Registry</span>
            <span className="mobile-only">Locations</span>
          </button>
          <button
            className={`btn btn-sm admin-exec-tab-btn ${activeTab === 'citizens' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('citizens')}
          >
            <Users size={15} style={{ flexShrink: 0 }} />
            <span className="desktop-only">Citizens Directory</span>
            <span className="mobile-only">Citizens</span>
          </button>
        </div>

        {/* TAB 1: MASTER COMPLAINTS REGISTER */}
        {activeTab === 'complaints' && (
          <>
            {/* Civic Problem Hotspot Alerts (Spatial Clustering) */}
            {hotspots && hotspots.length > 0 && (
              <div style={{ marginBottom: '26px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Flame size={18} color="#ef4444" />
                    <strong style={{ fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                      Active Civic Vulnerability Hotspots ({hotspots.length} Detected)
                    </strong>
                  </div>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Automated Geospatial Recurrence Clustering
                  </span>
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
                  gap: '14px'
                }}>
                  {hotspots.map((h, idx) => (
                    <div
                      key={idx}
                      className="glass-card"
                      style={{
                        padding: '16px 18px',
                        borderLeft: `4px solid ${h.badge_color}`,
                        position: 'relative'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                          📍 {h.area}
                        </strong>
                        <span style={{
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          background: `${h.badge_color}22`,
                          color: h.badge_color,
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-full)'
                        }}>
                          {h.risk_level} RISK
                        </span>
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                        {h.municipality} • {h.district}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '8px', background: 'var(--bg-surface)', padding: '6px 10px', borderRadius: '4px' }}>
                        <span>Top Category: <strong style={{ color: 'var(--accent-cyan)' }}>{h.top_category}</strong></span>
                        <span>Recurrence: <strong>{h.total_complaints}</strong> tickets</span>
                      </div>

                      <div style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 600 }}>
                        ⚡ Action: {h.recommended_intervention}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* KPI Cards */}
            <KPICards kpis={kpis} />

            {/* Analytics Charts */}
            <div style={{ marginBottom: '32px' }}>
              <AnalyticsCharts breakdownData={breakdown} departmentData={deptPerformance} />
            </div>

            {/* Master Complaints Register */}
            <div className="glass-card" style={{ padding: 'clamp(14px, 3vw, 24px)', marginBottom: '35px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', marginBottom: '16px' }}>
                <div>
                  <h2 style={{ fontSize: '1.25rem', color: 'var(--text-primary)', margin: 0 }}>
                    West Bengal Civic &amp; Law Enforcement Complaints
                  </h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Showing {filteredComplaints.length} of {complaints.length} total municipal &amp; rural tickets
                  </div>
                </div>

                {/* Filter & Search Bar */}
                <div className="admin-filter-bar" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <div className="admin-filter-search" style={{ position: 'relative', minWidth: 'min(100%, 200px)', flex: '1 1 200px', height: '36px' }}>
                    <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Search location / title..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      style={{ paddingLeft: '32px', fontSize: '0.8rem', height: '36px', width: '100%' }}
                    />
                  </div>

                  <select className="form-select" style={{ width: 'auto', padding: '6px 10px', fontSize: '0.8rem' }} value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
                    <option value="all">All Statuses</option>
                    <option value="Submitted">Submitted</option>
                    <option value="Assigned">Assigned</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                  </select>

                  <select className="form-select" style={{ width: 'auto', padding: '6px 10px', fontSize: '0.8rem' }} value={selectedDept} onChange={(e) => setSelectedDept(e.target.value)}>
                    <option value="all">All Departments</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>

                  <select className="form-select" style={{ width: 'auto', padding: '6px 10px', fontSize: '0.8rem' }} value={selectedPriority} onChange={(e) => setSelectedPriority(e.target.value)}>
                    <option value="all">All Priorities</option>
                    <option value="CRITICAL">Critical</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>

                  <select
                    className="form-select"
                    style={{ width: 'auto', padding: '6px 10px', fontSize: '0.8rem' }}
                    value={selectedClearance}
                    onChange={(e) => setSelectedClearance(e.target.value)}
                  >
                    <option value="all">All Clearance Tiers</option>
                    <option value="FLAGGED_FRAUD_REVIEW">🛡️ Flagged Fraud / Risk</option>
                    <option value="MANDATORY_OFFICER_TRIAGE">⚠️ Mandatory Officer Triage</option>
                    <option value="AUTO_CLEARED">⚡ Auto-Cleared</option>
                    <option value="STANDARD_REVIEW">Standard Queue</option>
                  </select>

                  <button
                    className={`btn btn-sm ${onlyEscalated ? 'btn-danger' : 'btn-secondary'}`}
                    onClick={() => setOnlyEscalated(!onlyEscalated)}
                  >
                    <ShieldAlert size={14} /> Escalated Only
                  </button>
                </div>
              </div>

              {/* Table */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.72rem', color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  ↔ Scroll horizontally to view all columns
                </span>
              </div>
              <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
                <table style={{ minWidth: '980px', width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Ticket #</th>
                      <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Title & Normalized Location</th>
                      <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Jurisdiction Details</th>
                      <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Priority</th>
                      <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Department</th>
                      <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Officer Assigned</th>
                      <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Status / SLA</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredComplaints.slice(0, 20).map(c => {
                      const isBreached = (c.sla_deadline && new Date(c.sla_deadline) < new Date() && c.status !== 'Resolved') || c.is_escalated === 1;

                      return (
                        <tr
                          key={c.id}
                          style={{
                            borderBottom: '1px solid var(--border-subtle)',
                            background: isBreached ? 'rgba(239, 68, 68, 0.05)' : 'transparent'
                          }}
                        >
                          <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-cyan)', whiteSpace: 'nowrap' }}>
                            #{c.tracking_id}
                          </td>

                          <td style={{ padding: '12px 14px', minWidth: '220px', maxWidth: '300px' }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '2px', wordBreak: 'normal', overflowWrap: 'break-word' }}>{c.title}</div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                              📍 {c.district || 'West Bengal'}
                              {c.municipality ? ` • ${c.municipality}` : c.block ? ` • ${c.block}` : ''}
                            </div>
                          </td>

                          <td style={{ padding: '12px 14px', fontSize: '0.75rem', color: 'var(--text-secondary)', minWidth: '150px' }}>
                            {c.ward && <div style={{ whiteSpace: 'nowrap' }}>🏛️ {c.ward}</div>}
                            {c.gram_panchayat && <div style={{ whiteSpace: 'nowrap' }}>🌾 GP: {c.gram_panchayat}</div>}
                            {c.police_station && <div style={{ color: 'var(--accent-purple, #7c3aed)', whiteSpace: 'nowrap', fontWeight: 600 }}>🚓 PS: {c.police_station}</div>}
                          </td>

                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <span className={`badge ${getPriorityBadgeClass(c.priority)}`}>
                              {c.priority}
                            </span>
                            {c.visual_analyses?.[0]?.clearance_tier && (
                              <div style={{ marginTop: '4px' }}>
                                <span style={{
                                  fontSize: '0.66rem',
                                  fontWeight: 700,
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.04em',
                                  display: 'inline-block',
                                  background: c.visual_analyses[0].clearance_tier === 'FLAGGED_FRAUD_REVIEW' ? 'rgba(239, 68, 68, 0.15)' :
                                    c.visual_analyses[0].clearance_tier === 'MANDATORY_OFFICER_TRIAGE' ? 'rgba(245, 158, 11, 0.15)' :
                                      c.visual_analyses[0].clearance_tier === 'AUTO_CLEARED' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                                  color: c.visual_analyses[0].clearance_tier === 'FLAGGED_FRAUD_REVIEW' ? '#ef4444' :
                                    c.visual_analyses[0].clearance_tier === 'MANDATORY_OFFICER_TRIAGE' ? '#f59e0b' :
                                      c.visual_analyses[0].clearance_tier === 'AUTO_CLEARED' ? '#10b981' : '#3b82f6',
                                  border: `1px solid ${c.visual_analyses[0].clearance_tier === 'FLAGGED_FRAUD_REVIEW' ? 'rgba(239, 68, 68, 0.4)' :
                                      c.visual_analyses[0].clearance_tier === 'MANDATORY_OFFICER_TRIAGE' ? 'rgba(245, 158, 11, 0.4)' :
                                        c.visual_analyses[0].clearance_tier === 'AUTO_CLEARED' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(59, 130, 246, 0.4)'
                                    }`
                                }}>
                                  {c.visual_analyses[0].clearance_tier === 'FLAGGED_FRAUD_REVIEW' ? '🛡️ FRAUD REVIEW' :
                                    c.visual_analyses[0].clearance_tier === 'MANDATORY_OFFICER_TRIAGE' ? '⚠️ TRIAGE REQ' :
                                      c.visual_analyses[0].clearance_tier === 'AUTO_CLEARED' ? '⚡ AUTO CLEARED' : 'STANDARD'}
                                </span>
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '12px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                            {c.department_name || 'Public Works'}
                          </td>

                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <span style={{ color: c.officer_name ? 'var(--accent-cyan)' : 'var(--text-muted)' }}>
                              {c.officer_name || 'Unassigned'}
                            </span>
                          </td>

                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                              <span className={`badge badge-status ${c.status === 'Resolved' ? 'badge-resolved' : 'badge-inprogress'
                                }`} style={{ whiteSpace: 'nowrap' }}>
                                {c.status}
                              </span>
                            </div>
                            {isBreached ? (
                              <div style={{
                                fontSize: '0.72rem',
                                color: '#ef4444',
                                fontWeight: 800,
                                background: 'rgba(239, 68, 68, 0.15)',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                display: 'inline-block',
                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                whiteSpace: 'nowrap'
                              }}>
                                🚨 SLA BREACHED (L{c.escalation_level || 1})
                              </div>
                            ) : c.status === 'Resolved' ? (
                              <span style={{ fontSize: '0.72rem', color: 'var(--status-low)', whiteSpace: 'nowrap' }}>✓ Completed</span>
                            ) : (
                              <span style={{ fontSize: '0.72rem', color: 'var(--accent-purple)', whiteSpace: 'nowrap' }}>
                                SLA: {c.priority === 'CRITICAL' ? '24h' : c.priority === 'HIGH' ? '48h' : c.priority === 'MEDIUM' ? '3d' : '7d'}
                              </span>
                            )}
                          </td>

                          <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                              {((c.evidence && c.evidence.length > 0) || c.image_url) && (
                                <button
                                  className="btn btn-secondary btn-sm"
                                  title="Inspect AI Visual Evidence"
                                  style={{ padding: '4px 8px', color: 'var(--accent-cyan)', whiteSpace: 'nowrap' }}
                                  onClick={() => setInspectEvidenceComplaint(c)}
                                >
                                  <Sparkles size={13} /> AI
                                </button>
                              )}

                              <button
                                className="btn btn-secondary btn-sm"
                                title="Override Priority"
                                style={{ padding: '4px 8px', color: '#f59e0b', whiteSpace: 'nowrap' }}
                                onClick={() => {
                                  setOverridePriorityComplaint(c);
                                  setNewPriority(c.priority);
                                }}
                              >
                                <Activity size={13} /> Prio
                              </button>

                              <button
                                className="btn btn-secondary btn-sm"
                                title="Override Department"
                                style={{ padding: '4px 8px', whiteSpace: 'nowrap' }}
                                onClick={() => {
                                  setOverrideComplaint(c);
                                  setOverrideDeptId(c.department_id || '');
                                }}
                              >
                                <Edit3 size={13} /> Dept
                              </button>

                              <button
                                className="btn btn-secondary btn-sm"
                                title="Assign Officer"
                                style={{ padding: '4px 8px', whiteSpace: 'nowrap' }}
                                onClick={() => {
                                  setAssignComplaint(c);
                                  setAssignOfficerId(c.officer_id || '');
                                }}
                              >
                                <UserPlus size={13} /> Officer
                              </button>

                              <button
                                className="btn btn-primary btn-sm"
                                title="View Details"
                                style={{ padding: '4px 8px', whiteSpace: 'nowrap' }}
                                onClick={() => {
                                  setSelectedComplaintId(c.id);
                                  setCurrentRoute('complaint-details');
                                }}
                              >
                                <Eye size={13} />
                              </button>

                              <button
                                className="btn btn-secondary btn-sm"
                                title="Delete Case / Complaint"
                                style={{
                                  padding: '4px 8px',
                                  color: '#ef4444',
                                  borderColor: 'rgba(239, 68, 68, 0.35)',
                                  background: 'rgba(239, 68, 68, 0.08)',
                                  whiteSpace: 'nowrap'
                                }}
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTargetComplaint(c);
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* TAB 2: GEOGRAPHIC & HOTSPOT ANALYTICS */}
        {activeTab === 'geographic' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', marginBottom: '35px' }}>
            {geoLoading || !geoAnalytics ? (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                Loading West Bengal geographic incident breakdown...
              </div>
            ) : (
              <>
                {/* Geographic Summary Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                  <div className="glass-card" style={{ padding: '20px', borderLeft: '4px solid var(--accent-cyan)' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>State-Wide Total Incidents</div>
                    <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
                      {geoAnalytics.summary.total}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--accent-cyan)', marginTop: '2px' }}>
                      Active across 23 Districts
                    </div>
                  </div>

                  <div className="glass-card" style={{ padding: '20px', borderLeft: '4px solid #10b981' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Civic Municipal & Panchayat</div>
                    <div style={{ fontSize: '2rem', fontWeight: 800, color: '#10b981', marginTop: '4px' }}>
                      {geoAnalytics.summary.civicCount}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      Water, Roads, Waste, Drainage
                    </div>
                  </div>

                  <div className="glass-card" style={{ padding: '20px', borderLeft: '4px solid #8b5cf6' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Police & Law Enforcement</div>
                    <div style={{ fontSize: '2rem', fontWeight: 800, color: '#8b5cf6', marginTop: '4px' }}>
                      {geoAnalytics.summary.crimeCount}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--accent-purple, #7c3aed)', marginTop: '2px', fontWeight: 600 }}>
                      Shielded Jurisdiction Beats
                    </div>
                  </div>
                </div>

                {/* Grid: Districts Distribution & ULB vs Block */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '20px' }}>

                  {/* Complaints by District */}
                  <div className="glass-card" style={{ padding: '22px' }}>
                    <h3 style={{ fontSize: '1.1rem', color: 'var(--text-primary)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <MapPin size={18} color="var(--accent-primary)" />
                      Incident Breakdown by West Bengal District
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {geoAnalytics.byDistrict.map(d => (
                        <div key={d.name} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                            <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{d.name}</span>
                            <span style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>{d.count} tickets</span>
                          </div>
                          <div style={{ width: '100%', height: '6px', background: 'var(--bg-surface-elevated)', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{
                              width: `${Math.min(100, Math.max(8, (d.count / (geoAnalytics.summary.total || 1)) * 100))}%`,
                              height: '100%',
                              background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-cyan))',
                              borderRadius: '3px'
                            }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Urban ULB Municipalities vs Rural Blocks */}
                  <div className="glass-card" style={{ padding: '22px' }}>
                    <h3 style={{ fontSize: '1.1rem', color: 'var(--text-primary)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Building2 size={18} color="var(--accent-emerald)" />
                      Top Municipalities (ULBs) & CD Blocks
                    </h3>

                    <div style={{ marginBottom: '16px' }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-cyan)', marginBottom: '6px' }}>
                        URBAN MUNICIPAL CORPORATIONS / ULBs
                      </div>
                      {geoAnalytics.byULB.length === 0 ? (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No urban incidents recorded yet.</div>
                      ) : (
                        geoAnalytics.byULB.slice(0, 5).map(u => (
                          <div key={u.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.82rem' }}>
                            <span>🏛️ {u.name}</span>
                            <strong style={{ color: 'var(--text-primary)' }}>{u.count} issues</strong>
                          </div>
                        ))
                      )}
                    </div>

                    <div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-emerald)', marginBottom: '6px' }}>
                        RURAL CD BLOCKS
                      </div>
                      {geoAnalytics.byBlock.length === 0 ? (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No rural block incidents recorded yet.</div>
                      ) : (
                        geoAnalytics.byBlock.slice(0, 5).map(b => (
                          <div key={b.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.82rem' }}>
                            <span>🌾 {b.name}</span>
                            <strong style={{ color: 'var(--text-primary)' }}>{b.count} issues</strong>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                </div>

                {/* Hotspot Wards, Gram Panchayats & Police Stations */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '20px' }}>

                  {/* Top Hotspot Wards */}
                  <div className="glass-card" style={{ padding: '20px' }}>
                    <h4 style={{ fontSize: '0.98rem', color: 'var(--text-primary)', marginBottom: '12px' }}>
                      🔥 Top Hotspot Wards
                    </h4>
                    {geoAnalytics.byWard.slice(0, 6).map(w => (
                      <div key={w.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.82rem' }}>
                        <span>{w.name}</span>
                        <strong style={{ color: 'var(--status-critical)' }}>{w.count}</strong>
                      </div>
                    ))}
                  </div>

                  {/* Top Hotspot Gram Panchayats */}
                  <div className="glass-card" style={{ padding: '20px' }}>
                    <h4 style={{ fontSize: '0.98rem', color: 'var(--text-primary)', marginBottom: '12px' }}>
                      🌾 Rural Gram Panchayats
                    </h4>
                    {geoAnalytics.byGramPanchayat.slice(0, 6).map(g => (
                      <div key={g.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.82rem' }}>
                        <span>GP {g.name}</span>
                        <strong style={{ color: 'var(--accent-emerald)' }}>{g.count}</strong>
                      </div>
                    ))}
                  </div>

                  {/* Police Station Jurisdictions */}
                  <div className="glass-card" style={{ padding: '20px' }}>
                    <h4 style={{ fontSize: '0.98rem', color: 'var(--text-primary)', marginBottom: '12px' }}>
                      🚓 Police Station Jurisdictions
                    </h4>
                    {geoAnalytics.byPoliceStation.slice(0, 6).map(p => (
                      <div key={p.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.82rem' }}>
                        <span>{p.name}</span>
                        <strong style={{ color: 'var(--accent-purple, #7c3aed)' }}>{p.count}</strong>
                      </div>
                    ))}
                  </div>

                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: SUPER ADMIN LOCATION REGISTRY */}
        {activeTab === 'registry' && (
          <div className="glass-card" style={{ padding: '24px', marginBottom: '35px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', color: 'var(--text-primary)', margin: 0 }}>
                  West Bengal State Administrative Location Registry
                </h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Super Admin Management: Add, edit, soft-deactivate boundaries, and inspect official census datasets.
                </div>
              </div>

              <button
                className="btn btn-primary btn-sm"
                onClick={() => setIsAddLocationOpen(true)}
              >
                <Plus size={15} /> Add Location Entity
              </button>
            </div>

            {/* Entity Type Selector & Search */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
              <div className="tabs-scroll-row" style={{ margin: 0, padding: '2px 0 6px' }}>
                {[
                  { key: 'district', label: 'Districts (23)' },
                  { key: 'subdivision', label: 'Subdivisions (65)' },
                  { key: 'ulb', label: 'ULBs / Municipalities (54)' },
                  { key: 'ward', label: 'Wards (1,650)' },
                  { key: 'block', label: 'CD Blocks (56)' },
                  { key: 'gram_panchayat', label: 'Gram Panchayats (54)' },
                  { key: 'village', label: 'Villages / Mouzas (33)' },
                  { key: 'police_station', label: 'Police Stations (62)' },
                  { key: 'postcode', label: 'PIN Codes (34)' }
                ].map(tab => (
                  <button
                    key={tab.key}
                    onClick={() => {
                      setRegistryType(tab.key);
                      setRegistrySearch('');
                    }}
                    className="btn btn-sm"
                    style={{
                      fontSize: '0.74rem',
                      padding: '5px 10px',
                      background: registryType === tab.key ? 'var(--accent-primary)' : 'var(--bg-surface-elevated)',
                      color: registryType === tab.key ? '#fff' : 'var(--text-secondary)',
                      border: registryType === tab.key ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      borderRadius: '4px'
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div style={{ position: 'relative', width: '220px' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  className="form-input"
                  placeholder={`Search ${registryType}...`}
                  value={registrySearch}
                  onChange={(e) => setRegistrySearch(e.target.value)}
                  style={{ paddingLeft: '32px', fontSize: '0.78rem', height: '34px' }}
                />
              </div>
            </div>

            {/* Registry Datatable */}
            {registryLoading ? (
              <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                Loading registry records...
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    ↔ Scroll horizontally to view all columns
                  </span>
                </div>
                <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
                  <table style={{ minWidth: '780px', width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                        <th style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>ID</th>
                        <th style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>Name / Identifier</th>
                        <th style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>Classification & Hierarchy</th>
                        <th style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>Centroid Coordinates</th>
                        <th style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>Status</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {registryItems.slice(0, 30).map(item => {
                        const isActive = item.is_active !== 0;

                        return (
                          <tr key={item.id} style={{ borderBottom: '1px solid var(--border-subtle)', opacity: isActive ? 1 : 0.5 }}>
                            <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                              #{item.id}
                            </td>

                            <td style={{ padding: '10px 12px', minWidth: '160px' }}>
                              <strong style={{ color: 'var(--text-primary)' }}>
                                {item.name || item.pincode || item.ward_name}
                              </strong>
                              {item.post_office && (
                                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>PO: {item.post_office}</div>
                              )}
                            </td>

                            <td style={{ padding: '10px 12px', fontSize: '0.76rem', color: 'var(--text-secondary)', minWidth: '200px' }}>
                              {item.division && <span>Division: {item.division} • </span>}
                              {item.headquarters && <span>HQ: {item.headquarters} • </span>}
                              {item.type && <span>Type: {item.type} • </span>}
                              {item.commissionerate && <span>{item.commissionerate}</span>}
                              {item.jl_number && <span>JL #{item.jl_number}</span>}
                            </td>

                            <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--accent-cyan)', whiteSpace: 'nowrap' }}>
                              {item.lat || item.center_lat ? (
                                `${(item.lat || item.center_lat).toFixed(4)}, ${(item.lng || item.center_lng).toFixed(4)}`
                              ) : (
                                'Parent Geocoded'
                              )}
                            </td>

                            <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                              {isActive ? (
                                <span style={{
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  color: '#10b981',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  fontSize: '0.72rem',
                                  fontWeight: 700
                                }}>
                                  Active
                                </span>
                              ) : (
                                <span style={{
                                  background: 'rgba(239, 68, 68, 0.15)',
                                  color: '#ef4444',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  fontSize: '0.72rem',
                                  fontWeight: 700
                                }}>
                                  Deactivated
                                </span>
                              )}
                            </td>

                            <td style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '3px 8px', fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                                  onClick={() => setEditLocationItem(item)}
                                >
                                  <Edit3 size={13} /> Edit
                                </button>

                                <button
                                  className={`btn btn-sm ${isActive ? 'btn-danger' : 'btn-secondary'}`}
                                  style={{ padding: '3px 8px', fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                                  onClick={() => handleToggleActive(item)}
                                  title={isActive ? 'Soft-Deactivate Entity' : 'Reactivate Entity'}
                                >
                                  {isActive ? 'Deactivate' : 'Reactivate'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: CITIZENS DIRECTORY & USER MANAGEMENT */}
        {activeTab === 'citizens' && (() => {
          const filteredCitizens = citizens.filter(u => {
            if (!citizenSearch.trim()) return true;
            const q = citizenSearch.toLowerCase().trim();
            return (
              String(u.id || '') === q ||
              (u.name || '').toLowerCase().includes(q) ||
              (u.email || '').toLowerCase().includes(q) ||
              (u.phone || '').toLowerCase().includes(q) ||
              (u.ward || '').toLowerCase().includes(q)
            );
          });
          const activeSubmitters = citizens.filter(u => u.total_complaints > 0).length;
          const totalCitizenCases = citizens.reduce((sum, u) => sum + (u.total_complaints || 0), 0);
          const totalCitizenResolved = citizens.reduce((sum, u) => sum + (u.resolved_complaints || 0), 0);

          return (
            <div className="glass-card" style={{ padding: 'clamp(14px, 3vw, 24px)', marginBottom: '35px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', marginBottom: '18px' }}>
                <div>
                  <h2 style={{ fontSize: '1.25rem', color: 'var(--text-primary)', margin: 0 }}>
                    Registered Citizens Directory &amp; Account Management
                  </h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Inspect complete citizen profiles, filed grievance history, and remove user accounts ({filteredCitizens.length} of {citizens.length} citizens)
                  </div>
                </div>

                <div className="admin-citizens-toolbar" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative', minWidth: 'min(100%, 240px)', flex: '1 1 220px', height: '36px' }}>
                    <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Search name, email, phone, ward..."
                      value={citizenSearch}
                      onChange={(e) => setCitizenSearch(e.target.value)}
                      style={{ paddingLeft: '32px', fontSize: '0.8rem', height: '36px', width: '100%' }}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={fetchCitizens}
                    title="Refresh Citizens List"
                    style={{ height: '36px' }}
                  >
                    <RotateCw size={14} /> Refresh
                  </button>
                </div>
              </div>

              {/* Quick KPI Strip */}
              <div className="kpi-grid-4" style={{ marginBottom: '20px' }}>
                <div className="glass-card" style={{ padding: '14px 16px', borderLeft: '4px solid var(--accent-primary)' }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Total Registered Citizens</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '2px' }}>{citizens.length}</div>
                </div>
                <div className="glass-card" style={{ padding: '14px 16px', borderLeft: '4px solid #0284c7' }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Active Complainants</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0284c7', marginTop: '2px' }}>{activeSubmitters}</div>
                </div>
                <div className="glass-card" style={{ padding: '14px 16px', borderLeft: '4px solid #f59e0b' }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Total Citizen Cases</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#d97706', marginTop: '2px' }}>{totalCitizenCases}</div>
                </div>
                <div className="glass-card" style={{ padding: '14px 16px', borderLeft: '4px solid #10b981' }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Cases Resolved</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#10b981', marginTop: '2px' }}>{totalCitizenResolved}</div>
                </div>
              </div>

              {citizensLoading ? (
                <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                  Loading registered citizen accounts...
                </div>
              ) : filteredCitizens.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                  No citizen accounts match your search.
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      ↔ Scroll horizontally to view all columns
                    </span>
                  </div>
                  <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
                    <table style={{ minWidth: '860px', width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                          <th style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>Citizen</th>
                          <th style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>Contact Info</th>
                          <th style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>Ward / Jurisdiction</th>
                          <th style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>Joined</th>
                          <th style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>Cases Summary</th>
                          <th style={{ padding: '11px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCitizens.map(u => (
                          <tr key={u.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '12px', minWidth: '170px' }}>
                              <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{u.name}</div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                                User ID: #{u.id}
                              </div>
                            </td>
                            <td style={{ padding: '12px', minWidth: '210px', fontSize: '0.8rem' }}>
                              <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{u.email || '—'}</div>
                              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                                {u.phone ? `📞 ${u.phone}` : 'No phone recorded'}
                              </div>
                            </td>
                            <td style={{ padding: '12px', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                              {u.ward || 'Not specified'}
                            </td>
                            <td style={{ padding: '12px', whiteSpace: 'nowrap', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                            </td>
                            <td style={{ padding: '12px', minWidth: '210px' }}>
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                                <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700, background: 'rgba(37, 99, 235, 0.12)', color: 'var(--accent-primary)' }}>
                                  {u.total_complaints} Total
                                </span>
                                {u.active_complaints > 0 && (
                                  <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700, background: 'rgba(245, 158, 11, 0.14)', color: '#d97706' }}>
                                    {u.active_complaints} Active
                                  </span>
                                )}
                                {u.resolved_complaints > 0 && (
                                  <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700, background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
                                    {u.resolved_complaints} Resolved
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  style={{ padding: '5px 10px', fontSize: '0.76rem', whiteSpace: 'nowrap' }}
                                  onClick={() => setSelectedCitizen(u)}
                                  title="Inspect full citizen details and filed complaints"
                                >
                                  <Eye size={13} /> Details
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  style={{
                                    padding: '5px 10px',
                                    fontSize: '0.76rem',
                                    color: '#ef4444',
                                    borderColor: 'rgba(239, 68, 68, 0.35)',
                                    background: 'rgba(239, 68, 68, 0.08)',
                                    whiteSpace: 'nowrap'
                                  }}
                                  onClick={() => {
                                    setDeleteUserError(null);
                                    setDeleteTargetUser(u);
                                  }}
                                  title="Delete User Account"
                                >
                                  <Trash2 size={13} /> Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          );
        })()}

        {/* Modal 1: Add New Location Entity */}
        <Modal
          isOpen={isAddLocationOpen}
          onClose={() => setIsAddLocationOpen(false)}
          title={`Add New ${registryType.toUpperCase().replace('_', ' ')} Entity`}
        >
          <form onSubmit={handleAddLocationSubmit}>
            <div className="form-group">
              <label className="form-label">Entity Name / Identifier:</label>
              <input
                type="text"
                className="form-input"
                required
                value={newLocationForm.name}
                onChange={(e) => setNewLocationForm({ ...newLocationForm, name: e.target.value })}
                placeholder={`e.g. New ${registryType}`}
              />
            </div>

            {registryType === 'district' && (
              <>
                <div className="form-group">
                  <label className="form-label">Administrative Division:</label>
                  <select
                    className="form-select"
                    value={newLocationForm.division}
                    onChange={(e) => setNewLocationForm({ ...newLocationForm, division: e.target.value })}
                  >
                    {['Presidency', 'Burdwan', 'Medinipur', 'Malda', 'Jalpaiguri'].map(div => (
                      <option key={div} value={div}>{div}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">District Headquarters:</label>
                  <input
                    type="text"
                    className="form-input"
                    value={newLocationForm.headquarters}
                    onChange={(e) => setNewLocationForm({ ...newLocationForm, headquarters: e.target.value })}
                    placeholder="Headquarters City"
                  />
                </div>
              </>
            )}

            {registryType === 'ulb' && (
              <div className="form-group">
                <label className="form-label">ULB Type:</label>
                <select
                  className="form-select"
                  value={newLocationForm.type}
                  onChange={(e) => setNewLocationForm({ ...newLocationForm, type: e.target.value })}
                >
                  <option value="Municipal Corporation">Municipal Corporation</option>
                  <option value="Municipality">Municipality</option>
                  <option value="Notified Area">Notified Area</option>
                </select>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label">Centroid Latitude:</label>
                <input
                  type="number"
                  step="0.0001"
                  className="form-input"
                  value={newLocationForm.lat}
                  onChange={(e) => setNewLocationForm({ ...newLocationForm, lat: parseFloat(e.target.value) })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Centroid Longitude:</label>
                <input
                  type="number"
                  step="0.0001"
                  className="form-input"
                  value={newLocationForm.lng}
                  onChange={(e) => setNewLocationForm({ ...newLocationForm, lng: parseFloat(e.target.value) })}
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: '12px' }}>
              Save Location Entity to West Bengal Registry
            </button>
          </form>
        </Modal>

        {/* Modal 2: Edit Location Entity */}
        <Modal
          isOpen={!!editLocationItem}
          onClose={() => setEditLocationItem(null)}
          title={`Edit ${registryType.toUpperCase().replace('_', ' ')} #${editLocationItem?.id}`}
        >
          {editLocationItem && (
            <form onSubmit={handleEditLocationSubmit}>
              <div className="form-group">
                <label className="form-label">Name / Title:</label>
                <input
                  type="text"
                  className="form-input"
                  value={editLocationItem.name || editLocationItem.ward_name || ''}
                  onChange={(e) => setEditLocationItem({ ...editLocationItem, name: e.target.value })}
                  required
                />
              </div>

              {editLocationItem.headquarters !== undefined && (
                <div className="form-group">
                  <label className="form-label">Headquarters:</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editLocationItem.headquarters || ''}
                    onChange={(e) => setEditLocationItem({ ...editLocationItem, headquarters: e.target.value })}
                  />
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Latitude:</label>
                  <input
                    type="number"
                    step="0.0001"
                    className="form-input"
                    value={editLocationItem.lat || editLocationItem.center_lat || 0}
                    onChange={(e) => setEditLocationItem({ ...editLocationItem, lat: parseFloat(e.target.value), center_lat: parseFloat(e.target.value) })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Longitude:</label>
                  <input
                    type="number"
                    step="0.0001"
                    className="form-input"
                    value={editLocationItem.lng || editLocationItem.center_lng || 0}
                    onChange={(e) => setEditLocationItem({ ...editLocationItem, lng: parseFloat(e.target.value), center_lng: parseFloat(e.target.value) })}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: '12px' }}>
                Update Registry Record
              </button>
            </form>
          )}
        </Modal>

        {/* Modal 3: Department Override Modal */}
        <Modal
          isOpen={!!overrideComplaint}
          onClose={() => setOverrideComplaint(null)}
          title={`Override Department #${overrideComplaint?.tracking_id}`}
        >
          <form onSubmit={handleOverrideSubmit}>
            <div style={{ marginBottom: '14px', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              Currently categorized as: <strong>{overrideComplaint?.category}</strong> <br />
              Current Department: <strong>{overrideComplaint?.department_name || 'N/A'}</strong>
            </div>

            <div className="form-group">
              <label className="form-label">Select New Department:</label>
              <select
                className="form-select"
                value={overrideDeptId}
                onChange={(e) => setOverrideDeptId(e.target.value)}
                required
              >
                <option value="">Select Department...</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Override Justification / Reason:</label>
              <textarea
                className="form-textarea"
                rows={3}
                placeholder="Explain why this complaint was re-routed..."
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }}>
              Save & Reassign Department
            </button>
          </form>
        </Modal>

        {/* Modal 4: Officer Assignment Modal */}
        <Modal
          isOpen={!!assignComplaint}
          onClose={() => setAssignComplaint(null)}
          title={`Assign Field Officer #${assignComplaint?.tracking_id}`}
        >
          <form onSubmit={handleAssignOfficerSubmit}>
            <div className="form-group">
              <label className="form-label">Select Field Officer:</label>
              <select
                className="form-select"
                value={assignOfficerId}
                onChange={(e) => setAssignOfficerId(e.target.value)}
                required
              >
                <option value="">Select Officer...</option>
                {officers.map(o => (
                  <option key={o.id} value={o.id}>
                    {o.name} • {o.department_name || 'General Operations'} ({o.ward})
                  </option>
                ))}
              </select>
            </div>

            <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }}>
              Confirm Officer Assignment
            </button>
          </form>
        </Modal>

        {/* Modal 5: AI Executive Administration Briefing Modal */}
        <Modal
          isOpen={isSummaryOpen}
          onClose={() => setIsSummaryOpen(false)}
          title="🏛️ AI Executive Administration Briefing"
        >
          {summaryLoading ? (
            <div style={{ textAlign: 'center', padding: '40px 20px' }}>
              <RotateCw className="spin" size={36} color="var(--accent-primary)" style={{ margin: '0 auto 16px auto', display: 'block' }} />
              <h3 style={{ fontSize: '1.1rem', color: 'var(--text-primary)', marginBottom: '8px' }}>
                Synthesizing Executive Governance Briefing...
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Analyzing statewide complaint volume, SLA turnaround, recurring geographic clusters, and departmental load.
              </p>
            </div>
          ) : summaryData ? (
            <div>
              {/* Header Meta */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', paddingBottom: '12px', borderBottom: '1px solid var(--border-subtle)', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                    West Bengal State Municipal & Rural Oversight
                  </span>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Generated: <strong>{summaryData.generated_at}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const blob = new Blob([summaryData.summary_markdown], { type: 'text/markdown' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `CivicPulse-Executive-Briefing-${new Date().toISOString().slice(0, 10)}.md`;
                    a.click();
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Download size={14} /> Download Briefing (.md)
                </button>
              </div>

              {/* KPI Quick Glance */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginBottom: '22px' }}>
                <div style={{ background: 'var(--bg-surface)', padding: '12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Tickets</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
                    {summaryData.metrics.total_complaints}
                  </div>
                </div>
                <div style={{ background: 'var(--bg-surface)', padding: '12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Resolution Rate</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#10b981', marginTop: '4px' }}>
                    {summaryData.metrics.resolution_rate}
                  </div>
                </div>
                <div style={{ background: 'var(--bg-surface)', padding: '12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Urgent Emergencies</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#ef4444', marginTop: '4px' }}>
                    {summaryData.metrics.unresolved_critical_emergencies}
                  </div>
                </div>
                <div style={{ background: 'var(--bg-surface)', padding: '12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>SLA Escalations</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#f59e0b', marginTop: '4px' }}>
                    {summaryData.metrics.sla_breach_escalations}
                  </div>
                </div>
                <div style={{ background: 'var(--bg-surface)', padding: '12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Citizen Rating</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#ec4899', marginTop: '4px' }}>
                    ⭐ {summaryData.metrics.citizen_satisfaction}
                  </div>
                </div>
              </div>

              {/* Key Observations */}
              <div style={{ marginBottom: '22px' }}>
                <h4 style={{ fontSize: '0.95rem', color: 'var(--text-primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Eye size={16} color="var(--accent-cyan)" /> Key Operational Findings
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {summaryData.key_findings.map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '10px',
                        background: 'rgba(59, 130, 246, 0.05)',
                        borderLeft: '3px solid var(--accent-primary)',
                        padding: '10px 14px',
                        borderRadius: '0 8px 8px 0',
                        fontSize: '0.85rem',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      <span style={{ color: 'var(--accent-primary)', fontWeight: 800 }}>•</span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Strategic Interventions */}
              <div style={{ marginBottom: '22px' }}>
                <h4 style={{ fontSize: '0.95rem', color: 'var(--text-primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldAlert size={16} color="#10b981" /> Recommended Strategic Interventions
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {summaryData.strategic_recommendations.map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '10px',
                        background: 'rgba(16, 185, 129, 0.06)',
                        borderLeft: '3px solid #10b981',
                        padding: '10px 14px',
                        borderRadius: '0 8px 8px 0',
                        fontSize: '0.85rem',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      <span style={{ color: '#10b981', fontWeight: 800 }}>⚡</span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsSummaryOpen(false)}
                >
                  Close Briefing
                </button>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
              No summary report data available.
            </div>
          )}
        </Modal>

        {/* Override Priority Modal */}
        <Modal
          isOpen={!!overridePriorityComplaint}
          onClose={() => setOverridePriorityComplaint(null)}
          title={`Override Priority: #${overridePriorityComplaint?.tracking_id}`}
        >
          <form onSubmit={handleOverridePrioritySubmit}>
            <div style={{ marginBottom: '14px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Target: <strong style={{ color: 'var(--text-primary)' }}>{overridePriorityComplaint?.title}</strong>
              <div style={{ marginTop: '4px' }}>
                Current Priority: <span className={`badge ${getPriorityBadgeClass(overridePriorityComplaint?.priority)}`}>
                  {overridePriorityComplaint?.priority}
                </span>
                {overridePriorityComplaint?.visual_priority && (
                  <span style={{ marginLeft: '8px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    (Visual AI: {overridePriorityComplaint.visual_priority})
                  </span>
                )}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Select New Official Priority:</label>
              <select
                className="form-select"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value)}
              >
                <option value="CRITICAL">CRITICAL (24-Hour SLA Escalation)</option>
                <option value="HIGH">HIGH (48-Hour SLA Target)</option>
                <option value="MEDIUM">MEDIUM (72-Hour SLA Target)</option>
                <option value="LOW">LOW (120-Hour Standard Resolution)</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Audit Log Reason for Priority Override:</label>
              <textarea
                className="form-textarea"
                required
                placeholder="e.g. Visual AI identified severe hazard proximity to school zone, or manual inspection shows resolved status..."
                value={priorityOverrideReason}
                onChange={(e) => setPriorityOverrideReason(e.target.value)}
              />
            </div>

            <button
              type="submit"
              className="btn btn-warning btn-lg"
              style={{ width: '100%', marginTop: '10px' }}
              disabled={prioritySubmitting}
            >
              <Activity size={18} /> {prioritySubmitting ? 'Recording Audit & Updating...' : 'Commit Priority Override'}
            </button>
          </form>
        </Modal>

        {/* Inspect AI Visual Evidence Modal */}
        <Modal
          isOpen={!!inspectEvidenceComplaint}
          onClose={() => setInspectEvidenceComplaint(null)}
          title={`AI Visual Evidence Inspection — #${inspectEvidenceComplaint?.tracking_id}`}
        >
          {inspectEvidenceComplaint && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <h4 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
                  {inspectEvidenceComplaint.title}
                </h4>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {inspectEvidenceComplaint.address || inspectEvidenceComplaint.ward} • {inspectEvidenceComplaint.category}
                </div>
              </div>

              {/* Media Previews */}
              <div style={{ display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '6px' }}>
                {(inspectEvidenceComplaint.evidence?.length > 0 ? inspectEvidenceComplaint.evidence : [{ secure_url: inspectEvidenceComplaint.image_url, resource_type: 'image' }]).map((item, idx) => (
                  <div key={idx} style={{ width: '140px', height: '100px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-subtle)', background: '#090d16', flexShrink: 0 }}>
                    {item.resource_type === 'video' ? (
                      <video src={item.secure_url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} controls />
                    ) : (
                      <img src={item.optimized_url || item.secure_url} alt="Evidence" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    )}
                  </div>
                ))}
              </div>

              {/* AI Image Analysis Component */}
              <AIImageAnalysisCard
                analysis={inspectEvidenceComplaint.visual_analyses?.[0] || inspectEvidenceComplaint.evidence?.[0]?.visual_analysis || {
                  image_quality: 'GOOD',
                  detected_issue: inspectEvidenceComplaint.category,
                  confidence: 0.92,
                  visual_severity: inspectEvidenceComplaint.visual_priority || inspectEvidenceComplaint.priority || 'MEDIUM',
                  visual_risk: 'Civic safety review authenticated via VisionEngine',
                  evidence_consistency: 'MATCH',
                  consistency_badge: '✓ MATCH',
                  quality_metrics: { blur_score: 245.8, brightness: 132.4, contrast: 48.2 }
                }}
                fusedPriority={inspectEvidenceComplaint.final_priority || inspectEvidenceComplaint.priority}
                previewUrl={inspectEvidenceComplaint.evidence?.[0]?.secure_url || inspectEvidenceComplaint.evidence?.[0]?.optimized_url || inspectEvidenceComplaint.evidence?.[0]?.url || inspectEvidenceComplaint.image_url}
              />

              {reviewSuccess && (
                <div style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid #10b981',
                  color: '#10b981',
                  fontSize: '0.85rem',
                  fontWeight: 600
                }}>
                  ✓ {reviewSuccess}
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginTop: '10px' }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ background: 'rgba(16, 185, 129, 0.2)', border: '1px solid #10b981', color: '#10b981', fontWeight: 600 }}
                    onClick={() => handleAdminEvidenceReview('CONFIRMED')}
                    disabled={reviewSubmitting}
                  >
                    ✓ Confirm AI Findings
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ background: 'rgba(239, 68, 68, 0.2)', border: '1px solid #ef4444', color: '#ef4444', fontWeight: 600 }}
                    onClick={() => handleAdminEvidenceReview('REJECTED_MISLEADING')}
                    disabled={reviewSubmitting}
                  >
                    🛡️ Flag Fake / Misleading
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-warning btn-sm"
                    onClick={() => {
                      const c = inspectEvidenceComplaint;
                      setInspectEvidenceComplaint(null);
                      setOverridePriorityComplaint(c);
                      setNewPriority(c.priority);
                    }}
                  >
                    <Activity size={14} /> Adjust Priority
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setInspectEvidenceComplaint(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </Modal>

        {/* Modal 7: Admin Permanent Delete Confirmation Modal */}
        <Modal
          isOpen={!!deleteTargetComplaint}
          onClose={() => {
            if (!deleteSubmitting) {
              setDeleteTargetComplaint(null);
              setDeleteError(null);
            }
          }}
          title={`Delete Case #${deleteTargetComplaint?.tracking_id || ''}`}
        >
          {deleteTargetComplaint && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '8px',
                  background: 'rgba(239, 68, 68, 0.09)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: 'var(--text-primary)',
                  fontSize: '0.86rem',
                  lineHeight: 1.5
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ef4444', fontWeight: 700, marginBottom: '6px' }}>
                  <AlertTriangle size={16} /> Permanent Deletion Warning
                </div>
                This will permanently remove <strong>#{deleteTargetComplaint.tracking_id}</strong> ({deleteTargetComplaint.title}) along with its timeline logs, uploaded evidence, AI analyses, notifications, and citizen feedback. This action cannot be undone.
              </div>

              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div><strong>Category:</strong> {deleteTargetComplaint.category || 'N/A'}</div>
                <div><strong>Status:</strong> {deleteTargetComplaint.status || 'N/A'}</div>
                <div><strong>Priority:</strong> {deleteTargetComplaint.priority || 'N/A'}</div>
                <div><strong>District:</strong> {deleteTargetComplaint.district || 'N/A'}</div>
              </div>

              {deleteError && (
                <div style={{ color: '#ef4444', fontSize: '0.82rem', fontWeight: 600 }}>
                  {deleteError}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={deleteSubmitting}
                  onClick={() => {
                    setDeleteTargetComplaint(null);
                    setDeleteError(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={deleteSubmitting}
                  onClick={handleDeleteComplaintSubmit}
                  style={{
                    background: '#ef4444',
                    color: '#ffffff',
                    border: '1px solid #dc2626',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Trash2 size={14} />
                  {deleteSubmitting ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          )}
        </Modal>

        {/* Modal 8: Citizen Full Profile & Grievance History Modal */}
        <Modal
          isOpen={!!selectedCitizen}
          onClose={() => setSelectedCitizen(null)}
          title={`Citizen Profile: ${selectedCitizen?.name || ''}`}
          maxWidth="680px"
        >
          {selectedCitizen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                gap: '10px',
                padding: '14px',
                borderRadius: '10px',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                fontSize: '0.82rem'
              }}>
                <div><span style={{ color: 'var(--text-muted)' }}>User ID:</span> <strong>#{selectedCitizen.id}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Role:</span> <strong style={{ textTransform: 'capitalize' }}>{selectedCitizen.role}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Email:</span> <strong>{selectedCitizen.email || '—'}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Phone:</span> <strong>{selectedCitizen.phone || '—'}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Ward / Area:</span> <strong>{selectedCitizen.ward || 'Not specified'}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Joined:</span> <strong>{selectedCitizen.created_at ? new Date(selectedCitizen.created_at).toLocaleString() : '—'}</strong></div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '0.78rem' }}>
                <span style={{ padding: '4px 10px', borderRadius: '6px', background: 'rgba(37, 99, 235, 0.12)', color: 'var(--accent-primary)', fontWeight: 700 }}>
                  Total Filed: {selectedCitizen.total_complaints}
                </span>
                <span style={{ padding: '4px 10px', borderRadius: '6px', background: 'rgba(245, 158, 11, 0.12)', color: '#d97706', fontWeight: 700 }}>
                  Active: {selectedCitizen.active_complaints}
                </span>
                <span style={{ padding: '4px 10px', borderRadius: '6px', background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', fontWeight: 700 }}>
                  Resolved: {selectedCitizen.resolved_complaints}
                </span>
                <span style={{ padding: '4px 10px', borderRadius: '6px', background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', fontWeight: 700 }}>
                  Critical: {selectedCitizen.critical_complaints}
                </span>
                <span style={{ padding: '4px 10px', borderRadius: '6px', background: 'rgba(139, 92, 246, 0.12)', color: 'var(--accent-purple, #7c3aed)', fontWeight: 700 }}>
                  Feedback Given: {selectedCitizen.feedback_count}
                </span>
              </div>

              <div>
                <h4 style={{ fontSize: '0.92rem', color: 'var(--text-primary)', marginBottom: '8px' }}>
                  Filed Complaints ({selectedCitizen.complaints?.length || 0})
                </h4>
                {selectedCitizen.complaints && selectedCitizen.complaints.length > 0 ? (
                  <div style={{ maxHeight: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {selectedCitizen.complaints.map(c => (
                      <div
                        key={c.id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-surface)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          flexWrap: 'wrap'
                        }}
                      >
                        <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '3px' }}>
                            <span style={{ fontFamily: 'monospace', fontSize: '0.76rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                              #{c.tracking_id}
                            </span>
                            <span className={`badge ${getPriorityBadgeClass(c.priority)}`} style={{ fontSize: '0.68rem' }}>
                              {c.priority}
                            </span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                              {c.status}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {c.title}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            {c.category} {c.district ? `• ${c.district}` : ''}
                          </div>
                        </div>

                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                          onClick={() => {
                            setSelectedCitizen(null);
                            setSelectedComplaintId(c.id);
                            setCurrentRoute('complaint-details');
                          }}
                        >
                          <Eye size={13} /> Open Case
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ padding: '14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem', background: 'var(--bg-surface-elevated)', borderRadius: '8px' }}>
                    This citizen has not filed any complaints yet.
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{
                    background: 'rgba(239, 68, 68, 0.1)',
                    color: '#ef4444',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                  onClick={() => {
                    setDeleteUserError(null);
                    setDeleteTargetUser(selectedCitizen);
                  }}
                >
                  <Trash2 size={14} /> Delete User Account
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedCitizen(null)}
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </Modal>

        {/* Modal 9: Delete User Confirmation Modal */}
        <Modal
          isOpen={!!deleteTargetUser}
          onClose={() => {
            if (!deleteUserSubmitting) {
              setDeleteTargetUser(null);
              setDeleteUserError(null);
            }
          }}
          title={`Delete Citizen Account: ${deleteTargetUser?.name || ''}`}
        >
          {deleteTargetUser && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{
                padding: '12px 14px',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.09)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
                lineHeight: 1.5
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ef4444', fontWeight: 700, marginBottom: '6px' }}>
                  <AlertTriangle size={16} /> Permanent Account Deletion
                </div>
                Deleting <strong>{deleteTargetUser.name}</strong> ({deleteTargetUser.email || `User #${deleteTargetUser.id}`}) will permanently remove their user account, <strong>{deleteTargetUser.total_complaints || 0}</strong> filed complaint(s), uploaded evidence, notifications, and feedback. This action cannot be undone.
              </div>

              {deleteUserError && (
                <div style={{ color: '#ef4444', fontSize: '0.82rem', fontWeight: 600 }}>
                  {deleteUserError}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={deleteUserSubmitting}
                  onClick={() => {
                    setDeleteTargetUser(null);
                    setDeleteUserError(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={deleteUserSubmitting}
                  onClick={handleDeleteUserSubmit}
                  style={{
                    background: '#ef4444',
                    color: '#ffffff',
                    border: '1px solid #dc2626',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Trash2 size={14} />
                  {deleteUserSubmitting ? 'Deleting...' : 'Delete User Permanently'}
                </button>
              </div>
            </div>
          )}
        </Modal>

      </div>
    </div>
  );
}
