const TOKEN_KEY = 'campusbridge_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (Array.isArray(data?.detail)) {
        message = data.detail.map((d) => d?.msg || String(d)).join('; ');
      } else if (typeof data?.detail === 'string' && data.detail) {
        message = data.detail;
      }
    } catch {
      // ignore json parse errors
    }
    throw new Error(message);
  }
  return res.json();
}

export const api = {
  // Auth
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  demoLogin: (role) =>
    request('/api/auth/demo-login', { method: 'POST', body: JSON.stringify({ role }) }),
  register: (payload) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),
  demoAccounts: () => request('/api/auth/demo-accounts'),

  // Queries & Routing
  getCategories: () => request('/api/queries/categories'),
  createQuery: (payload) =>
    request('/api/queries', { method: 'POST', body: JSON.stringify(payload) }),
  getMyQueries: () => request('/api/queries/mine'),
  getStaffInbox: (statusFilter = 'all', priorityFilter = 'all') =>
    request(`/api/queries/inbox?status_filter=${statusFilter}&priority_filter=${priorityFilter}`),
  updateQueryStatus: (id, payload) =>
    request(`/api/queries/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),
  addQueryResponse: (id, payload) =>
    request(`/api/queries/${id}/responses`, { method: 'POST', body: JSON.stringify(payload) }),
  revealIdentity: (id) =>
    request(`/api/queries/${id}/reveal-identity`, { method: 'POST' }),
  runEscalationCheck: () =>
    request('/api/queries/run-escalation-check', { method: 'POST' }),
  simulateTicketOverdue: (id) =>
    request(`/api/queries/${id}/simulate-overdue`, { method: 'POST' }),
  getEligibleAssignees: (id) =>
    request(`/api/queries/eligible-assignees/${id}`),
  changeQueryRoute: (id, payload) =>
    request(`/api/queries/${id}/route`, { method: 'PATCH', body: JSON.stringify(payload) }),
  submitCheckIn: (id, payload) =>
    request(`/api/queries/${id}/checkin`, { method: 'POST', body: JSON.stringify(payload) }),
  fastForwardCheckIn: (id) =>
    request(`/api/queries/${id}/fast-forward-checkin`, { method: 'POST' }),
  transferQuery: (id, payload) =>
    request(`/api/queries/${id}/transfer`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // AI Assistant & Track 01 Triage v2
  assistantChat: (message, branch, year) =>
    request('/api/assistant/chat', {
      method: 'POST',
      body: JSON.stringify({ message, branch, year }),
    }),
  triageV2: (payload) =>
    request('/api/assistant/triage-v2', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSupportMap: () => request('/api/support-map'),
  getSupportMapStats: () => request('/api/support-map/stats'),
  getTriageLabResults: () => request('/api/triage-lab/results'),
  runTriageLab: () => request('/api/triage-lab/run', { method: 'POST' }),
  screenHelperNote: (text) =>
    request('/api/helper/screen', { method: 'POST', body: JSON.stringify({ text }) }),
  knowledgeDocs: () => request('/api/assistant/knowledge'),

  // Academic Resources & Material Requests
  getResources: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'ALL') {
        qs.set(k, v);
      }
    });
    return request(`/api/resources?${qs.toString()}`);
  },
  recordDownload: (id) => request(`/api/resources/${id}/download`, { method: 'POST' }),
  createResource: (payload) =>
    request('/api/resources', { method: 'POST', body: JSON.stringify(payload) }),
  updateResource: (id, payload) =>
    request(`/api/resources/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteResource: (id) =>
    request(`/api/resources/${id}`, { method: 'DELETE' }),
  getMaterialRequests: () => request('/api/resources/requests'),
  createMaterialRequest: (payload) =>
    request('/api/resources/requests', { method: 'POST', body: JSON.stringify(payload) }),
  toggleNeedToo: (id) =>
    request(`/api/resources/requests/${id}/need-too`, { method: 'POST' }),
  fulfillMaterialRequest: (id, payload) =>
    request(`/api/resources/requests/${id}/fulfill`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Ask Seniors Community
  getPosts: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'ALL' && v !== false) {
        qs.set(k, v);
      }
    });
    return request(`/api/community/posts?${qs.toString()}`);
  },
  createPost: (payload) =>
    request('/api/community/posts', { method: 'POST', body: JSON.stringify(payload) }),
  addComment: (postId, payload) =>
    request(`/api/community/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleVote: (targetType, targetId) =>
    request(`/api/community/vote/${targetType}/${targetId}`, { method: 'POST' }),
  promoteFaq: (postId) =>
    request(`/api/community/posts/${postId}/promote-faq`, { method: 'POST' }),
  reportPost: (postId, reason) =>
    request(`/api/community/posts/${postId}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  getMentors: () => request('/api/community/mentors'),

  // Wellbeing & Medical
  getWellbeingInfo: () => request('/api/wellbeing/info'),
  getWellbeingSlots: (serviceType = 'all') =>
    request(`/api/wellbeing/slots?service_type=${serviceType}`),
  bookSlot: (slotId, payload) =>
    request(`/api/wellbeing/slots/${slotId}/book`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSlotStatus: (slotId, payload) =>
    request(`/api/wellbeing/slots/${slotId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  submitSlotFeedback: (slotId, payload) =>
    request(`/api/wellbeing/slots/${slotId}/feedback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCounsellorCaseload: () => request('/api/wellbeing/counsellor/caseload'),
  createCounsellingSession: (payload) =>
    request('/api/wellbeing/counsellor/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  addCounsellingSlot: (payload) =>
    request('/api/wellbeing/counsellor/slots', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCounsellorInsights: () => request('/api/wellbeing/counsellor/insights'),

  // Campus Map & Cabins
  getLocations: (q = '') =>
    request(`/api/campus/locations${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  getCabins: (q = '', department = 'ALL') => {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (department && department !== 'ALL') qs.set('department', department);
    return request(`/api/campus/cabins?${qs.toString()}`);
  },
  getOfficeChecklists: (officeCode = 'ALL', categorySlug = 'ALL', q = '') => {
    const qs = new URLSearchParams();
    if (officeCode && officeCode !== 'ALL') qs.set('office_code', officeCode);
    if (categorySlug && categorySlug !== 'ALL') qs.set('category_slug', categorySlug);
    if (q) qs.set('q', q);
    return request(`/api/campus/checklists?${qs.toString()}`);
  },
  createOfficeChecklist: (payload) =>
    request('/api/campus/checklists', { method: 'POST', body: JSON.stringify(payload) }),
  updateOfficeChecklist: (id, payload) =>
    request(`/api/campus/checklists/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteOfficeChecklist: (id) =>
    request(`/api/campus/checklists/${id}`, { method: 'DELETE' }),

  // Events
  getEvents: (eventType = 'ALL') =>
    request(`/api/events?event_type=${encodeURIComponent(eventType)}`),
  createEvent: (payload) =>
    request('/api/events', { method: 'POST', body: JSON.stringify(payload) }),
  updateEventStatus: (eventId, isRegistrationOpen) =>
    request(`/api/events/${eventId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ is_registration_open: isRegistrationOpen }),
    }),
  toggleEventRegister: (eventId) =>
    request(`/api/events/${eventId}/register`, { method: 'POST' }),

  // Feedback & Anonymous Experiences
  submitQueryFeedback: (queryId, payload) =>
    request(`/api/feedback/queries/${queryId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getExperiences: () => request('/api/feedback/experiences'),
  getAllExperiences: () => request('/api/feedback/experiences/all'),
  moderateExperience: (id, isApproved) =>
    request(`/api/feedback/experiences/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_approved: isApproved }),
    }),

  // Notifications
  getNotifications: () => request('/api/notifications'),
  markNotificationRead: (id) => request(`/api/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => request('/api/notifications/read-all', { method: 'POST' }),

  // Admin Analytics
  getAnalytics: () => request('/api/admin/analytics'),

  // Accounts & Fees Circulars + Alerts
  getFeeCirculars: () => request('/api/accounts/circulars'),
  createFeeCircular: (payload) =>
    request('/api/accounts/circulars', { method: 'POST', body: JSON.stringify(payload) }),
  updateFeeCircular: (id, payload) =>
    request(`/api/accounts/circulars/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteFeeCircular: (id) =>
    request(`/api/accounts/circulars/${id}`, { method: 'DELETE' }),
  sendFeeAlert: (payload) =>
    request('/api/accounts/notify-students', { method: 'POST', body: JSON.stringify(payload) }),
  getFeeBroadcasts: () => request('/api/accounts/broadcasts'),

  // Helper Flow ("I'm worried about someone else")
  getHelperGuidance: (lang = 'en') =>
    request(`/api/helper/guidance?lang=${encodeURIComponent(lang)}`),
  submitHelperConsult: (payload) =>
    request('/api/helper/consult', { method: 'POST', body: JSON.stringify(payload) }),
  triggerHelperRemind: () => request('/api/helper/remind', { method: 'POST' }),

  // Student Support Navigator
  getNavigatorInfo: (simulateOffline = false) =>
    request(`/api/navigator/info?simulate_offline=${simulateOffline ? 'true' : 'false'}`),
  createNavigatorRequest: (payload) =>
    request('/api/navigator/requests', { method: 'POST', body: JSON.stringify(payload) }),
  routeNavigatorToService: (queryId, payload) =>
    request(`/api/navigator/requests/${queryId}/route-to-service`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
