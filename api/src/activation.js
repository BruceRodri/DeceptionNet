import crypto from 'node:crypto';
export const activationDigest = code => crypto.createHash('sha256').update(code, 'ascii').digest('hex');
export const newActivation = () => 'dnac_' + crypto.randomBytes(18).toString('hex');
export const validActivation = code => typeof code === 'string' && /^dnac_[a-f0-9]{36}$/.test(code);
