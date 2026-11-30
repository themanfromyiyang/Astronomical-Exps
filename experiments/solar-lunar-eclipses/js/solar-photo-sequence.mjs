const FRAME_SIZE = 352;
const sequences = new Map();
// Position angles of the occulting Moon measured from the two central photo
// strips, counterclockwise from image right. At maximum the disc is concentric.
const centralBiteAngles = {
  total: [59,57,57,56,56,null,-128,-127,-129,-133,-137],
  annular: [180,180,179,-179,180,null,-1,-2,-2,-1,0]
};
export function centralPhotoAlignment(kind,phi,contacts,baselineAt) {
  const index=centralFrameIndex(phi,contacts);
  // A concentric image has no measurable position angle. Use the incoming
  // track as the camera reference if a distance change uncovers the Sun.
  const referenceIndex=index===5?4:index;
  const base=baselineAt(index===5?contacts[1].phi:phi);
  return centralBiteAngles[kind][referenceIndex]*Math.PI/180-Math.atan2(base.offsetY,base.offsetX);
}
export function partialPhotoAlignment(phi, contacts, referenceSky) {
  const position = partialPosition(phi, contacts);
  const lower = Math.floor(position);
  const upper = Math.min(lower+1,partialMoonCenters.length-1);
  function offset(index,axis) {
    return (partialMoonCenters[index][axis]-partialRegistration[index][axis])/partialRegistration[index][2];
  }
  function interpolate(axis) {
    return offset(lower,axis)+(position-lower)*(offset(upper,axis)-offset(lower,axis));
  }
  // The photographs use canvas Y-down, while the observer sky uses Y-up.
  return Math.atan2(-interpolate(1),interpolate(0))-Math.atan2(referenceSky.offsetY,referenceSky.offsetX);
}

function partialPosition(phi, contacts) {
  const [first,,maximum,,last] = contacts.map(contact => contact.phi);
  return phi <= maximum ? Math.max(0,13*(phi-first)/(maximum-first))
    : Math.min(25,13+12*(phi-maximum)/(last-maximum));
}
// B-site photos: fitted solar limb (x, y, radius), then the 70th percentile
// of the illuminated red channel, measured in the original 352px tiles.
const partialRegistration = [
  [178,175,70,251],[177,175,70,242],[176,176,70,229],[176,176,70,250],
  [177,175,70,252],[177,178,70,205],[176,176,69,189],[177,175,70,249],
  [177,175,72,250],[177,174,71,252],[176,176,72,251],[177,176,72,252],
  [177,174,71,250],[175,177,70,218],[176,176,70,250],[177,177,70,235],
  [176,176,70,226],[177,176,70,229],[176,177,70,224],[175,175,70,251],
  [176,175,70,245],[175,176,70,226],[177,175,70,252],[177,178,70,217],
  [176,179,70,217],[177,175,70,220]
];
// Centers of the occulting limb in the same tiles (74px fitted radius).
// The first and last exposures show the clear Sun; extend the track beyond contact.
const partialMoonCenters = [
  [321,130],[310,126],[302,119],[292,117],[282,113],[269,113],[260,109],
  [252,106],[244,103],[232,100],[222,98],[211,96],[202,93],[191,94],
  [182,90],[172,88],[166,86],[157,83],[145,82],[131,76],[121,71],
  [112,72],[104,69],[96,71],[88,68],[79,65]
];
// Measured disc centers in each 352px crop. A crescent's bounding box shifts with phase.
const discCenters = {
  total: [[176,176],[176,171],[176,162],[178,150],[175,140],[176,167],[174,175],[165,176],[176,175],[175,175],[176,176]],
  annular: [[176,177],[176,176],[177,175],[176,175],[177,177],[177,174],[177,174],[175,172],[204,174],[172,177],[176,176]]
};
// Fitted lunar centers relative to the displayed solar center in total.webp.
// Coordinates use the source tile's pixels and downward-positive Y.
const totalPhotoMoonCenters = [
  [69,-115],[46,-74],[31,-48],[16,-22],[7,-10],null,
  [-6,9],[-15,21],[-34,42],[-58,66],[-99,93]
];

export function solarPhotoFrame(kind, phi, contacts, observed, onReady) {
  if (!['total', 'annular', 'partial'].includes(kind) ||
      contacts.length !== 5 || observed.altitude <= 0) return null;

  const partial = contacts[1].kind === 'teaching';
  if (!partial && !['食既', '环食始'].includes(contacts[1].name)) return null;
  const source = partial ? 'partial' : kind;
  let image = sequences.get(source);
  if (!image) {
    image = new Image();
    image.onload = onReady;
    image.src = new URL('../assets/solar-sequences/' + source + '.webp', import.meta.url).href;
    sequences.set(source, image);
  }
  if (!image.complete || !image.naturalWidth) return null;

  if (partial) {
    // The photo sequence is ordered left to right, top row then bottom row.
    const position = partialPosition(phi, contacts);
    const lower = Math.floor(position);
    return { image, source, index: Math.round(position), size: FRAME_SIZE, lower,
      registration: partialRegistration, moonCenters: partialMoonCenters, blend: position - lower };
  }
  const index=centralFrameIndex(phi,contacts);
  const columns = 11;
  const [centerX, centerY] = discCenters[source]?.[index] ?? [FRAME_SIZE / 2, FRAME_SIZE / 2];
  const moonCenter = source === 'total' ? totalPhotoMoonCenters[index] : null;
  return { image, source, index, centerX, centerY, size: FRAME_SIZE, column: index % columns,
    row: Math.floor(index / columns), moonCenter };
}

function centralFrameIndex(phi,contacts) {
  const [first, begin,,end, last] = contacts.map(contact => contact.phi);
  let index;
  if (phi <= first) index = 0;
  else if (phi >= last) index = 10;
  else if (Math.abs(phi - begin) < 1e-7) index = 4;
  else if (Math.abs(phi - end) < 1e-7) index = 6;
  else if (phi > begin && phi < end) index = 5;
  else if (phi < begin) index = Math.min(4, Math.floor(5 * (phi - first) / (begin - first)));
  else index = Math.max(6, 10 - Math.floor(5 * (last - phi) / (last - end)));
  return index;
}
