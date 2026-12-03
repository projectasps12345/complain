import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  MapPin,
  Calendar,
  UserCheck,
  Building,
  Clock,
  AlertTriangle,
  Star,
  ShieldAlert,
  CheckCircle2,
  Sparkles,
  RotateCcw,
  BrainCircuit,
  FileCheck,
  PhoneCall,
  Lock,
  ShieldCheck,
  ArrowDownCircle,
  Printer,
  Search,
  Navigation,
  ExternalLink,
  Shield,
  Copy,
  Check,
  Compass,
  Trash2
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import Timeline from '../../components/complaint/Timeline';
import FeedbackModal from '../../components/complaint/FeedbackModal';
import EvidenceGallery from '../../components/complaint/EvidenceGallery';
import SceneDescriptionCard from '../../components/complaint/SceneDescriptionCard';
import PrintableCaseDossier from '../../components/complaint/PrintableCaseDossier';
import Modal from '../../components/common/Modal';
import { useToast } from '../../components/ui/Toast';

export default function ComplaintDetails({ complaintId, setSelectedComplaintId, setCurrentRoute }) {
  const { user } = useAuth();
  const { addToast } = useToast();

  // 1. Resolve complaint ID from props, URL query parameter (?id= or ?tracking=), or sessionStorage cache
  const resolvedTargetId = complaintId || (() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const fromUrl = params.get('id') || params.get('tracking');
        if (fromUrl) return fromUrl;
        return sessionStorage.getItem('civic_selected_complaint_id');
      }
    } catch (e) { }
    return null;
  })();

  // 2. Instant Pre-Cache Retrieval: Stale-While-Revalidate (0ms visual render)
  const getInitialCachedData = () => {
    if (!resolvedTargetId) return null;
    try {
      const cached = sessionStorage.getItem(`civic_complaint_cache_${resolvedTargetId}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        return {
          complaint: parsed,
          timeline: parsed.timeline || [],
          feedback: parsed.feedback || null,
          evidence: parsed.evidence || []
        };
      }
    } catch (e) { }
    return null;
  };

  const initialCached = getInitialCachedData();
  const [data, setData] = useState(initialCached);
  const [loading, setLoading] = useState(!initialCached && Boolean(resolvedTargetId));
  const [fetchError, setFetchError] = useState(null);
  const [manualTrackingInput, setManualTrackingInput] = useState('');
  const [searchingManual, setSearchingManual] = useState(false);

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isReopenOpen, setIsReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [reopening, setReopening] = useState(false);
  const [isTriageModalOpen, setIsTriageModalOpen] = useState(false);
  const [targetPriority, setTargetPriority] = useState('MEDIUM');
  const [recalibrationReason, setRecalibrationReason] = useState('');
  const [submittingTriage, setSubmittingTriage] = useState(false);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingCase, setDeletingCase] = useState(false);

  const handleAdminDeleteCase = async () => {
    if (!data?.complaint?.id) return;
    setDeletingCase(true);
    try {
      await api.delete(`/admin/complaints/${data.complaint.id}`);
      try {
        sessionStorage.removeItem(`civic_complaint_cache_${data.complaint.id}`);
        if (data.complaint.tracking_id) {
          sessionStorage.removeItem(`civic_complaint_cache_${data.complaint.tracking_id}`);
        }
      } catch (e) {}
      if (addToast) {
        addToast(`Complaint #${data.complaint.tracking_id || data.complaint.id} deleted permanently.`, 'success');
      }
      setIsDeleteModalOpen(false);
      setCurrentRoute('admin-dashboard');
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete complaint');
    } finally {
      setDeletingCase(false);
    }
  };

  const fetchDetails = async (targetId = resolvedTargetId) => {
    if (!targetId) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get(`/complaints/${encodeURIComponent(String(targetId).replace(/^#/, ''))}`);
      if (res.data && res.data.complaint) {
        setData(res.data);
        setFetchError(null);
        const isTrackedByCode = res.data.complaint.tracking_id &&
          String(targetId).replace(/^#/, '').toLowerCase() === String(res.data.complaint.tracking_id).toLowerCase();
        const canonicalNavId = isTrackedByCode ? res.data.complaint.tracking_id : res.data.complaint.id;
        try {
          sessionStorage.setItem(`civic_complaint_cache_${res.data.complaint.id}`, JSON.stringify(res.data.complaint));
          if (res.data.complaint.tracking_id) {
            sessionStorage.setItem(`civic_complaint_cache_${res.data.complaint.tracking_id}`, JSON.stringify(res.data.complaint));
          }
          sessionStorage.setItem('civic_selected_complaint_id', String(canonicalNavId));
        } catch (e) { }
      } else {
        if (!data) setFetchError('Complaint record not found');
      }
    } catch (err) {
      console.error('Fetch complaint details error:', err);
      if (!data) {
        setFetchError(err.response?.data?.error || 'Unable to load complaint details. Please check the ID.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (resolvedTargetId) {
      // Sync URL query without full reload
      try {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('civic_selected_complaint_id', String(resolvedTargetId));
          const currentSearch = new URLSearchParams(window.location.search);
          if (currentSearch.get('id') !== String(resolvedTargetId)) {
            window.history.replaceState(
              { route: 'complaint-details', id: resolvedTargetId },
              '',
              `/complaint-details?id=${encodeURIComponent(resolvedTargetId)}`
            );
          }
        }
      } catch (e) { }

      fetchDetails(resolvedTargetId);
    } else {
      setLoading(false);
    }
  }, [resolvedTargetId]);

  const handleManualSearch = async (e) => {
    e.preventDefault();
    const q = manualTrackingInput.trim().replace(/^#/, '');
    if (!q) {
      addToast('warning', 'ID Required', 'Please enter a valid tracking ID or Complaint number.');
      return;
    }
    try {
      setSearchingManual(true);
      setLoading(true);
      const cleanQuery = q.trim().replace(/^#/, '');
      const res = await api.get(`/complaints/track/${encodeURIComponent(cleanQuery)}`);
      if (res.data?.complaint) {
        const navKey = res.data.complaint.tracking_id || res.data.complaint.id;
        setData(res.data);
        setFetchError(null);
        if (setSelectedComplaintId) setSelectedComplaintId(navKey);
        try {
          sessionStorage.setItem(`civic_complaint_cache_${navKey}`, JSON.stringify(res.data.complaint));
          sessionStorage.setItem(`civic_complaint_cache_${res.data.complaint.id}`, JSON.stringify(res.data.complaint));
          sessionStorage.setItem('civic_selected_complaint_id', String(navKey));
          window.history.replaceState(
            { route: 'complaint-details', id: navKey },
            '',
            `/complaint-details?id=${encodeURIComponent(navKey)}`
          );
        } catch (e) { }
      } else {
        setFetchError(`No complaint found with ID #${q}`);
        addToast('error', 'Not Found', `No complaint found with ID #${q}`);
      }
    } catch (err) {
      setFetchError(`Tracking code #${q} not found.`);
      addToast('error', 'Tracking Error', err.response?.data?.error || 'Complaint not found');
    } finally {
      setSearchingManual(false);
      setLoading(false);
    }
  };

  const handleConfirmCriticalDetail = async () => {
    const currentId = data?.complaint?.id || resolvedTargetId;
    const currentTrackingId = data?.complaint?.tracking_id || currentId;
    if (!window.confirm(`Confirm active life-safety emergency for #${currentTrackingId}? This locks the rapid 24-hour response SLA.`)) {
      return;
    }
    try {
      setSubmittingTriage(true);
      await api.patch(`/officer/tasks/${currentId}/triage`, {
        action: 'CONFIRM_CRITICAL',
        reason: 'Officer on-ground verification: active life-safety hazard confirmed. Rapid 24-hour emergency SLA locked.'
      });
      addToast('success', 'Emergency Verified', '24-hour rapid emergency SLA protocol locked.');
      fetchDetails(currentId);
    } catch (err) {
      addToast('error', 'Triage Error', err.response?.data?.error || 'Failed to confirm emergency');
    } finally {
      setSubmittingTriage(false);
    }
  };

  const handleRecalibrateDetail = async (e) => {
    e.preventDefault();
    if (!recalibrationReason.trim() || recalibrationReason.trim().length < 5) {
      addToast('warning', 'Reason Required', 'Please provide an official audit reason (at least 5 characters).');
      return;
    }
    const currentId = data?.complaint?.id || resolvedTargetId;
    try {
      setSubmittingTriage(true);
      await api.patch(`/officer/tasks/${currentId}/triage`, {
        action: 'RECALIBRATE_NORMAL',
        new_priority: targetPriority,
        reason: recalibrationReason.trim()
      });
      addToast('success', 'Priority Recalibrated', `Priority normalized to ${targetPriority}. SLA reset.`);
      setIsTriageModalOpen(false);
      setRecalibrationReason('');
      fetchDetails(currentId);
    } catch (err) {
      addToast('error', 'Recalibration Error', err.response?.data?.error || 'Failed to recalibrate priority');
    } finally {
      setSubmittingTriage(false);
    }
  };

  const handleReopen = async (e) => {
    e.preventDefault();
    if (!reopenReason.trim()) {
      addToast('warning', 'Reason Required', 'Please provide a reason why this issue is not resolved.');
      return;
    }
    const currentId = data?.complaint?.id || resolvedTargetId;
    try {
      setReopening(true);
      await api.post(`/complaints/${currentId}/reopen`, { reason: reopenReason });
      addToast('success', 'Complaint Reopened', 'The complaint has been reopened and escalated for departmental re-inspection.');
      setIsReopenOpen(false);
      setReopenReason('');
      fetchDetails(currentId);
    } catch (err) {
      addToast('error', 'Reopen Error', err.response?.data?.error || 'Failed to reopen complaint.');
    } finally {
      setReopening(false);
    }
  };

  // High-performance Skeleton Screen during initial load
  if (loading && !data) {
    return (
      <div className="page-wrapper">
        <div className="container" style={{ maxWidth: '960px', padding: '24px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
            <div style={{ width: '140px', height: '36px', background: 'var(--bg-surface-elevated)', borderRadius: '6px', opacity: 0.7 }} />
            <div style={{ width: '130px', height: '36px', background: 'var(--bg-surface-elevated)', borderRadius: '6px', opacity: 0.7 }} />
          </div>

          <div className="glass-card" style={{ padding: '24px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
              <div style={{ width: '110px', height: '24px', background: 'var(--bg-surface-elevated)', borderRadius: '4px' }} />
              <div style={{ width: '90px', height: '24px', background: 'var(--bg-surface-elevated)', borderRadius: '4px' }} />
            </div>
            <div style={{ width: '65%', height: '30px', background: 'var(--bg-surface-elevated)', borderRadius: '6px', marginBottom: '14px' }} />
            <div style={{ width: '100%', height: '16px', background: 'var(--bg-surface-elevated)', borderRadius: '4px', marginBottom: '8px' }} />
            <div style={{ width: '85%', height: '16px', background: 'var(--bg-surface-elevated)', borderRadius: '4px' }} />
          </div>

          <div className="glass-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <div className="spinner" style={{ margin: '0 auto 12px auto' }} />
            <span>Loading official complaint tracking details...</span>
          </div>
        </div>
      </div>
    );
  }

  // Friendly Fallback with Direct Search Box when complaint ID is missing or not found
  if (!data || !data.complaint) {
    return (
      <div className="page-wrapper">
        <div className="container" style={{ maxWidth: '560px', textAlign: 'center', padding: '60px 16px' }}>
          <div className="glass-card" style={{ padding: '36px 28px' }}>
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'rgba(59, 130, 246, 0.1)',
              color: 'var(--accent-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px auto'
            }}>
              <Search size={26} />
            </div>

            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '8px', color: 'var(--text-primary)' }}>
              {fetchError || 'Track Your Grievance'}
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: 1.5 }}>
              Enter your official Tracking ID (e.g. WB-2026-XXXX) or Complaint ID to inspect live status, timeline, and actions.
            </p>

            <form onSubmit={handleManualSearch} style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
              <input
                type="text"
                placeholder="Enter Tracking ID (e.g. WB-2026-1042)"
                value={manualTrackingInput}
                onChange={(e) => setManualTrackingInput(e.target.value)}
                className="input"
                style={{ flex: 1, padding: '10px 14px', fontSize: '0.9rem' }}
                autoFocus
              />
              <button
                type="submit"
                className="btn btn-primary"
                style={{ padding: '10px 18px', fontWeight: 600 }}
                disabled={searchingManual}
              >
                {searchingManual ? 'Searching...' : 'Track'}
              </button>
            </form>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  if (user?.role === 'officer') setCurrentRoute('officer-dashboard');
                  else if (user?.role === 'admin') setCurrentRoute('admin-dashboard');
                  else setCurrentRoute('citizen-dashboard');
                }}
              >
                <ArrowLeft size={14} /> Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { complaint, timeline, feedback } = data;

  const formatCategoryDisplay = (cat, fallback = 'General Civic Grievance') => {
    if (!cat || typeof cat !== 'string') return fallback;
    if (cat.toUpperCase().includes('UNCERTAIN')) return 'General Civic Grievance';
    return cat;
  };

  const formatDepartmentDisplay = (dept, cat, fallback = 'Competent Municipal Authority') => {
    if (dept && typeof dept === 'string' && !dept.toUpperCase().includes('UNCERTAIN')) {
      return dept;
    }
    if (cat && typeof cat === 'string' && !cat.toUpperCase().includes('UNCERTAIN')) {
      return cat;
    }
    return fallback;
  };

  // Authorization: Only the citizen who filed this complaint or municipal authorities can print case dossier
  const isAuthority = Boolean(complaint.is_authority || (user && (user.role === 'officer' || user.role === 'admin')));
  const isOwner = Boolean(complaint.is_owner || (user && (String(complaint.citizen_id) === String(user.id))));
  const canPrintDossier = Boolean(complaint.can_print_dossier ?? (isOwner || isAuthority));

  const getPriorityBadgeClass = (priority) => {
    if (priority === 'CRITICAL') return 'badge-critical';
    if (priority === 'HIGH') return 'badge-high';
    if (priority === 'MEDIUM') return 'badge-medium';
    return 'badge-low';
  };

  const getStatusBadgeClass = (status) => {
    if (status === 'Resolved') return 'badge-resolved';
    if (status === 'In Progress') return 'badge-inprogress';
    if (status === 'Assigned' || status === 'Verified') return 'badge-assigned';
    return 'badge-submitted';
  };

  return (
    <div className="page-wrapper">
      <div className="container" style={{ maxWidth: '960px' }}>
        {/* Back Button & Print Dossier Bar */}
        <div className="complaint-top-actions" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
          <button
            onClick={() => {
              if (user?.role === 'officer') setCurrentRoute('officer-dashboard');
              else if (user?.role === 'admin') setCurrentRoute('admin-dashboard');
              else setCurrentRoute('citizen-dashboard');
            }}
            className="btn btn-secondary btn-sm complaint-top-action-btn"
          >
            <ArrowLeft size={15} style={{ flexShrink: 0 }} />
            <span className="desktop-only">{user?.role === 'officer' ? 'Back to Taskforce Queue' : user?.role === 'admin' ? 'Back to Admin Portal' : 'Back to My Complaints'}</span>
            <span className="mobile-only">{user?.role === 'officer' ? 'Back to Queue' : user?.role === 'admin' ? 'Admin Portal' : 'My Complaints'}</span>
          </button>

          <div className="complaint-top-actions-right" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {canPrintDossier ? (
              <button
                type="button"
                onClick={() => setIsPrintModalOpen(true)}
                className="btn btn-sm btn-secondary complaint-top-action-btn"
                style={{
                  borderColor: 'var(--accent-cyan)',
                  color: 'var(--accent-cyan)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  fontWeight: 600
                }}
                title="Print official case file dossier with all photographic evidence and audit history"
              >
                <Printer size={15} style={{ flexShrink: 0 }} />
                <span className="desktop-only">Print Case Dossier</span>
                <span className="mobile-only">Print Dossier</span>
              </button>
            ) : (
              <div
                className="complaint-top-action-confidential"
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  background: 'var(--bg-surface-elevated)',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  fontWeight: 500
                }}
                title="Case dossier printing is confidential and reserved strictly for the citizen who filed this complaint and verified authorities."
              >
                <Lock size={13} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
                <span className="desktop-only">Dossier Confidential to Filing Citizen</span>
                <span className="mobile-only">Dossier Confidential</span>
              </div>
            )}

            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(true)}
                className="btn btn-sm btn-secondary complaint-top-action-btn"
                style={{
                  borderColor: 'rgba(239, 68, 68, 0.45)',
                  color: '#ef4444',
                  background: 'rgba(239, 68, 68, 0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  fontWeight: 600
                }}
                title="Permanently delete this complaint and all linked records (Admin Only)"
              >
                <Trash2 size={14} style={{ flexShrink: 0 }} />
                <span className="desktop-only">Delete Case</span>
                <span className="mobile-only">Delete</span>
              </button>
            )}
          </div>
        </div>

        {/* Main Header Card */}
        <div className="glass-card" style={{ padding: 'clamp(16px, 3vw, 28px)', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'monospace', fontSize: '1.1rem', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                #{complaint.tracking_id}
              </span>
              <span className={`badge ${getPriorityBadgeClass(complaint.priority)}`}>
                {complaint.priority} PRIORITY
              </span>
              <span className={`badge badge-status ${getStatusBadgeClass(complaint.status)}`}>
                {complaint.status}
              </span>
              {complaint.is_escalated === 1 && (
                <span className="badge badge-critical">
                  <ShieldAlert size={12} /> Escalated Level {complaint.escalation_level}
                </span>
              )}
              {complaint.reopen_count > 0 && (
                <span className="badge badge-warning" style={{ background: 'rgba(234, 179, 8, 0.2)', color: '#facc15' }}>
                  <RotateCcw size={12} /> Reopened ({complaint.reopen_count}x)
                </span>
              )}
            </div>

            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Calendar size={14} /> Reported: {new Date(complaint.created_at).toLocaleString()}
            </div>
          </div>

          <h1 style={{ fontSize: 'clamp(1.25rem, 3.5vw, 1.65rem)', color: 'var(--text-primary)', marginBottom: '10px' }}>
            {complaint.title}
          </h1>

          <p style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '24px' }}>
            {complaint.description}
          </p>

          <div className="complaint-meta-grid" style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
            gap: '14px',
            background: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-subtle)',
            padding: '16px',
            borderRadius: 'var(--radius-sm)',
            fontSize: '0.85rem'
          }}>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Category:</span>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{formatCategoryDisplay(complaint.category)}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Subcategory:</span>
              <div style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{complaint.subcategory || 'General'}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Assigned Department:</span>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{formatDepartmentDisplay(complaint.department_name, complaint.category)}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>Field Officer:</span>
              <div style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{complaint.officer_name || 'Pending Assignment'}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>District:</span>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{complaint.district || 'West Bengal'}</div>
            </div>

            {/* Elevated Incident Location & GIS Jurisdiction Card */}
            <div className="incident-location-card" style={{
              gridColumn: '1 / -1',
              marginTop: '6px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '16px 18px',
              boxShadow: 'var(--shadow-xs)'
            }}>
              {/* Header + Geo-Tag Pill */}
              <div className="incident-location-header" style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
                marginBottom: '12px'
              }}>
                <div className="incident-location-main" style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', minWidth: 0, flex: '1 1 280px' }}>
                  <div className="incident-location-icon" style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: 'rgba(14, 165, 233, 0.12)',
                    border: '1px solid rgba(14, 165, 233, 0.28)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent-cyan, #0284c7)',
                    flexShrink: 0,
                    marginTop: '2px'
                  }}>
                    <MapPin size={18} />
                  </div>
                  <div style={{ minWidth: 0, width: '100%' }}>
                    <div className="incident-location-label" style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: 'var(--text-muted)',
                      marginBottom: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}>
                      <MapPin size={13} color="var(--accent-cyan, #0284c7)" className="mobile-only" style={{ flexShrink: 0 }} />
                      <span>Incident Location & Address</span>
                    </div>
                    <div className="incident-location-address" style={{
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      fontSize: '0.96rem',
                      lineHeight: 1.45,
                      wordBreak: 'break-word'
                    }}>
                      {complaint.address || [complaint.ward, complaint.municipality || complaint.block, complaint.police_station ? `PS: ${complaint.police_station}` : null, complaint.district, complaint.postal_code || complaint.pincode].filter(Boolean).join(', ') || (complaint.latitude && complaint.longitude ? `Coordinates: ${Number(complaint.latitude).toFixed(6)}, ${Number(complaint.longitude).toFixed(6)} (${complaint.district || 'West Bengal'})` : 'West Bengal')}
                    </div>
                  </div>
                </div>

                {/* Verification & PIN Badges */}
                <div className="incident-location-badges" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', flexShrink: 0 }}>
                  {(complaint.postal_code || complaint.pincode) && (
                    <span style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '4px 9px',
                      borderRadius: '999px',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      fontFamily: 'var(--font-mono, monospace)'
                    }}>
                      PIN {complaint.postal_code || complaint.pincode}
                    </span>
                  )}
                  {complaint.latitude && complaint.longitude && (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: '999px',
                      background: 'rgba(16, 185, 129, 0.12)',
                      border: '1px solid rgba(16, 185, 129, 0.28)',
                      color: '#10b981'
                    }}>
                      <CheckCircle2 size={12} />
                      <span>{complaint.jurisdiction_verified ? 'GIS Verified' : 'GPS Geo-Tagged'}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Structured Administrative Jurisdiction Chips */}
              {(complaint.municipality || complaint.block || complaint.ward || complaint.gram_panchayat || complaint.police_station || complaint.landmark) && (
                <div className="incident-location-chips" style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  flexWrap: 'wrap',
                  marginBottom: '12px'
                }}>
                  {(complaint.municipality || complaint.block) && (
                    <div className="incident-location-chip" style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.77rem'
                    }}>
                      <Building size={13} color="var(--accent-primary, #2563eb)" style={{ flexShrink: 0 }} />
                      <span style={{ color: 'var(--text-muted)' }}>
                        {complaint.municipality ? 'Municipality:' : 'Block:'}
                      </span>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {complaint.municipality || complaint.block}
                      </strong>
                    </div>
                  )}

                  {(complaint.ward || complaint.gram_panchayat) && (
                    <div className="incident-location-chip" style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.77rem'
                    }}>
                      <Compass size={13} color="#0ea5e9" style={{ flexShrink: 0 }} />
                      <span style={{ color: 'var(--text-muted)' }}>
                        {complaint.ward ? 'Ward:' : 'GP:'}
                      </span>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {complaint.ward || complaint.gram_panchayat}
                      </strong>
                    </div>
                  )}

                  {complaint.police_station && (
                    <div className="incident-location-chip" style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      background: 'rgba(99, 102, 241, 0.08)',
                      border: '1px solid rgba(99, 102, 241, 0.24)',
                      fontSize: '0.77rem'
                    }}>
                      <Shield size={13} color="#6366f1" style={{ flexShrink: 0 }} />
                      <span style={{ color: 'var(--text-muted)' }}>Thana:</span>
                      <strong style={{ color: 'var(--text-primary)' }}>{complaint.police_station}</strong>
                    </div>
                  )}

                  {complaint.landmark && (
                    <div className="incident-location-chip" style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.77rem'
                    }}>
                      <MapPin size={13} color="#f59e0b" style={{ flexShrink: 0 }} />
                      <span style={{ color: 'var(--text-muted)' }}>Landmark:</span>
                      <strong style={{ color: 'var(--text-primary)' }}>{complaint.landmark}</strong>
                    </div>
                  )}
                </div>
              )}

              {/* GPS Telemetry & Quick Map Actions Footer */}
              <div className="incident-gps-footer" style={{
                paddingTop: '11px',
                borderTop: '1px dashed var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
                fontSize: '0.8rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--text-muted)', fontWeight: 500 }}>
                    <Navigation size={13} color="var(--accent-cyan)" style={{ flexShrink: 0 }} />
                    GPS:
                  </span>
                  <code style={{
                    fontFamily: 'var(--font-mono, monospace)',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    padding: '3px 9px',
                    borderRadius: '6px',
                    color: 'var(--text-primary)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    letterSpacing: '0.02em'
                  }}>
                    {complaint.latitude && complaint.longitude
                      ? `${Number(complaint.latitude).toFixed(6)}, ${Number(complaint.longitude).toFixed(6)}`
                      : 'Geo-Tagged on Submission'}
                  </code>
                  {complaint.latitude && complaint.longitude && (
                    <button
                      type="button"
                      onClick={() => {
                        const coords = `${Number(complaint.latitude).toFixed(6)}, ${Number(complaint.longitude).toFixed(6)}`;
                        navigator.clipboard?.writeText(coords).then(() => {
                          setCopiedCoords(true);
                          addToast('GPS coordinates copied to clipboard', 'success', 2000);
                          setTimeout(() => setCopiedCoords(false), 1800);
                        }).catch(() => {});
                      }}
                      title="Copy GPS Coordinates"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        background: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                        color: copiedCoords ? '#10b981' : 'var(--text-secondary)',
                        fontSize: '0.73rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'var(--transition)'
                      }}
                    >
                      {copiedCoords ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedCoords ? 'Copied' : 'Copy'}</span>
                    </button>
                  )}
                </div>

                {complaint.latitude && complaint.longitude && (
                  <a
                    className="incident-map-btn"
                    href={`https://www.google.com/maps?q=${complaint.latitude},${complaint.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      fontSize: '0.78rem',
                      color: '#ffffff',
                      fontWeight: 600,
                      textDecoration: 'none',
                      padding: '7px 14px',
                      borderRadius: '8px',
                      background: 'linear-gradient(135deg, #2563eb 0%, #0284c7 100%)',
                      boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)',
                      transition: 'var(--transition)'
                    }}
                  >
                    <ExternalLink size={13} />
                    <span>View Pin on Map</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* AI Root-Cause Suggestion & Recommended Field Actions Card */}
        {(complaint.root_causes?.length > 0 || complaint.recommended_actions?.length > 0) && (
          <div className="glass-card" style={{ padding: '22px', marginBottom: '24px', border: '1px solid rgba(139, 92, 246, 0.3)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <BrainCircuit size={20} color="var(--accent-purple)" />
              <h3 style={{ fontSize: '1.15rem', color: 'var(--text-primary)', margin: 0 }}>
                AI Root-Cause & Recommended Actions
              </h3>
            </div>

            <div className="grid-cols-2" style={{ gap: '16px' }}>
              {complaint.root_causes?.length > 0 && (
                <div style={{ background: 'var(--bg-surface)', padding: '14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <strong style={{ fontSize: '0.85rem', color: 'var(--accent-cyan)', display: 'block', marginBottom: '8px' }}>
                    Probable Underlying Causes:
                  </strong>
                  <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {complaint.root_causes.map((rc, idx) => (
                      <li key={idx}>{rc}</li>
                    ))}
                  </ul>
                </div>
              )}

              {complaint.recommended_actions?.length > 0 && (
                <div style={{ background: 'var(--bg-surface)', padding: '14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <strong style={{ fontSize: '0.85rem', color: '#10b981', display: 'block', marginBottom: '8px' }}>
                    Recommended Field Actions:
                  </strong>
                  <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {complaint.recommended_actions.map((ra, idx) => (
                      <li key={idx}>{ra}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Emergency Triage & Recalibration Transparency Banner */}
        {complaint.triage_status === 'RECALIBRATED_NORMAL' && (
          <div style={{
            background: 'rgba(59, 130, 246, 0.08)',
            border: '1px solid rgba(59, 130, 246, 0.35)',
            borderRadius: '10px',
            padding: '16px 20px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '14px'
          }}>
            <ShieldCheck size={22} color="#60a5fa" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <div style={{ fontWeight: 700, color: '#60a5fa', fontSize: '0.94rem', marginBottom: '4px' }}>
                Priority Recalibrated by Assigned Department Officer
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Field Officer <strong>{complaint.triaged_by || 'Assigned Officer'}</strong> inspected this case and determined that it does not present an immediate danger to human life. The priority was recalibrated from Critical to <strong>{complaint.priority} Priority</strong>.
              </div>
              {complaint.triage_reason && (
                <div style={{
                  fontSize: '0.84rem',
                  color: 'var(--text-primary)',
                  marginTop: '8px',
                  padding: '8px 12px',
                  background: 'rgba(0,0,0,0.22)',
                  borderRadius: '6px',
                  borderLeft: '3px solid #3b82f6'
                }}>
                  <strong>Official Finding:</strong> {complaint.triage_reason}
                </div>
              )}
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                Standard SLA in effect: {complaint.priority === 'HIGH' ? '48-hour' : '72-hour'} resolution window.
              </div>
            </div>
          </div>
        )}

        {complaint.triage_status === 'CONFIRMED_CRITICAL' && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: '10px',
            padding: '16px 20px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '14px'
          }}>
            <ShieldAlert size={22} color="#f87171" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <div style={{ fontWeight: 700, color: '#f87171', fontSize: '0.94rem', marginBottom: '4px' }}>
                Active Life-Safety Emergency Verified
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Field Officer <strong>{complaint.triaged_by || 'Assigned Officer'}</strong> verified this report as an active safety hazard. Rapid emergency dispatch protocol locked under 24-hour SLA.
              </div>
              {complaint.triage_reason && (
                <div style={{
                  fontSize: '0.84rem',
                  color: 'var(--text-primary)',
                  marginTop: '8px',
                  padding: '8px 12px',
                  background: 'rgba(0,0,0,0.22)',
                  borderRadius: '6px',
                  borderLeft: '3px solid #ef4444'
                }}>
                  <strong>Verification Note:</strong> {complaint.triage_reason}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Officer Emergency Triage Control Panel (Visible to Officers/Admins for Critical Tickets) */}
        {(user?.role === 'officer' || user?.role === 'admin') && (complaint.priority === 'CRITICAL' || complaint.is_emergency === 1) && complaint.status !== 'Resolved' && (
          <div style={{
            background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.12) 0%, rgba(245, 158, 11, 0.1) 100%)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            borderRadius: '10px',
            padding: '14px 18px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <ShieldAlert size={20} color="#f87171" />
              <div>
                <strong style={{ fontSize: '0.88rem', color: '#f87171', display: 'block' }}>
                  Officer Emergency Triage Controls
                </strong>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Verify whether on-ground situation is a real emergency or recalibrate to normal queue.
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {complaint.triage_status !== 'CONFIRMED_CRITICAL' && (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  style={{ background: '#dc2626', borderColor: '#ef4444', fontWeight: 700, fontSize: '0.78rem' }}
                  disabled={submittingTriage}
                  onClick={handleConfirmCriticalDetail}
                >
                  <ShieldAlert size={13} /> {submittingTriage ? 'Confirming...' : '✓ Confirm Critical (24h SLA)'}
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                style={{ borderColor: 'rgba(245, 158, 11, 0.45)', color: '#fbbf24', fontWeight: 600, fontSize: '0.78rem' }}
                onClick={() => {
                  setTargetPriority('MEDIUM');
                  setRecalibrationReason('');
                  setIsTriageModalOpen(true);
                }}
              >
                <ArrowDownCircle size={13} /> Recalibrate to Normal
              </button>
            </div>
          </div>
        )}

        {/* Visual Timeline Stepper */}
        <div className="glass-card" style={{ padding: 'clamp(16px, 3vw, 28px)', marginBottom: '24px' }}>
          <h3 style={{ fontSize: '1.2rem', color: 'var(--text-primary)', marginBottom: '20px' }}>
            Resolution Progress Stepper
          </h3>
          <Timeline history={timeline} currentStatus={complaint.status} />
        </div>

        {/* Photos & Multi-Media Evidence Gallery (Restricted to Complaint Authority & Filing Citizen) */}
        {(() => {
          const isAuthority = user && (user.role === 'officer' || user.role === 'admin');
          const isOwner = user && complaint && (String(complaint.citizen_id) === String(user.id) || complaint.is_owner);
          const canAccessEvidence = isAuthority || isOwner;
          const hasEvidence = complaint.has_evidence || (complaint.evidence && complaint.evidence.length > 0) || Boolean(complaint.image_url) || complaint.evidence_restricted;

          if (!hasEvidence) return null;

          if (!canAccessEvidence) {
            // General Public / Unauthorized View: Evidence is confidential and NEVER displayed
            const resolvedAuthorityName = formatDepartmentDisplay(complaint.department_name, complaint.category, 'Competent Municipal Authority');

            return (
              <div className="evidence-protection-card">
                <div className="evidence-protection-inner">
                  <div className="evidence-protection-icon">
                    <Lock size={20} />
                  </div>

                  <div className="evidence-protection-content">
                    <div className="evidence-protection-header">
                      <h4 className="evidence-protection-title">
                        Evidence Protected — Restricted to Complaint Authority
                      </h4>
                      <span className="evidence-protection-badge">
                        CONFIDENTIAL • AUTHORITY ONLY
                      </span>
                    </div>

                    <p className="evidence-protection-desc">
                      In compliance with citizen privacy protocols, photographic and multimedia evidence submitted with this grievance is strictly confidential and not published to the public. All documentation has been encrypted and delivered exclusively to the designated complaint authority (<strong>{resolvedAuthorityName}</strong>) and field resolvers for on-ground verification.
                    </p>

                    <div className="evidence-protection-status">
                      <ShieldCheck size={15} />
                      <span>Evidence safely received & restricted to authorized complaint resolvers</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          // Authorized View: Complaint Authority (Officer/Admin) or Complainant Citizen
          return (
            <div style={{ marginBottom: '24px' }}>
              {isOwner && !isAuthority && (
                <div className="evidence-owner-notice">
                  <ShieldCheck size={18} style={{ flexShrink: 0 }} />
                  <span>
                    <strong>Your Uploaded Evidence:</strong> This documentation is securely submitted to the complaint authority and hidden from public view to protect your privacy.
                  </span>
                </div>
              )}

              {/* Official Vision AI Scene Description in Case Report */}
              <SceneDescriptionCard
                sceneDescription={complaint.scene_description || complaint.evidence?.[0]?.scene_description || complaint.evidence?.[0]?.visual_analysis?.scene?.description || complaint.evidence?.[0]?.visual_analysis?.scene_description}
                sceneType={complaint.scene_type || complaint.evidence?.[0]?.scene_type || complaint.evidence?.[0]?.visual_analysis?.scene?.scene_type || complaint.evidence?.[0]?.visual_analysis?.scene_type}
                directObservations={complaint.direct_observations || complaint.evidence?.[0]?.direct_observations || complaint.evidence?.[0]?.visual_analysis?.evidence?.direct_observations || complaint.evidence?.[0]?.visual_analysis?.direct_observations}
                isOfficer={isAuthority}
                compact={false}
              />

              <EvidenceGallery
                evidence={complaint.evidence || []}
                initialImageUrl={complaint.image_url}
                resolutionImage={complaint.resolution_image_url}
                resolutionNotes={complaint.resolution_notes}
                isCrime={complaint.is_crime || ['Police & Law Enforcement', 'Cyber Crime', 'Women & Child Safety'].includes(complaint.category)}
                complaintId={complaint.id}
                trackingId={complaint.tracking_id}
                status={complaint.status}
                onConfirmResolution={() => setIsFeedbackOpen(true)}
                onReopenComplaint={() => setIsReopenOpen(true)}
                userRole={user?.role || 'citizen'}
                isAuthority={isAuthority}
                isOwner={isOwner}
              />
            </div>
          );
        })()}

        {/* Citizen Feedback Section (Citizens only - Never for Officers) */}
        {complaint.status === 'Resolved' && user?.role !== 'officer' && (
          <div className="glass-card" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', color: 'var(--text-primary)', marginBottom: '4px' }}>
                  Citizen Quality Review
                </h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  {feedback ? 'Your review was submitted and recorded in municipal analytics.' : 'This complaint is resolved. Please share your satisfaction rating.'}
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {!feedback ? (
                  <button
                    className="btn btn-primary"
                    onClick={() => setIsFeedbackOpen(true)}
                  >
                    <Star size={16} /> Rate Resolution Service
                  </button>
                ) : (
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.25rem', color: '#fbbf24', fontWeight: 800 }}>
                      {'★'.repeat(feedback.rating)}{'☆'.repeat(5 - feedback.rating)}
                    </div>
                    {feedback.comment && (
                      <div style={{ fontSize: '0.825rem', color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '2px' }}>
                        "{feedback.comment}"
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsReopenOpen(true)}
                  className="btn btn-secondary"
                  style={{ borderColor: 'var(--accent-rose)', color: '#fca5a5' }}
                >
                  <RotateCcw size={15} /> Issue Not Resolved? Reopen
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Feedback Modal */}
        <FeedbackModal
          isOpen={isFeedbackOpen}
          onClose={() => setIsFeedbackOpen(false)}
          complaint={complaint}
          onFeedbackSubmitted={fetchDetails}
        />

        {/* Complaint Reopen Modal */}
        {isReopenOpen && (
          <div style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}>
            <div className="glass-card" style={{
              width: '100%',
              maxWidth: '500px',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              padding: '26px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
                  <RotateCcw size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)' }}>Reopen Complaint</h3>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Ticket #{complaint.tracking_id}</span>
                </div>
              </div>

              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.4, marginBottom: '14px' }}>
                If the problem was not adequately solved on-site, provide details. This will automatically return the complaint to <strong>In Progress</strong> and escalate it to priority <strong>HIGH</strong>.
              </p>

              <form onSubmit={handleReopen}>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px', display: 'block' }}>
                    Reason for Reopening <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="e.g. The pothole was only filled with loose sand and washed away, or drain remains choked..."
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '10px 12px',
                      color: 'var(--text-primary)',
                      fontSize: '0.88rem'
                    }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button type="button" onClick={() => setIsReopenOpen(false)} className="btn btn-secondary btn-sm">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={reopening}
                    className="btn btn-danger btn-sm"
                    style={{ fontWeight: 700 }}
                  >
                    {reopening ? 'Reopening...' : 'Confirm Reopen Ticket'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Priority Recalibration Modal Overlay */}
        {isTriageModalOpen && (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}>
            <div className="glass-card" style={{ maxWidth: '500px', width: '100%', padding: '24px', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)' }}>
                  Recalibrate Complaint Priority
                </h3>
                <button
                  type="button"
                  onClick={() => setIsTriageModalOpen(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleRecalibrateDetail}>
                <div style={{
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  marginBottom: '14px',
                  fontSize: '0.82rem',
                  color: '#f87171'
                }}>
                  Current: <strong>{complaint.priority} Priority (24h Rapid SLA)</strong>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px', display: 'block' }}>
                    Select Target Priority:
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setTargetPriority('MEDIUM')}
                      style={{
                        padding: '10px',
                        borderRadius: '6px',
                        border: targetPriority === 'MEDIUM' ? '2px solid #3b82f6' : '1px solid var(--border-subtle)',
                        background: targetPriority === 'MEDIUM' ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                        color: targetPriority === 'MEDIUM' ? '#60a5fa' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        textAlign: 'left'
                      }}
                    >
                      <strong style={{ display: 'block', fontSize: '0.84rem' }}>● Medium Priority</strong>
                      <span style={{ fontSize: '0.72rem', opacity: 0.8 }}>Standard 72h SLA</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetPriority('HIGH')}
                      style={{
                        padding: '10px',
                        borderRadius: '6px',
                        border: targetPriority === 'HIGH' ? '2px solid #f97316' : '1px solid var(--border-subtle)',
                        background: targetPriority === 'HIGH' ? 'rgba(249, 115, 22, 0.15)' : 'transparent',
                        color: targetPriority === 'HIGH' ? '#fb923c' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        textAlign: 'left'
                      }}
                    >
                      <strong style={{ display: 'block', fontSize: '0.84rem' }}>● High Priority</strong>
                      <span style={{ fontSize: '0.72rem', opacity: 0.8 }}>Urgent 48h SLA</span>
                    </button>
                  </div>
                </div>

                {/* Quick Presets */}
                <div style={{ marginBottom: '12px' }}>
                  <label style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>
                    Quick Presets:
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {[
                      "Visual inspection shows shallow defect (<5cm depth), no live danger to traffic or life.",
                      "Site has active barricades; hazard is safely cordoned off.",
                      "Misclassified as life-safety emergency; routed to regular maintenance workflow."
                    ].map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setRecalibrationReason(preset)}
                        style={{
                          padding: '5px 8px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-subtle)',
                          background: 'rgba(255,255,255,0.03)',
                          color: 'var(--text-secondary)',
                          fontSize: '0.74rem',
                          textAlign: 'left',
                          cursor: 'pointer'
                        }}
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px', display: 'block' }}>
                    Mandatory Audit Reason <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={recalibrationReason}
                    onChange={(e) => setRecalibrationReason(e.target.value)}
                    placeholder="Provide justification for adjusting the priority to normal..."
                    style={{
                      width: '100%',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '8px 10px',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button type="button" onClick={() => setIsTriageModalOpen(false)} className="btn btn-secondary btn-sm">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingTriage || !recalibrationReason.trim() || recalibrationReason.trim().length < 5}
                    className="btn btn-primary btn-sm"
                    style={{ fontWeight: 700 }}
                  >
                    {submittingTriage ? 'Recalibrating...' : `Confirm Recalibration to ${targetPriority}`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Official Printable Case Dossier Modal (Guarded by Ownership / Authority) */}
        {canPrintDossier && isPrintModalOpen && (
          <PrintableCaseDossier
            complaint={complaint}
            onClose={() => setIsPrintModalOpen(false)}
            isOpen={isPrintModalOpen}
          />
        )}

        {/* Admin Delete Case Confirmation Modal */}
        {user?.role === 'admin' && (
          <Modal
            isOpen={isDeleteModalOpen}
            onClose={() => !deletingCase && setIsDeleteModalOpen(false)}
            title={`Delete Case #${complaint.tracking_id || complaint.id}`}
          >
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
                Are you sure you want to permanently delete <strong>#{complaint.tracking_id}</strong> ({complaint.title})? This deletes all timeline entries, evidence files, AI analyses, notifications, and feedback.
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={deletingCase}
                  onClick={() => setIsDeleteModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={deletingCase}
                  onClick={handleAdminDeleteCase}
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
                  {deletingCase ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    </div>
  );
}
