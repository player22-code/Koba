/* Kobacafé: textured, closed 3D ingredient meshes rendered in WebGL.
   Only the short product-switch animation uses the 3D reconstruction;
   the familiar photographic views remain visible before and after it. */
(() => {
  'use strict';
  let quality=1;
  const TAU = Math.PI*2, clamp = (x,a=0,b=1)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
  const norm=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n)};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const sub=(a,b)=>a.map((x,i)=>x-b[i]);
  const rnd=s=>{const v=Math.sin(s*78.233+21.56)*43758.5453;return v-Math.floor(v)};
  const lerp=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
  const patch=[
    [468,8,126,36,[1,0.96,0.92]],    // golden top crust
    [477,181,122,18,[1,1,0.98]],     // soft middle bread
    [481,344,110,9,[1,0.98,0.96]],  // toasted base
    [457,96,126,13,[1,0.98,0.96]],   // grilled hamburger
    [845,133,110,25,[1,0.98,0.95]],  // grilled mignon
    [479,78,92,7,[1,1,0.96]],        // ham
    [510,84,38,9,[1,1,0.90]],        // cheese
    [477,125,122,9,[1,0.95,0.92]],   // fresh tomato
    [446,144,165,17,[0.97,1,0.93]],  // lettuce
    [483,214,116,11,[1,1,0.98]],     // egg
    [481,313,110,9,[1,1,1]],         // cream sauce
    [484,43,115,12,[1,1,0.98]]       // cut bun
  ];
  const fallbackColors=['#d58a2d','#e4d5ae','#be7734','#955029','#92502a','#d88c89','#f5d989','#ce291c','#4e9b27','#f4e7c7','#fff0d2','#e6caa5'];
  const vert = `
  attribute vec3 aPosition; attribute vec3 aNormal; attribute vec2 aUV;
  uniform float uY; uniform float uAngle; uniform float uTilt; uniform float uAspect;
  varying vec2 vUV; varying vec3 vNormal; varying vec3 vPos;
  void main(){
    float c=cos(uAngle),s=sin(uAngle);
    vec3 p=aPosition+vec3(0.0,uY,0.0), n=aNormal;
    p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
    n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);
    float ct=cos(uTilt),st=sin(uTilt);
    p=vec3(p.x,ct*p.y-st*p.z,st*p.y+ct*p.z);
    n=vec3(n.x,ct*n.y-st*n.z,st*n.y+ct*n.z);
    float d=15.5-p.z;
    float sc=4.89;
    gl_Position=vec4(p.x*sc/uAspect,p.y*sc,((d-0.1)/(40.0-0.1)*2.0-1.0)*d,d);
    vUV=aUV;vNormal=n;vPos=p;
  }`;
  const frag=`
  precision mediump float;
  varying vec2 vUV; varying vec3 vNormal; varying vec3 vPos;
  uniform sampler2D uAtlas;
  void main(){
    vec3 color=texture2D(uAtlas,vUV).rgb;
    vec3 n=normalize(vNormal);
    vec3 L=normalize(vec3(-0.48,0.83,0.78)), F=normalize(vec3(0.38,0.18,1.0));
    float key=max(0.0,dot(n,L)), fill=max(0.0,dot(n,F));
    float rim=max(0.0,dot(n,normalize(vec3(0.6,0.4,-0.9))));
    float shade=0.63+0.34*key+0.13*fill+0.06*rim;
    vec3 light=color*shade + vec3(0.027,0.020,0.009)*pow(max(0.0,dot(n,normalize(L+F))),16.0);
    gl_FragColor=vec4(light,1.0);
  }`;
  function atlasUV(material,u,v) {
    const col=material%4,row=Math.floor(material/4);
    if(material===0)v=1-v;
    return [(col*256+2+clamp(u)*252)/1024,(row*256+2+clamp(v)*252)/1024];
  }
  function bufferVertex(a,p,n,mat,u,v) { const t=atlasUV(mat,u,v);a.push(...p,...n,...t); }
  function tri(a,p0,p1,p2,mat,uv0,uv1,uv2,n0,n1,n2) {
    const normFace=norm(cross(sub(p1,p0),sub(p2,p0)));
    bufferVertex(a,p0,n0||normFace,mat,...uv0);bufferVertex(a,p1,n1||normFace,mat,...uv1);bufferVertex(a,p2,n2||normFace,mat,...uv2);
  }
  // Every radius profile is revolved into closed, manifold-like volumetric geometry.
  // x/z dimensions, ring height, roughness and materials are independent per ingredient.
  function lathe(out,{rings,rx=2,rz=1.72,x=0,y=0,z=0,mat=0,topMat=mat,bottomMat=mat,rough=.025,seed=1,segments=64,phase=0}) {
    segments=Math.max(10,Math.round(segments*quality));
    const points=[];
    for(let j=0;j<rings.length;j++){
      const [h,r]=rings[j];let ring=[];
      for(let i=0;i<=segments;i++){
        const t=i/segments*TAU, wave=1+rough*(.55*Math.sin(t*5+seed)+.36*Math.sin(t*11+seed*2+j*.8)+.22*Math.sin(t*19+j+seed));
        const wobble=rough*.23*r*Math.sin(t*9+seed+j*.65);
        ring.push([x+rx*r*wave*Math.cos(t+phase),y+h+wobble,z+rz*r*wave*Math.sin(t+phase)]);
      }points.push(ring);
    }
    for(let j=0;j<rings.length-1;j++){
      const r0=rings[j],r1=rings[j+1],dy=r1[0]-r0[0],dr=r1[1]-r0[1];
      const m=j===0&&bottomMat!==mat?bottomMat:j===rings.length-2&&topMat!==mat?topMat:mat;
      for(let i=0;i<segments;i++){
        const p=points[j][i],q=points[j+1][i],r=points[j+1][i+1],s=points[j][i+1];
        const at=(ring,k)=>{
          const prev=rings[Math.max(0,ring-1)],next=rings[Math.min(rings.length-1,ring+1)];
          const dh=next[0]-prev[0],dr=next[1]-prev[1],ang=k/segments*TAU+phase;
          return norm([dh*Math.cos(ang)/rx,-dr,dh*Math.sin(ang)/rz]);
        };
        const n00=at(j,i),n01=at(j,i+1),n10=at(j+1,i),n11=at(j+1,i+1);
        const u0=i/segments,u1=(i+1)/segments,v0=j/(rings.length-1),v1=(j+1)/(rings.length-1);
        tri(out,p,q,r,m,[u0,v0],[u0,v1],[u1,v1],n00,n10,n11);
        tri(out,p,r,s,m,[u0,v0],[u1,v1],[u1,v0],n00,n11,n01);
      }
    }
  }
  // Irregular solid morsels with grilled texture wrapping around all sides.
  function chunk(out,x,y,z,rx,ry,rz,seed,mat=4){
    const rings=[[-ry,0],[-ry*.86,.56],[-ry*.38,.94],[ry*.15,1],[ry*.72,.75],[ry,0.02]];
    lathe(out,{rings,x,y,z,rx,rz,mat,rough:.18,seed,segments:17,phase:seed});
  }
  const solidDisc=(out,rx,rz,h,mat,y=0,x=0,z=0,seed=1,rough=.025)=>lathe(out,{rings:[[-h/2,0],[-h/2,.84],[-h*.35,.99],[h*.34,1],[h/2,.86],[h/2,0]],rx,rz,mat,x,y,z,seed,rough});
  function foldedSheet(out,size,y,mat,seed,roundness=.30){
    const rows=quality<1?6:12,verts=[];
    for(let j=0;j<=rows;j++){const line=[];for(let i=0;i<=rows;i++){
      const u=i/rows*2-1,v=j/rows*2-1, edge=Math.max(Math.abs(u),Math.abs(v));
      const rad=1-roundness*(Math.min(Math.abs(u),Math.abs(v))**2);
      const x=u*size*rad,z=v*size*.83*rad;
      const h=y+.035*Math.sin(x*5.5+seed)+edge**5*(.12*Math.sin(v*5.4+seed)-.105);
      line.push([x,h,z]);
    }verts.push(line)}
    for(let j=0;j<rows;j++)for(let i=0;i<rows;i++){
      const p=verts[j][i],q=verts[j+1][i],r=verts[j+1][i+1],s=verts[j][i+1];
      const uv0=[i/rows,j/rows],uv1=[i/rows,(j+1)/rows],uv2=[(i+1)/rows,(j+1)/rows],uv3=[(i+1)/rows,j/rows];
      tri(out,p,q,r,mat,uv0,uv1,uv2);tri(out,p,r,s,mat,uv0,uv2,uv3);
      const k=[0,-.028,0];const dp=[p[0],p[1]-.028,p[2]],dq=[q[0],q[1]-.028,q[2]],dr=[r[0],r[1]-.028,r[2]],ds=[s[0],s[1]-.028,s[2]];
      tri(out,dp,dr,dq,mat,uv0,uv2,uv1);tri(out,dp,ds,dr,mat,uv0,uv3,uv2);
    }
  }
  function lettuce(out,y,seed){
    solidDisc(out,1.82,1.56,.07,8,y,0,0,seed,.055);
    const count=quality<1?15:24, nx=quality<1?5:8, ny=quality<1?3:5;
    for(let k=0;k<count;k++){
      const a=k/count*TAU, rr=1.55+.09*rnd(seed+k),w=.31+.15*rnd(seed+2*k),l=.40+.15*rnd(seed+3*k);
      let v=[];
      for(let j=0;j<=ny;j++){let ring=[];for(let i=0;i<=nx;i++){
        const u=i/nx*2-1,t=j/ny,side=u*w*Math.sin(Math.PI*t*.78+.35);
        const r=rr+(t-.3)*l+.09*Math.cos(u*9+seed)*(t**2);
        const h=y+.04+.17*t*t*Math.sin(u*8.6+k)+.09*Math.sin(t*6.2+k);
        ring.push([r*Math.cos(a)-side*Math.sin(a),h,(r*Math.sin(a)+side*Math.cos(a))*.87]);
      }v.push(ring)}
      for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
        const p=v[j][i],q=v[j+1][i],r=v[j+1][i+1],s=v[j][i+1],uv0=[i/nx,j/ny],uv1=[i/nx,(j+1)/ny],uv2=[(i+1)/nx,(j+1)/ny],uv3=[(i+1)/nx,j/ny];
        tri(out,p,q,r,8,uv0,uv1,uv2);tri(out,p,r,s,8,uv0,uv2,uv3);
        tri(out,p,r,q,8,uv0,uv2,uv1);tri(out,p,s,r,8,uv0,uv3,uv2);
      }
    }
  }
  function tomatoes(out,y,seed){
    for(let i=0;i<4;i++){const a=i/4*TAU+.3;solidDisc(out,1.08, .94,.14,7,y+i*.009,.87*Math.cos(a),.68*Math.sin(a),seed+i,.018);}
  }
  function sauce(out,y){
    for(let i=0;i<16;i++){let a=i/16*TAU;chunk(out,1.55*Math.cos(a),y,1.30*Math.sin(a),.40,.085,.29,56+i,10);}
  }
  function meatGroup(out,mignon,seed){
    if(mignon){
      for(let i=0;i<30;i++){
        const a=i*2.399963,r=Math.sqrt((i+.3)/30)*1.71;
        const x=r*Math.cos(a),z=r*.83*Math.sin(a),rx=.28+.20*rnd(seed+i*3),rz=.26+.12*rnd(seed+i*4),ry=.15+.09*rnd(seed+i*5);
        chunk(out,x,.08+ry*.22,z,rx,ry,rz,seed+i,4);
      }
    }else{
      lathe(out,{rings:[[-.14,0],[-.14,.83],[-.10,.98],[.075,1],[.14,.84],[.14,0]],rx:1.99,rz:1.69,mat:3,rough:.05,seed});
    }
    foldedSheet(out,1.82,mignon?-.17:.12,6,seed+.7,.28);
    foldedSheet(out,1.86,mignon?-.21:.17,5,seed+.2,.22);
  }
  function makeProduct(mignon){
    let list=[];
    const layer=(open,close,fn)=>{const v=[];fn(v);list.push({open:(315-open)/100,closed:(315-close)/100,vertices:new Float32Array(v)});};
    // Layer positions are matched to the product photographs in the website.
    layer(mignon?63:58,mignon?162:171,out=>{
      lathe(out,{rings:[[-.46,0],[-.46,.91],[-.40,.992],[-.23,1],[.035,.94],[.25,.78],[.43,.57],[.52,.28],[.55,0.015]],rx:2.10,rz:1.76,mat:0,bottomMat:11,topMat:0,rough:.026,seed:4});
    });
    layer(mignon?167:158,mignon?230:233,out=>meatGroup(out,mignon,32));
    layer(mignon?257:244,mignon?280:284,out=>{lettuce(out,-.09,14);tomatoes(out,.14,5)});
    layer(mignon?329:321,mignon?321:322,out=>solidDisc(out,1.97,1.68,mignon?.58:.54,1,0,0,0,11,.025));
    if(!mignon)layer(383,356,out=>solidDisc(out,1.95,1.64,.19,9,0,0,0,30,.041));
    layer(mignon?418:451,mignon?365:390,out=>meatGroup(out,mignon,84));
    layer(mignon?506:526,mignon?433:445,out=>{lettuce(out,-.07,84);tomatoes(out,.16,21);sauce(out,-.14)});
    layer(mignon?585:604,mignon?486:480,out=>{
      lathe(out,{rings:[[-.29,0],[-.29,.76],[-.27,.91],[-.16,1],[.09,1],[.22,.86],[.23,0]],rx:2.07,rz:1.76,mat:2,topMat:11,rough:.023,seed:7});
    });
    return list;
  }
  function cssUrl(name){return getComputedStyle(document.documentElement).getPropertyValue(name).trim().replace(/^url\(["']?|["']?\)$/g,'')}
  async function buildAtlas(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;const ctx=canvas.getContext('2d');
    const img=new Image();img.src=cssUrl('--world-sheet');
    try{await img.decode()}catch(e){}
    for(let i=0;i<patch.length;i++){
      const [x,y,w,h]=patch[i],cx=i%4*256,cy=Math.floor(i/4)*256;
      ctx.fillStyle=fallbackColors[i];ctx.fillRect(cx,cy,256,256);
      if(img.naturalWidth){ctx.globalAlpha=[.96,.9,.88,.95,1,.36,.24,.83,.82,.75,.65,.9][i];ctx.drawImage(img,x*2,y*2,w*2,h*2,cx,cy,256,256);ctx.globalAlpha=1}
    }
    return canvas;
  }
  async function textureAtlas(gl){
    const canvas=await buildAtlas();
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }
  function makeShader(gl,type,src){const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
  let renderer=null,preparing=null;
  async function initWebGL(canvas){
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'low-power'});
    if(!gl)return null;
    const program=gl.createProgram();gl.attachShader(program,makeShader(gl,gl.VERTEX_SHADER,vert));gl.attachShader(program,makeShader(gl,gl.FRAGMENT_SHADER,frag));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
    const attrib={position:gl.getAttribLocation(program,'aPosition'),normal:gl.getAttribLocation(program,'aNormal'),uv:gl.getAttribLocation(program,'aUV')};
    const uniform={y:gl.getUniformLocation(program,'uY'),angle:gl.getUniformLocation(program,'uAngle'),tilt:gl.getUniformLocation(program,'uTilt'),aspect:gl.getUniformLocation(program,'uAspect'),atlas:gl.getUniformLocation(program,'uAtlas')};
    const texture=await textureAtlas(gl);
    const products=[makeProduct(false),makeProduct(true)];
    for(const p of products)for(const o of p){o.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,o.buffer);gl.bufferData(gl.ARRAY_BUFFER,o.vertices,gl.STATIC_DRAW);o.count=o.vertices.length/8;delete o.vertices}
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);gl.disable(gl.CULL_FACE);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(uniform.atlas,0);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();renderer=null;preparing=null});
    canvas.dataset.renderer='webgl';
    return {canvas,gl,draw(index,yaw,openness,tilt){
      const bounds=canvas.getBoundingClientRect();const dpr=Math.min(window.devicePixelRatio||1,2);
      const w=Math.max(2,Math.round(bounds.width*dpr)),h=Math.max(2,Math.round(bounds.height*dpr));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}else gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(uniform.angle,yaw);gl.uniform1f(uniform.tilt,tilt);gl.uniform1f(uniform.aspect,w/h);
      for(const o of products[index]){
        gl.bindBuffer(gl.ARRAY_BUFFER,o.buffer);
        gl.enableVertexAttribArray(attrib.position);gl.vertexAttribPointer(attrib.position,3,gl.FLOAT,false,32,0);
        gl.enableVertexAttribArray(attrib.normal);gl.vertexAttribPointer(attrib.normal,3,gl.FLOAT,false,32,12);
        gl.enableVertexAttribArray(attrib.uv);gl.vertexAttribPointer(attrib.uv,2,gl.FLOAT,false,32,24);
        gl.uniform1f(uniform.y,mix(o.closed,o.open,openness));gl.drawArrays(gl.TRIANGLES,0,o.count);
      }
    }};
  }

  // Compatibility renderer: project and depth-sort the same real 3D meshes.
  // Even devices with no WebGL show the side and thickness instead of a flat photo.
  async function initCPU(canvas){
    const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)return null;
    const atlas=await buildAtlas(), px=atlas.getContext('2d').getImageData(0,0,1024,1024).data;
    quality=.73;const products=[makeProduct(false),makeProduct(true)];quality=1;
    canvas.dataset.renderer='cpu-volume';
    let img=null,depth=null;
    return {canvas,draw(index,yaw,openness,tilt){
      const b=canvas.getBoundingClientRect(), scale=Math.min(window.devicePixelRatio||1,1.25);
      const W=Math.max(2,Math.round(b.width*scale)), H=Math.max(2,Math.round(b.height*scale));
      if(canvas.width!==W||canvas.height!==H||!img){canvas.width=W;canvas.height=H;img=ctx.createImageData(W,H);depth=new Float32Array(W*H)}
      const data=img.data;data.fill(0);depth.fill(-50);
      const c=Math.cos(yaw),s=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt),focal=H*.5*4.89;
      // Project a real 3D vertex plus its normal/UV. The software renderer
      // interpolates photographic texture and lighting for each visible pixel.
      function project(v,i,off){
        const x=v[i],y=v[i+1]+off,z=v[i+2],xx=c*x+s*z,zz=-s*x+c*z;
        const yy=ct*y-st*zz,dd=st*y+ct*zz,d=15.5-dd;
        let nx=c*v[i+3]+s*v[i+5],nz=-s*v[i+3]+c*v[i+5],ny=ct*v[i+4]-st*nz;nz=st*v[i+4]+ct*nz;
        const key=Math.max(0,-.39*nx+.67*ny+.63*nz),fill=Math.max(0,.35*nx+.16*ny+.92*nz),rim=Math.max(0,.52*nx+.35*ny-.78*nz);
        return [W*.5+xx*focal/d,H*.5-yy*focal/d,dd,v[i+6]*1023,v[i+7]*1023,.65+.34*key+.13*fill+.06*rim];
      }
      for(const layer of products[index]){
        const off=mix(layer.closed,layer.open,openness),v=layer.vertices;
        for(let i=0;i<v.length;i+=24){
          const a=project(v,i,off),b=project(v,i+8,off),c=project(v,i+16,off);
          const ax=a[0],ay=a[1],bx=b[0],by=b[1],cx=c[0],cy=c[1];
          const denom=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
          if(denom>=-.01)continue; // back-face culling
          const minX=Math.max(0,Math.floor(Math.min(ax,bx,cx))),maxX=Math.min(W-1,Math.ceil(Math.max(ax,bx,cx)));
          const minY=Math.max(0,Math.floor(Math.min(ay,by,cy))),maxY=Math.min(H-1,Math.ceil(Math.max(ay,by,cy)));
          const s1=(by-cy)/denom,s2=(cy-ay)/denom;
          for(let Y=minY;Y<=maxY;Y++){
            const yy=Y+.5;
            let w1=((by-cy)*(minX+.5-cx)+(cx-bx)*(yy-cy))/denom;
            let w2=((cy-ay)*(minX+.5-cx)+(ax-cx)*(yy-cy))/denom;
            for(let X=minX;X<=maxX;X++,w1+=s1,w2+=s2){
              let w3=1-w1-w2;if(w1<-.001||w2<-.001||w3<-.001)continue;
              const z=w1*a[2]+w2*b[2]+w3*c[2],k=Y*W+X;if(z<=depth[k])continue;depth[k]=z;
              const u=Math.min(1023,Math.max(0,w1*a[3]+w2*b[3]+w3*c[3]))|0;
              const t=Math.min(1023,Math.max(0,w1*a[4]+w2*b[4]+w3*c[4]))|0;
              const l=w1*a[5]+w2*b[5]+w3*c[5],src=(t*1024+u)*4,dst=k*4;
              data[dst]=px[src]*l;data[dst+1]=px[src+1]*l;data[dst+2]=px[src+2]*l;data[dst+3]=255;
            }
          }
        }
      }
      ctx.putImageData(img,0,0);
    }};
  }
  async function init(){
    const canvas=document.getElementById('burgerVolume');if(!canvas)return null;
    let glRenderer=null;
    try{glRenderer=await initWebGL(canvas)}catch(e){console.warn('Acelerador 3D indisponível, usando renderizador de compatibilidade:',e)}
    if(glRenderer)return glRenderer;
    // A canvas already assigned a WebGL context cannot also accept a 2D context.
    const alternate=canvas.cloneNode(false);canvas.replaceWith(alternate);
    return await initCPU(alternate);
  }
  function prepare(){if(!preparing)preparing=init().then(r=>(renderer=r)).catch(e=>{console.warn('Kobacafé 3D:',e);return null});return preparing;}

  function turn({from,to,wasExploded,onMidpoint,onFinish}){
    const duration=1420,turntable=document.getElementById('burgerTurntable');let canvas=document.getElementById('burgerVolume');
    let finishCalled=false,swapped=false,started=0;
    function swap(){if(!swapped){swapped=true;onMidpoint()}}
    function finish(){if(finishCalled)return;finishCalled=true;swap();turntable.style.opacity='';canvas.style.opacity='0';canvas.style.filter='';canvas.hidden=true;onFinish()}
    prepare().then(r=>{
      if(!r||finishCalled){if(finishCalled)return;turntable.animate?.([{opacity:1},{opacity:0}],{duration:210,fill:'forwards'}).finished.then(()=>{swap();turntable.getAnimations().forEach(a=>a.cancel());turntable.animate?.([{opacity:0},{opacity:1}],{duration:210}).finished.then(finish,finish)},finish);return;}
      canvas=r.canvas;canvas.hidden=false;canvas.style.opacity='0';const direction=to>from?1:-1;
      function frame(now){
        if(!started)started=now;
        const t=clamp((now-started)/duration);
        const fadeIn=smooth(0,.13,t),fadeOut=1-smooth(.82,1,t);
        const opacity=fadeIn*fadeOut;
        const rotation=direction*Math.PI*smooth(.04,.95,t);
        const open=(wasExploded?1:0)*(1-smooth(.12,.45,t));
        const current=t<.5?from:to; 
        if(t>=.5)swap();
        canvas.style.opacity=String(opacity);turntable.style.opacity=String(t<.5?1-fadeIn:1-fadeOut);
        canvas.style.filter='blur('+(Math.sin(Math.PI*t)**2*2.1).toFixed(2)+'px)';
        // Real mesh depth stays visible even at the side-on halfway position.
        try{r.draw(current,rotation,t<.5?open:0,.095+.035*Math.sin(Math.PI*t))}catch(e){console.warn('Falha ao desenhar o modelo:',e);finish();return;}
        if(t<1&&!finishCalled)requestAnimationFrame(frame);else finish();
      }
      requestAnimationFrame(frame);
    });
    return {finish};
  }
  window.KobaVolume={prepare,turn};
  // Textures and actual vertex buffers are warmed up before the first interaction.
  if(document.readyState==='complete')prepare();else window.addEventListener('load',prepare,{once:true});
})();
