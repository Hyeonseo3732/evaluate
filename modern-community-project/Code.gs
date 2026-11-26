/**
 * Modern Community backend for Google Apps Script.
 * Deploy as Web app: Execute as Me, access Anyone.
 * Run setup() once from the editor before deployment.
 */
const SHEETS = { USERS:"Users", POSTS:"Posts", COMMENTS:"Comments", LIKES:"Likes" };
const HEADERS = {
  Users:["userId","username","passwordHash","salt","nickname","createdAt","role","status"],
  Posts:["postId","authorId","authorNickname","title","content","imageUrl","createdAt","updatedAt"],
  Comments:["commentId","postId","authorId","authorNickname","content","createdAt"],
  Likes:["likeId","postId","userId","createdAt"]
};

function doGet(e) {
  return json_({ ok:true, service:"Modern Community API", version:"1.0", message:"API is running. Use POST requests." });
}
function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const action = String(body.action || "");
    const result = route_(action, body);
    return json_(result);
  } catch (err) {
    return json_({ok:false,error:String(err && err.message || err)});
  }
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function db_() {
  const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!id) throw new Error("서버가 초기화되지 않았습니다. Apps Script에서 setup()을 실행하세요.");
  return SpreadsheetApp.openById(id);
}
function sheet_(name) {
  const s=db_().getSheetByName(name);
  if(!s) throw new Error("시트를 찾을 수 없습니다: "+name);
  return s;
}
function rows_(name) {
  const s=sheet_(name), values=s.getDataRange().getValues();
  if(values.length<2) return [];
  const headers=values[0].map(String);
  return values.slice(1).filter(r=>r.some(v=>v!=="")).map(r=>{
    const o={}; headers.forEach((h,i)=>o[h]=r[i]); return o;
  });
}
function append_(name,obj) {
  const s=sheet_(name), headers=HEADERS[name];
  s.appendRow(headers.map(h=>obj[h]===undefined?"":obj[h]));
}
function updateRow_(name,key,value,patch) {
  const s=sheet_(name), data=s.getDataRange().getValues(), headers=data[0].map(String), idx=headers.indexOf(key);
  for(let i=1;i<data.length;i++) if(String(data[i][idx])===String(value)) {
    Object.keys(patch).forEach(k=>{const c=headers.indexOf(k);if(c>=0)s.getRange(i+1,c+1).setValue(patch[k]);});
    return true;
  }
  return false;
}
function deleteRows_(name,predicate) {
  const s=sheet_(name), data=s.getDataRange().getValues(), headers=data[0].map(String);
  for(let i=data.length-1;i>=1;i--) {
    const o={};headers.forEach((h,j)=>o[h]=data[i][j]);
    if(predicate(o)) s.deleteRow(i+1);
  }
}
function id_(){return Utilities.getUuid();}
function now_(){return new Date().toISOString();}
function clean_(v,max){return String(v==null?"":v).trim().slice(0,max||5000);}
function hash_(password,salt) {
  // Salted SHA-256 for a lightweight prototype. For a public production service,
  // use a dedicated authentication provider / server-side password hashing service.
  const bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,salt+password,Utilities.Charset.UTF_8);
  return bytes.map(b=>(b<0?b+256:b).toString(16).padStart(2,"0")).join("");
}
function token_(){return Utilities.getUuid().replace(/-/g,"")+Utilities.getUuid().replace(/-/g,"");}
function issue_(user) {
  const t=token_();
  CacheService.getScriptCache().put("sess_"+t,JSON.stringify({userId:user.userId,role:user.role}),21600);
  return t;
}
function auth_(token) {
  if(!token) throw new Error("로그인이 필요합니다.");
  const raw=CacheService.getScriptCache().get("sess_"+token);
  if(!raw) throw new Error("로그인이 만료되었습니다. 다시 로그인하세요.");
  const s=JSON.parse(raw), user=rows_("Users").find(u=>String(u.userId)===s.userId && u.status==="active");
  if(!user) throw new Error("계정을 찾을 수 없습니다.");
  return user;
}
function admin_(u){if(u.role!=="admin") throw new Error("관리자 권한이 필요합니다.");}
function route_(a,b) {
  switch(a) {
    case "register": return register_(b);
    case "login": return login_(b);
    case "logout": return {ok:true};
    case "me": {const u=auth_(b.token);return {ok:true,user:publicUser_(u)};}
    case "listPosts": return listPosts_(b);
    case "createPost": return createPost_(b);
    case "deletePost": return deletePost_(b);
    case "listComments": return listComments_(b);
    case "addComment": return addComment_(b);
    case "toggleLike": return toggleLike_(b);
    case "myPage": return myPage_(b);
    case "adminStats": return adminStats_(b);
    case "adminUsers": return adminUsers_(b);
    case "adminUpdateUser": return adminUpdateUser_(b);
    default: throw new Error("알 수 없는 요청입니다.");
  }
}
function publicUser_(u){return {userId:u.userId,username:u.username,nickname:u.nickname,role:u.role,createdAt:u.createdAt};}
function register_(b) {
  const username=clean_(b.username,32), password=String(b.password||""), nickname=clean_(b.nickname,24);
  if(!/^[a-zA-Z0-9_]{4,32}$/.test(username)) throw new Error("아이디는 영문, 숫자, 밑줄 4~32자여야 합니다.");
  if(password.length<8 || password.length>100) throw new Error("비밀번호는 8~100자로 입력하세요.");
  if(nickname.length<2) throw new Error("닉네임은 2자 이상 입력하세요.");
  if(rows_("Users").some(u=>String(u.username).toLowerCase()===username.toLowerCase())) throw new Error("이미 사용 중인 아이디입니다.");
  const salt=token_(), u={userId:id_(),username,passwordHash:hash_(password,salt),salt,nickname,createdAt:now_(),role:"user",status:"active"};
  append_("Users",u);
  return {ok:true,token:issue_(u),user:publicUser_(u)};
}
function login_(b) {
  const username=clean_(b.username,32), password=String(b.password||"");
  const u=rows_("Users").find(x=>String(x.username).toLowerCase()===username.toLowerCase());
  if(!u || u.status!=="active" || hash_(password,String(u.salt))!==String(u.passwordHash)) throw new Error("아이디 또는 비밀번호가 올바르지 않습니다.");
  return {ok:true,token:issue_(u),user:publicUser_(u)};
}
function listPosts_(b) {
  const user=b.token?auth_(b.token):null, posts=rows_("Posts").sort((x,y)=>new Date(y.createdAt)-new Date(x.createdAt));
  const comments=rows_("Comments"), likes=rows_("Likes");
  return {ok:true,posts:posts.map(p=>({...p,likeCount:likes.filter(l=>String(l.postId)===String(p.postId)).length,liked:!!user&&likes.some(l=>String(l.postId)===String(p.postId)&&String(l.userId)===String(user.userId)),commentCount:comments.filter(c=>String(c.postId)===String(p.postId)).length}))};
}
function createPost_(b) {
  const u=auth_(b.token), title=clean_(b.title,100), content=clean_(b.content,5000);
  if(!title || !content) throw new Error("제목과 내용을 입력하세요.");
  let imageUrl="";
  if(b.image && b.image.data) {
    const data=String(b.image.data), mime=String(b.image.mimeType||"image/jpeg");
    if(!/^image\/(jpeg|png|gif|webp)$/.test(mime)) throw new Error("JPG, PNG, GIF, WEBP 이미지만 업로드할 수 있습니다.");
    if(data.length>4*1024*1024) throw new Error("이미지는 3MB 이하로 업로드하세요.");
    const bytes=Utilities.base64Decode(data), blob=Utilities.newBlob(bytes,mime,clean_(b.image.name,100)||("image_"+id_()));
    const folderId=PropertiesService.getScriptProperties().getProperty("DRIVE_FOLDER_ID");
    const file=DriveApp.getFolderById(folderId).createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK,DriveApp.Permission.VIEW);
    imageUrl="https://drive.google.com/uc?export=view&id="+file.getId();
  }
  const p={postId:id_(),authorId:u.userId,authorNickname:u.nickname,title,content,imageUrl,createdAt:now_(),updatedAt:now_()};
  append_("Posts",p); return {ok:true,post:p};
}
function deletePost_(b) {
  const u=auth_(b.token), p=rows_("Posts").find(x=>String(x.postId)===String(b.postId));
  if(!p) throw new Error("게시글을 찾을 수 없습니다.");
  if(p.authorId!==u.userId && u.role!=="admin") throw new Error("삭제 권한이 없습니다.");
  deleteRows_("Posts",x=>x.postId===p.postId); deleteRows_("Comments",x=>x.postId===p.postId); deleteRows_("Likes",x=>x.postId===p.postId);
  return {ok:true};
}
function listComments_(b) {
  auth_(b.token);
  return {ok:true,comments:rows_("Comments").filter(c=>String(c.postId)===String(b.postId)).sort((x,y)=>new Date(x.createdAt)-new Date(y.createdAt))};
}
function addComment_(b) {
  const u=auth_(b.token), content=clean_(b.content,1000);
  if(!content) throw new Error("댓글 내용을 입력하세요.");
  if(!rows_("Posts").some(p=>String(p.postId)===String(b.postId))) throw new Error("게시글이 존재하지 않습니다.");
  const c={commentId:id_(),postId:b.postId,authorId:u.userId,authorNickname:u.nickname,content,createdAt:now_()};
  append_("Comments",c); return {ok:true,comment:c};
}
function toggleLike_(b) {
  const u=auth_(b.token), postId=String(b.postId);
  if(!rows_("Posts").some(p=>String(p.postId)===postId)) throw new Error("게시글이 존재하지 않습니다.");
  const existing=rows_("Likes").find(l=>String(l.postId)===postId&&String(l.userId)===u.userId);
  if(existing) {deleteRows_("Likes",l=>l.likeId===existing.likeId);return {ok:true,liked:false};}
  append_("Likes",{likeId:id_(),postId,userId:u.userId,createdAt:now_()});return {ok:true,liked:true};
}
function myPage_(b) {
  const u=auth_(b.token), posts=rows_("Posts").filter(p=>p.authorId===u.userId);
  const comments=rows_("Comments").filter(c=>c.authorId===u.userId);
  return {ok:true,user:publicUser_(u),posts,comments};
}
function adminStats_(b) {
  const u=auth_(b.token);admin_(u);
  return {ok:true,users:rows_("Users").length,posts:rows_("Posts").length,comments:rows_("Comments").length};
}
function adminUsers_(b) {
  const u=auth_(b.token);admin_(u);
  return {ok:true,users:rows_("Users").map(x=>({userId:x.userId,username:x.username,nickname:x.nickname,role:x.role,status:x.status,createdAt:x.createdAt}))};
}
function adminUpdateUser_(b) {
  const u=auth_(b.token);admin_(u);
  if(String(b.userId)===String(u.userId) && b.status==="suspended") throw new Error("자기 계정은 정지할 수 없습니다.");
  const patch={};
  if(["user","admin"].includes(b.role)) patch.role=b.role;
  if(["active","suspended"].includes(b.status)) patch.status=b.status;
  if(!Object.keys(patch).length) throw new Error("변경할 값이 없습니다.");
  if(!updateRow_("Users","userId",b.userId,patch)) throw new Error("회원을 찾을 수 없습니다.");
  return {ok:true};
}
/** Run once. Creates spreadsheet, tabs and Drive folder. */
function setup() {
  const props=PropertiesService.getScriptProperties();
  let ss;
  const existing=props.getProperty("SPREADSHEET_ID");
  if(existing) ss=SpreadsheetApp.openById(existing);
  else {ss=SpreadsheetApp.create("Modern Community Database");props.setProperty("SPREADSHEET_ID",ss.getId());}
  Object.keys(HEADERS).forEach(name=>{
    let s=ss.getSheetByName(name)||ss.insertSheet(name);
    if(s.getLastRow()===0) s.appendRow(HEADERS[name]);
    s.setFrozenRows(1);
  });
  const folderId=props.getProperty("DRIVE_FOLDER_ID");
  if(!folderId){const f=DriveApp.createFolder("Modern Community Uploads");props.setProperty("DRIVE_FOLDER_ID",f.getId());}
  Logger.log("Spreadsheet: "+ss.getUrl());
  Logger.log("Drive folder ID: "+props.getProperty("DRIVE_FOLDER_ID"));
  Logger.log("관리자 계정은 Users 시트에서 username=admin 행의 비밀번호를 재설정하거나 별도 계정을 만든 뒤 role을 admin으로 변경하세요.");
}
/** Optional: promote an existing username to admin. Run manually from editor. */
function promoteAdmin(username) {
  const target=rows_("Users").find(u=>String(u.username)===String(username));
  if(!target) throw new Error("해당 회원이 없습니다.");
  updateRow_("Users","userId",target.userId,{role:"admin"});
}
