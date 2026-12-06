import {demoUsers,demoRequests,demoNotifications,departments,categories,locations} from "./mock-data.js";

/**
 * API adapter. Demo mode is enabled until a PHP backend is connected.
 * Expected PHP endpoints:
 * GET /api/{resource}.php
 * POST /api/{resource}.php
 * PUT /api/{resource}.php?id={id}
 *
 * For uploads use FormData (multipart/form-data); do not manually set Content-Type.
 * Server must independently authenticate, authorize, validate and scan uploaded files.
 */
const USE_MOCK_DATA = true;
const state = {users:structuredClone(demoUsers),requests:structuredClone(demoRequests),notifications:structuredClone(demoNotifications),
 departments:[...departments],categories:[...categories],locations:[...locations],directory:[],feedback:[]};
const delay = (ms=250)=>new Promise(r=>setTimeout(r,ms));
async function request(resource,{method="GET",data=null,id=null,formData=false}={}) {
 const url=`/api/${resource}.php${id?`?id=${encodeURIComponent(id)}`:""}`;
 const options={method,headers:{}};
 if(data){if(formData) options.body=data; else {options.headers["Content-Type"]="application/json";options.body=JSON.stringify(data);}}
 const response=await fetch(url,options);
 if(!response.ok) throw new Error("The request could not be completed.");
 return response.status===204?null:response.json();
}
export const api = {
 async list(resource){await delay();if(!USE_MOCK_DATA)return request(resource);return structuredClone(state[resource]||[]);},
 async create(resource,data){await delay();if(!USE_MOCK_DATA)return request(resource,{method:"POST",data,formData:data instanceof FormData});const list=state[resource]||(state[resource]=[]);list.unshift({...data,id:Date.now()});return structuredClone(list[0]);},
 async update(resource,id,data){await delay();if(!USE_MOCK_DATA)return request(resource,{method:"PUT",id,data,formData:data instanceof FormData});const item=(state[resource]||[]).find(x=>String(x.request_id??x.user_id??x.id)===String(id));if(item){const previousStatus=item.status;Object.assign(item,data);if(resource==="requests"&&data.status&&data.status!==previousStatus){item.history=item.history||[];item.history.push({status:data.status,note:data.resolution_notes||`Request status changed to ${data.status}.`,actor:"Current user",at:new Date().toLocaleString()});}if(resource==="requests")item.updated_at=data.updated_at||new Date().toISOString();}return structuredClone(item||data);},
 async getState(){await delay();return structuredClone(state);},
 async setState(next){Object.assign(state,next);},
 async submitRequest(payload){await delay();const item={...payload,request_id:Date.now(),request_reference:`WUF-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,status:"Submitted",created_at:new Date().toISOString(),updated_at:new Date().toISOString(),history:[{status:"Submitted",note:"Request submitted.",actor:"Current user",at:new Date().toLocaleString()}]};state.requests.unshift(item);return structuredClone(item);},
 async importDirectory(rows){await delay();state.directory.push(...rows);return {imported:rows.length};},
 async markNotificationRead(id){const n=state.notifications.find(x=>x.notification_id===id);if(n)n.is_read=true;return n;},
 async addFeedback(data){state.feedback.push(data);return data;}
};
export {USE_MOCK_DATA};
