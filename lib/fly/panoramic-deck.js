import { Mesh, MeshPhysicalMaterial, PlaneGeometry } from 'three';

// Dimensions are relative to the pilot's eyes. The upper rim slopes away
// from the pilot so the view of the valley survives a shallow descent.
const seal = '#12181c', grey = '#45515c', edge = '#84909a', ink = '#d3dfde';
const rake = -.47, sin = Math.sin(rake), cos = Math.cos(rake);
const mount = (x, y, z) => [x, -.545 + y*cos - z*sin, -.965 + y*sin + z*cos];
const rot = [rake, 0, 0];

export function fitPanoramicDeck(scene, displays, { block, rod, label, tube, surface, bow }) {
  function plate(type, color, x, y, z, w, h, depth, radius = .002, angle = 0) {
    block(type, color, mount(x,y,z), [w,h,depth], [rake,0,angle], radius);
  }
  function disc(type, color, x, y, z, depth, radius, n = 16) {
    rod(type, color, mount(x,y,z), mount(x,y,z+depth), radius, n);
  }
  function mark(text, x, y, z, w, h, caution) {
    label(text, mount(x,y,z), [w,h], rot, caution);
  }
  function rivet(x,y,z) {
    disc('rubber',seal,x,y,z,.002,.008);
    disc('alloy','#909a9a',x,y,z+.002,.002,.006,12);
    disc('paint','#242929',x,y,z+.004,.0007,.0032,6);
  }
  function knob(x,y,r,angle) {
    disc('rubber',seal,x,y,0,.010,r+.009,32);
    disc('alloy',edge,x,y,.01,.006,r+.006,32);
    disc('paint','#333d46',x,y,.016,.033,r,28);
    for (let i=0; i<21; i++) {
      const a = i*2*Math.PI/21;
      disc('rubber','#495157',x+r*Math.sin(a),y+r*Math.cos(a),.019,.026,.0027,5);
    }
    disc('rubber','#192126',x,y,.049,.002,r*.88,28);
    disc('paint','#455058',x,y,.051,.002,r*.78,28);
    plate('lit',ink,x-r*.48*Math.sin(angle),y+r*.48*Math.cos(angle),.054,.003,r*.52,.001,0,angle);
  }

  // Slip-resistant coaming. Every rib shares the same crown so the stitching,
  // seam, rolled rim and scuffed underside stay together in oblique views.
  const crown = x => -.274 - .014*x*x - .071*Math.max(0,(Math.abs(x)-.558)/.157)**1.9;
  const top = (x,dy,dz) => [x,crown(x)+dy,-1.012+.053*(x/.71)**2+dz];
  const row = (dy,dz) => Array.from({length:69},(_,i)=>top((i-34)*.021,dy,dz));
  surface('paint','#2c3943',[row(-.082,-.42),row(-.018,-.177),row(-.004,-.087)]);
  surface('rubber','#333d43',[row(-.004,-.087),row(.001,-.028),row(.001,.020),
    row(-.002,.031),row(-.009,.04),row(-.028,.041),row(-.036,.034),row(-.041,.014)]);
  surface('rubber','#0d1115',[row(-.04,.018),row(-.064,-.032),row(-.076,-.05),row(-.6,-.14)]);
  tube('rubber','#172027',row(-.011,.041),.0028,68,6);
  tube('alloy','#748082',row(-.038,.033),.002,68,5);
  for (let i=-58; i<=58; i++) {
    const x=i*.012;
    rod('rubber','#978e79',top(x,-.006,.039),top(x+.007,-.006,.039),.00095,4);
  }
  // The casting closes the cabin behind the glass. A black stepped recess
  // and machined aluminium reveal separate the pixels from the sunlit rim.
  plate('paint','#303b45',0,-.028,-.093,1.38,.58,.124,.032);
  plate('paint','#4d5961',0,0,-.041,1.226,.486,.065,.024);
  plate('rubber','#141a20',0,0,-.012,1.102,.417,.027,.016);
  plate('alloy','#85909a',0,0,-.004,1.071,.399,.016,.009);
  plate('rubber','#0a1016',0,0,.002,1.062,.390,.01,.007);
  const glass = new MeshPhysicalMaterial({
    color:'#020408', metalness:.05, roughness:.56, clearcoat:.045,
    specularIntensity:.1, clearcoatRoughness:.45, envMapIntensity:.14, toneMapped:false,
    emissive:0xffffff, emissiveMap:displays.panel.texture,
  });
  const panel = new Mesh(new PlaneGeometry(1.048,.376),glass);
  panel.name = 'Panoramic flight instruments';
  panel.position.fromArray(mount(0,0,.008));
  panel.rotation.x=rake;
  scene.add(panel);

  for (const side of [-1,1]) {
    // Air outlet louvres at the windscreen base and a raised corner bumper.
    const x = side*.434;
    block('rubber',seal,[x,-.292,-1.123],[.245,.025,.086],[.12,0,0],.01);
    for (let i=0; i<13; i++) {
      block('paint','#53606a',[x+(i-6)*.017,-.28,-1.125],[.004,.006,.059],[.14,side*.30,0],0);
    }
    const rail = side*.572;
    plate('paint','#35404a',rail,0,-.009,.075,.431,.028,.008);
    const keys = side<0 ? ['PFD','MAP','RNG','BRT'] : ['NAV','SYS','DATA','DIM'];
    for (let i=0; i<keys.length; i++) {
      const y=.150-i*.062;
      plate('rubber',seal,rail,y,.009,.063,.049,.013,.006);
      plate('paint','#5d6770',rail,y,.018,.052,.037,.016,.005);
      plate('rubber','#2a343c',rail,y,.026,.045,.030,.004,.004);
      mark(keys[i],rail,y,.0285,.037,.017);
      if (!i) plate('lit','#83ffc8',rail,y+.020,.021,.024,.003,.003,0);
    }
    knob(rail,-.134,.025,side*.6);
    for (const y of [-.194,.193]) rivet(rail,y,.005);
    for (let j=0; j<5; j++) {
      const x = side*(.069+j*.098);
      plate('rubber',seal,x,-.219,.001,.085,.031,.019,.005);
      plate('paint','#46525e',x,-.218,.011,.075,.021,.009,.003);
      plate('lit','#b1cecc',x,-.218,.016,.023,.002,.001,0);
      rivet(side*(.015+j*.115),.215,-.007);
    }

    // Outboard equipment bays angle down into the side consoles. Break up
    // large faces with captive screws, guarded toggles and braided loom.
    const bx = side*.691;
    plate('paint','#27323d',bx,-.058,-.032,.16,.406,.078,.021);
    plate('alloy','#697580',bx,-.048,.005,.145,.355,.014,.010);
    plate('rubber','#1a2128',bx,-.048,.012,.137,.347,.007,.008);
    for (const y of [-.203,.105]) for (const dx of [-.054,.054]) rivet(bx+dx,y,.016);
    mark(side<0?'LANDING':'LIGHTS',bx,.098,.017,.091,.018);
    plate('paint','#52606b',bx,.076,.017,.117,.002,.002,0);
    if (side<0) {
      plate('rubber','#080c10',bx,-.016,.02,.048,.144,.011,.009);
      plate('alloy','#65727d',bx,-.015,.024,.022,.129,.006,.004);
      plate('rubber',seal,bx,-.016,.028,.012,.12,.005,0);
      mark('UP',bx-.042,.039,.017,.024,.013);
      mark('DN',bx-.042,-.068,.017,.024,.013);
      mark('EXTEND',bx,-.125,.017,.086,.019,true);
      for (let j=-3;j<=3;j++) plate('paint','#e1a338',bx+j*.014,-.153,.019,.007,.025,.004,0,.56);
    } else {
      knob(bx,.015,.032,-.58);
      mark('PANEL',bx,-.042,.017,.064,.016);
      for (const j of [-1,1]) {
        const x = bx+j*.028;
        disc('alloy',edge,x,-.091,.02,.016,.018,8);
        disc('rubber',seal,x,-.091,.036,.006,.012,12);
        rod('alloy','#bdc4c9',mount(x,-.091,.043),mount(x,-.071,.076),.006,10,.008);
        mark(j<0?'MAP':'AUX',x,-.142,.017,.037,.014);
      }
    }
    // A formed sill follows the inside edge of the canopy into the nose.
    // Cast shoulder between the glazed edge and the angled front panel.
    const cheek = (x,y,z) => [side*x,y,z];
    surface('paint','#36434c',[
      [cheek(.690,-.334,-.96),cheek(.764,-.422,-.99),cheek(.832,-.518,-.89)],
      [cheek(.708,-.359,-1.14),cheek(.783,-.445,-1.095),cheek(.878,-.598,-.96)],
    ]);
    for (let i=0;i<4;i++) {
      const x=.653+i*.022;
      disc('rubber',seal,side*x,.147,.001,.016,.008,12);
      disc('lit',i===0?'#74e8b7':'#384b4d',side*x,.147,.017,.003,.0055,10);
    }
    // Lower bow clamp, seal lip and retaining screws.
    const sx=side*.746;
    block('rubber',seal,[sx,-.514,-.684],[.094,.118,.089],[0,0,-side*.10],.016);
    block('paint','#47535d',[sx,-.519,-.636],[.089,.090,.024],[0,0,-side*.10],.008);
    for (const dy of [-.025,.025]) {
      rod('alloy',edge,[sx,-.519+dy,-.624],[sx,-.519+dy,-.62],.009,10);
      rod('rubber',seal,[sx,-.519+dy,-.62],[sx,-.519+dy,-.619],.004,6);
    }
    const points = [[.65,-.478,-1.28],[.80,-.485,-1.07],[.854,-.524,-.816],[.754,-.521,-.521],[.711,-.526,-.13]];
    const railRow = (dx,dy) => points.map(([x,y,z])=>[side*(x+dx),y+dy,z]);
    surface('paint','#333e46',[railRow(.042,.009),railRow(.072,-.15),railRow(.081,-.246)]);
    surface('paint','#45515b',[railRow(.08,-.04),railRow(.042,.009),railRow(-.023,.012),railRow(-.052,-.024),railRow(-.012,-.31)]);
    tube('rubber',seal,railRow(.016,.018),.012,26,8);
    tube('alloy','#758289',railRow(-.024,.010),.004,26,6);
    for (let j=0;j<3;j++) tube('rubber',j===1?'#465662':'#191f25',
      [[side*(.64+.012*j),-.70,-.806],[side*.664,-.732,-.73+j*.018],
        [side*.65,-.76,-.57+j*.018],[side*.55,-.783,-.436]],.008,12,6);
    for (let j=0;j<9;j++) {
      const t=side*(.45+.117*j);
      const p=bow(t,.751,.949,.033);
      const z=p[2];
      rod('rubber',seal,p,[p[0],p[1],z+.004],.013,16);
      rod('alloy','#899498',[p[0],p[1],z+.004],[p[0],p[1],z+.008],.009,12);
      rod('paint','#25323a',[p[0],p[1],z+.008],[p[0],p[1],z+.009],.0046,6);
    }
  }
  return glass;
}
