import {api} from "./api.js";
const KEY="wufix_demo_session";
export const auth={
 current(){try{return JSON.parse(sessionStorage.getItem(KEY));}catch{return null;}},
 async login(role){const users=await api.list("users");const user=users.find(u=>u.role===role)||users[0];const session={...user,role};sessionStorage.setItem(KEY,JSON.stringify(session));return session;},
 register(data){return {...data,account_status:"Pending"};},
 logout(){sessionStorage.removeItem(KEY);}
};
