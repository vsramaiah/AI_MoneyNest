const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('profile and backup-time helpers tolerate blocked storage', () => {
  const messages = [];
  const context = {
    window: { addEventListener() {} },
    localStorage: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } },
    PROFILE_NAME_KEY: 'name', LAST_BACKUP_AT_KEY: 'backup', toast: message => messages.push(message)
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../app-state.js'), 'utf8'), context);
  assert.equal(context.getProfileName(), 'User');
  assert.equal(context.setProfileName('Test'), false);
  assert.equal(context.getLastBackupAt(), 0);
  assert.equal(context.setLastBackupAt(123), false);
  assert.equal(messages.length, 4);
  assert(messages.every(message => message === 'Could not save this setting on this device'));
});
