const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Projects:', await mongoose.connection.db.collection('projects').find({}, {projection: {_id:1, name:1}}).toArray());
  console.log('SalesProjects:', await mongoose.connection.db.collection('salesprojects').find({}, {projection: {_id:1, name:1}}).toArray());
  mongoose.disconnect();
}
main();
