// Paste the deployed Apps Script Web App URL here.
const API_URL = "https://script.google.com/macros/s/AKfycbwQkeP1ep-bt4mplC9Mm7Xz_8b2CQIZkOdh3eu5v68hEwXM74OQU3oYi6QNGOtnbPPZ/exec";
const API = {
  token:()=>localStorage.getItem("mc_token")||"",
  user:()=>{try{return JSON.parse(localStorage.getItem("mc_user")||"null")}catch(e){return null}},
  save:(data)=>{localStorage.setItem("mc_token",data.token);localStorage.setItem("mc_user",JSON.stringify(data.user))},
  clear:()=>{localStorage.removeItem("mc_token");localStorage.removeItem("mc_user")},
  async call(action,data={}) {
    if(API_URL.startsWith("PASTE_")) throw new Error("js/api.js에 Apps Script 웹 앱 URL을 먼저 입력하세요.");
    const response=await fetch(API_URL,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action,...data})});
    const result=await response.json();
    if(!result.ok) throw new Error(result.error||"요청을 처리하지 못했습니다.");
    return result;
  }
};
