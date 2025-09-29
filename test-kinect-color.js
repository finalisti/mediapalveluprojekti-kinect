const Kinect2 = require('kinect2');
const kinect = new Kinect2();

console.log('Opening Kinect...');
const ok = kinect.open(); // returns boolean
console.log('kinect.open() =>', ok);

if (!ok) {
  console.error('❌ Kinect did not open. Check power/USB3/SDK drivers.');
  process.exit(1);
}

let count = 0;
kinect.openColorReader();
kinect.on('colorFrame', (buf) => {
  count++;
  if (count % 30 === 0)
    console.log('Color frames:', count, 'buf bytes:', buf.length);
});

setTimeout(() => {
  if (count === 0) console.error('❌ No color frames after 5s.');
  else console.log('✅ Receiving color frames.');
  kinect.closeColorReader();
  kinect.close();
  process.exit(0);
}, 5000);
