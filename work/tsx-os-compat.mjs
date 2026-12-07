import os from 'node:os';

// Node 24 on this Windows host reports ENOMEM from os.userInfo(). tsx uses
// this only to choose its temporary IPC directory; the synthetic name is safe.
Object.defineProperty(os, 'userInfo', {
  configurable: true,
  value: () => ({ username: 'vyora-isolated-test' })
});
process.geteuid ??= () => 1000;
