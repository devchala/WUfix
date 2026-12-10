/**
 * Demo-only seed data. Replace with API responses when the PHP endpoints are available.
 * Dates are ISO-8601 strings; people are referenced by id (reporter_id, technician_id, recipient_id).
 */

/** Small inline "photo" so the image gallery has something to show on first launch. */
const samplePhoto = (label, from, to) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
    <rect width="640" height="420" fill="url(#g)"/>
    <circle cx="520" cy="90" r="120" fill="#fff" opacity=".08"/>
    <text x="320" y="200" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="700" fill="#fff">${label}</text>
    <text x="320" y="238" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#fff" opacity=".8">Sample photo (demo data)</text>
  </svg>`;
  return { name: `${label.toLowerCase().replace(/\s+/g, "-")}.svg`, type: "image/svg+xml", size: svg.length, url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` };
};

/* Passwords are NOT stored here: see data/demo-accounts.js (hashed when the mock database starts). */
export const demoUsers = [
  { user_id: 1, first_name: "Mekdes", middle_name: "", last_name: "Bekele", full_name: "Mekdes Bekele", email: "mekdes@gmail.com", role: "Student", account_status: "Approved", student_id: "WU1021001", department: "Computer Science", year_of_study: 3, created_at: "2026-11-20T08:00:00" },
  { user_id: 2, full_name: "Abebe Tadesse", email: "abebe@gmail.com", role: "Administrator", account_status: "Approved", created_at: "2026-11-01T08:00:00" },
  { user_id: 3, full_name: "Samuel Gemechu", email: "samuel@gmail.com", role: "Technician", account_status: "Approved", created_at: "2026-11-02T08:00:00", created_by: 2 },
  { user_id: 4, full_name: "Hana Worku", email: "hana@gmail.com", role: "Management", account_status: "Approved", created_at: "2026-11-01T09:00:00" },
  { user_id: 5, first_name: "Dawit", middle_name: "", last_name: "Kassa", full_name: "Dawit Kassa", email: "dawit@gmail.com", role: "Student", account_status: "Pending", student_id: "WU1021014", department: "Information Technology", year_of_study: 2, created_at: "2026-12-07T10:30:00" },
  { user_id: 6, first_name: "Tigist", middle_name: "", last_name: "Alemu", full_name: "Tigist Alemu", email: "tigist@gmail.com", role: "Staff", account_status: "Approved", department: "Registrar Office", created_at: "2026-11-22T08:00:00" },
];

export const demoRequests = [
  {
    request_id: 101, request_reference: "WUF-2026-0101", reporter_id: 1, reporter: "Mekdes Bekele",
    category: "Electrical", location: "Block A · Room 204", description: "Two ceiling lights are not working in the classroom.",
    priority: "High", status: "Submitted", created_at: "2026-12-04T09:20:00", updated_at: "2026-12-04T09:20:00",
    technician_id: null, technician: null, images: [samplePhoto("Ceiling lights", "#33415c", "#0b132b")],
    history: [{ status: "Submitted", note: "Request submitted.", actor: "Mekdes Bekele", at: "2026-12-04T09:20:00" }],
  },
  {
    request_id: 102, request_reference: "WUF-2026-0102", reporter_id: 1, reporter: "Mekdes Bekele",
    category: "Plumbing", location: "Female Dormitory · Floor 2", description: "Water is leaking from the sink pipe.",
    priority: "Urgent", status: "In Progress", created_at: "2026-12-03T11:10:00", updated_at: "2026-12-05T08:30:00",
    technician_id: 3, technician: "Samuel Gemechu", images: [samplePhoto("Leaking sink pipe", "#1d6fa5", "#0a2a43"), samplePhoto("Wet floor", "#2a9d8f", "#134e4a")],
    history: [
      { status: "Submitted", note: "Request submitted.", actor: "Mekdes Bekele", at: "2026-12-03T11:10:00" },
      { status: "Assigned", note: "Assigned to Samuel Gemechu.", actor: "Abebe Tadesse", at: "2026-12-03T14:00:00" },
      { status: "In Progress", note: "Technician started inspection.", actor: "Samuel Gemechu", at: "2026-12-05T08:30:00" },
    ],
  },
  {
    request_id: 103, request_reference: "WUF-2026-0103", reporter_id: 1, reporter: "Mekdes Bekele",
    category: "Furniture", location: "Library · Reading Hall", description: "Several chairs are damaged and need repair.",
    priority: "Normal", status: "Resolved", created_at: "2026-12-01T13:40:00", updated_at: "2026-12-04T16:15:00",
    technician_id: 3, technician: "Samuel Gemechu", images: [],
    resolution_notes: "Replaced two damaged screws and reinforced the chair frames.",
    resolution_proof: samplePhoto("Repaired chairs", "#6a994e", "#386641"),
    history: [
      { status: "Submitted", note: "Request submitted.", actor: "Mekdes Bekele", at: "2026-12-01T13:40:00" },
      { status: "Assigned", note: "Assigned to Samuel Gemechu.", actor: "Abebe Tadesse", at: "2026-12-02T09:00:00" },
      { status: "Resolved", note: "Replaced two damaged screws and reinforced the chair frames.", actor: "Samuel Gemechu", at: "2026-12-04T16:15:00" },
    ],
  },
  {
    request_id: 104, request_reference: "WUF-2026-0104", reporter_id: 6, reporter: "Tigist Alemu",
    category: "Cleaning", location: "Administration Building · Ground floor", description: "The corridor floor was not cleaned after the weekend.",
    priority: "Low", status: "Under Review", created_at: "2026-12-06T08:05:00", updated_at: "2026-12-06T08:05:00",
    technician_id: null, technician: null, images: [],
    history: [
      { status: "Submitted", note: "Request submitted.", actor: "Tigist Alemu", at: "2026-12-06T08:00:00" },
      { status: "Under Review", note: "Request is being reviewed.", actor: "Abebe Tadesse", at: "2026-12-06T08:05:00" },
    ],
  },
];

/** type: request_submitted | request_assigned | request_unassigned | request_updated | status_changed | request_resolved | request_closed | registration_pending */
export const demoNotifications = [
  { notification_id: 1, recipient_id: 1, request_id: 102, type: "status_changed", message: "Your request WUF-2026-0102 is now In Progress.", is_read: false, created_at: "2026-12-05T08:30:00" },
  { notification_id: 2, recipient_id: 1, request_id: 103, type: "request_resolved", message: "Your request WUF-2026-0103 has been resolved. You can now leave feedback.", is_read: false, created_at: "2026-12-04T16:15:00" },
  { notification_id: 3, recipient_id: 2, request_id: null, type: "registration_pending", message: "New registration: Dawit Kassa (Student) is waiting for review.", is_read: false, created_at: "2026-12-07T10:30:00" },
  { notification_id: 4, recipient_id: 2, request_id: 104, type: "request_submitted", message: "New request WUF-2026-0104 (Cleaning · Administration Building · Ground floor) was submitted by Tigist Alemu.", is_read: true, created_at: "2026-12-06T08:00:00" },
  { notification_id: 5, recipient_id: 3, request_id: 102, type: "request_assigned", message: "You have been assigned request WUF-2026-0102: Plumbing at Female Dormitory · Floor 2 (Urgent priority).", is_read: true, created_at: "2026-12-03T14:00:00" },
];

export const departments = ["Computer Science", "Information Technology", "Civil Engineering", "Electrical Engineering", "Business and Economics"];
export const categories = ["Electrical", "Plumbing", "Furniture", "Cleaning", "Building / Structural", "Network / Internet", "Other"];
export const locations = ["Main Library", "Block A", "Block B", "Female Dormitory", "Male Dormitory", "Cafeteria", "Administration Building", "Laboratory"];
