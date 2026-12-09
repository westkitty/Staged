// tests/stub/register.mjs — preload for `node --test`.
import { register } from 'node:module';

register(new URL('./loader.mjs', import.meta.url));
