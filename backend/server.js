require('dotenv').config();
const http = require('http');
const app = require('./src/app');
const { connectDB } = require('./src/config/database');
const { initSocket } = require('./src/sockets');
const { startDebtCron } = require('./src/services/debtCron');
const { startPaymentOverdueCron } = require('./src/services/paymentOverdueCron');
const { startTelegramPolling } = require('./src/services/telegramPolling');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
initSocket(server);

async function start() {
  await connectDB();
  startDebtCron();
  startPaymentOverdueCron();
  startTelegramPolling();
  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV}`);
    console.log(`API: http://localhost:${PORT}/api/v1`);
  });
}

start().catch(console.error);
