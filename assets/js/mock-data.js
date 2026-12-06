/** Demo-only data. Replace with API responses when PHP endpoints are available. */
export const demoUsers = [
 {user_id:1,first_name:"Mekdes",middle_name:"",last_name:"Bekele",full_name:"Mekdes Bekele",email:"mekdes@gmail.com",role:"Student",account_status:"Approved",student_id:"WU-CS-001",department_id:1,department:"Computer Science",year_of_study:3},
 {user_id:2,full_name:"Abebe Tadesse",email:"abebe@gmail.com",role:"Administrator",account_status:"Approved"},
 {user_id:3,full_name:"Samuel Gemechu",email:"samuel@gmail.com",role:"Technician",account_status:"Approved",department:"Facilities"},
 {user_id:4,full_name:"Hana Worku",email:"hana@gmail.com",role:"Management",account_status:"Approved"},
 {user_id:5,first_name:"Dawit",middle_name:"",last_name:"Kassa",full_name:"Dawit Kassa",email:"dawit@gmail.com",role:"Student",account_status:"Pending",student_id:"WU-IT-014",department:"Information Technology",year_of_study:2}
];
export const demoRequests = [
 {request_id:101,request_reference:"WUF-2026-0101",reporter_id:1,reporter:"Mekdes Bekele",category:"Electrical",location:"Block A · Room 204",description:"Two ceiling lights are not working in the classroom.",priority:"High",status:"Submitted",created_at:"2026-12-04 09:20",updated_at:"2026-12-04 09:20",technician:"—",images:[],history:[{status:"Submitted",note:"Request submitted by reporter.",actor:"Mekdes Bekele",at:"Dec 4, 2026 · 09:20"}]},
 {request_id:102,request_reference:"WUF-2026-0102",reporter_id:1,reporter:"Mekdes Bekele",category:"Plumbing",location:"Female Dormitory · Floor 2",description:"Water is leaking from the sink pipe.",priority:"Urgent",status:"In Progress",created_at:"2026-12-03 11:10",updated_at:"2026-12-05 08:30",technician:"Samuel Gemechu",images:[],history:[{status:"Submitted",note:"Request submitted.",actor:"Mekdes Bekele",at:"Dec 3, 2026 · 11:10"},{status:"Assigned",note:"Assigned to Samuel Gemechu.",actor:"Administrator",at:"Dec 3, 2026 · 14:00"},{status:"In Progress",note:"Technician started inspection.",actor:"Samuel Gemechu",at:"Dec 5, 2026 · 08:30"}]},
 {request_id:103,request_reference:"WUF-2026-0103",reporter_id:5,reporter:"Dawit Kassa",category:"Furniture",location:"Library · Reading Hall",description:"Several chairs are damaged and need repair.",priority:"Normal",status:"Resolved",created_at:"2026-12-01 13:40",updated_at:"2026-12-04 16:15",technician:"Samuel Gemechu",images:[],resolution_notes:"Replaced two damaged screws and reinforced the chair frames.",history:[{status:"Submitted",note:"Request submitted.",actor:"Dawit Kassa",at:"Dec 1, 2026 · 13:40"},{status:"Resolved",note:"Replaced two damaged screws and reinforced the chair frames.",actor:"Samuel Gemechu",at:"Dec 4, 2026 · 16:15"}]}
];
export const demoNotifications = [
 {notification_id:1,recipient_id:1,request_id:102,message:"Your request WUF-2026-0102 is now In Progress.",is_read:false,created_at:"Dec 5, 2026 · 08:30"},
 {notification_id:2,recipient_id:1,request_id:103,message:"Your request WUF-2026-0103 has been resolved. You can now submit feedback.",is_read:false,created_at:"Dec 4, 2026 · 16:15"}
];
export const departments = ["Computer Science","Information Technology","Civil Engineering","Electrical Engineering","Business and Economics"];
export const categories = ["Electrical","Plumbing","Furniture","Cleaning","Building / Structural","Network / Internet","Other"];
export const locations = ["Main Library","Block A","Block B","Female Dormitory","Male Dormitory","Cafeteria","Administration Building","Laboratory"];
