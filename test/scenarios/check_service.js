/**
 * 检查 local-service 是否运行
 */

const http = require('http');

const PORT = process.env.PORT || 3001;

function checkService() {
  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${PORT}/health`, { timeout: 2000 }, (res) => {
      resolve(true);
    });

    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function main() {
  console.log('检查 local-service 状态...');
  const isRunning = await checkService();
  
  if (isRunning) {
    console.log(`✅ local-service 正在运行 (http://localhost:${PORT})`);
    process.exit(0);
  } else {
    console.log(`❌ local-service 未运行 (检查端口: ${PORT})`);
    console.log('');
    console.log('请先启动 local-service:');
    console.log('  cd ../../local-service');
    console.log('  npm run dev');
    console.log('');
    console.log('或者如果已编译:');
    console.log('  npm start');
    console.log('');
    console.log(`注意: 默认端口是 ${PORT}，可通过环境变量 PORT 修改`);
    process.exit(1);
  }
}

main();

