const fs = require('fs');
const dotenv = require('dotenv');
dotenv.config();

async function test() {
  const adguardUser = process.env.ADGUARD_USERNAME;
  const adguardPass = process.env.ADGUARD_PASSWORD;

  try {
    const auth = Buffer.from(`${adguardUser}:${adguardPass}`).toString('base64');
    const res = await fetch('http://localhost:80/control/querylog', {
      headers: { 'Authorization': `Basic ${auth}` }
    });
    console.log("res.ok:", res.ok);
    if (!res.ok) {
      console.log(await res.text());
      return;
    }
    const data = await res.json();
    console.log("data keys:", Object.keys(data));
    const logs = data.data || [];
    console.log("logs length:", logs.length);
    if (logs.length > 0) {
      console.log("first log time:", logs[0].time);
    }
  } catch(e) {
    console.error(e);
  }
}
test();
