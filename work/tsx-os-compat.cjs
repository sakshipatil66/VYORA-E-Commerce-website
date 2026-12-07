const os = require('node:os');
os.userInfo = () => ({ username: 'vyora-isolated-test' });
process.geteuid ??= () => 1000;
