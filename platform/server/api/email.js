// The email designs live in platform/email.js (shared with the dev server). setup.mjs uploads a copy
// of that file in place of this one, because a deployed function can't reach outside its own folder.
export * from '../../email.js';
