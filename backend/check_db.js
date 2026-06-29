const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });

const Apartment = require('./src/models/Apartment');
const SalesApartment = require('./src/models/sales-department/SalesApartment');
const Project = require('./src/models/Project');
const SalesProject = require('./src/models/sales-department/SalesProject');

async function main() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/afsona');
  console.log('projects:', await Project.countDocuments());
  console.log('sales projects:', await SalesProject.countDocuments());
  console.log('apartments:', await Apartment.countDocuments());
  console.log('sales apartments:', await SalesApartment.countDocuments());
  mongoose.disconnect();
}
main();
