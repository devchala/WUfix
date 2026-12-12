/**
 * DEMO DATA for `npm run seed`. Passwords follow the real policy (10–15 characters, upper + lower case, number, symbol).
 * Never use these accounts on a real deployment: create your administrator with `npm run create-admin` instead.
 */
export const demoUsers = [
  { user_id: 1, first_name: "Mekdes", middle_name: "", last_name: "Bekele", full_name: "Mekdes Bekele", email: "mekdes@gmail.com", role: "Student", account_status: "Approved", student_id: "WU1021001", department: "Computer Science", year_of_study: 3, password: "Student@2026" },
  { user_id: 2, full_name: "Abebe Tadesse", email: "abebe@gmail.com", role: "Administrator", account_status: "Approved", password: "Admin@2026#" },
  { user_id: 3, full_name: "Samuel Gemechu", email: "samuel@gmail.com", role: "Technician", account_status: "Approved", created_by: 2, password: "Tech@2026#" },
  { user_id: 4, full_name: "Hana Worku", email: "hana@gmail.com", role: "Management", account_status: "Approved", password: "Manager@2026" },
  { user_id: 5, first_name: "Dawit", middle_name: "", last_name: "Kassa", full_name: "Dawit Kassa", email: "dawit@gmail.com", role: "Student", account_status: "Pending", student_id: "WU1021014", department: "Information Technology", year_of_study: 2, password: "Dawit@2026#" },
  { user_id: 6, first_name: "Tigist", middle_name: "", last_name: "Alemu", full_name: "Tigist Alemu", email: "tigist@gmail.com", role: "Staff", account_status: "Approved", department: "Registrar Office", password: "Staff@2026#" },
];

/** Dates are relative to "now" so the demo always looks recent. `photos` are generated placeholder images. */
const ago = (days, hours = 0) => new Date(Date.now() - (days * 24 + hours) * 3600 * 1000);

export const demoRequests = [
  {
    request_id: 101, request_reference: "WUF-2026-0101", reporter_id: 1, reporter: "Mekdes Bekele",
    category: "Electrical", location: "Block A · Room 204", description: "Two ceiling lights are not working in the classroom.",
    priority: "High", status: "Submitted", created_at: ago(7), updated_at: ago(7), technician_id: null, technician: null,
    photos: [["ceiling-lights", [51, 65, 92], [11, 19, 43]]],
    history: [{ status: "Submitted", note: "Request submitted.", actor: "Mekdes Bekele", at: ago(7) }],
  },
  {
    request_id: 102, request_reference: "WUF-2026-0102", reporter_id: 1, reporter: "Mekdes Bekele",
    category: "Plumbing", location: "Female Dormitory · Floor 2", description: "Water is leaking from the sink pipe.",
    priority: "Urgent", status: "In Progress", created_at: ago(8), updated_at: ago(6), technician_id: 3, technician: "Samuel Gemechu",
    photos: [["leaking-sink-pipe", [29, 111, 165], [10, 42, 67]], ["wet-floor", [42, 157, 143], [19, 78, 74]]],
    history: [
      { status: "Submitted", note: "Request submitted.", actor: "Mekdes Bekele", at: ago(8) },
      { status: "Assigned", note: "Assigned to Samuel Gemechu.", actor: "Abebe Tadesse", at: ago(7, 21) },
      { status: "In Progress", note: "Technician started inspection.", actor: "Samuel Gemechu", at: ago(6) },
    ],
  },
  {
    request_id: 103, request_reference: "WUF-2026-0103", reporter_id: 1, reporter: "Mekdes Bekele",
    category: "Furniture", location: "Library · Reading Hall", description: "Several chairs are damaged and need repair.",
    priority: "Normal", status: "Resolved", created_at: ago(10), updated_at: ago(7), technician_id: 3, technician: "Samuel Gemechu",
    photos: [], proof: ["repaired-chairs", [106, 153, 78], [56, 102, 65]],
    resolution_notes: "Replaced two damaged screws and reinforced the chair frames.",
    history: [
      { status: "Submitted", note: "Request submitted.", actor: "Mekdes Bekele", at: ago(10) },
      { status: "Assigned", note: "Assigned to Samuel Gemechu.", actor: "Abebe Tadesse", at: ago(9) },
      { status: "Resolved", note: "Replaced two damaged screws and reinforced the chair frames.", actor: "Samuel Gemechu", at: ago(7) },
    ],
  },
  {
    request_id: 104, request_reference: "WUF-2026-0104", reporter_id: 6, reporter: "Tigist Alemu",
    category: "Cleaning", location: "Administration Building · Ground floor", description: "The corridor floor was not cleaned after the weekend.",
    priority: "Low", status: "Under Review", created_at: ago(5), updated_at: ago(5), technician_id: null, technician: null, photos: [],
    history: [
      { status: "Submitted", note: "Request submitted.", actor: "Tigist Alemu", at: ago(5) },
      { status: "Under Review", note: "Request is being reviewed.", actor: "Abebe Tadesse", at: ago(5) },
    ],
  },
];

export const demoNotifications = [
  { notification_id: 1, recipient_id: 1, request_id: 102, type: "status_changed", message: "Your request WUF-2026-0102 is now In Progress.", is_read: false, created_at: ago(6) },
  { notification_id: 2, recipient_id: 1, request_id: 103, type: "request_resolved", message: "Your request WUF-2026-0103 has been resolved. You can now leave feedback.", is_read: false, created_at: ago(7) },
  { notification_id: 3, recipient_id: 2, request_id: null, type: "registration_pending", message: "New registration: Dawit Kassa (Student) is waiting for review.", is_read: false, created_at: ago(4) },
  { notification_id: 4, recipient_id: 2, request_id: 104, type: "request_submitted", message: "New request WUF-2026-0104 (Cleaning · Administration Building · Ground floor) was submitted by Tigist Alemu.", is_read: true, created_at: ago(5) },
  { notification_id: 5, recipient_id: 3, request_id: 102, type: "request_assigned", message: "You have been assigned request WUF-2026-0102: Plumbing at Female Dormitory · Floor 2 (Urgent priority).", is_read: true, created_at: ago(7, 21) },
];
