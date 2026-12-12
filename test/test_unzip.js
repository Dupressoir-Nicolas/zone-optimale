const fs = require('fs'); const ZO = require('../src/core.js');
(async () => {
  const z = new Uint8Array(fs.readFileSync(__dirname + '/out/garmin_connect_like.zip'));
  const fit = await ZO.fitFromFile('export.zip', z);
  const act = ZO.parseFit(fit);
  console.log('ZIP deflate → FIT :', act.records.length, 'records,', act.laps.length, 'tours');
  const gz = require('zlib').gzipSync(fs.readFileSync(__dirname + '/out/activite_test.fit'));
  const fit2 = await ZO.fitFromFile('a.fit.gz', new Uint8Array(gz));
  console.log('GZ → FIT :', ZO.parseFit(fit2).records.length, 'records');
})();
