const axios = require('axios');
const mlClient = require('./mlClient');

const CANONICAL_30_DEPARTMENTS = [
  'Police & Law Enforcement',
  'Cyber Crime',
  'Women & Child Safety',
  'Traffic & Road Safety',
  'Roads & Public Works',
  'Drainage & Sewerage',
  'Water Supply',
  'Solid Waste Management',
  'Street Lighting & Electrical',
  'Public Health & Sanitation',
  'Fire & Emergency Services',
  'Disaster Management',
  'Environment & Pollution',
  'Parks & Public Spaces',
  'Building & Municipal Engineering',
  'Land & Land Records',
  'Housing & Urban Development',
  'Electricity & Power',
  'Public Transport',
  'Railway-related Public Complaints',
  'Health & Hospitals',
  'Food & Public Distribution',
  'Consumer Affairs',
  'Education – Schools',
  'Higher Education',
  'Labour & Employment',
  'Agriculture',
  'Animal Resources',
  'Forest & Wildlife',
  'Public Grievance / General Administration'
];

class AIAssistantService {
  constructor() {
    this.defaultGroqModel = 'openai/gpt-oss-20b';
    this.defaultGeminiModel = process.env.GEMINI_VISION_MODEL || 'gemini-3.5-flash-lite';
    this.defaultOpenRouterModel = 'meta-llama/llama-3.3-70b-instruct';
    this.mlServiceUrl = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';
    this.providerCooldownUntil = new Map();
  }

  normalizeCanonicalDepartment(raw) {
    if (!raw || typeof raw !== 'string') return 'Public Grievance / General Administration';
    const trimmed = raw.trim();
    if (trimmed === 'Education - Schools') return 'Education – Schools';
    const exact = CANONICAL_30_DEPARTMENTS.find(d => d.toLowerCase() === trimmed.toLowerCase());
    if (exact) return exact;
    const lower = trimmed.toLowerCase();
    for (const d of CANONICAL_30_DEPARTMENTS) {
      if (lower.includes(d.toLowerCase()) || d.toLowerCase().includes(lower)) return d;
    }
    if (/wildlife|snake|monkey|elephant|forest|timber|poach/i.test(lower)) return 'Forest & Wildlife';
    if (/animal|stray dog|cattle|veterinary|rabies|cow|livestock/i.test(lower)) return 'Animal Resources';
    if (/police|theft|crime|assault|fir\b|murder|robbery|snatch|burglary/i.test(lower)) return 'Police & Law Enforcement';
    if (/cyber|upi|otp|phishing|scam|hack|banking fraud|apk/i.test(lower)) return 'Cyber Crime';
    if (/women|child|harass|stalk|domestic|eve teasing|molest/i.test(lower)) return 'Women & Child Safety';
    if (/traffic|accident|signal|highway|collision|zebra crossing|speeding/i.test(lower)) return 'Traffic & Road Safety';
    if (/road|pothole|asphalt|footpath|pavement|culvert|flyover/i.test(lower)) return 'Roads & Public Works';
    if (/drain|sewer|manhole|waterlog|gutter|nullah/i.test(lower)) return 'Drainage & Sewerage';
    if (/drinking water|water supply|tap water|water pipe|pipeline burst|turbid water|tanker/i.test(lower)) return 'Water Supply';
    if (/garbage|waste|trash|bin|dumping|rubbish|stench/i.test(lower)) return 'Solid Waste Management';
    if (/streetlight|street light|lamp|streetlamp|dark street/i.test(lower)) return 'Street Lighting & Electrical';
    if (/electric|power|transformer|voltage|wire|feeder|blackout/i.test(lower)) return 'Electricity & Power';
    if (/hospital|doctor|medical|clinic|ambulance|ward/i.test(lower)) return 'Health & Hospitals';
    if (/sanitation|mosquito|dengue|malaria|fogging|toilet|hygiene/i.test(lower)) return 'Public Health & Sanitation';
    if (/fire|blaze|flame|cylinder|arson/i.test(lower)) return 'Fire & Emergency Services';
    if (/flood|cyclone|disaster|storm|landslide|earthquake/i.test(lower)) return 'Disaster Management';
    if (/pollution|smoke|noise|effluent|emission|air quality|loudspeaker/i.test(lower)) return 'Environment & Pollution';
    if (/park|playground|swing|bench|garden/i.test(lower)) return 'Parks & Public Spaces';
    if (/building|illegal construction|crack in building|dilapidated|plan sanction/i.test(lower)) return 'Building & Municipal Engineering';
    if (/land|mutation|parcha|khatian|porcha|demarcation/i.test(lower)) return 'Land & Land Records';
    if (/housing|slum|urban development|allotment/i.test(lower)) return 'Housing & Urban Development';
    if (/railway|train|station|level crossing|track/i.test(lower)) return 'Railway-related Public Complaints';
    if (/bus|transport|auto|rickshaw|ferry|route/i.test(lower)) return 'Public Transport';
    if (/ration|pds|fair price|wheat|rice|kerosene|food distribution/i.test(lower)) return 'Food & Public Distribution';
    if (/consumer|overcharg|adulterat|defective product|mrp/i.test(lower)) return 'Consumer Affairs';
    if (/higher education|college|university|scholarship|hostel/i.test(lower)) return 'Higher Education';
    if (/school|teacher|midday meal|classroom|education/i.test(lower)) return 'Education – Schools';
    if (/labour|labor|wage|provident fund|pf\b|employment|worker/i.test(lower)) return 'Labour & Employment';
    if (/agricultur|crop|farmer|fertilizer|irrigation|seed/i.test(lower)) return 'Agriculture';
    return 'Public Grievance / General Administration';
  }

  /**
   * Resolve active API Key & Provider
   */
  resolveConfig(clientApiKey, clientProvider) {
    let provider = clientProvider;
    let apiKey = clientApiKey;

    if (!provider) {
      if (process.env.GEMINI_API_KEY) {
        provider = 'gemini';
        apiKey = process.env.GEMINI_API_KEY;
      } else if (process.env.OPENROUTER_API_KEY) {
        provider = 'openrouter';
        apiKey = process.env.OPENROUTER_API_KEY;
      } else {
        provider = 'groq';
        apiKey = process.env.GROQ_API_KEY || '';
      }
    } else if (!apiKey) {
      if (provider === 'gemini') apiKey = process.env.GEMINI_API_KEY || '';
      else if (provider === 'openrouter') apiKey = process.env.OPENROUTER_API_KEY || '';
      else apiKey = process.env.GROQ_API_KEY || '';
    }

    return { provider, apiKey };
  }

  /**
   * Stage 1: AI Incident Understanding & Clarification Formulation
   */
  async understandIncident(params) {
    const { issue = '', title = '', location = '', clientApiKey = '', clientProvider = '' } = params;
    const cleanIssue = (issue || '').trim();

    // 1. Fetch base understanding from ultra-fast local ML microservice (10ms)
    let mlUnderstanding = null;
    try {
      const mlRes = await axios.post(`${this.mlServiceUrl}/understand-incident`, {
        text: cleanIssue,
        title: title || ''
      }, { timeout: 1500 });
      if (mlRes.data && mlRes.data.structured_incident) {
        return {
          success: true,
          structured_incident: mlRes.data.structured_incident,
          is_vague: Boolean(mlRes.data.is_vague),
          clarification_questions: mlRes.data.clarification_questions || [],
          source: 'CivicPulse ML Incident Engine (Instant)'
        };
      }
    } catch (e) {
      // ML microservice fallback heuristic
    }

    // 2. If ML microservice was offline, check if LLM key is available
    const { provider, apiKey } = this.resolveConfig(clientApiKey, clientProvider);
    if (apiKey && cleanIssue) {
      try {
        const systemPrompt = `You are CivicPulse AI Complaint Understanding Assistant.
Your mission is to understand civic incidents deeply, extract structured facts, and identify if crucial operational details are missing.

CRITICAL INSTRUCTIONS:
1. STRICT FACTUAL ACCURACY: Populate fields ONLY when supported by citizen input. NEVER invent facts, names, dates, or places. Use null for unknown information.
2. VAGUE COMPLAINT POLICY:
   - If citizen entered a vague complaint (e.g. "The road is damaged", "Power cut", "Water problem", "Sewage leaking"):
     Set "is_vague": true.
     Ask up to 3 relevant, highly specific clarification questions (e.g. "Where is the damaged road located?", "Are there potholes, cracks, or a collapsed section?", "Is there an ongoing hazard for vehicles or pedestrians?").
   - If the complaint is ALREADY clear and detailed:
     Set "is_vague": false and leave "clarification_questions": []. Do NOT ask unnecessary questions.
3. Output MUST be ONLY valid JSON matching this schema:
{
  "incident_type": string or null,
  "incident_subtype": string or null,
  "incident_summary": string or null,
  "reported_location": string or null,
  "incident_date": string or null,
  "affected_people": string or null,
  "visible_damage": string or null,
  "immediate_danger": string or null,
  "requested_action": string or null,
  "missing_information": string[],
  "uncertainties": string[],
  "is_vague": boolean,
  "clarification_questions": string[]
}`;

        const userPrompt = `Analyze this citizen input:
Citizen input: "${cleanIssue}"
${location ? `Location provided: "${location}"` : 'Location: Not provided'}

Return the JSON object now.`;

        let raw = null;
        if (provider === 'gemini') {
          const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${this.defaultGeminiModel}:generateContent?key=${apiKey}`;
          const geminiRes = await axios.post(
            geminiUrl,
            {
              contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
            },
            { timeout: 6000 }
          );
          raw = geminiRes.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        } else {
          const endpoint = provider === 'openrouter'
            ? 'https://openrouter.ai/api/v1/chat/completions'
            : 'https://api.groq.com/openai/v1/chat/completions';

          const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          };
          if (provider === 'openrouter') {
            headers['HTTP-Referer'] = 'http://localhost:3000';
            headers['X-Title'] = 'CivicPulse AI Incident Understanding';
          }

          const resp = await axios.post(endpoint, {
            model: provider === 'openrouter' ? this.defaultOpenRouterModel : this.defaultGroqModel,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ],
            temperature: 0.2,
            max_tokens: 800,
            response_format: { type: 'json_object' }
          }, { headers, timeout: 4000 });

          raw = resp?.data?.choices?.[0]?.message?.content;
        }

        if (raw) {
          const cleanedJson = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
          const parsed = JSON.parse(cleanedJson);
          return {
            success: true,
            structured_incident: parsed,
            is_vague: Boolean(parsed.is_vague),
            clarification_questions: parsed.clarification_questions || [],
            source: provider === 'gemini' ? 'Gemini Deep Incident Understanding' : 'LLM Deep Incident Understanding'
          };
        }
      } catch (err) {
        console.warn('[AIAssistantService] Deep LLM incident understanding failed, using ML service output:', err.message);
      }
    }

    const words = cleanIssue.split(/\s+/).filter(Boolean);
    const isVague = words.length < 8;
    return {
      success: true,
      structured_incident: mlUnderstanding?.structured_incident || {
        incident_type: 'Civic Service Issue',
        incident_summary: cleanIssue.slice(0, 100),
        is_vague: isVague,
        clarification_questions: isVague ? [
          'Where exactly is the incident located (street, landmark, or district)?',
          'What specific damage or issue is visible?',
          'Is there an immediate safety danger to vehicles or pedestrians?'
        ] : []
      },
      is_vague: mlUnderstanding ? Boolean(mlUnderstanding.is_vague) : isVague,
      clarification_questions: mlUnderstanding?.clarification_questions || (isVague ? [
        'Where exactly is the incident located (street, landmark, or district)?',
        'What specific damage or issue is visible?',
        'Is there an immediate safety danger to vehicles or pedestrians?'
      ] : []),
      source: 'CivicPulse ML Incident Engine (Fallback)'
    };
  }

  /**
   * Stage 1: Generate Professional Factual Complaint Description (Without Hallucinations)
   */
  async draftComplaint(params) {
    const {
      issue = '',
      location = '',
      isHazardous = 'No',
      hazardDetails = '',
      affectedEstimate = 50,
      locationType = 'Residential',
      clarificationAnswers = {},
      clientApiKey = '',
      clientProvider = ''
    } = params;

    const { provider, apiKey } = this.resolveConfig(clientApiKey, clientProvider);

    const systemPrompt = `You are CivicPulse AI Complaint Drafting Assistant for public administration.
Your role is to help citizens formulate a clear, professional, factual, and editable complaint description based strictly on the citizen's actual words.

STRICT GROUNDING & ZERO-HALLUCINATION RULES:
1. NEVER INVENT FACTS:
   - Do NOT invent or assume any location, street, landmark, or district unless explicitly provided by the citizen.
   - Do NOT invent dates, times, financial amounts, transaction IDs, or names.
   - Do NOT invent causes, negligence, or claims of official verification.
   - Do NOT claim that authorities have already inspected or verified the site.
2. DOMAIN-SPECIFIC FORMULATION:
   - For Cyber Crime / Financial Fraud (e.g. UPI fraud, banking scam, phishing):
     Frame it clearly as a financial cybercrime grievance. If details are minimal, state what is reported without filler:
     Example for "UPI fraud":
     "I am reporting a suspected fraudulent UPI transaction. Kindly guide me through the appropriate cybercrime reporting process and review transaction logs upon submission."
     Example for "I sent ₹5,000 through UPI but the transaction was fraudulent":
     "I am reporting a suspected UPI-related financial fraud involving a transaction of ₹5,000. Kindly review the complaint and guide me through the appropriate cybercrime reporting process."
   - For Road Traffic Accidents & Collisions (e.g. accident on NH12, highway collision, car crash):
     Department MUST be 'Traffic & Road Safety'. Subcategory MUST be 'Road Traffic Accident / Vehicular Collision'.
     Focus on immediate traffic safety, lane clearance, and emergency dispatch.
   - For Physical Civic Issues (e.g. potholes, broken swing, blocked drain, water leak):
     Focus on the visible physical defect and public safety condition.
3. FORBIDDEN BOILERPLATE:
   - NEVER generate generic phrases such as:
     "A civic problem has been reported regarding..."
     "The issue is causing persistent inconvenience and potential disruption to local residents."
     "The concerned authority is requested to inspect the reported site, verify the ground reality..."
   - Write natural, professional, direct administrative prose.

Respond ONLY with valid JSON:
{
  "title": "A concise, specific title (e.g. 'Suspected Fraudulent UPI Transaction')",
  "description": "The concise, professional, factual complaint description",
  "department": "Appropriate 30-department name (e.g. 'Cyber Crime', 'Roads & Public Works', 'Parks & Public Spaces')",
  "subcategory": "Appropriate subcategory name"
}`;

    let clarificationContext = '';
    if (clarificationAnswers && Object.keys(clarificationAnswers).length > 0) {
      clarificationContext = '\nCitizen Clarifications:\n' +
        Object.entries(clarificationAnswers)
          .filter(([_, ans]) => ans && ans.trim())
          .map(([q, ans]) => `  ${q}: ${ans.trim()}`)
          .join('\n');
    }

    const userPrompt = `Citizen Input: "${issue}"
${location ? `Location: "${location}"` : 'Location: Not specified (do NOT invent any place name)'}
Life Safety Hazard: ${isHazardous} ${hazardDetails ? `(${hazardDetails})` : ''}
${clarificationContext}

Produce the JSON object now.`;

    if (apiKey) {
      let parsed = null;
      let usedSource = 'CivicPulse Grounded Synthesis Engine';
      let usedModel = 'Built-in Contextual NLP';

      try {
        if (provider === 'gemini') {
          const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${this.defaultGeminiModel}:generateContent?key=${apiKey}`;
          const geminiRes = await axios.post(
            geminiUrl,
            {
              contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
            },
            { timeout: 8000 }
          );

          const geminiText = geminiRes.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (geminiText) {
            const cleanJson = geminiText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
            parsed = JSON.parse(cleanJson);
            usedSource = 'CivicPulse Gemini Intelligence';
            usedModel = this.defaultGeminiModel;
          }
        } else {
          const endpoint = provider === 'openrouter'
            ? 'https://openrouter.ai/api/v1/chat/completions'
            : 'https://api.groq.com/openai/v1/chat/completions';

          const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          };
          if (provider === 'openrouter') {
            headers['HTTP-Referer'] = 'http://localhost:3000';
            headers['X-Title'] = 'CivicPulse AI Complaint Assistant';
          }

          const modelsToTry = provider === 'openrouter'
            ? [params.model || this.defaultOpenRouterModel]
            : [params.model, 'openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b'].filter(Boolean);

          for (const m of modelsToTry) {
            try {
              usedModel = m;
              const response = await axios.post(
                endpoint,
                {
                  model: m,
                  messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                  ],
                  temperature: 0.2,
                  max_tokens: 1024,
                  response_format: { type: 'json_object' }
                },
                { headers, timeout: 5000 }
              );
              const content = response?.data?.choices?.[0]?.message?.content;
              if (content) {
                const cleanJson = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
                parsed = JSON.parse(cleanJson);
                usedSource = provider === 'openrouter' ? 'OpenRouter LLM' : `Groq AI (${m.replace('openai/', '')})`;
                break;
              }
            } catch (modelErr) {
              if (modelErr.response && (modelErr.response.status === 404 || modelErr.response.status === 401)) {
                continue;
              }
            }
          }
        }
      } catch (err) {
        console.warn('[AIAssistantService] Real LLM request failed, falling back to grounded NLP:', err.message);
      }

      if (parsed && (parsed.description || parsed.formal_description)) {
        const draftDesc = parsed.description || parsed.formal_description;
        const mlTriage = await mlClient.predictAll({
          text: `${parsed.title || ''} ${draftDesc}`,
          location_type: locationType || 'Residential',
          affected_count: Number(affectedEstimate) || 50,
          is_emergency: isHazardous === 'Yes'
        }).catch(() => null);

        const mlDept = mlTriage?.summary?.primaryDepartment || mlTriage?.category_prediction?.category;
        const resolvedDept = (mlDept && mlDept !== 'CLASSIFICATION_UNCERTAIN')
          ? mlDept
          : (parsed.department || 'Public Grievance / General Administration');
        const resolvedSubcat = mlTriage?.summary?.subcategory || parsed.subcategory || 'General';
        const isCritical = isHazardous === 'Yes' || Boolean(mlTriage?.summary?.is_emergency) || mlTriage?.priority_prediction?.priority === 'CRITICAL';
        const resolvedPriority = isCritical ? 'CRITICAL' : (mlTriage?.priority_prediction?.priority || parsed.priority || 'MEDIUM');

        return {
          success: true,
          source: usedSource,
          model: usedModel,
          title: parsed.title,
          description: draftDesc,
          department: resolvedDept,
          subcategory: resolvedSubcat,
          priority: resolvedPriority,
          sla_hours: mlTriage?.priority_prediction?.sla_hours || (isCritical ? 24 : 72),
          is_emergency: isCritical,
          original_input: issue
        };
      }
    }

    const fallbackDraft = this.generateSmartFallback({
      issue,
      location,
      isHazardous,
      hazardDetails,
      affectedEstimate,
      locationType,
      clarificationAnswers
    });
    const mlTriage = await mlClient.predictAll({
      text: `${fallbackDraft.title || ''} ${fallbackDraft.description || issue}`,
      location_type: locationType || 'Residential',
      affected_count: Number(affectedEstimate) || 50,
      is_emergency: isHazardous === 'Yes'
    }).catch(() => null);
    if (mlTriage?.summary?.primaryDepartment && mlTriage.summary.primaryDepartment !== 'CLASSIFICATION_UNCERTAIN') {
      fallbackDraft.department = mlTriage.summary.primaryDepartment;
      fallbackDraft.subcategory = mlTriage.summary.subcategory || fallbackDraft.subcategory;
    }
    if (mlTriage?.priority_prediction?.priority) {
      fallbackDraft.priority = mlTriage.priority_prediction.priority;
      fallbackDraft.is_emergency = fallbackDraft.is_emergency || mlTriage.priority_prediction.priority === 'CRITICAL';
    }
    return fallbackDraft;
  }

  generateSmartFallback(opts) {
    const { issue = '', location = '', isHazardous = 'No', hazardDetails = '', clarificationAnswers = {} } = opts;
    const cleanIssue = issue.trim();
    const issueLower = cleanIssue.toLowerCase();

    let dept = 'Public Grievance / General Admin';
    let subcat = 'General Civic Issue';
    let title = `Civic Grievance: ${cleanIssue.slice(0, 50)}`;
    let desc = '';

    // Grounded domain-specific synthesis without generic filler sentences
    if (/\b(accident|collision|crash|pileup|overturned|hit and run|rash driving|speeding truck|nh\s*\d+|nh12|nh34|nh6|national highway|highway accident)\b/i.test(cleanIssue)) {
      dept = 'Traffic & Road Safety';
      subcat = 'Road Traffic Accident / Vehicular Collision';
      title = `Urgent Road Accident / Traffic Emergency: ${cleanIssue.slice(0, 50)}`;
      desc = `An urgent road accident / traffic collision incident has been reported: ${cleanIssue}${location ? ' located at ' + location : ''}. Immediate traffic police dispatch, emergency clearance, and medical assistance coordination required.`;
    } else if (/\b(upi|cyber|phishing|otp|scam|fraud|hacked|banking fraud|transaction|debit card|credit card)\b/i.test(cleanIssue)) {
      dept = 'Cyber Crime';
      subcat = 'UPI / Digital Payment Fraud';
      title = `Suspected Financial / Cyber Fraud: ${cleanIssue.slice(0, 50)}`;
      desc = `I am reporting a suspected fraudulent transaction / cybercrime incident involving: ${cleanIssue}. Kindly review the complaint, record the incident details, and guide me on the formal cybercrime verification process.`;
    } else if (/\b(pothole|crater|damaged road|road broken|asphalt)\b/i.test(cleanIssue)) {
      dept = 'Roads & Public Works';
      subcat = 'Pothole / Surface Crater';
      title = `Road Surface Damage: ${cleanIssue.slice(0, 50)}`;
      desc = `A road surface defect / pothole has been reported regarding: ${cleanIssue}${location ? ' located at ' + location : ''}. Kindly arrange a physical inspection and necessary asphalt repair.`;
    } else if (/\b(swing|park|playground|bench)\b/i.test(cleanIssue)) {
      dept = 'Parks & Public Spaces';
      subcat = 'Damaged Children Swings / Play Equipment';
      title = `Damaged Park / Playground Equipment: ${cleanIssue.slice(0, 50)}`;
      desc = `Deteriorated or damaged public playground equipment has been reported: ${cleanIssue}${location ? ' at ' + location : ''}. Kindly arrange safety inspection and necessary structural repairs.`;
    } else if (/\b(fire|blaze|cylinder explosion|gas leak)\b/i.test(cleanIssue)) {
      dept = 'Fire & Emergency Services';
      subcat = 'Residential Structure Fire';
      title = `Emergency Fire Hazard: ${cleanIssue.slice(0, 50)}`;
      desc = `An urgent fire / smoke emergency has been reported: ${cleanIssue}${location ? ' at ' + location : ''}. Immediate dispatch and safety cordon required.`;
    } else if (/\b(drain|sewer|manhole|waterlogging)\b/i.test(cleanIssue)) {
      dept = 'Drainage & Sewerage';
      subcat = 'Blocked / Clogged Drain';
      title = `Drainage / Sewerage Issue: ${cleanIssue.slice(0, 50)}`;
      desc = `A drainage blockage / sewage overflow condition is reported: ${cleanIssue}${location ? ' at ' + location : ''}. Remedial desilting and maintenance requested.`;
    } else if (/\b(water|tap|drinking water|pipeline)\b/i.test(cleanIssue)) {
      dept = 'Water Supply';
      subcat = 'Contaminated / Muddy Drinking Water';
      title = `Water Supply Grievance: ${cleanIssue.slice(0, 50)}`;
      desc = `A drinking water supply condition has been reported: ${cleanIssue}${location ? ' at ' + location : ''}. Water quality sampling and supply restoration requested.`;
    } else {
      desc = `A grievance has been submitted regarding: ${cleanIssue}${location ? ' at ' + location : ''}. Kindly review the reported issue and assign the relevant field unit for verification.`;
    }

    if (isHazardous === 'Yes' || hazardDetails) {
      desc += ` Active safety hazard noted: ${hazardDetails || 'immediate hazard present'}.`;
    }

    const isAccidentEmergency = dept === 'Traffic & Road Safety' && /\b(accident|collision|crash|pileup|overturned|nh\s*\d+|national highway|highway)\b/i.test(cleanIssue);
    const isFireEmergency = dept === 'Fire & Emergency Services';
    const isCritical = isHazardous === 'Yes' || isAccidentEmergency || isFireEmergency;

    return {
      success: true,
      source: 'CivicPulse Grounded Synthesis Engine',
      model: 'Built-in Contextual NLP',
      title,
      description: desc,
      department: dept,
      subcategory: subcat,
      priority: isCritical ? 'CRITICAL' : 'HIGH',
      is_emergency: isCritical,
      original_input: cleanIssue
    };
  }

  /**
   * Stage 2 AI Classification, Priority Assessment & Justification Engine
   * Handles untrained/novel complaints, ambiguous phrasing, and provides explicit justification
   * for both Department routing and Priority/SLA determination via Gemini + Groq failover.
   */
  async classifyAndJustifyWithAI(params) {
    const {
      text = '',
      title = '',
      location_type = 'Residential',
      severity = 'Medium',
      affected_count = 50,
      ward = '',
      is_emergency = false,
      mlCategory = null,
      mlSubcategory = null,
      mlPriority = null,
      mlConfidence = null
    } = params || {};

    const cleanText = `${title ? title + ' — ' : ''}${text}`.trim();
    if (cleanText.length < 6) return null;

    const systemPrompt = `You are the CivicPulse AI Civic Triage, Department Classification & Priority Reasoning Engine.
Your task:
1. Analyze the citizen complaint and classify it into EXACTLY ONE canonical department from the 30 official West Bengal civic departments listed below — even if the phrasing is informal, unusual, or outside fixed keyword templates.
2. Assign an accurate operational Priority ("LOW", "MEDIUM", "HIGH", or "CRITICAL") strictly following civic triage safety standards:
   - CRITICAL (24h SLA): Immediate life-safety hazard, active fire/explosion, live/sparking electrical wire, highway crash/serious accident, ongoing violent assault, missing child/elderly person, open manhole near school/children.
   - HIGH (48h SLA): Major public health/contamination risk, physical theft/robbery/snatching, women safety harassment, financial cyber fraud loss, hazardous arterial pothole, doctor absent in hospital emergency ward, severe flooding/building crack.
   - MEDIUM (72h SLA): Standard ongoing civic disruption without immediate physical danger (multi-day garbage accumulation, regular water outage, broken park bench, streetlight cluster out, administrative service delay).
   - LOW (120h-168h SLA): Minor localized inconvenience, single occurrence (missed pickup once, single bulb out with no safety danger, minor surface crack, explicitly stated "no danger/threat").
3. Provide clear, concise factual JUSTIFICATIONS for both Department selection and Priority level.

CANONICAL 30 DEPARTMENTS (choose exact string):
${CANONICAL_30_DEPARTMENTS.map((d, i) => `${i + 1}. "${d}"`).join('\n')}

Respond strictly with valid JSON matching:
{
  "department": "<exact canonical department name>",
  "subcategory": "<specific concise civic subcategory>",
  "secondary_departments": ["<optional 0-2 supporting canonical departments>"],
  "department_confidence": <float 0.72 to 0.99>,
  "priority": "<LOW | MEDIUM | HIGH | CRITICAL>",
  "priority_confidence": <float 0.75 to 0.99>,
  "is_emergency": <boolean>,
  "incident_type": "<2-5 word incident type>",
  "department_justification": "<1-2 concise sentences explaining why this complaint falls under this department>",
  "priority_justification": "<1-2 concise sentences explaining why this priority and SLA apply given hazard, sensitivity, and impact>",
  "risk_factors": ["<1-4 concise factual risk/impact bullets>"],
  "possible_causes": ["<1-2 realistic probable causes>"],
  "recommended_actions": ["<1-3 actionable official field steps>"]
}`;

    const userPrompt = `Complaint Text: "${cleanText}"
Context:
- Zone / Location Sensitivity: ${location_type || 'Residential'}
- Ward / Area: ${ward || 'Not specified'}
- Estimated Citizens Affected: ${affected_count || 50}
- Reported Severity Hint: ${severity || 'Medium'}
- Manual Emergency Flag: ${Boolean(is_emergency)}
${mlCategory ? `- Preliminary ML Model Output: Department="${mlCategory}" (conf=${mlConfidence ?? 'N/A'}), Subcategory="${mlSubcategory || 'N/A'}", Priority="${mlPriority || 'N/A'}"` : '- Preliminary ML Output: Not confident / untrained phrasing'}

Evaluate carefully and return the JSON object.`;

    const now = Date.now();
    const tryProviders = [];
    if (process.env.GEMINI_API_KEY) {
      const fastGeminiModel = 'gemini-3.1-flash-lite';
      tryProviders.push({
        provider: 'gemini',
        cooldownKey: `gemini:${this.defaultGeminiModel}`,
        modelId: this.defaultGeminiModel,
        apiKey: process.env.GEMINI_API_KEY
      });
      if (this.defaultGeminiModel !== fastGeminiModel) {
        tryProviders.push({
          provider: 'gemini',
          cooldownKey: `gemini:${fastGeminiModel}`,
          modelId: fastGeminiModel,
          apiKey: process.env.GEMINI_API_KEY
        });
      }
    }
    if (process.env.GROQ_API_KEY) {
      tryProviders.push({
        provider: 'groq',
        cooldownKey: 'groq',
        modelId: this.defaultGroqModel,
        apiKey: process.env.GROQ_API_KEY
      });
    }
    if (process.env.OPENROUTER_API_KEY) {
      tryProviders.push({
        provider: 'openrouter',
        cooldownKey: 'openrouter',
        modelId: this.defaultOpenRouterModel,
        apiKey: process.env.OPENROUTER_API_KEY
      });
    }

    const healthyProviders = tryProviders.filter(
      cfg => (this.providerCooldownUntil.get(cfg.cooldownKey) || 0) <= now
    );
    const activeProviders = healthyProviders.length > 0 ? healthyProviders : tryProviders;
    if (activeProviders.length === 0) return null;

    const controllers = new Map();
    let winnerResolved = false;

    const invokeProvider = async (cfg) => {
      const controller = new AbortController();
      controllers.set(cfg.cooldownKey, controller);
      try {
        let raw = null;
        let engineLabel = '';

        if (cfg.provider === 'gemini') {
          const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.modelId}:generateContent?key=${cfg.apiKey}`;
          const resp = await axios.post(
            geminiUrl,
            {
              contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
            },
            { timeout: 10000, signal: controller.signal }
          );
          raw = resp.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          engineLabel = `Gemini (${cfg.modelId})`;
        } else {
          const endpoint = cfg.provider === 'openrouter'
            ? 'https://openrouter.ai/api/v1/chat/completions'
            : 'https://api.groq.com/openai/v1/chat/completions';
          const modelId = cfg.modelId;
          const resp = await axios.post(
            endpoint,
            {
              model: modelId,
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt }
              ],
              temperature: 0.1,
              max_tokens: 1800,
              response_format: { type: 'json_object' }
            },
            {
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${cfg.apiKey}`
              },
              timeout: 9000,
              signal: controller.signal
            }
          );
          raw = resp.data?.choices?.[0]?.message?.content;
          engineLabel = cfg.provider === 'openrouter' ? `OpenRouter (${modelId})` : `Groq (${modelId})`;
        }

        if (!raw) throw new Error('Empty LLM response');
        const cleanJson = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
        const match = cleanJson.match(/\{[\s\S]*\}/);
        const parsed = JSON.parse(match ? match[0] : cleanJson);
        if (!parsed || !parsed.department) throw new Error('Missing department field');

        const normDept = this.normalizeCanonicalDepartment(parsed.department);
        const rawPrio = String(parsed.priority || 'MEDIUM').toUpperCase();
        const normPrio = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(rawPrio) ? rawPrio : 'MEDIUM';
        const normSecondary = Array.isArray(parsed.secondary_departments)
          ? parsed.secondary_departments
              .map(d => this.normalizeCanonicalDepartment(d))
              .filter(d => d && d !== normDept && d !== 'Public Grievance / General Administration')
              .slice(0, 2)
          : [];

        winnerResolved = true;
        for (const [k, ctrl] of controllers.entries()) {
          if (k !== cfg.cooldownKey) {
            try { ctrl.abort(); } catch (_) {}
          }
        }

        return {
          department: normDept,
          subcategory: parsed.subcategory || 'General Issue',
          secondary_departments: normSecondary,
          department_confidence: Math.min(0.99, Math.max(0.75, Number(parsed.department_confidence) || 0.91)),
          priority: normPrio,
          priority_confidence: Math.min(0.99, Math.max(0.75, Number(parsed.priority_confidence) || 0.90)),
          is_emergency: Boolean(parsed.is_emergency || normPrio === 'CRITICAL'),
          incident_type: parsed.incident_type || 'Civic Incident',
          department_justification: parsed.department_justification || `Routed to ${normDept} based on AI contextual analysis.`,
          priority_justification: parsed.priority_justification || `Priority evaluated as ${normPrio} based on safety risk and citizen impact.`,
          risk_factors: Array.isArray(parsed.risk_factors) && parsed.risk_factors.length > 0 ? parsed.risk_factors : [`AI Assessed Priority: ${normPrio}`],
          possible_causes: Array.isArray(parsed.possible_causes) && parsed.possible_causes.length > 0 ? parsed.possible_causes : [],
          recommended_actions: Array.isArray(parsed.recommended_actions) && parsed.recommended_actions.length > 0 ? parsed.recommended_actions : [],
          engine: engineLabel
        };
      } catch (err) {
        if (winnerResolved || err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
          throw err;
        }
        const statusCode = err.response?.status;
        if (statusCode === 401 || statusCode === 403 || statusCode === 404) {
          this.providerCooldownUntil.set(cfg.cooldownKey, Date.now() + 2 * 60 * 1000);
        } else if (statusCode === 429 || /timeout/i.test(String(err.message || ''))) {
          this.providerCooldownUntil.set(cfg.cooldownKey, Date.now() + 10000);
        }
        console.warn(`[AIAssistantService] ${cfg.cooldownKey} classifier failed:`, err.message);
        throw err;
      }
    };

    try {
      return await Promise.any(activeProviders.map(invokeProvider));
    } catch (_) {
      return null;
    }
  }
}

module.exports = new AIAssistantService();
