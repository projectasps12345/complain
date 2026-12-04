import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Printer, 
  X, 
  CheckCircle2, 
  ShieldAlert, 
  Clock, 
  MapPin, 
  User, 
  Building2, 
  Calendar, 
  PhoneCall, 
  FileText, 
  BrainCircuit,
  Eye,
  Check,
  RefreshCw,
  Download,
  Lock
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import wbGovtLogo from '../../assets/wb-govt-logo.png';

export default function PrintableCaseDossier({ complaint, onClose, isOpen = true }) {
  const { user } = useAuth();
  const [fullData, setFullData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Manage body print class to isolate the dossier during printing
  useEffect(() => {
    if (isOpen) {
      document.body.classList.add('dossier-print-active');
      return () => {
        document.body.classList.remove('dossier-print-active');
      };
    }
  }, [isOpen]);

  // If passed complaint already has full timeline and evidence, use it; otherwise fetch fresh
  useEffect(() => {
    let isMounted = true;
    if (!complaint?.id && !complaint?.tracking_id) return;

    const targetId = complaint.id || complaint.tracking_id;
    api.get(`/complaints/${targetId}`)
      .then(res => {
        if (isMounted && res.data) {
          setFullData(res.data);
        }
      })
      .catch(err => {
        console.warn('Could not fetch full dossier data, using provided task props:', err);
        // Fallback to complaint object passed in props
        if (isMounted) {
          setFullData({
            complaint,
            timeline: complaint.timeline || [],
            feedback: complaint.feedback || null,
            evidence: complaint.evidence || []
          });
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => { isMounted = false; };
  }, [complaint]);

  if (!isOpen) return null;

  const comp = fullData?.complaint || complaint || {};

  // Authorization check: Only filing citizen or authorized municipal officials can view/print dossier
  const isAuthority = Boolean(comp.is_authority || (user && (user.role === 'officer' || user.role === 'admin')));
  const isOwner = Boolean(comp.is_owner || (user && (String(comp.citizen_id) === String(user.id))));
  const canAccess = Boolean(comp.can_print_dossier ?? (isOwner || isAuthority));

  if (!loading && !canAccess) {
    return createPortal(
      <div 
        className="dossier-modal-overlay"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 99999,
          background: 'rgba(0, 0, 0, 0.85)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px'
        }}
      >
        <div 
          style={{
            maxWidth: '460px',
            width: '100%',
            background: '#0f172a',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            borderRadius: '12px',
            padding: '28px 24px',
            textAlign: 'center',
            color: '#f8fafc',
            boxShadow: '0 20px 50px rgba(0,0,0,0.6)'
          }}
        >
          <div style={{ display: 'inline-flex', padding: '14px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', marginBottom: '16px' }}>
            <Lock size={36} />
          </div>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '10px', color: '#ffffff' }}>Case Dossier Confidential</h3>
          <p style={{ fontSize: '0.88rem', color: '#94a3b8', lineHeight: 1.55, marginBottom: '22px' }}>
            Official Case Dossier printing is restricted. Only the citizen who registered this complaint or authorized municipal officers can export or print official case records. Viewing by Complaint ID alone does not grant dossier printing privileges.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary"
            style={{ width: '100%', padding: '10px 16px', fontWeight: 600 }}
          >
            Close
          </button>
        </div>
      </div>,
      document.body
    );
  }

  const timeline = fullData?.timeline || comp.timeline || [];
  const feedback = fullData?.feedback || comp.feedback || null;
  const rawEvidence = (fullData?.evidence && fullData.evidence.length > 0)
    ? fullData.evidence
    : (comp.evidence && comp.evidence.length > 0)
      ? comp.evidence
      : (comp.image_url ? [{ secure_url: comp.image_url, evidence_type: 'initial', original_filename: 'Citizen Photographic Evidence' }] : []);

  const initialEvidence = rawEvidence.filter(e => e.evidence_type !== 'resolution');
  const resolutionEvidence = rawEvidence.filter(e => e.evidence_type === 'resolution');
  const primaryBefore = initialEvidence[0]?.secure_url || initialEvidence[0]?.optimized_url || comp.image_url;
  const primaryAfter = resolutionEvidence[0]?.secure_url || resolutionEvidence[0]?.optimized_url || comp.resolution_image_url;

  // Dynamic Department Name Resolution
  const rawDept = comp.department_name || comp.category || user?.department_name || 'Civic Services';
  const formattedDeptName = rawDept.toLowerCase().startsWith('department of')
    ? rawDept.toUpperCase()
    : `DEPARTMENT OF ${rawDept.toUpperCase()}`;

  const handlePrint = () => {
    window.print();
  };

  const printDate = new Date().toLocaleString('en-IN', {
    dateStyle: 'long',
    timeStyle: 'medium'
  });

  return createPortal(
    <div 
      className="dossier-modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'rgba(0, 0, 0, 0.85)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      {/* Dossier Preview Container */}
      <div 
        className="dossier-modal-window"
        style={{
          width: '100%',
          maxWidth: '960px',
          maxHeight: '94vh',
          background: '#ffffff',
          color: '#0f172a',
          borderRadius: '12px',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.5)',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }}
      >
        {/* Top Control Bar (Screen Only - Hidden during Print) */}
        <div
          className="no-print dossier-toolbar"
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            background: '#1e293b',
            color: '#ffffff',
            padding: '12px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '2px solid #3b82f6',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
          }}
        >
          <div className="dossier-toolbar-title-wrap" style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <FileText size={20} color="#38bdf8" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontSize: '0.96rem', display: 'block' }}>Official Case Dossier Preview</strong>
              <div className="dossier-toolbar-subtitle" style={{ fontSize: '0.74rem', opacity: 0.82 }}>
                Formatted for Government Archive, Field Handover &amp; Legal Audits (1–2 Page Format)
              </div>
            </div>
          </div>

          <div className="dossier-toolbar-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={handlePrint}
              className="dossier-print-btn"
              style={{
                background: '#0284c7',
                border: 'none',
                color: '#ffffff',
                padding: '8px 18px',
                borderRadius: '6px',
                fontSize: '0.85rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                boxShadow: '0 2px 8px rgba(2, 132, 199, 0.4)'
              }}
            >
              <Printer size={16} style={{ flexShrink: 0 }} />
              <span className="desktop-only">Print Full Case File / Save PDF</span>
              <span className="mobile-only">Print / Save PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="dossier-close-btn"
              style={{
                background: 'rgba(255, 255, 255, 0.12)',
                border: 'none',
                color: '#ffffff',
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.85rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                whiteSpace: 'nowrap'
              }}
              title="Close Preview"
            >
              <X size={16} style={{ flexShrink: 0 }} /> Close
            </button>
          </div>
        </div>

        {/* Printable Official Case Dossier Document */}
        <div
          className="printable-case-dossier"
          style={{
            padding: '24px 28px',
            background: '#ffffff',
            color: '#0f172a',
            fontFamily: "'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif",
            lineHeight: 1.4
          }}
        >
          {/* Header: Government Seal & Official Title Strip */}
          <div className="dossier-doc-header" style={{
            borderBottom: '2.5px double #0f172a',
            paddingBottom: '10px',
            marginBottom: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px'
          }}>
            <div className="dossier-doc-brand" style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <img
                  src={wbGovtLogo}
                  alt="Government of West Bengal"
                  className="dossier-header-logo"
                  style={{
                    height: '62px',
                    width: 'auto',
                    objectFit: 'contain',
                    background: 'transparent'
                  }}
                />
              </div>

              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.5px', textTransform: 'uppercase', color: '#0369a1' }}>
                  GOVERNMENT OF WEST BENGAL • {formattedDeptName}
                </div>
                <h1 className="dossier-doc-title" style={{ margin: '2px 0 1px', fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.3px' }}>
                  {rawDept.toUpperCase()} — CASE DOSSIER
                </h1>
                <div style={{ fontSize: '0.78rem', color: '#334155' }}>
                  Official Incident Record &amp; Photographic Evidence Docket • #{comp.tracking_id || comp.id}
                </div>
              </div>
            </div>

            {/* Tracking ID & Barcode Area */}
            <div className="dossier-doc-badge-col" style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{
                background: '#0f172a',
                color: '#ffffff',
                padding: '3px 8px',
                borderRadius: '4px',
                fontFamily: 'monospace',
                fontWeight: 800,
                fontSize: '0.9rem',
                display: 'inline-block'
              }}>
                #{comp.tracking_id || comp.id}
              </div>
              <div style={{ fontSize: '0.68rem', color: '#64748b', marginTop: '2px' }}>
                Printed: {printDate}
              </div>
              <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', marginTop: '1px' }}>
                OFFICIAL AUDIT DOCKET
              </div>
            </div>
          </div>

          {/* Section 1: Grievance Identification & Classification */}
          <div className="dossier-section" style={{ marginBottom: '10px' }}>
            <div className="dossier-section-title" style={{
              background: '#f1f5f9',
              borderLeft: '4px solid #0284c7',
              padding: '4px 10px',
              fontWeight: 800,
              fontSize: '0.78rem',
              textTransform: 'uppercase',
              color: '#0f172a',
              marginBottom: '6px'
            }}>
              1. GRIEVANCE IDENTIFICATION & ADMINISTRATIVE ROUTING
            </div>

            <table className="dossier-table dossier-kv-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <tbody>
                <tr>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', width: '22%', background: '#f8fafc', fontWeight: 700 }}>Tracking ID:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', width: '28%', fontFamily: 'monospace', fontWeight: 700, color: '#0369a1' }}>#{comp.tracking_id}</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', width: '22%', background: '#f8fafc', fontWeight: 700 }}>Current Status:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', width: '28%', fontWeight: 700 }}>
                    <span style={{
                      padding: '1px 6px',
                      borderRadius: '3px',
                      background: comp.status === 'Resolved' ? '#dcfce7' : comp.status === 'In Progress' ? '#e0f2fe' : '#fef3c7',
                      color: comp.status === 'Resolved' ? '#166534' : comp.status === 'In Progress' ? '#075985' : '#854d0e',
                      border: '1px solid currentColor',
                      fontSize: '0.74rem'
                    }}>
                      {comp.status}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700 }}>Target Department:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', fontWeight: 700 }}>{rawDept}</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700 }}>Category / Subcategory:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1' }}>{comp.category} {comp.subcategory ? `— ${comp.subcategory}` : ''}</td>
                </tr>
                <tr>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700 }}>Priority Level:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', fontWeight: 800, color: comp.priority === 'CRITICAL' ? '#b91c1c' : comp.priority === 'HIGH' ? '#c2410c' : '#0369a1' }}>
                    {comp.priority} PRIORITY
                  </td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700 }}>Response SLA Window:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                    {comp.priority === 'CRITICAL' ? '24 Hours (Rapid Emergency)' : comp.priority === 'HIGH' ? '48 Hours (Urgent)' : '72 Hours (Standard)'}
                    {comp.sla_deadline ? ` • Deadline: ${new Date(comp.sla_deadline).toLocaleDateString()}` : ''}
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700 }}>Filing Date & Time:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1' }}>{new Date(comp.created_at || Date.now()).toLocaleString()}</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700 }}>Assigned Field Officer:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', fontWeight: 600 }}>{comp.officer_name || 'Unassigned Taskforce'}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Section 2: Complainant Details & Geo-Location Verification */}
          <div className="dossier-section" style={{ marginBottom: '10px' }}>
            <div className="dossier-section-title" style={{
              background: '#f1f5f9',
              borderLeft: '4px solid #0284c7',
              padding: '4px 10px',
              fontWeight: 800,
              fontSize: '0.78rem',
              textTransform: 'uppercase',
              color: '#0f172a',
              marginBottom: '6px'
            }}>
              2. COMPLAINANT STATEMENT & GROUND JURISDICTION
            </div>

            <table className="dossier-table dossier-kv-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', marginBottom: '6px' }}>
              <tbody>
                <tr>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', width: '22%', background: '#f8fafc', fontWeight: 700 }}>Citizen Name:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', width: '28%' }}>{comp.citizen_name || 'Anonymous Citizen'}</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', width: '22%', background: '#f8fafc', fontWeight: 700 }}>Contact Phone:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', width: '28%' }}>{comp.citizen_phone || 'Protected Contact'}</td>
                </tr>
                <tr>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700 }}>Physical Site Location:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1' }} colSpan={3}>
                    <strong>{comp.address || 'Kolkata, West Bengal'}</strong> {comp.ward ? `(Ward: ${comp.ward})` : ''} {comp.district ? `• District: ${comp.district}` : ''}
                  </td>
                </tr>
                <tr>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700 }}>Nearest Police Station:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1' }}>{comp.police_station || comp.location?.policeStation || 'Local Thana Jurisdiction'}</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700 }}>GPS Coordinates:</td>
                  <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}>
                    {comp.latitude && comp.longitude ? `${comp.latitude}, ${comp.longitude}` : 'Geo-Tagged on Mobile App'}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Citizen Statement Box */}
            <div style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '5px',
              padding: '8px 12px'
            }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', marginBottom: '2px' }}>
                Incident Subject & Full Citizen Description:
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0f172a', marginBottom: '3px' }}>
                {comp.title}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#334155', whiteSpace: 'pre-wrap', lineHeight: 1.35 }}>
                {comp.description}
              </div>
            </div>
          </div>

          {/* Section 3: Cross-Department Transfer Provenance (If transferred) */}
          {(comp.is_transferred || comp.transferred_from_dept_id) && (
            <div className="dossier-section" style={{ marginBottom: '10px' }}>
              <div className="dossier-section-title" style={{
                background: '#f5f3ff',
                borderLeft: '4px solid #7c3aed',
                padding: '4px 10px',
                fontWeight: 800,
                fontSize: '0.78rem',
                textTransform: 'uppercase',
                color: '#5b21b6',
                marginBottom: '6px'
              }}>
                3. CROSS-DEPARTMENT ROUTING & TRANSFER PROVENANCE
              </div>

              <div style={{
                background: '#faf5ff',
                border: '1px solid #ddd6fe',
                borderRadius: '5px',
                padding: '8px 12px',
                fontSize: '0.8rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', flexWrap: 'wrap', gap: '8px' }}>
                  <strong>Origin Department: {comp.transferred_from_dept_name || 'Initial Routing'} ➔ Reassigned To: {comp.category || comp.department_name}</strong>
                  <span style={{ fontSize: '0.72rem', color: '#6b21a8' }}>
                    Transferred on: {comp.transferred_at ? new Date(comp.transferred_at).toLocaleString() : 'Recorded in Audit'}
                  </span>
                </div>
                <div style={{ color: '#4c1d95', marginBottom: '2px' }}>
                  <strong>Official Officer Justification:</strong> {comp.transfer_reason || 'Reassigned to competent department by field officer inspection.'}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#6b21a8' }}>
                  Authorizing Officer: <strong>{comp.transferred_by_officer_name || 'Municipal Field Officer'}</strong>
                </div>
              </div>
            </div>
          )}

          {/* Section 4: AI Multimodal Scene Intelligence */}
          <div className="dossier-section" style={{ marginBottom: '10px' }}>
            <div className="dossier-section-title" style={{
              background: '#f1f5f9',
              borderLeft: '4px solid #0284c7',
              padding: '4px 10px',
              fontWeight: 800,
              fontSize: '0.78rem',
              textTransform: 'uppercase',
              color: '#0f172a',
              marginBottom: '6px'
            }}>
              4. VISION AI EVIDENCE INTERPRETATION & SCENE RECONSTRUCTION
            </div>

            <div style={{
              border: '1px solid #cbd5e1',
              borderRadius: '5px',
              padding: '8px 12px',
              background: '#f8fafc'
            }}>
              <div className="dossier-vision-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', flexWrap: 'wrap', gap: '4px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0369a1' }}>
                  Vision-Language Model Scene Analysis:
                </span>
                <span style={{ fontSize: '0.74rem', color: '#475569', fontWeight: 600 }}>
                  Scene Type: <strong>{comp.scene_type || comp.evidence?.[0]?.scene_type || 'Public roadway and infrastructure'}</strong>
                </span>
              </div>

              <div style={{ fontSize: '0.8rem', color: '#1e293b', marginBottom: '6px', fontStyle: 'italic', lineHeight: 1.4 }}>
                "{comp.scene_description || comp.evidence?.[0]?.scene_description || 'Visual evidence indicates on-site civic hazard requiring direct municipal department remediation.'}"
              </div>

              {/* Direct Observations Checklist */}
              {Array.isArray(comp.direct_observations) && comp.direct_observations.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '2px' }}>
                    Direct Visual Evidence Observations:
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '0.78rem', color: '#334155' }}>
                    {comp.direct_observations.map((obs, i) => (
                      <li key={i} style={{ marginBottom: '1px' }}>{obs}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Section 5: Attached Photographic Evidence Docket */}
          <div className="dossier-section" style={{ marginBottom: '10px' }}>
            <div className="dossier-section-title" style={{
              background: '#f1f5f9',
              borderLeft: '4px solid #0284c7',
              padding: '4px 10px',
              fontWeight: 800,
              fontSize: '0.78rem',
              textTransform: 'uppercase',
              color: '#0f172a',
              marginBottom: '6px'
            }}>
              5. PHOTOGRAPHIC EVIDENCE DOCKET & GROUND PROOF ({initialEvidence.length} Citizen Attachments)
            </div>

            {initialEvidence.length > 0 ? (
              <div className="dossier-evidence-grid" style={{
                display: 'grid',
                gridTemplateColumns: initialEvidence.length > 1 ? '1fr 1fr' : '1fr',
                gap: '12px'
              }}>
                {initialEvidence.map((ev, idx) => (
                  <div 
                    key={idx}
                    className="dossier-evidence-card"
                    style={{
                      border: '1px solid #cbd5e1',
                      borderRadius: '5px',
                      padding: '8px',
                      background: '#ffffff',
                      pageBreakInside: 'avoid'
                    }}
                  >
                    <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#475569', marginBottom: '4px', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Evidence Item #{idx + 1}: {ev.original_filename || 'Incident Photo'}</span>
                      <span>{ev.file_size ? `${Math.round(ev.file_size / 1024)} KB` : 'Verified Image'}</span>
                    </div>

                    <div className="dossier-img-box" style={{
                      height: '160px',
                      background: '#f1f5f9',
                      border: '1px solid #e2e8f0',
                      borderRadius: '4px',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '4px'
                    }}>
                      <img 
                        src={ev.secure_url || ev.optimized_url || ev.url} 
                        alt="Evidence" 
                        className="dossier-img"
                        style={{ maxWidth: '100%', maxHeight: '160px', objectFit: 'contain' }} 
                      />
                    </div>

                    <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
                      Asset ID: {ev.cloudinary_public_id || `ev-${ev.id || idx + 1}`} • Timestamp: {ev.created_at ? new Date(ev.created_at).toLocaleString() : 'Filing Time'}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: '10px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '5px', fontSize: '0.78rem', color: '#64748b', textAlign: 'center' }}>
                No initial photographic files attached to this complaint record.
              </div>
            )}
          </div>
          {/* Section 6: Resolution Verification & Ground Remediation Proof (For Resolved Tickets) */}
          {comp.status === 'Resolved' && (
            <div className="dossier-section" style={{ marginBottom: '10px', pageBreakInside: 'avoid' }}>
              <div className="dossier-section-title" style={{
                background: '#ecfdf5',
                borderLeft: '4px solid #10b981',
                padding: '4px 10px',
                fontWeight: 800,
                fontSize: '0.78rem',
                textTransform: 'uppercase',
                color: '#065f46',
                marginBottom: '6px'
              }}>
                6. FIELD REMEDIATION PROOF & COMPLETION AUDIT (BEFORE VS AFTER)
              </div>

              <div className="dossier-before-after-grid" style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '12px',
                marginBottom: '8px'
              }}>
                {/* Before Photo */}
                <div style={{ border: '1px solid #cbd5e1', borderRadius: '5px', padding: '8px', background: '#ffffff' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#dc2626', marginBottom: '4px' }}>
                    [BEFORE] Citizen Incident Evidence
                  </div>
                  <div className="dossier-img-box" style={{ height: '140px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {primaryBefore ? (
                      <img src={primaryBefore} alt="Before" className="dossier-img" style={{ maxWidth: '100%', maxHeight: '140px', objectFit: 'contain' }} />
                    ) : (
                      <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>No Before Photo</span>
                    )}
                  </div>
                </div>

                {/* After Photo */}
                <div style={{ border: '1px solid #cbd5e1', borderRadius: '5px', padding: '8px', background: '#ffffff' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#16a34a', marginBottom: '4px' }}>
                    [AFTER] Officer Ground Remediation Proof
                  </div>
                  <div className="dossier-img-box" style={{ height: '140px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {primaryAfter ? (
                      <img src={primaryAfter} alt="After" className="dossier-img" style={{ maxWidth: '100%', maxHeight: '140px', objectFit: 'contain' }} />
                    ) : (
                      <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>No After Photo</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Officer Remediation Statement */}
              <div style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '5px',
                padding: '8px 12px',
                fontSize: '0.8rem'
              }}>
                <div style={{ fontWeight: 800, color: '#166534', marginBottom: '2px' }}>
                  Field Officer Work Completion Statement:
                </div>
                <div style={{ color: '#14532d', marginBottom: '4px' }}>
                  {comp.resolution_notes || 'On-ground remediation successfully completed in accordance with West Bengal Municipal Standards.'}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#15803d' }}>
                  Resolved on: {comp.resolved_at ? new Date(comp.resolved_at).toLocaleString() : 'Recorded in Audit'} • Verified by: <strong>{comp.officer_name || 'Field Officer'}</strong>
                </div>
              </div>
            </div>
          )}

          {/* Section 7: Chronological Audit Trail & Case Timeline */}
          <div className="dossier-section" style={{ marginBottom: '10px', pageBreakInside: 'avoid' }}>
            <div className="dossier-section-title" style={{
              background: '#f1f5f9',
              borderLeft: '4px solid #0284c7',
              padding: '4px 10px',
              fontWeight: 800,
              fontSize: '0.78rem',
              textTransform: 'uppercase',
              color: '#0f172a',
              marginBottom: '6px'
            }}>
              7. OFFICIAL AUDIT TRAIL & STATUS PROGRESSION
            </div>

            <table className="dossier-table dossier-timeline-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.76rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1.5px solid #cbd5e1' }}>
                  <th style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #cbd5e1', width: '22%' }}>Timestamp</th>
                  <th style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #cbd5e1', width: '18%' }}>Status Action</th>
                  <th style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #cbd5e1' }}>Operational Notes & Directives</th>
                  <th style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #cbd5e1', width: '20%' }}>Recorded By</th>
                </tr>
              </thead>
              <tbody>
                {timeline.length > 0 ? (
                  timeline.map((item, idx) => (
                    <tr key={idx} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                      <td style={{ padding: '3px 6px', border: '1px solid #cbd5e1', fontSize: '0.72rem' }}>
                        {new Date(item.created_at || item.updated_at || Date.now()).toLocaleString()}
                      </td>
                      <td style={{ padding: '3px 6px', border: '1px solid #cbd5e1', fontWeight: 700 }}>
                        {item.status || item.action}
                      </td>
                      <td style={{ padding: '3px 6px', border: '1px solid #cbd5e1' }}>
                        {item.notes || item.comment || 'Status progression recorded'}
                      </td>
                      <td style={{ padding: '3px 6px', border: '1px solid #cbd5e1', color: '#475569' }}>
                        {item.officer_name || item.performed_by || 'Department Authority'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} style={{ padding: '6px', textAlign: 'center', color: '#94a3b8' }}>
                      Case logged and pending field officer processing.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Section 8: Officer Attestation & Verification Seal Box */}
          <div className="dossier-section" style={{
            border: '1.5px solid #0f172a',
            borderRadius: '5px',
            padding: '10px 14px',
            background: '#ffffff',
            pageBreakInside: 'avoid'
          }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', color: '#0f172a', marginBottom: '8px', textAlign: 'center', letterSpacing: '0.5px' }}>
              OFFICIAL ATTESTATION & FIELD VERIFICATION SIGNATURES
            </div>

            <div className="dossier-signatures-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '14px', alignItems: 'flex-end', paddingTop: '8px' }}>
              {/* Field Officer Signature */}
              <div style={{ textAlign: 'center' }}>
                <div style={{ borderBottom: '1px dashed #0f172a', marginBottom: '4px', height: '18px' }}></div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0f172a' }}>
                  {comp.officer_name || 'Assigned Field Officer'}
                </div>
                <div style={{ fontSize: '0.66rem', color: '#64748b' }}>
                  Field Inspector / Investigating Officer
                </div>
              </div>

              {/* Department Head Seal Box */}
              <div className="dossier-stamp-box" style={{
                border: '2px dashed #94a3b8',
                height: '55px',
                borderRadius: '5px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#64748b',
                fontSize: '0.68rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                textAlign: 'center',
                padding: '4px 8px'
              }}>
                [ {rawDept.toUpperCase()}<br />OFFICIAL STAMP & SEAL ]
              </div>

              {/* Supervising Authority Signature */}
              <div style={{ textAlign: 'center' }}>
                <div style={{ borderBottom: '1px dashed #0f172a', marginBottom: '4px', height: '18px' }}></div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0f172a' }}>
                  Executive Officer / Commissioner
                </div>
                <div style={{ fontSize: '0.66rem', color: '#64748b' }}>
                  Municipal Administrative Authority
                </div>
              </div>
            </div>

            <div style={{ marginTop: '10px', fontSize: '0.64rem', color: '#64748b', textAlign: 'center', borderTop: '1px solid #e2e8f0', paddingTop: '6px' }}>
              Notice: This document contains official government administrative records and verified photographic evidence. Tampering, unauthorized duplication, or disclosure outside authorized municipal jurisdiction is prohibited under the Public Records Act.
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

