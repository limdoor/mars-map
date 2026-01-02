
/***********************
 * 지도 기본
 ***********************/
const map = L.map("map").setView([33.3,126.3],18);
baseTile = L.tileLayer(
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
).addTo(map);
let designMode = false;
let baseTile = null;


const START_YEAR=2023, YEAR_RANGE=40;
const zones=["A","B","C","D","E","F"];

let currentZone="A", selected=null, statYearVal=new Date().getFullYear();
zoneSelect.onchange=e=>currentZone=e.target.value;

/***********************
 * 레이어
 ***********************/
const treeLayer=L.featureGroup().addTo(map);
const parcelLayer=L.featureGroup().addTo(map);
const gridLayer=L.featureGroup().addTo(map);

/***********************
 * 실측 변수
 ***********************/
let liveLine=null, liveLabel=null, lastPoint=null, drawingActive=false;

/***********************
 * 데이터
 ***********************/
const treeData=new Map();

/***********************
 * 아이콘
 ***********************/
function icon(color){
  return L.divIcon({
    iconSize:[26,26], iconAnchor:[13,13],
    html:`<svg width="26" height="26">
      <circle cx="13" cy="13" r="10" fill="${color}"/>
      <rect x="11" y="20" width="4" height="6" fill="#795548"/>
    </svg>`
  });
}

/***********************
 * 자동 번호
 ***********************/
function nextNum(z){
  let m=0;
  treeData.forEach(d=>{
    if(d.id.startsWith(z+"-"))
      m=Math.max(m,parseInt(d.id.split("-")[1]));
  });
  return m+1;
}

/***********************
 * 연도
 ***********************/
function buildYears(sel,el){
  el.innerHTML="";
  for(let i=0;i<YEAR_RANGE;i++){
    const y=START_YEAR+i;
    const o=document.createElement("option");
    o.value=y; o.textContent=y+"년";
    if(y===Number(sel)) o.selected=true;
    el.appendChild(o);
  }
}

/***********************
 * 나무 생성
 ***********************/
map.on("click",e=>{
  if(drawingActive) return;

  const id=currentZone+"-"+nextNum(currentZone);
  const y=new Date().getFullYear();

  const m=L.marker(e.latlng,{icon:icon("green"),draggable:true}).addTo(treeLayer);
  treeData.set(m,{id,last:y,history:{[y]:{yield:"",disease:"green",memo:""}}});

  m.on("click",ev=>{
    ev.originalEvent.stopPropagation();
    selected=m; openForm();
  });
  save();
});

/***********************
 * 편집창
 ***********************/
function openForm(){
  const d=treeData.get(selected);
  form.innerHTML=`
    <b>나무 정보</b>
    <label>번호</label><input id="treeID">
    <label>연도</label><select id="yearSel"></select>
    <label>생산량</label><input id="yieldInp" type="number">
    <label>상태</label>
    <select id="diseaseSel">
      <option value="green">정상</option>
      <option value="orange">주의</option>
      <option value="red">병해</option>
    </select>
    <label>메모</label><textarea id="memoInp"></textarea>
    <div class="form-buttons">
      <button onclick="saveTree()">저장</button>
      <button class="danger" onclick="deleteTree()">삭제</button>
      <button onclick="closeForm()">닫기</button>
    </div>`;
  treeID.value=d.id;
  buildYears(d.last,yearSel);
  loadYear(); yearSel.onchange=loadYear;
  form.style.display="block";
}
function loadYear(){
  const d=treeData.get(selected);
  const y=Number(yearSel.value);
  if(!d.history[y]) d.history[y]={yield:"",disease:"green",memo:""};
  yieldInp.value=d.history[y].yield;
  diseaseSel.value=d.history[y].disease;
  memoInp.value=d.history[y].memo;
}
function saveTree(){
  const d=treeData.get(selected);
  const y=Number(yearSel.value);
  d.id=treeID.value.trim();
  d.history[y]={yield:yieldInp.value,disease:diseaseSel.value,memo:memoInp.value};
  d.last=y;
  selected.setIcon(icon(diseaseSel.value));
  closeForm(); updateStat(); save();
}
function deleteTree(){
  if(!confirm("삭제하시겠습니까?")) return;
  map.removeLayer(selected); treeData.delete(selected);
  selected=null; closeForm(); updateStat(); save();
}
function closeForm(){ form.style.display="none"; }

/***********************
 * 통계
 ***********************/
buildYears(statYearVal,statYear);
statYear.onchange=()=>{statYearVal=Number(statYear.value); updateStat();};
function toggleStat(){
  stat.style.display=stat.style.display==="block"?"none":"block";
  updateStat();
}
function updateStat(){
  statBody.innerHTML="";
  const s={}; zones.forEach(z=>s[z]={g:0,o:0,r:0,gc:0,oc:0,rc:0});
  treeData.forEach(d=>{
    const h=d.history[statYearVal]; if(!h) return;
    const z=d.id.split("-")[0], v=Number(h.yield)||0;
    if(h.disease==="green"){s[z].g+=v; s[z].gc++;}
    if(h.disease==="orange"){s[z].o+=v; s[z].oc++;}
    if(h.disease==="red"){s[z].r+=v; s[z].rc++;}
  });
  zones.forEach(z=>{
    const v=s[z];
    statBody.innerHTML+=`
    <tr>
      <td>${z}</td>
      <td>${v.g}(${v.gc})</td>
      <td>${v.o}(${v.oc})</td>
      <td>${v.r}(${v.rc})</td>
      <td><b>${v.g+v.o+v.r}(${v.gc+v.oc+v.rc})</b></td>
    </tr>`;
  });
}

/***********************
 * 필지 실측 (핵심)
 ***********************/
// ⛔ Draw 기본 툴바 제거 (하단 버튼만 사용)
const drawControl = new L.Control.Draw({
  draw: false,
  edit: false
});
map.addControl(drawControl);


function startParcel(){
 if(drawingActive) return;

 drawingActive = true;
 gridLayer.clearLayers();

 const drawer = new L.Draw.Polygon(map,{
   allowIntersection:false,
   showArea:true,
   guidelineDistance:5,
   shapeOptions:{
     color:"#1565c0",
     weight:3
   }
 });

 drawer.enable();
}


map.on(L.Draw.Event.DRAWSTART,()=>{
  lastPoint=null; drawingActive=true;
});

map.on("click",e=>{
  if(drawingActive) lastPoint=e.latlng;
});

function updateLive(latlng){
  if(!drawingActive || !lastPoint) return;
  if(liveLine) map.removeLayer(liveLine);
  if(liveLabel) map.removeLayer(liveLabel);

  liveLine=L.polyline([lastPoint,latlng],
    {color:"#0d47a1",weight:2,dashArray:"6,4"}).addTo(map);

  const d=map.distance(lastPoint,latlng);
  liveLabel=L.marker(
    [(lastPoint.lat+latlng.lat)/2,(lastPoint.lng+latlng.lng)/2],
    {interactive:false,
     icon:L.divIcon({html:`<div style="background:#fff;border:1px solid #000;
       padding:4px 8px;font-size:14px;font-weight:bold;border-radius:6px">
       ${d.toFixed(2)} m</div>`})}
  ).addTo(map);
}
map.on("mousemove",e=>updateLive(e.latlng));
map.on("touchmove",e=>{ if(e.latlng) updateLive(e.latlng); });

map.on(L.Draw.Event.CREATED,e=>{
  drawingActive=false;
  if(liveLine) map.removeLayer(liveLine);
  if(liveLabel) map.removeLayer(liveLabel);
  lastPoint=null;
  parcelLayer.addLayer(e.layer);
  drawGrid(e.layer);
  save();
});

/***********************
 * 1m 격자
 ***********************/
function drawGrid(poly){
  gridLayer.clearLayers();

  const latlngs = poly.getLatLngs()[0];
  if(!latlngs || latlngs.length === 0) return;

  // 🔵 기준점 (사용자가 처음 찍은 점)
  const origin = latlngs[0];
  const bounds = poly.getBounds();

  const mLat = 1 / 111320;
  const mLng = 1 / (111320 * Math.cos(origin.lat * Math.PI / 180));

  const maxY = Math.ceil(map.distance(
    origin,
    L.latLng(bounds.getNorth(), origin.lng)
  ));
  const minY = Math.ceil(map.distance(
    origin,
    L.latLng(bounds.getSouth(), origin.lng)
  ));

  const maxX = Math.ceil(map.distance(
    origin,
    L.latLng(origin.lat, bounds.getEast())
  ));
  const minX = Math.ceil(map.distance(
    origin,
    L.latLng(origin.lat, bounds.getWest())
  ));

  // 🔹 Y축 (가로선)
  for(let i=-minY;i<=maxY;i++){
    const lat = origin.lat + i * mLat;
    gridLayer.addLayer(
      L.polyline([[lat,bounds.getWest()],[lat,bounds.getEast()]],{
        color:"#cfd8dc",weight:1
      })
    );

    // Y축 숫자 (0 기준)
    if(i!==0){
      gridLayer.addLayer(
        L.marker([lat, origin.lng],{
          interactive:false,
          icon:L.divIcon({
            html:`<div style="font-size:11px;color:#333">${i}m</div>`
          })
        })
      );
    }
  }

  // 🔹 X축 (세로선)
  for(let i=-minX;i<=maxX;i++){
    const lng = origin.lng + i * mLng;
    gridLayer.addLayer(
      L.polyline([[bounds.getSouth(),lng],[bounds.getNorth(),lng]],{
        color:"#cfd8dc",weight:1
      })
    );

    if(i!==0){
      gridLayer.addLayer(
        L.marker([origin.lat, lng],{
          interactive:false,
          icon:L.divIcon({
            html:`<div style="font-size:11px;color:#333">${i}m</div>`
          })
        })
      );
    }
  }

  // 🔴 기준점 강조
  gridLayer.addLayer(
    L.circleMarker(origin,{
      radius:6,color:"#d32f2f",fillOpacity:1
    })
  );
}


/***********************
 * 저장/복원
 ***********************/
function save(){
  const trees=[], parcels=[];
  treeData.forEach((d,m)=>trees.push({lat:m.getLatLng(),data:d}));
  parcelLayer.eachLayer(l=>parcels.push(l.toGeoJSON()));
  localStorage.setItem("orchard",JSON.stringify({trees,parcels}));
}
setInterval(save, 5000); // 5초마다 자동 저장
window.addEventListener("beforeunload", save);
document.addEventListener("visibilitychange", ()=>{
  if(document.hidden) save();
});

(function load(){
  const s=localStorage.getItem("orchard"); if(!s) return;
  const j=JSON.parse(s);
  j.trees.forEach(i=>{
    const m=L.marker(i.lat,{icon:icon(i.data.history[i.data.last].disease),draggable:true}).addTo(treeLayer);
    treeData.set(m,i.data);
    m.on("click",e=>{e.originalEvent.stopPropagation(); selected=m; openForm();});
  });
  j.parcels.forEach(p=>{
    const l=L.geoJSON(p).getLayers()[0];
    parcelLayer.addLayer(l); drawGrid(l);
  });
})();
function backup(){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([localStorage.getItem("orchard")]));
  a.download="orchard.json"; a.click();
}

function startParcel(){
  document.getElementById("parcelBtn").classList.add("active");
  drawingActive = true;
  new L.Draw.Polygon(map,{allowIntersection:false}).enable();
}

map.on(L.Draw.Event.CREATED, e=>{
  drawingActive=false;
  document.getElementById("parcelBtn").classList.remove("active");
  parcelLayer.addLayer(e.layer);
  drawGrid(e.layer);
  save();
});





function toggleDesignMode(){
  designMode = !designMode;

  if(designMode){
    // 지도 제거
    map.removeLayer(baseTile);

    // 배경을 완전 평면으로
    document.getElementById("map").style.background =
      "repeating-linear-gradient(
        0deg,
        #f5f5f5 0px,
        #f5f5f5 49px,
        #e0e0e0 50px
      ),
      repeating-linear-gradient(
        90deg,
        #f5f5f5 0px,
        #f5f5f5 49px,
        #e0e0e0 50px
      )";

    alert("설계 모드 ON\n(지도 제거 · 실측 설계)");
  }else{
    // 지도 복원
    baseTile.addTo(map);
    document.getElementById("map").style.background = "";
    alert("설계 모드 OFF\n(지도 복원)");
  }
}
