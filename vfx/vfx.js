/* Shared engine for the video effect tools: WebGL preview + MP4 export (WebCodecs, with sound), MediaRecorder fallback. */
(function(){
const $=id=>document.getElementById(id);
const VS=`#version 300 es
out vec2 uv;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const HEAD=`#version 300 es
precision highp float;in vec2 uv;out vec4 o;`;
const COPY=HEAD+`uniform sampler2D s;void main(){o=vec4(texture(s,uv).rgb,1.);}`;

function makeGL(canvas){
  const gl=canvas.getContext('webgl2',{preserveDrawingBuffer:true,alpha:false,antialias:false,premultipliedAlpha:false});
  if(!gl)return null;
  const float=!!gl.getExtension('EXT_color_buffer_float');gl.getExtension('OES_texture_float_linear');
  const H={gl,float,HEAD};
  const sh=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s};
  const vs=sh(gl.VERTEX_SHADER,VS);
  H.prog=fs=>{const p=gl.createProgram();gl.attachShader(p,vs);gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return{p,u:{}}};
  H.tex=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t};
  H.fbo=(w,h,hdr)=>{w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));const t=H.tex(),f=hdr&&float;
    gl.texImage2D(gl.TEXTURE_2D,0,f?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,f?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
    const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
    return{t,fb,w,h,free(){gl.deleteTexture(t);gl.deleteFramebuffer(fb)}}};
  H.pass=(pr,target,U)=>{
    gl.useProgram(pr.p);
    if(target){gl.bindFramebuffer(gl.FRAMEBUFFER,target.fb);gl.viewport(0,0,target.w,target.h)}
    else{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)}
    let unit=0;
    for(const k in U){
      const loc=k in pr.u?pr.u[k]:(pr.u[k]=gl.getUniformLocation(pr.p,k));if(loc==null)continue;
      const v=U[k];
      if(v instanceof WebGLTexture){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,v);gl.uniform1i(loc,unit++)}
      else if(typeof v==='number')gl.uniform1f(loc,v);
      else if(v.length===2)gl.uniform2fv(loc,v);else if(v.length===3)gl.uniform3fv(loc,v);else gl.uniform4fv(loc,v);
    }
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
  H.copy=H.prog(COPY);
  H.src=H.tex();
  H.upload=el=>{gl.bindTexture(gl.TEXTURE_2D,H.src);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,el);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)};
  return H;
}
const hex=c=>{const n=parseInt(c.slice(1),16);return[(n>>16)/255,((n>>8)&255)/255,(n&255)/255]};

window.VFX=function(FX){
  const cv=$('cv'),video=$('v'),S={P:{},loaded:false,file:null,orig:false,res:'orig',blob:null,fresh:true,lastT:null};
  const H=makeGL(cv);
  const msg=(t,err)=>{$('msg').textContent=t;$('msg').classList.toggle('err',!!err)};
  if(!H){$('drop').querySelector('b').textContent='This browser can’t run the effect (WebGL 2 is off).';return}
  FX.setup(H);
  if(/github\.io$/.test(location.hostname))$('home').hidden=false;

  /* ---------- controls ---------- */
  FX.controls.forEach(c=>S.P[c.id]=c.value);
  const fmt=(c,v)=>c.fmt?c.fmt(v):c.type==='range'||!c.type?Math.round((v-c.min)/(c.max-c.min)*100)+'%':'';
  function buildControls(){
    $('ctrls').innerHTML=FX.controls.map(c=>{
      if(c.type==='chips')return`<div class="ct"><span class="lb">${c.label}</span><div class="chips" data-id="${c.id}">${c.options.map(([v,l])=>`<button class="chip" data-v="${v}" aria-pressed="${S.P[c.id]==v}">${l}</button>`).join('')}</div>${c.hint?`<p class="hint">${c.hint}</p>`:''}</div>`;
      if(c.type==='text')return`<div class="ct"><label class="lb" for="c_${c.id}">${c.label}</label><input type="text" class="txt" id="c_${c.id}" data-id="${c.id}" value="${String(S.P[c.id]).replace(/"/g,'&quot;')}"></div>`;
      if(c.type==='color')return`<div class="ct"><span class="lb">${c.label}</span><div class="chips sws" data-id="${c.id}">${c.swatches.map(s=>`<button class="sw" data-v="${s}" style="background:${s}" aria-label="Colour ${s}" aria-pressed="${S.P[c.id]===s}"></button>`).join('')}<label class="sw pick" title="Pick any colour"><input type="color" data-id="${c.id}" value="${S.P[c.id]}" aria-label="Custom colour"></label></div></div>`;
      return`<div class="ct"><label class="lb" for="c_${c.id}">${c.label}<b id="v_${c.id}">${fmt(c,S.P[c.id])}</b></label><input type="range" id="c_${c.id}" data-id="${c.id}" min="${c.min}" max="${c.max}" step="${c.step||0.01}" value="${S.P[c.id]}">${c.hint?`<p class="hint">${c.hint}</p>`:''}</div>`;
    }).join('');
  }
  function syncControls(){
    FX.controls.forEach(c=>{
      if(c.type==='chips'||c.type==='color')document.querySelectorAll(`[data-id="${c.id}"] [data-v]`).forEach(b=>b.setAttribute('aria-pressed',b.dataset.v==S.P[c.id]));
      else if(c.type==='text'){const i=$('c_'+c.id);if(i&&document.activeElement!==i)i.value=S.P[c.id]}
      else{const i=$('c_'+c.id);if(i){i.value=S.P[c.id];$('v_'+c.id).textContent=fmt(c,S.P[c.id])}}
    });
    if(S.P.speed!=null)video.playbackRate=+S.P.speed;
  }
  function changed(){syncControls();invalidate();if(video.paused)draw(false)}
  $('ctrls').addEventListener('input',e=>{const id=e.target.dataset.id;if(!id)return;S.P[id]=e.target.type==='color'||e.target.type==='text'?e.target.value:+e.target.value;markPreset();changed()});
  $('ctrls').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;const id=b.parentNode.dataset.id;const c=FX.controls.find(x=>x.id===id);S.P[id]=c.type==='color'?b.dataset.v:(isNaN(+b.dataset.v)?b.dataset.v:+b.dataset.v);markPreset();changed()});
  $('presets').innerHTML=Object.keys(FX.presets).map(k=>`<button class="chip" data-p="${k}">${k}</button>`).join('');
  function markPreset(name){document.querySelectorAll('#presets .chip').forEach(b=>b.setAttribute('aria-pressed',b.dataset.p===name))}
  $('presets').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;Object.assign(S.P,FX.presets[b.dataset.p]);markPreset(b.dataset.p);S.fresh=true;changed()};
  buildControls();
  const first=Object.keys(FX.presets)[0];Object.assign(S.P,FX.presets[first]);markPreset(first);syncControls();

  /* ---------- preview ---------- */
  function fit(maxSide){const w=video.videoWidth,h=video.videoHeight,k=Math.min(1,maxSide/Math.max(w,h));return[Math.round(w*k/2)*2,Math.round(h*k/2)*2]}
  function setSize(W,H2){if(cv.width!==W||cv.height!==H2){cv.width=W;cv.height=H2}FX.resize(W,H2);S.W=W;S.H=H2;S.fresh=true}
  function draw(advance){
    if(!S.loaded)return;
    const t=video.currentTime;let dt=S.lastT==null?0:t-S.lastT;
    if(dt<0||dt>.5)S.fresh=true;
    H.upload(video);
    if(S.orig)H.pass(H.copy,null,{s:H.src});
    else FX.draw(H.src,S.W,S.H,S.P,{fresh:S.fresh,dt:S.fresh?1/30:(advance?Math.max(0,dt)/(+S.P.speed||1):0),t});
    S.fresh=false;S.lastT=t;
    $('tm').textContent=`${t.toFixed(1)} / ${(video.duration||0).toFixed(1)} s`;
    if(!S.scrubbing)$('scrub').value=Math.round(t/(video.duration||1)*1000);
  }
  function loop(){
    if(video.paused||S.exporting)return;
    const next=(now,meta)=>{
      if(meta&&meta.mediaTime!=null){if(S.lm&&meta.presentedFrames-S.lm.n===1){const d=meta.mediaTime-S.lm.t;if(d>.004&&d<.2){(S.fd=S.fd||[]).push(d);if(S.fd.length>40)S.fd.shift()}}S.lm={t:meta.mediaTime,n:meta.presentedFrames}}
      draw(true);loop()};
    if(video.requestVideoFrameCallback)video.requestVideoFrameCallback(next);else requestAnimationFrame(next);
  }
  video.addEventListener('play',()=>{$('play').textContent='Pause';loop()});
  video.addEventListener('pause',()=>{$('play').textContent='Play'});
  video.addEventListener('seeked',()=>{if(!S.exporting){S.fresh=true;draw(false)}});
  $('play').onclick=()=>{if(!S.loaded)return;if(video.paused)video.play().catch(()=>{});else video.pause()};
  $('scrub').oninput=e=>{if(!S.loaded)return;S.scrubbing=true;video.currentTime=e.target.value/1000*video.duration};
  $('scrub').onchange=()=>{S.scrubbing=false};
  const snd=$('sound');
  snd.onclick=()=>{const on=snd.getAttribute('aria-pressed')!=='true';snd.setAttribute('aria-pressed',on);snd.textContent=on?'Sound on':'Sound off';if(S.gain)S.gain.gain.value=on?1:0;else video.muted=!on};
  const cmp=$('cmp'),hold=on=>{S.orig=on;cmp.setAttribute('aria-pressed',on);if(video.paused)draw(false)};
  cmp.addEventListener('pointerdown',e=>{e.preventDefault();hold(true)});['pointerup','pointerleave','pointercancel'].forEach(k=>cmp.addEventListener(k,()=>S.orig&&hold(false)));
  cmp.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();hold(true)}});cmp.addEventListener('keyup',()=>hold(false));

  /* ---------- load ---------- */
  async function loadFile(f){
    if(!f)return;
    if(!/^video\//.test(f.type)&&!/\.(mp4|mov|m4v|webm)$/i.test(f.name))return msg('That file isn’t a video. Try an MP4 or MOV.',true);
    msg('Opening video…');S.file=f;S.loaded=false;S.fd=[];S.lm=null;invalidate();
    if(video.src)URL.revokeObjectURL(video.src);
    video.src=URL.createObjectURL(f);video.load();
    try{
      await new Promise((ok,no)=>{video.onloadeddata=ok;video.onerror=()=>no(new Error('This video format can’t be opened in this browser.'))});
    }catch(e){return msg(e.message,true)}
    S.loaded=true;$('drop').hidden=true;$('cv').hidden=false;
    const [W,H2]=fit(960);setSize(W,H2);S.lastT=null;
    if(S.P.speed!=null)video.playbackRate=+S.P.speed;
    video.currentTime=0;draw(false);
    ['play','scrub','make','cmp','newv'].forEach(i=>$(i).disabled=false);
    const d=video.duration;
    msg(d>90?`This video is ${Math.round(d)} s long. Exporting takes a while for long videos; a minute or less works best.`:`${video.videoWidth} × ${video.videoHeight}, ${d.toFixed(1)} s. Press play to preview the effect.`);
    video.play().catch(()=>{});
  }
  $('file').onchange=e=>{loadFile(e.target.files[0]);e.target.value=''};
  $('newv').onclick=()=>$('file').click();
  const scr=$('screen');
  scr.addEventListener('dragover',e=>{e.preventDefault();scr.classList.add('drag')});
  scr.addEventListener('dragleave',()=>scr.classList.remove('drag'));
  scr.addEventListener('drop',e=>{e.preventDefault();scr.classList.remove('drag');loadFile(e.dataTransfer.files[0])});

  /* ---------- export ---------- */
  document.querySelectorAll('#res [data-r]').forEach(b=>b.onclick=()=>{S.res=b.dataset.r;document.querySelectorAll('#res [data-r]').forEach(x=>x.setAttribute('aria-pressed',x===b));invalidate()});
  function invalidate(){if(S.blob){S.blob=null;$('out').hidden=true}}
  let FPS=30;
  function srcFps(){const a=(S.fd||[]).slice().sort((x,y)=>x-y);if(a.length<8)return 30;const f=1/a[a.length>>1];
    return [24,25,30,48,50,60].reduce((b,x)=>Math.abs(x-f)<Math.abs(b-f)?x:b,30)}
  async function videoCfg(W,H2){
    if(!('VideoEncoder' in window)||!window.Mp4Muxer)return null;
    for(const codec of ['avc1.640033','avc1.64002A','avc1.640028','avc1.4D4033','avc1.4D0028','avc1.42E033','avc1.42E01F']){
      const c={codec,width:W,height:H2,bitrate:Math.min(4e7,Math.round(W*H2*FPS*.24)),framerate:FPS};
      try{if((await VideoEncoder.isConfigSupported(c)).supported)return c}catch(e){}
    }
    return null;
  }
  async function audioPrep(){
    if(!('AudioEncoder' in window))return{fail:true};
    let ab;
    try{const ctx=new (window.AudioContext||window.webkitAudioContext)();ab=await ctx.decodeAudioData(await S.file.arrayBuffer());ctx.close&&ctx.close()}catch(e){return{none:true}}
    const ch=Math.min(2,ab.numberOfChannels),sr=ab.sampleRate;
    for(const [codec,mux] of [['mp4a.40.2','aac'],['opus','opus']]){
      const c={codec,sampleRate:sr,numberOfChannels:ch,bitrate:160000};
      try{if((await AudioEncoder.isConfigSupported(c)).supported)return{ab,cfg:c,mux,ch,sr}}catch(e){}
    }
    return{fail:true};
  }
  function seekTo(t){
    return new Promise(res=>{
      if(Math.abs(video.currentTime-t)<1e-4)return res();
      const done=()=>{video.removeEventListener('seeked',done);
        if(video.requestVideoFrameCallback){let ok=false;video.requestVideoFrameCallback(()=>{ok=true;res()});setTimeout(()=>{if(!ok)res()},90)}else res()};
      video.addEventListener('seeked',done);video.currentTime=t;
    });
  }
  const prog=x=>{$('bar').style.width=(Math.min(1,x)*100).toFixed(1)+'%';msg(`Making your video… ${Math.round(Math.min(1,x)*100)}%`)};

  async function exportWC(cfg,W,H2,wantAudio){
    const speed=+S.P.speed||1,srcDur=video.duration,outDur=srcDur/speed,total=Math.max(1,Math.floor(outDur*FPS));
    let A=null,note='';
    if(wantAudio){
      if(speed!==1)note=' Sound was left out because the video is slowed down.';
      else{A=await audioPrep();if(A.fail)return'fallback';if(A.none){A=null;note=' This video has no sound.'}}
    }
    const muxer=new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(),video:{codec:'avc',width:W,height:H2,frameRate:FPS},
      audio:A?{codec:A.mux,sampleRate:A.sr,numberOfChannels:A.ch}:undefined,fastStart:'in-memory',firstTimestampBehavior:'offset'});
    let err=null;
    if(A){
      const ae=new AudioEncoder({output:(c,m)=>muxer.addAudioChunk(c,m),error:e=>err=e});ae.configure(A.cfg);
      const N=A.ab.length,step=4096,planes=[...Array(A.ch)].map((_,i)=>A.ab.getChannelData(Math.min(i,A.ab.numberOfChannels-1)));
      for(let i=0;i<N;i+=step){const n=Math.min(step,N-i),buf=new Float32Array(n*A.ch);planes.forEach((p,c)=>buf.set(p.subarray(i,i+n),c*n));
        const d=new AudioData({format:'f32-planar',sampleRate:A.sr,numberOfFrames:n,numberOfChannels:A.ch,timestamp:Math.round(i/A.sr*1e6),data:buf});ae.encode(d);d.close()}
      await ae.flush();ae.close();
    }
    const enc=new VideoEncoder({output:(c,m)=>muxer.addVideoChunk(c,m),error:e=>err=e});enc.configure(cfg);
    for(let f=0;f<total;f++){
      if(err)throw err;if(S.cancel)throw new Error('cancelled');
      const tOut=f/FPS,n=f===0?1:(FX.sub||1);
      for(let k=n-1;k>=0;k--){const ts=tOut-k/(FPS*n);await seekTo(Math.min(srcDur-.001,ts*speed));
        H.upload(video);FX.draw(H.src,W,H2,S.P,{fresh:f===0,dt:1/(FPS*n),t:ts})}
      const fr=new VideoFrame(cv,{timestamp:Math.round(tOut*1e6),duration:Math.round(1e6/FPS)});enc.encode(fr,{keyFrame:f%60===0});fr.close();
      while(enc.encodeQueueSize>4)await new Promise(r=>setTimeout(r,4));
      if(f%3===0)prog(f/total);
    }
    await enc.flush();if(err)throw err;enc.close();muxer.finalize();
    return{blob:new Blob([muxer.target.buffer],{type:'video/mp4'}),note};
  }
  async function exportMR(W,H2,wantAudio){
    const mime=['video/mp4;codecs=avc1,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(m=>window.MediaRecorder&&MediaRecorder.isTypeSupported(m));
    if(!mime)throw new Error('This browser can’t make videos. Try Chrome or Safari.');
    const stream=cv.captureStream(FPS);
    if(wantAudio){
      try{
        if(!S.actx){S.actx=new (window.AudioContext||window.webkitAudioContext)();const src=S.actx.createMediaElementSource(video);S.gain=S.actx.createGain();S.rec=S.actx.createMediaStreamDestination();src.connect(S.gain);S.gain.connect(S.actx.destination);src.connect(S.rec);S.gain.gain.value=$('sound').getAttribute('aria-pressed')==='true'?1:0;video.muted=false}
        await S.actx.resume();stream.addTrack(S.rec.stream.getAudioTracks()[0]);
      }catch(e){}
    }
    const parts=[],rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:W*H2>1e6?12e6:7e6});
    rec.ondataavailable=e=>e.data.size&&parts.push(e.data);const stopped=new Promise(r=>rec.onstop=r);
    video.loop=false;await seekTo(0);H.upload(video);FX.draw(H.src,W,H2,S.P,{fresh:true,dt:1/FPS,t:0});
    rec.start(250);let last=0;
    await new Promise(res=>{
      const step=()=>{if(S.cancel){video.pause();return res()}const t=video.currentTime;H.upload(video);FX.draw(H.src,W,H2,S.P,{fresh:false,dt:Math.max(0,t-last)/(+S.P.speed||1),t});last=t;prog(t/video.duration);
        if(video.ended)return res();video.requestVideoFrameCallback?video.requestVideoFrameCallback(step):requestAnimationFrame(step)};
      video.onended=()=>res();
      video.play().then(step).catch(res);
    });
    video.onended=null;rec.stop();await stopped;video.loop=true;
    if(S.cancel)throw new Error('cancelled');
    return{blob:new Blob(parts,{type:mime.split(';')[0]}),note:''};
  }
  $('make').onclick=async()=>{
    if(!S.loaded)return;
    if(S.exporting){S.cancel=true;return}
    video.pause();S.exporting=true;S.cancel=false;$('make').textContent='Stop';$('barW').hidden=false;$('out').hidden=true;
    const prevW=S.W,prevH=S.H;let [W,H2]=fit(S.res==='720'?1280:S.res==='1080'?1920:3840);FPS=srcFps();
    setSize(W,H2);S.lastT=null;const wantAudio=$('keep').checked;
    let r=null;
    try{
      let cfg=await videoCfg(W,H2);
      if(!cfg&&Math.max(W,H2)>1920){[W,H2]=fit(1920);setSize(W,H2);cfg=await videoCfg(W,H2)}
      if(cfg)r=await exportWC(cfg,W,H2,wantAudio);
      if(!cfg||r==='fallback'){msg('Recording in real time…');r=await exportMR(W,H2,wantAudio)}
      S.blob=r.blob;prog(1);
      const o=$('outv');if(o.src)URL.revokeObjectURL(o.src);o.src=URL.createObjectURL(S.blob);$('out').hidden=false;
      msg(`Done: ${(S.blob.size/1048576).toFixed(1)} MB, ${W} × ${H2}, ${FPS} fps.${r.note||''}`);
      $('out').scrollIntoView({behavior:'smooth',block:'nearest'});
    }catch(e){msg(e&&e.message==='cancelled'?'Stopped.':'Couldn’t make the video: '+(e&&e.message||e),!(e&&e.message==='cancelled'))}
    S.exporting=false;$('make').textContent='Make video';$('barW').hidden=true;
    setSize(prevW,prevH);video.currentTime=0;
  };
  let dl=null;
  if(window.claude&&claude.use)claude.use('downloads').then(d=>dl=d).catch(()=>{});
  $('save').onclick=async()=>{
    if(!S.blob)return;
    const ext=S.blob.type.includes('webm')?'webm':'mp4',name=`${FX.slug}.${ext}`;
    if(dl){try{await dl.save({filename:name,data:S.blob});$('saveMsg').textContent='Saved.'}catch(e){$('saveMsg').textContent=e&&e.code==='declined'?'Cancelled.':'Couldn’t save here. Long-press the video to save it.'}return}
    try{const f=new File([S.blob],name,{type:S.blob.type});if(navigator.canShare&&navigator.canShare({files:[f]})&&/iPhone|iPad|Android/i.test(navigator.userAgent)){await navigator.share({files:[f]});$('saveMsg').textContent='';return}}catch(e){if(e&&e.name==='AbortError')return}
    const a=document.createElement('a');a.href=URL.createObjectURL(S.blob);a.download=name;document.body.appendChild(a);a.click();a.remove();$('saveMsg').textContent='Saved to your downloads.';
  };
  FX.hex=hex;
};
window.VFX.hex=hex;
})();
