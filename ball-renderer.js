/* Software 3D sphere: quaternion orientation, spherical texture, fixed lighting. */
(() => {
  'use strict';
  const size=64, textures=new Map(),sprites=new Map();
  function advance(b,dt){
    if(b.potted)return;
    const wx=-(b.sy||0)/11.25,wy=(b.sx||0)/11.25,wz=b.wz||0;
    const speed=Math.hypot(wx,wy,wz);if(speed<1e-8)return;
    const a=speed*dt/2,k=Math.sin(a)/speed,x=wx*k,y=wy*k,z=wz*k,w=Math.cos(a),q=b.q||[0,0,0,1];
    const next=[w*q[0]+x*q[3]+y*q[2]-z*q[1],w*q[1]-x*q[2]+y*q[3]+z*q[0],w*q[2]+x*q[1]-y*q[0]+z*q[3],w*q[3]-x*q[0]-y*q[1]-z*q[2]];
    const norm=Math.hypot(...next);b.q=next.map(v=>v/norm);
  }
  function texture(n,color){
    if(textures.has(n))return textures.get(n);
    const c=document.createElement('canvas');c.width=256;c.height=128;const t=c.getContext('2d');
    t.fillStyle=n>8?'#f8f4e7':color;t.fillRect(0,0,256,128);
    if(n>8){t.fillStyle=color;t.fillRect(0,39,256,50);}
    if(n){for(const x of [64,192]){t.beginPath();t.ellipse(x,64,20,20,0,0,Math.PI*2);t.fillStyle='#fff9e8';t.fill();t.fillStyle='#18251e';t.font='bold 26px Arial';t.textAlign='center';t.textBaseline='middle';t.fillText(n,x,65);}}
    else{for(const x of [24,64,104,152,192,232])for(const y of [40,88]){t.beginPath();t.arc(x,y,2.3,0,Math.PI*2);t.fillStyle='#b55e44';t.fill();}}
    const data=t.getImageData(0,0,256,128).data;textures.set(n,data);return data;
  }
  function draw(ctx,b,r,color){
    let entry=sprites.get(b.n);if(!entry){const canvas=document.createElement('canvas');canvas.width=canvas.height=size;entry={canvas,c:canvas.getContext('2d')};entry.im=entry.c.createImageData(size,size);sprites.set(b.n,entry);}
    const tex=texture(b.n,color),q=b.q||[0,0,0,1],key=q.join(',');
    if(entry.key!==key){
      const [x,y,z,w]=q;
      // Transpose rotation matrix maps visible surface normals into texture space.
      const m=[1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)];
      const pixels=entry.im.data;
      for(let py=0;py<size;py++)for(let px=0;px<size;px++){
        const nx=(px+.5-size/2)/(size/2-1),ny=(py+.5-size/2)/(size/2-1),d=nx*nx+ny*ny,i=(py*size+px)*4;
        if(d>=1){pixels[i+3]=0;continue;}
        const nz=Math.sqrt(1-d),tx=m[0]*nx+m[1]*ny+m[2]*nz,ty=m[3]*nx+m[4]*ny+m[5]*nz,tz=m[6]*nx+m[7]*ny+m[8]*nz;
        const u=((Math.atan2(tx,tz)/(2*Math.PI)+.25+1)%1*256)|0,v=Math.min(127,Math.max(0,((Math.asin(Math.max(-1,Math.min(1,ty)))/Math.PI+.5)*128)|0)),j=(v*256+u)*4;
        const diffuse=.32+.68*Math.max(0,-.35*nx-.45*ny+.82*nz),spec=100*Math.pow(Math.max(0,-.22*nx-.30*ny+.928*nz),55)+22*Math.pow(Math.max(0,.55*nx+.2*ny+.81*nz),22);
        for(let k=0;k<3;k++)pixels[i+k]=Math.min(255,tex[j+k]*diffuse+spec);
        pixels[i+3]=Math.min(255,(1-Math.sqrt(d))*size*255);
      }
      entry.c.putImageData(entry.im,0,0);entry.key=key;
    }
    ctx.save();const shadow=ctx.createRadialGradient(b.x+2,b.y+4,r*.2,b.x+2,b.y+4,r*1.45);shadow.addColorStop(0,'#03100dd0');shadow.addColorStop(.6,'#03100d66');shadow.addColorStop(1,'#03100d00');ctx.fillStyle=shadow;ctx.beginPath();ctx.ellipse(b.x+2,b.y+4,r*1.45,r*1.15,0,0,Math.PI*2);ctx.fill();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(entry.canvas,b.x-r-1,b.y-r-1,2*r+2,2*r+2);ctx.restore();
  }
  window.BallRenderer={advance,draw};
})();
